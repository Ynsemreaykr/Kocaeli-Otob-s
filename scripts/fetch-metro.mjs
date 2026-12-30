/**
 * Gebze OSB – Darıca Sahil Metro Hattı (M1, yapım aşamasında) veri üretici.
 * - Proje bilgileri ve istasyon sırası: Resmî AYGM PDF
 *   (https://aygm.uab.gov.tr/media/aygm/5aedsbvr/kocaeli-gebze-sahil-darica-osb-metrosu.pdf)
 * - Güzergâh tünel geometrisi ve istasyon koordinatları: OpenStreetMap (ODbL)
 *   relation 19675921 / ana yolcu tüneli way 901614218
 * - Mevcut yakın otobüs durakları: Yerel GTFS (src/data/gtfs/stops-all.json)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'src', 'data', 'metro.json');
const stopsAll = JSON.parse(fs.readFileSync(path.join(ROOT, 'src', 'data', 'gtfs', 'stops-all.json'), 'utf8'));

// Resmî AYGM PDF sıralaması (kuzeyden güneye) ↔ OSM node ID eşleşmesi
const OFFICIAL_STATIONS = [
  { id: 'osb', osmId: 11591633651, name: 'OSB', altName: 'Organize Sanayi Bölgesi', transfers: [] },
  { id: 'mutlukent', osmId: 11591633650, name: 'Mutlukent', altName: 'Yenikent', transfers: [] },
  {
    id: 'adliye',
    osmId: 11591633649,
    name: 'Adliye',
    altName: null,
    transfers: [{ name: 'Sabiha Gökçen Hattı Entegrasyonu (planlanan)', kind: 'metro' }],
  },
  { id: 'akse-sapagi', osmId: 11591633648, name: 'Akse Sapağı', altName: null, transfers: [] },
  { id: 'gebze-stadyum', osmId: 11591633647, name: 'Gebze Stadyum', altName: 'Stadyum', transfers: [] },
  { id: 'gebze-kent-meydani', osmId: 11591633646, name: 'Gebze Kent Meydanı', altName: null, transfers: [] },
  { id: 'fatih-devlet-hastanesi', osmId: 11591633645, name: 'Fatih Devlet Hastanesi', altName: null, transfers: [] },
  {
    id: 'tcdd-gar',
    osmId: 11591633644,
    name: 'TCDD Gar',
    altName: 'Gebze Gar',
    marmarayTransfer: true,
    transfers: [{ name: 'Marmaray (Gebze İstasyonu — planlanan entegrasyon)', kind: 'marmaray' }],
  },
  { id: 'farabi-devlet-hastanesi', osmId: 11591633643, name: 'Farabi Devlet Hastanesi Meydanı', altName: 'Farabi Devlet Hastanesi', transfers: [] },
  { id: 'darica-cumhuriyet-meydani', osmId: 11591633642, name: 'Darıca Cumhuriyet Meydanı', altName: null, transfers: [] },
  { id: 'darica-sahil', osmId: 11591633641, name: 'Darıca Sahil', altName: null, transfers: [] },
];

const Q = `
[out:json][timeout:40];
(
  way(901614218);
  node(id:${OFFICIAL_STATIONS.map((s) => s.osmId).join(',')});
);
out body;
>;
out skel qt;
`;

const res = await fetch('https://overpass-api.de/api/interpreter', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded', 'User-Agent': 'KirazpinarUlasim/0.3' },
  body: 'data=' + encodeURIComponent(Q),
  signal: AbortSignal.timeout(40000),
});
if (!res.ok) throw new Error('Overpass HTTP ' + res.status);
const data = await res.json();

const nodes = new Map(data.elements.filter((e) => e.type === 'node').map((n) => [n.id, n]));
const tunnelWay = data.elements.find((e) => e.type === 'way' && e.id === 901614218);
if (!tunnelWay) throw new Error('Ana tünel way 901614218 bulunamadı');

const linePoints = tunnelWay.nodes
  .map((nid) => nodes.get(nid))
  .filter(Boolean)
  .map((n) => [+n.lat.toFixed(5), +n.lon.toFixed(5)]);

function distM(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

const stations = OFFICIAL_STATIONS.map((st, idx) => {
  const n = nodes.get(st.osmId);
  if (!n) throw new Error('Eksik istasyon node: ' + st.osmId);
  const lat = +n.lat.toFixed(6);
  const lng = +n.lon.toFixed(6);

  // Mevcut GTFS durakları içinden en yakın 4 otobüs durağı (450 m içinde)
  const nearbyBusStops = stopsAll
    .map((s) => ({ id: s[0], name: s[1], lat: s[2], lng: s[3], routeCodes: s[5], distanceMeters: distM(lat, lng, s[2], s[3]) }))
    .filter((s) => s.distanceMeters <= 450)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 4)
    .map(({ id, name, distanceMeters, routeCodes }) => ({ id, name, distanceMeters, routeCodes: routeCodes.slice(0, 8) }));

  return {
    id: st.id,
    order: idx + 1,
    name: st.name,
    altName: st.altName,
    lat,
    lng,
    marmarayTransfer: Boolean(st.marmarayTransfer),
    transfers: st.transfers,
    nearbyBusStops,
  };
});

const out = {
  id: 'gebze-darica-m1',
  name: 'Gebze OSB – Darıca Sahil Metro Hattı',
  shortName: 'Gebze–Darıca Metrosu',
  status: 'under_construction',
  statusLabel: 'Yapım aşamasında',
  lengthKm: 15.4,
  stationCount: 11,
  designSpeedKmh: 80,
  dailyCapacity: 330000,
  color: '#BE185D',
  geometryStatus: 'verified_osm_construction',
  geometryNote: 'Güzergâh geometrisi OpenStreetMap (ODbL) yapım aşamasındaki M1 metro tünel kaydına (way 901614218) ve AYGM resmî proje belgesine dayanmaktadır.',
  sources: [
    'https://aygm.uab.gov.tr/media/aygm/5aedsbvr/kocaeli-gebze-sahil-darica-osb-metrosu.pdf',
    'OpenStreetMap (ODbL) — relation 19675921 / way 901614218',
  ],
  fetchedAt: new Date().toISOString(),
  lines: [linePoints],
  stations,
};

fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Kaydedildi: ${stations.length} istasyon, ${linePoints.length} tünel noktası.`);
for (const s of stations) {
  console.log(`  ${s.order}. ${s.name}${s.altName ? ` (${s.altName})` : ''} [${s.lat}, ${s.lng}] -> ${s.nearbyBusStops.length} yakın otobüs durağı${s.marmarayTransfer ? ' [MARMARAY AKTARMA]' : ''}`);
}
