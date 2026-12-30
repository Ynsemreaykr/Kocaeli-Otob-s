/**
 * OpenStreetMap (ODbL) Overpass API'den gerçek Marmaray (Gebze - Halkalı)
 * demiryolu güzergâh geometrisini ve istasyon koordinatlarını indirir.
 * Çıktı: src/data/marmaray.json
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'data', 'marmaray.json');

const ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.kumi.systems/api/interpreter',
];

// Marmaray (Gebze-Halkalı) route=train relation'ı
const QUERY = `
[out:json][timeout:45];
(
  relation["type"="route"]["route"="train"]["name"~"Marmaray",i](40.75,28.70,41.08,29.55);
);
out body;
>;
out skel qt;
`;

async function queryOverpass() {
  for (const ep of ENDPOINTS) {
    try {
      console.log('Overpass sorgulanıyor:', ep);
      const res = await fetch(ep, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'KirazpinarUlasim/0.3' },
        body: 'data=' + encodeURIComponent(QUERY),
        signal: AbortSignal.timeout(45000),
      });
      if (!res.ok) { console.warn(ep, 'HTTP', res.status); continue; }
      return await res.json();
    } catch (e) {
      console.warn(ep, 'ERR', e.message);
    }
  }
  throw new Error('Overpass API erişilemedi');
}

const data = await queryOverpass();
const nodes = new Map();
const ways = new Map();
const relations = [];

for (const el of data.elements || []) {
  if (el.type === 'node') nodes.set(el.id, el);
  else if (el.type === 'way') ways.set(el.id, el);
  else if (el.type === 'relation') relations.push(el);
}

console.log('Relations:', relations.map((r) => `${r.id}: ${r.tags?.name} (${r.members?.length} members)`));

// En kapsamlı (Gebze - Halkalı) relation'ı seç
const mainRel = relations
  .filter((r) => /gebze|halkal/i.test(r.tags?.name || '') || (r.members?.length || 0) > 60)
  .sort((a, b) => (b.members?.length || 0) - (a.members?.length || 0))[0] || relations[0];

if (!mainRel) throw new Error('Marmaray relation bulunamadı');
console.log('Seçilen relation:', mainRel.id, mainRel.tags?.name);

// 1) İstasyonları çıkar (stop / platform / station üyelerinden)
const stationIds = new Set();
const wayIds = [];
for (const m of mainRel.members || []) {
  if (m.type === 'node' && /stop|station/i.test(m.role || '')) stationIds.add(m.ref);
  else if (m.type === 'way' && (!m.role || m.role === '' || m.role === 'forward' || m.role === 'backward')) wayIds.push(m.ref);
}

// İstasyon isimleri için node etiketlerini ayrıca al (out skel qt etiketleri siliyor, bu yüzden ikinci küçük sorgu)
const stopQuery = `
[out:json][timeout:30];
(
  node(id:${[...stationIds].join(',')});
  node["railway"="station"]["network"~"Marmaray",i](40.75,28.70,41.08,29.55);
  node["railway"="station"]["operator"~"TCDD|Marmaray",i](40.76,28.72,41.06,29.50);
);
out body;
`;
let stopData = { elements: [] };
for (const ep of ENDPOINTS) {
  try {
    const r = await fetch(ep, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'KirazpinarUlasim/0.3' },
      body: 'data=' + encodeURIComponent(stopQuery),
      signal: AbortSignal.timeout(30000),
    });
    if (r.ok) { stopData = await r.json(); break; }
  } catch {}
}

// Aynı istasyon adına sahip durak noktalarını tekilleştir (ortalama koordinat)
const byName = new Map();
for (const el of stopData.elements || []) {
  const name = el.tags?.name;
  if (!name) continue;
  // Sadece relation'daki stop node'ları veya Marmaray istasyonları
  const inRel = stationIds.has(el.id);
  const isMarmaray = /marmaray/i.test(el.tags?.network || '') || /marmaray/i.test(el.tags?.name || '');
  if (!inRel && !isMarmaray) continue;
  const clean = name.replace(/\s*\(Marmaray\)\s*/gi, '').replace(/\s+Marmaray\s*$/i, '').trim();
  const prev = byName.get(clean);
  if (!prev) byName.set(clean, { id: String(el.id), name: clean, lat: el.lat, lng: el.lon, count: 1 });
  else {
    prev.lat = (prev.lat * prev.count + el.lat) / (prev.count + 1);
    prev.lng = (prev.lng * prev.count + el.lon) / (prev.count + 1);
    prev.count++;
  }
}

const stations = [...byName.values()]
  .map((s) => ({ id: s.id, name: s.name, lat: +s.lat.toFixed(6), lng: +s.lng.toFixed(6) }))
  .sort((a, b) => a.lng - b.lng);

// 2) Gerçek demiryolu way geometrilerini uç uca bağla
function simplify(pts, eps = 0.00005) {
  if (pts.length < 3) return pts;
  const d = (p, a, b) => {
    const [x, y] = p, [x1, y1] = a, [x2, y2] = b;
    const dx = x2 - x1, dy = y2 - y1;
    const L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / L)) : 0;
    return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy));
  };
  let max = 0, idx = 0;
  for (let i = 1; i < pts.length - 1; i++) {
    const dd = d(pts[i], pts[0], pts.at(-1));
    if (dd > max) { max = dd; idx = i; }
  }
  if (max <= eps) return [pts[0], pts.at(-1)];
  return [...simplify(pts.slice(0, idx + 1), eps).slice(0, -1), ...simplify(pts.slice(idx), eps)];
}

const segments = [];
for (const wid of wayIds) {
  const w = ways.get(wid);
  if (!w?.nodes?.length) continue;
  const pts = w.nodes.map((nid) => nodes.get(nid)).filter(Boolean).map((n) => [+n.lat.toFixed(5), +n.lon.toFixed(5)]);
  if (pts.length < 2) continue;
  const prev = segments.at(-1);
  if (prev) {
    const prevEnd = prev.at(-1);
    const prevStart = prev[0];
    const start = pts[0];
    const end = pts.at(-1);
    const eq = (a, b) => a[0] === b[0] && a[1] === b[1];
    if (eq(prevEnd, start)) { prev.push(...pts.slice(1)); continue; }
    if (eq(prevEnd, end)) { prev.push(...pts.slice(0, -1).reverse()); continue; }
    if (eq(prevStart, end)) { prev.unshift(...pts.slice(0, -1)); continue; }
    if (eq(prevStart, start)) { prev.unshift(...pts.slice(1).reverse()); continue; }
  }
  segments.push(pts);
}

const lines = segments.map((s) => simplify(s, 0.00005)).filter((s) => s.length >= 2);
const totalPts = lines.reduce((a, b) => a + b.length, 0);

const out = {
  name: 'Marmaray',
  lineName: mainRel.tags?.name || 'Marmaray (Gebze – Halkalı)',
  color: '#7C3AED',
  source: 'OpenStreetMap (ODbL)',
  osmRelationId: mainRel.id,
  fetchedAt: new Date().toISOString(),
  stations,
  lines,
};

fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Kaydedildi: ${stations.length} istasyon, ${lines.length} kesintisiz ray segmenti, ${totalPts} koordinat noktası.`);
console.log('Doğu sonu istasyonlar:', stations.slice(-8).map((s) => s.name).join(' → '));
