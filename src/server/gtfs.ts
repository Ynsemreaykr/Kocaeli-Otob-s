import 'server-only';
import agencies from '@/data/gtfs/agencies.json';
import routes from '@/data/gtfs/routes.json';
import routesAll from '@/data/gtfs/routes-all.json';
import routeIndex from '@/data/gtfs/route-index.json';
import stops from '@/data/gtfs/stops.json';
import stopsAll from '@/data/gtfs/stops-all.json';
import patterns from '@/data/gtfs/patterns.json';
import shapes from '@/data/gtfs/shapes.json';
import meta from '@/data/gtfs/meta.json';
import type { Stop } from '@/lib/types';

/** GTFS'ten üretilmiş statik veriye erişim katmanı (scripts/build-gtfs.mjs). */

export interface GtfsRoute {
  id: string;
  agencyId: string;
  shortName: string;
  longName: string;
  color: string;
  servesKirazpinar?: boolean;
}
export interface GtfsStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  inRegion: boolean;
  routeIds: string[];
}
interface Pattern {
  shapeId: string;
  headsign: string;
  stopIds: string[];
}
// [id, name, lat, lng, inRegion(0|1), routeCodes[]]
type CompactStop = [string, string, number, number, number, string[]];

const R = routes as GtfsRoute[];
const R_ALL = routesAll as GtfsRoute[];
const R_ALL_BY_ID = new Map(R_ALL.map((r) => [r.id, r]));
const S = stops as GtfsStop[];
const ALL = stopsAll as unknown as CompactStop[];
const P = patterns as Record<string, Record<string, Pattern>>;
const SH = shapes as unknown as Record<string, [number, number][]>;
const IDX = routeIndex as unknown as Record<string, [string, string]>;
const A = new Map((agencies as { id: string; name: string }[]).map((a) => [a.id, a.name]));
const stopById = new Map(S.map((s) => [s.id, s]));
const allStopById = new Map<string, CompactStop>(ALL.map((s) => [s[0], s]));

export const gtfsMeta = meta;
export const agencyName = (id: string) => A.get(id) ?? null;
export const regionRoutes = () => R;
export const regionStops = () => S.filter((s) => s.inRegion);

export function getStop(id: string): GtfsStop | null {
  const local = stopById.get(id);
  if (local) return local;
  const c = allStopById.get(id);
  if (!c) return null;
  return { id: c[0], name: c[1], lat: c[2], lng: c[3], inRegion: c[4] === 1, routeIds: [] };
}

/** Yalnızca Akçaray tramvay hatlarına (T1/T2/T3) hizmet veren GTFS duraklarını otobüs duraklarından ayırır. */
function isTramOnlyStop(routeCodes: string[]): boolean {
  return routeCodes.length > 0 && routeCodes.every((c) => /^T[123]$/i.test(c.trim()));
}

/** Kocaeli genelindeki GTFS otobüs duraklarını harita görünüm alanına (bbox) göre filtreler. */
export function stopsInBbox(
  south: number,
  west: number,
  north: number,
  east: number,
  limit = 900,
): { stops: Stop[]; totalInView: number; truncated: boolean } {
  const out: Stop[] = [];
  let total = 0;
  for (let i = 0; i < ALL.length; i++) {
    const c = ALL[i];
    const lat = c[2], lng = c[3];
    if (lat >= south && lat <= north && lng >= west && lng <= east) {
      if (isTramOnlyStop(c[5])) continue;
      total++;
      if (out.length < limit) {
        out.push({ id: c[0], name: c[1], lat, lng, inRegion: c[4] === 1, routeCodes: c[5] });
      }
    }
  }
  return { stops: out, totalInView: total, truncated: total > limit };
}

/** KentKart routeCode == GTFS route_id. Bölge dışı hatlar dahil tüm Kocaeli tablosu. */
export function agencyOfRouteId(routeId: string): string | null {
  return IDX[routeId]?.[0] ?? null;
}
export function shortNameOfRouteId(routeId: string): string | null {
  return IDX[routeId]?.[1] ?? null;
}

/** displayRouteCode → route_id. */
export function routeIdByCode(code: string): string | null {
  const local = R.find((r) => r.shortName === code);
  if (local) return local.id;
  for (const [id, [, short]] of Object.entries(IDX)) if (short === code) return id;
  return null;
}
export const getGtfsRoute = (routeId: string) => R_ALL_BY_ID.get(routeId) ?? R.find((r) => r.id === routeId) ?? null;

export function routePatterns(routeId: string) {
  const p = P[routeId];
  if (!p) return [];
  return Object.entries(p).map(([direction, pat]) => ({
    direction,
    shapeId: pat.shapeId,
    headSign: pat.headsign,
    stops: pat.stopIds
      .map((id) => getStop(id))
      .filter(Boolean)
      .map((s) => ({ id: s!.id, name: s!.name, lat: s!.lat, lng: s!.lng })),
    geometry: SH[pat.shapeId] ?? null,
  }));
}

export const getShape = (shapeId: string) => SH[shapeId] ?? null;
