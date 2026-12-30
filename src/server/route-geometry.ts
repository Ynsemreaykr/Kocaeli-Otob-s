import 'server-only';
import fs from 'node:fs';
import path from 'node:path';
import type { GeometrySource } from '@/lib/types';

/**
 * 4 aşamalı güzergâh çözümleyici + disk/bellek önbelleği.
 *
 * Öncelik sırası:
 * 1. KentKart API doğrulanmış güzergâh koordinatları (`kentkart`)
 * 2. Tam kapsamlı Kocaeli GTFS shapes.txt geometrileri (`gtfs`)
 * 3. OpenStreetMap Overpass otobüs güzergâhı ilişkisi (`osm`)
 * 4. Sıralı durak koordinatlarından yol rotalama servisiyle tahmini güzergâh (`estimated_ors` / `estimated_osrm`)
 *
 * OSM ve tahmini sonuçlar kaynak bilgisiyle birlikte bellek + diskte (24 saat) önbelleklenir;
 * her sayfa açılışında yeniden dış rotalama isteği gönderilmez.
 */

export interface ResolvedGeometry {
  geometry: [number, number][] | null;
  source: GeometrySource;
  estimated: boolean;
}

interface DiskCacheEntry {
  geometry: [number, number][] | null;
  source: GeometrySource;
  estimated: boolean;
  cachedAt: number;
}

const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24 saat
const CACHE_FILE = path.join(process.cwd(), 'data', 'cache', 'route-geometry.json');

const g = globalThis as unknown as {
  __kzRouteGeomCache?: Map<string, DiskCacheEntry>;
  __kzRouteGeomInflight?: Map<string, Promise<ResolvedGeometry>>;
  __kzRouteGeomLoaded?: boolean;
};

const memCache = (g.__kzRouteGeomCache ??= new Map());
const inflight = (g.__kzRouteGeomInflight ??= new Map());

function loadDiskCacheOnce() {
  if (g.__kzRouteGeomLoaded) return;
  g.__kzRouteGeomLoaded = true;
  try {
    if (!fs.existsSync(CACHE_FILE)) return;
    const raw = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) as Record<string, DiskCacheEntry>;
    const now = Date.now();
    for (const [k, v] of Object.entries(raw)) {
      if (now - v.cachedAt < CACHE_TTL_MS) memCache.set(k, v);
    }
  } catch {}
}

function persistDiskCache() {
  try {
    fs.mkdirSync(path.dirname(CACHE_FILE), { recursive: true });
    const obj: Record<string, DiskCacheEntry> = {};
    const now = Date.now();
    for (const [k, v] of memCache.entries()) {
      if (now - v.cachedAt < CACHE_TTL_MS) obj[k] = v;
    }
    fs.writeFileSync(CACHE_FILE, JSON.stringify(obj));
  } catch {}
}

function simplify(pts: [number, number][], eps = 0.00006): [number, number][] {
  if (pts.length < 3) return pts;
  const dist = (p: [number, number], a: [number, number], b: [number, number]) => {
    const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
    const dx = x2 - x1, dy = y2 - y1;
    const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const dd = dist(pts[i], pts[0], pts[pts.length - 1]);
    if (dd > max) { max = dd; idx = i; }
  }
  if (max <= eps) return [pts[0], pts[pts.length - 1]];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

/** 3. öncelik: OpenStreetMap Overpass üzerinde eşleşen otobüs güzergâhı ilişkisi. */
async function fetchOsmBusRoute(
  code: string,
  stops: { lat: number; lng: number }[],
): Promise<[number, number][] | null> {
  if (stops.length < 2) return null;
  const lats = stops.map((s) => s.lat);
  const lngs = stops.map((s) => s.lng);
  const s = (Math.min(...lats) - 0.02).toFixed(4);
  const n = (Math.max(...lats) + 0.02).toFixed(4);
  const w = (Math.min(...lngs) - 0.02).toFixed(4);
  const e = (Math.max(...lngs) + 0.02).toFixed(4);
  const escaped = code.replace(/"/g, '\\"');
  const q = `[out:json][timeout:12];relation["type"="route"]["route"="bus"]["ref"="${escaped}"](${s},${w},${n},${e});out body;>;out skel qt;`;

  try {
    const res = await fetch('https://overpass-api.de/api/interpreter', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'KirazpinarUlasim/0.4' },
      body: 'data=' + encodeURIComponent(q),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const rels = (data.elements ?? []).filter((el: any) => el.type === 'relation');
    if (!rels.length) return null;
    const nodes = new Map<number, any>((data.elements ?? []).filter((el: any) => el.type === 'node').map((nd: any) => [nd.id, nd]));
    const ways = new Map<number, any>((data.elements ?? []).filter((el: any) => el.type === 'way').map((wy: any) => [wy.id, wy]));

    // İlk ve son durağa en yakın relation'ı seç
    const firstStop = stops[0];
    const lastStop = stops[stops.length - 1];
    let bestPts: [number, number][] | null = null;
    let bestScore = Infinity;

    for (const rel of rels) {
      const pts: [number, number][] = [];
      for (const m of rel.members ?? []) {
        if (m.type !== 'way') continue;
        if (m.role && /platform|stop/i.test(m.role)) continue;
        const wy = ways.get(m.ref);
        if (!wy?.nodes?.length) continue;
        const wPts: [number, number][] = wy.nodes
          .map((nid: number) => nodes.get(nid))
          .filter(Boolean)
          .map((nd: any) => [+nd.lat.toFixed(5), +nd.lon.toFixed(5)] as [number, number]);
        if (wPts.length < 2) continue;
        if (pts.length) {
          const prevEnd = pts[pts.length - 1];
          const dStart = Math.hypot(prevEnd[0] - wPts[0][0], prevEnd[1] - wPts[0][1]);
          const dEnd = Math.hypot(prevEnd[0] - wPts[wPts.length - 1][0], prevEnd[1] - wPts[wPts.length - 1][1]);
          if (dEnd < dStart) wPts.reverse();
        }
        pts.push(...wPts);
      }
      if (pts.length < 5) continue;
      const score =
        Math.hypot(pts[0][0] - firstStop.lat, pts[0][1] - firstStop.lng) +
        Math.hypot(pts[pts.length - 1][0] - lastStop.lat, pts[pts.length - 1][1] - lastStop.lng);
      if (score < bestScore) {
        bestScore = score;
        bestPts = pts;
      }
    }
    return bestPts ? simplify(bestPts) : null;
  } catch {
    return null;
  }
}

/** Çok fazla durağı rotalama servisi limitine (<= 22 ara nokta) dengeli biçimde seyreltir. */
function sampleStops(stops: { lat: number; lng: number }[], maxPts = 22) {
  if (stops.length <= maxPts) return stops;
  const out = [stops[0]];
  const step = (stops.length - 1) / (maxPts - 1);
  for (let i = 1; i < maxPts - 1; i++) out.push(stops[Math.round(i * step)]);
  out.push(stops[stops.length - 1]);
  return out;
}

/** 4a. öncelik: OpenRouteService (ORS_API_KEY varsa) üzerinden tahmini yol rotası. */
async function fetchOrsEstimated(stops: { lat: number; lng: number }[]): Promise<[number, number][] | null> {
  const key = process.env.ORS_API_KEY;
  if (!key || stops.length < 2) return null;
  const pts = sampleStops(stops, 20);
  try {
    const res = await fetch('https://api.openrouteservice.org/v2/directions/driving-car/geojson', {
      method: 'POST',
      headers: { Authorization: key, 'Content-Type': 'application/json', Accept: 'application/geo+json' },
      body: JSON.stringify({ coordinates: pts.map((p) => [p.lng, p.lat]) }),
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const coords = j?.features?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    return simplify(coords.map(([lng, lat]: [number, number]) => [+lat.toFixed(5), +lng.toFixed(5)]));
  } catch {
    return null;
  }
}

/** 4b. öncelik: Genel OSRM (ücretsiz yol rotalama) üzerinden tahmini güzergâh. */
async function fetchOsrmEstimated(stops: { lat: number; lng: number }[]): Promise<[number, number][] | null> {
  if (stops.length < 2) return null;
  const pts = sampleStops(stops, 22);
  const coordStr = pts.map((p) => `${p.lng.toFixed(5)},${p.lat.toFixed(5)}`).join(';');
  const url = `https://router.project-osrm.org/route/v1/driving/${coordStr}?overview=full&geometries=geojson`;
  try {
    const res = await fetch(url, {
      headers: { 'User-Agent': 'KirazpinarUlasim/0.4' },
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return null;
    const j = await res.json();
    const coords = j?.routes?.[0]?.geometry?.coordinates;
    if (!Array.isArray(coords) || coords.length < 2) return null;
    return simplify(coords.map(([lng, lat]: [number, number]) => [+lat.toFixed(5), +lng.toFixed(5)]));
  } catch {
    return null;
  }
}

/**
 * 4 aşamalı öncelik sırasıyla güzergâh geometrisini çözer ve dış kaynak sonuçlarını önbellekler.
 */
export async function resolveDirectionGeometry(args: {
  routeCode: string;
  direction: string;
  kentkartPoints?: [number, number][] | null;
  gtfsGeometry?: [number, number][] | null;
  stops: { lat: number; lng: number }[];
}): Promise<ResolvedGeometry> {
  // 1. Öncelik: KentKart API doğrulanmış güzergâh koordinatları
  if (args.kentkartPoints && args.kentkartPoints.length > 1) {
    return { geometry: args.kentkartPoints, source: 'kentkart', estimated: false };
  }

  // 2. Öncelik: Tam kapsamlı Kocaeli GTFS shapes.txt geometrileri
  if (args.gtfsGeometry && args.gtfsGeometry.length > 1) {
    return { geometry: args.gtfsGeometry, source: 'gtfs', estimated: false };
  }

  if (args.stops.length < 2) {
    return { geometry: null, source: null, estimated: false };
  }

  loadDiskCacheOnce();
  const key = `${args.routeCode}|${args.direction}|${args.stops.length}`;
  const hit = memCache.get(key);
  if (hit && Date.now() - hit.cachedAt < CACHE_TTL_MS) {
    return { geometry: hit.geometry, source: hit.source, estimated: hit.estimated };
  }

  const running = inflight.get(key);
  if (running) return running;

  const task = (async (): Promise<ResolvedGeometry> => {
    // 3. Öncelik: OpenStreetMap otobüs güzergâhı ilişkisi
    const osm = await fetchOsmBusRoute(args.routeCode, args.stops);
    if (osm && osm.length > 1) {
      const entry: DiskCacheEntry = { geometry: osm, source: 'osm', estimated: false, cachedAt: Date.now() };
      memCache.set(key, entry);
      persistDiskCache();
      return { geometry: osm, source: 'osm', estimated: false };
    }

    // 4. Öncelik: Yol rotalama servisiyle tahmini güzergâh (ORS varsa ORS, yoksa OSRM)
    const ors = await fetchOrsEstimated(args.stops);
    if (ors && ors.length > 1) {
      const entry: DiskCacheEntry = { geometry: ors, source: 'estimated_ors', estimated: true, cachedAt: Date.now() };
      memCache.set(key, entry);
      persistDiskCache();
      return { geometry: ors, source: 'estimated_ors', estimated: true };
    }

    const osrm = await fetchOsrmEstimated(args.stops);
    if (osrm && osrm.length > 1) {
      const entry: DiskCacheEntry = { geometry: osrm, source: 'estimated_osrm', estimated: true, cachedAt: Date.now() };
      memCache.set(key, entry);
      persistDiskCache();
      return { geometry: osrm, source: 'estimated_osrm', estimated: true };
    }

    // Hiçbir dış kaynak dönmezse kısa süre sonra tekrar denenebilmesi için diske null yazmıyoruz
    return { geometry: null, source: null, estimated: false };
  })().finally(() => inflight.delete(key));

  inflight.set(key, task);
  return task;
}
