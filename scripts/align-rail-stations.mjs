/**
 * Marmaray, Gebze–Darıca Metrosu ve Akçaray istasyonlarının görsel koordinatlarını
 * (`displayCoordinates`) ilgili raylı sistem güzergâh çizgisindeki en yakın noktaya
 * (nearestPointOnLine geometrik projeksiyonu) hizalar.
 *
 * Kurallar:
 * - Gerçek `lat` / `lng` koordinatları ASLA değiştirilmez (yol tarifi bunları kullanır).
 * - İstasyon sırası korunur.
 * - Büyük sapmalarda (> MAX_SNAP_METERS = 150m) otomatik hizalama yapılmaz, raporlanır.
 * - Sonuçlar doğrudan statik JSON dosyalarına (marmaray.json, metro.json, akcaray.json)
 *   önbelleklenir; harita güncellemelerinde yeniden hesaplama yapılmaz.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DATA = path.join(ROOT, 'src', 'data');
const MAX_SNAP_METERS = 150;

function haversineM(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const rad = Math.PI / 180;
  const h =
    Math.sin(((lat2 - lat1) * rad) / 2) ** 2 +
    Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(((lng2 - lng1) * rad) / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/**
 * Bir [lat, lng] noktasının, segment dizisi ([lat, lng][][]) üzerindeki en yakın
 * geometrik projeksiyon noktasını (Turf nearestPointOnLine eşdeğeri) döndürür.
 * Yerel equirectangular (cos(lat)) projeksiyonla metre hassasiyetinde hesaplar.
 */
function nearestPointOnLines(lat, lng, segments) {
  const cosLat = Math.cos((lat * Math.PI) / 180);
  const toXY = (la, lo) => [lo * cosLat, la];
  const [px, py] = toXY(lat, lng);

  let bestLat = lat;
  let bestLng = lng;
  let bestDist = Infinity;

  for (const seg of segments) {
    for (let i = 0; i < seg.length - 1; i++) {
      const [aLat, aLng] = seg[i];
      const [bLat, bLng] = seg[i + 1];
      const [ax, ay] = toXY(aLat, aLng);
      const [bx, by] = toXY(bLat, bLng);
      const dx = bx - ax;
      const dy = by - ay;
      const lenSq = dx * dx + dy * dy;
      const t = lenSq > 0 ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / lenSq)) : 0;
      const projLat = aLat + t * (bLat - aLat);
      const projLng = aLng + t * (bLng - aLng);
      const d = haversineM(lat, lng, projLat, projLng);
      if (d < bestDist) {
        bestDist = d;
        bestLat = projLat;
        bestLng = projLng;
      }
    }
  }

  return {
    lat: +bestLat.toFixed(6),
    lng: +bestLng.toFixed(6),
    distanceMeters: Math.round(bestDist * 10) / 10,
  };
}

function alignFile(fileName, segmentsKey) {
  const filePath = path.join(DATA, fileName);
  const json = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const segments = json[segmentsKey];
  if (!Array.isArray(segments) || !segments.length) throw new Error(`${fileName}: ${segmentsKey} boş`);

  let snapped = 0;
  let skipped = 0;
  let maxSnap = 0;
  const warnings = [];

  json.stations = json.stations.map((st) => {
    const proj = nearestPointOnLines(st.lat, st.lng, segments);
    if (proj.distanceMeters > MAX_SNAP_METERS) {
      skipped++;
      warnings.push(`${st.name} (${proj.distanceMeters} m > ${MAX_SNAP_METERS} m — otomatik hizalama atlandı)`);
      return {
        ...st,
        displayCoordinates: { lat: st.lat, lng: st.lng },
        snapOffsetMeters: proj.distanceMeters,
        snapSkipped: true,
      };
    }
    snapped++;
    if (proj.distanceMeters > maxSnap) maxSnap = proj.distanceMeters;
    const { snapSkipped: _ignored, ...rest } = st;
    return {
      ...rest,
      displayCoordinates: { lat: proj.lat, lng: proj.lng },
      snapOffsetMeters: proj.distanceMeters,
    };
  });

  fs.writeFileSync(filePath, JSON.stringify(json));
  console.log(`[${fileName}] toplam=${json.stations.length} | hizalanan=${snapped} | atlanan=${skipped} | maxSapma=${maxSnap} m`);
  if (warnings.length) console.log('  UYARILAR:', warnings.join(' ; '));
}

alignFile('marmaray.json', 'lines');
alignFile('metro.json', 'lines');
alignFile('akcaray.json', 'segments');
