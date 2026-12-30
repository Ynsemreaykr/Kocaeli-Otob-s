/**
 * GTFS → Tam kapsamlı Kocaeli + Kirazpınar JSON dönüştürücü.
 *
 * Kaynak: https://github.com/Egezenn/kk-gtfs (üçüncü taraf depo).
 * Kullanım:  npm run gtfs
 * Çıktı:     src/data/gtfs/*.json
 *
 * - stops-all.json: Kocaeli genelindeki TÜM GTFS durakları (8.683 durak)
 * - routes.json: Kirazpınar bölgesine hizmet veren hatlar
 * - routes-all.json: Kocaeli genelindeki TÜM GTFS hatları (200 vb. bölge dışı hatlar dahil)
 * - patterns.json & shapes.json: Kocaeli genelindeki TÜM hatların her iki yön için
 *   doğrulanmış GTFS durak dizileri ve shapes.txt geometrileri (bölge filtresiyle elenmez!)
 */
import fs from 'node:fs';
import path from 'node:path';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import AdmZip from 'adm-zip';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const RAW = path.join(ROOT, 'data', 'raw');
const ZIP = path.join(RAW, 'kocaeli.zip');
const OUT = path.join(ROOT, 'src', 'data', 'gtfs');
const SRC_URL = 'https://github.com/Egezenn/kk-gtfs/raw/main/data/kocaeli.zip';
const region = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'config', 'region.json'), 'utf8'));

fs.mkdirSync(RAW, { recursive: true });
fs.mkdirSync(OUT, { recursive: true });

if (!fs.existsSync(ZIP) || process.argv.includes('--refresh')) {
  console.log('GTFS indiriliyor:', SRC_URL);
  const res = await fetch(SRC_URL);
  if (!res.ok) throw new Error('GTFS indirilemedi: HTTP ' + res.status);
  fs.writeFileSync(ZIP, Buffer.from(await res.arrayBuffer()));
}

const zip = new AdmZip(ZIP);
const entry = (name) => zip.getEntries().find((e) => e.entryName.endsWith(name));

function parseCsvLine(line) {
  const out = []; let cur = ''; let q = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (q) { if (c === '"') { if (line[i + 1] === '"') { cur += '"'; i++; } else q = false; } else cur += c; }
    else if (c === '"') q = true; else if (c === ',') { out.push(cur); cur = ''; } else cur += c;
  }
  out.push(cur);
  return out;
}
function readSmall(name) {
  const text = entry(name).getData().toString('utf8').replace(/^\uFEFF/, '');
  const lines = text.split(/\r?\n/).filter(Boolean);
  const head = parseCsvLine(lines[0]);
  return lines.slice(1).map((l) => { const v = parseCsvLine(l); return Object.fromEntries(head.map((h, i) => [h, v[i]])); });
}
async function streamRows(name, onRow) {
  const tmp = path.join(RAW, name);
  if (!fs.existsSync(tmp)) zip.extractEntryTo(entry(name), RAW, false, true);
  const rl = readline.createInterface({ input: fs.createReadStream(tmp, 'utf8'), crlfDelay: Infinity });
  let head = null;
  for await (const raw of rl) {
    const line = raw.replace(/^\uFEFF/, '');
    if (!line) continue;
    const v = line.split(',');
    if (!head) { head = v; continue; }
    onRow(v, head);
  }
}

const inKirazpinarBbox = (lat, lng) => {
  const b = region.bbox;
  return lat >= b.south && lat <= b.north && lng >= b.west && lng <= b.east;
};

// --- agency / routes / calendar ---
const agencies = readSmall('agency.txt').map((a) => ({ id: a.agency_id, name: a.agency_name }));
const routesAll = new Map();
for (const r of readSmall('routes.txt')) {
  if (!routesAll.has(r.route_id)) routesAll.set(r.route_id, {
    id: r.route_id, agencyId: r.agency_id, shortName: r.route_short_name, longName: r.route_long_name, color: r.route_color,
  });
}
const calendar = readSmall('calendar.txt');

// --- stops (Kocaeli geneli) ---
const stopsAll = new Map();
for (const s of readSmall('stops.txt')) {
  const lat = +s.stop_lat, lng = +s.stop_lon;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) continue;
  stopsAll.set(s.stop_id, { id: s.stop_id, name: s.stop_name, lat: +lat.toFixed(6), lng: +lng.toFixed(6) });
}
const kirazpinarCoreStopIds = new Set([...stopsAll.values()].filter((s) => inKirazpinarBbox(s.lat, s.lng)).map((s) => s.id));
const regionStopIds = new Set(kirazpinarCoreStopIds);
for (const id of region.extraStopIds) if (stopsAll.has(id)) regionStopIds.add(id);

// --- trips ---
const tripInfo = new Map();
for (const t of readSmall('trips.txt')) tripInfo.set(t.trip_id, { routeId: t.route_id, dir: t.direction_id, shapeId: t.shape_id, headsign: t.trip_headsign });

// --- stop_times: TÜM Kocaeli hatlarının durak-hat ilişkileri ve yön desenleri ---
const tripStops = new Map();
await streamRows('stop_times.txt', (v, h) => {
  const ti = h.indexOf('trip_id'), si = h.indexOf('stop_id'), qi = h.indexOf('stop_sequence');
  let arr = tripStops.get(v[ti]);
  if (!arr) { arr = []; tripStops.set(v[ti], arr); }
  arr.push([+v[qi], v[si]]);
});

const allStopRoutes = new Map();
const kirazpinarCoreRouteIds = new Set();
const regionRouteIds = new Set();
const patterns = new Map(); // TÜM Kocaeli hatları: routeId|dir -> variants

for (const [tripId, arr] of tripStops) {
  const info = tripInfo.get(tripId);
  if (!info) continue;
  let touchesRegion = false;
  let touchesCore = false;
  for (const [, s] of arr) {
    let set = allStopRoutes.get(s);
    if (!set) { set = new Set(); allStopRoutes.set(s, set); }
    set.add(info.routeId);
    if (regionStopIds.has(s)) touchesRegion = true;
    if (kirazpinarCoreStopIds.has(s)) touchesCore = true;
  }
  if (touchesCore) kirazpinarCoreRouteIds.add(info.routeId);
  if (touchesRegion) regionRouteIds.add(info.routeId);

  arr.sort((a, b) => a[0] - b[0]);
  const key = `${info.routeId}|${info.dir}`;
  const sig = arr.map(([, s]) => s).join('>');
  const p = patterns.get(key) ?? { variants: new Map() };
  const v = p.variants.get(sig) ?? { shapeId: info.shapeId, headsign: info.headsign, stops: arr.map(([, s]) => s), count: 0 };
  v.count++;
  p.variants.set(sig, v);
  patterns.set(key, p);
}
tripStops.clear();

// --- shapes: TÜM Kocaeli hatlarının yön geometrileri ---
const neededShapes = new Set();
const routePatterns = {};
for (const [key, p] of patterns) {
  const best = [...p.variants.values()].sort((a, b) => b.count - a.count)[0];
  const [routeId, dir] = key.split('|');
  routePatterns[routeId] ??= {};
  routePatterns[routeId][dir] = { shapeId: best.shapeId, headsign: best.headsign, stopIds: best.stops };
  if (best.shapeId) neededShapes.add(best.shapeId);
}

const shapePts = new Map();
await streamRows('shapes.txt', (v, h) => {
  const id = v[h.indexOf('shape_id')];
  if (!neededShapes.has(id)) return;
  if (!shapePts.has(id)) shapePts.set(id, []);
  shapePts.get(id).push([+v[h.indexOf('shape_pt_sequence')], +(+v[h.indexOf('shape_pt_lat')]).toFixed(5), +(+v[h.indexOf('shape_pt_lon')]).toFixed(5)]);
});

function simplify(pts, eps = 0.00005) {
  if (pts.length < 3) return pts;
  const d = (p, a, b) => {
    const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
    const dx = x2 - x1, dy = y2 - y1; const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) { const dd = d(pts[i], pts[0], pts.at(-1)); if (dd > max) { max = dd; idx = i; } }
  if (max <= eps) return [pts[0], pts.at(-1)];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}
const shapes = {};
for (const [id, arr] of shapePts) shapes[id] = simplify(arr.sort((a, b) => a[0] - b[0]).map(([, la, lo]) => [la, lo]));

// --- çıktılar ---
const stopsOut = [...regionStopIds].filter((id) => stopsAll.has(id)).map((id) => ({
  ...stopsAll.get(id),
  inRegion: true,
  routeIds: [...(allStopRoutes.get(id) ?? [])].sort(),
}));

const routeShort = (rid) => routesAll.get(rid)?.shortName ?? rid;
const stopsAllCompact = [...stopsAll.values()].map((s) => {
  const rids = [...(allStopRoutes.get(s.id) ?? [])];
  const codes = [...new Set(rids.map(routeShort))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }));
  return [s.id, s.name, s.lat, s.lng, regionStopIds.has(s.id) ? 1 : 0, codes];
});

const routesOut = [...regionRouteIds].filter((id) => routesAll.has(id)).map((id) => ({
  ...routesAll.get(id),
  servesKirazpinar: kirazpinarCoreRouteIds.has(id),
})).sort((a, b) => a.shortName.localeCompare(b.shortName, 'tr', { numeric: true }));

const routesAllOut = [...routesAll.values()].map((r) => ({
  ...r,
  servesKirazpinar: kirazpinarCoreRouteIds.has(r.id),
})).sort((a, b) => a.shortName.localeCompare(b.shortName, 'tr', { numeric: true }));

const routeIndex = Object.fromEntries([...routesAll.values()].map((r) => [r.id, [r.agencyId, r.shortName]]));

const meta = {
  source: SRC_URL,
  sourceNote: 'Üçüncü taraf GitHub deposu (Egezenn/kk-gtfs). Resmî yayın değildir; lisans/yeniden kullanım koşulları doğrulanmalıdır.',
  zipModified: fs.statSync(ZIP).mtime.toISOString(),
  feedFileDate: entry('routes.txt').header.time.toISOString(),
  calendar: calendar.map((c) => ({ serviceId: c.service_id, start: c.start_date, end: c.end_date })),
  generatedAt: new Date().toISOString(),
  region,
  counts: {
    allStops: stopsAllCompact.length,
    allRoutes: routesAllOut.length,
    regionStops: regionStopIds.size,
    kirazpinarCoreStops: kirazpinarCoreStopIds.size,
    routes: routesOut.length,
    kirazpinarRoutes: kirazpinarCoreRouteIds.size,
    patterns: Object.keys(routePatterns).length,
    shapes: Object.keys(shapes).length,
  },
};

const w = (n, d) => fs.writeFileSync(path.join(OUT, n), JSON.stringify(d));
w('agencies.json', agencies);
w('routes.json', routesOut);
w('routes-all.json', routesAllOut);
w('route-index.json', routeIndex);
w('stops.json', stopsOut);
w('stops-all.json', stopsAllCompact);
w('patterns.json', routePatterns);
w('shapes.json', shapes);
w('meta.json', meta);
console.log('Tamamlandı:', meta.counts);
for (const f of ['stop_times.txt', 'shapes.txt']) fs.rmSync(path.join(RAW, f), { force: true });
