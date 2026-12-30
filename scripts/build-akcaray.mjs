/**
 * İzmit Akçaray Tramvay Ağı (T1, T2, T3) veri üretici.
 * - GTFS `routes-all.json`, `patterns.json`, `shapes.json`, `stops-all.json` verilerini kullanır.
 * - Ortak kullanılan istasyonları (gidiş/dönüş peronları + T1/T2/T3 ortak durakları) tekilleştirir.
 * - Ortak kullanılan ray segmentlerini tekilleştirir (T3 ana omurgası + T2 Şehir Hastanesi ayrım kolu;
 *   tekrarlı ray çizimi yapılmaz).
 * - Çıktı: src/data/akcaray.json (genel RailNetwork şemasına uygun).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const GTFS = path.join(ROOT, 'src', 'data', 'gtfs');
const OUT = path.join(ROOT, 'src', 'data', 'akcaray.json');

const routesAll = JSON.parse(fs.readFileSync(path.join(GTFS, 'routes-all.json'), 'utf8'));
const patterns = JSON.parse(fs.readFileSync(path.join(GTFS, 'patterns.json'), 'utf8'));
const shapes = JSON.parse(fs.readFileSync(path.join(GTFS, 'shapes.json'), 'utf8'));
const stopsAll = JSON.parse(fs.readFileSync(path.join(GTFS, 'stops-all.json'), 'utf8'));
const stopById = new Map(stopsAll.map((s) => [s[0], { id: s[0], name: s[1], lat: s[2], lng: s[3], routeCodes: s[5] }]));

const TRAM_LINES = [
  { code: 'T1', routeId: '42001', name: 'Otogar – Kuruçeşme' },
  { code: 'T2', routeId: '42003', name: 'Şehir Hastanesi – Kuruçeşme' },
  { code: 'T3', routeId: '42004', name: 'Kartepe – Kocaeli Stadyumu – Otogar – Kuruçeşme' },
];

function distM(lat1, lng1, lat2, lng2) {
  const R = 6371000, rad = Math.PI / 180;
  const h = Math.sin(((lat2 - lat1) * rad) / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return Math.round(2 * R * Math.asin(Math.sqrt(h)));
}

function titleCaseTr(str) {
  return str
    .replace(/\bTRNV\.?\b/gi, '')
    .replace(/HASTANESI/g, 'HASTANESİ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(' ')
    .map((w) => (w ? w[0].toLocaleUpperCase('tr-TR') + w.slice(1).toLocaleLowerCase('tr-TR') : ''))
    .join(' ');
}

function normalizeStationKey(name) {
  return name
    .toLocaleLowerCase('tr-TR')
    .replace(/\b(tramvay|durağı|duragi|istasyonu|istasyon|1|2)\b/g, '')
    .replace(/[^a-zçğıöşü0-9]+/g, ' ')
    .trim();
}

// 1) İstasyonları topla ve karşılıklı peron + ortak hat duraklarını tekilleştir
const tramStopIds = new Set();
const merged = []; // { key, name, latSum, lngSum, count, lines: Set, stopIds: Set }

for (const line of TRAM_LINES) {
  const p = patterns[line.routeId];
  if (!p) throw new Error('GTFS pattern eksik: ' + line.code);
  for (const dir of Object.values(p)) {
    for (const sid of dir.stopIds) {
      tramStopIds.add(sid);
      const st = stopById.get(sid);
      if (!st) continue;
      const key = normalizeStationKey(st.name);
      // Aynı normalize ad veya 130 m içindeki aynı istasyon peronunu birleştir
      let found = merged.find((m) => m.key === key && distM(m.latSum / m.count, m.lngSum / m.count, st.lat, st.lng) < 300);
      if (!found) {
        found = merged.find((m) => distM(m.latSum / m.count, m.lngSum / m.count, st.lat, st.lng) < 110);
      }
      if (!found) {
        found = { key, name: titleCaseTr(st.name), latSum: st.lat, lngSum: st.lng, count: 1, lines: new Set([line.code]), stopIds: new Set([sid]) };
        merged.push(found);
      } else {
        found.latSum += st.lat;
        found.lngSum += st.lng;
        found.count++;
        found.lines.add(line.code);
        found.stopIds.add(sid);
      }
    }
  }
}

// 2) Her istasyon için yakındaki otobüs durakları (tramvay peronları hariç) ve aktarmalar
const stations = merged
  .map((m, idx) => {
    const lat = +(m.latSum / m.count).toFixed(6);
    const lng = +(m.lngSum / m.count).toFixed(6);
    const lines = [...m.lines].sort();

    const nearbyBusStops = stopsAll
      .filter((s) => !tramStopIds.has(s[0]) && !s[5].every((c) => /^T[123]$/.test(c)))
      .map((s) => ({
        id: s[0],
        name: s[1],
        distanceMeters: distM(lat, lng, s[2], s[3]),
        routeCodes: s[5].filter((c) => !/^T[123]$/.test(c)).slice(0, 8),
      }))
      .filter((s) => s.distanceMeters <= 400 && s.routeCodes.length > 0)
      .sort((a, b) => a.distanceMeters - b.distanceMeters)
      .slice(0, 4);

    const transfers = [];
    const low = m.name.toLocaleLowerCase('tr-TR');
    if (low.includes('gar')) {
      transfers.push({ name: 'TCDD İzmit Tren Garı (YHT & Bölgesel Trenler)', kind: 'train' });
    }
    if (low.includes('otogar')) {
      transfers.push({ name: 'İzmit Şehirlerarası Otobüs Terminali', kind: 'bus_terminal' });
    }
    if (lines.includes('T1') && lines.includes('T2') && lines.includes('T3') && low.includes('mehmet')) {
      transfers.push({ name: 'T1 / T2 / T3 Hat Ayrım ve Aktarma İstasyonu', kind: 'tram' });
    }

    return {
      id: `akcaray-${idx + 1}`,
      name: m.name,
      lat,
      lng,
      lines,
      transfers,
      nearbyBusStops,
      transferHub: transfers.length > 0,
    };
  })
  .sort((a, b) => a.lng - b.lng);

// 3) Ortak ray tekilleştirme:
// T3 (Kartepe - Stadyum - Otogar - Kuruçeşme) ana omurgası T1'in tamamını kapsar.
// T2 (Şehir Hastanesi - Kuruçeşme) için yalnızca T3 omurgasına >= 45m uzak olan Şehir Hastanesi ayrım kolunu çıkar.
const t3ShapeId = patterns['42004']['0'].shapeId;
const t2ShapeId = patterns['42003']['0'].shapeId;
const t3Pts = shapes[t3ShapeId];
const t2Pts = shapes[t2ShapeId];
if (!t3Pts?.length || !t2Pts?.length) throw new Error('T2/T3 GTFS shape eksik');

function minDistToLine(pt, linePts) {
  let min = Infinity;
  for (let i = 0; i < linePts.length; i++) {
    const d = distM(pt[0], pt[1], linePts[i][0], linePts[i][1]);
    if (d < min) min = d;
  }
  return min;
}

// T2 üzerinde T3'ten ayrılan gerçek Şehir Hastanesi kolunu al (ortak rayda 80m altı paralel şerit sapmalarını atla)
const t2BranchSegments = [];
let cur = [];
for (let i = 0; i < t2Pts.length; i++) {
  const away = minDistToLine(t2Pts[i], t3Pts) > 80;
  if (away) {
    if (cur.length === 0 && i > 0) cur.push(t2Pts[i - 1]);
    cur.push(t2Pts[i]);
  } else if (cur.length > 0) {
    cur.push(t2Pts[i]);
    if (cur.length >= 6) t2BranchSegments.push(cur);
    cur = [];
  }
}
if (cur.length >= 6) t2BranchSegments.push(cur);

const segments = [t3Pts, ...t2BranchSegments];

const out = {
  id: 'izmit-akcaray',
  city: 'Kocaeli',
  name: 'İzmit Akçaray Tramvay Ağı',
  shortName: 'Akçaray',
  mode: 'tram',
  modeLabel: 'Tramvay',
  status: 'operational',
  statusLabel: 'İşletmede',
  color: '#EA580C',
  dashed: false,
  liveSupported: false,
  liveNote: 'KentKart API testinde T1, T2 ve T3 tramvay hatları için canlı araç konumu/varış verisi dönmediğinden yalnızca statik güzergâh ve istasyon bilgileri gösterilir.',
  linesMeta: TRAM_LINES.map((l) => ({
    code: l.code,
    name: l.name,
    routeId: l.routeId,
    stationCount: patterns[l.routeId]?.['0']?.stopIds?.length ?? undefined,
  })),
  segments,
  stations,
  sources: [
    'https://www.kocaeli.bel.tr/hatlar/T1/',
    'https://www.kocaeli.bel.tr/hatlar/T2/',
    'https://www.kocaeli.bel.tr/hatlar/T3/',
    'Kocaeli GTFS (42001 T1, 42003 T2, 42004 T3 — shapes.txt & stops.txt)',
  ],
  generatedAt: new Date().toISOString(),
};

fs.writeFileSync(OUT, JSON.stringify(out));
console.log(`Kaydedildi: ${stations.length} tekilleştirilmiş istasyon, ${segments.length} tekilleştirilmiş ray segmenti (${segments.map((s) => s.length).join(' + ')} nokta).`);
console.log('İstasyonlar:', stations.map((s) => `${s.name} [${s.lines.join(',')}]`).join(' | '));
