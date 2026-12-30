/**
 * OpenFreeMap Liberty temel stilinden coğrafi bölgeden bağımsız, OpenMapTiles yol sınıflarını
 * esas alan sade ve yüksek okunabilirlikli ulaşım haritası stili üretir.
 * Çıktı: public/maps/transit-style.json
 *
 * Kurallar:
 * - Zemin: Düz #F8F9FA (arazi gölgelendirmesi / yükselti dokusu yok).
 * - Sağlayıcının doğal yol detayları ve minzoom eşikleri korunur (ara sokaklar yapay olarak gizlenmez).
 * - Yol hiyerarşisi renk ve çizgi kalınlığıyla oluşturulur:
 *   - Otoyollar (`motorway`): kalın turuncu (#F59E0B / kenarlık #C2410C)
 *   - Ana arterler (`trunk`, `primary`): belirgin sarı (#FDE047 / kenarlık #CA8A04)
 *   - Bağlantı yolları (`secondary`, `tertiary`): beyaz dolgu (#FFFFFF) / belirgin gri kenarlık (#9AA6B2)
 *   - Ara sokaklar (`minor`, `service`): beyaz dolgu (#FFFFFF) / görünür açık gri kenarlık (#BAC4CE)
 *   - Yaya yolları (`path`, `pedestrian`, `track`): ince açık gri (#B8C2CC)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'public', 'maps', 'transit-style.json');

const res = await fetch('https://tiles.openfreemap.org/styles/liberty', {
  headers: { 'User-Agent': 'KirazpinarUlasim/0.7' },
  signal: AbortSignal.timeout(25000),
});
if (!res.ok) throw new Error('OpenFreeMap Liberty alınamadı: HTTP ' + res.status);
const style = await res.json();

style.name = 'Kirazpınar Ulaşım — Sade Yol Haritası';

const isCasing = (id) => /casing/i.test(id);
const isBridge = (id) => /bridge/i.test(id);
const isTunnel = (id) => /tunnel/i.test(id);

function scaleWidth(stops) {
  return { base: 1.2, stops };
}

let updatedRoads = 0;
let removedLayers = 0;
const roadSummary = [];

style.layers = style.layers
  .filter((layer) => {
    const id = layer.id || '';
    if (layer.type === 'fill-extrusion') {
      removedLayers++;
      return false;
    }
    if (/hillshade|contour/i.test(id)) {
      removedLayers++;
      return false;
    }
    return true;
  })
  .map((layer) => {
    const id = layer.id || '';
    const srcLayer = layer['source-layer'] || '';
    const paint = { ...(layer.paint || {}) };
    const layout = { ...(layer.layout || {}) };

    // 1) Düz #F8F9FA açık zemin, açık yeşil park/orman, açık mavi su, açık gri bina
    if (layer.type === 'background') {
      paint['background-color'] = '#F8F9FA';
      return { ...layer, paint };
    }
    if (srcLayer === 'water' && layer.type === 'fill') {
      paint['fill-color'] = '#CBE7FA';
      return { ...layer, paint };
    }
    if ((srcLayer === 'park' || srcLayer === 'landcover' || srcLayer === 'landuse') && layer.type === 'fill') {
      if (/wood|forest|grass|park|meadow|wetland/i.test(id)) {
        paint['fill-color'] = '#DFF3E4';
        paint['fill-opacity'] = 0.78;
        return { ...layer, paint };
      }
      if (/residential|industrial|commercial|suburb|urban|cemetery|school|hospital/i.test(id)) {
        paint['fill-color'] = '#F2F4F7';
        paint['fill-opacity'] = 0.55;
        return { ...layer, paint };
      }
      return { ...layer, paint };
    }
    if (srcLayer === 'building' && layer.type === 'fill') {
      paint['fill-color'] = '#EAECEF';
      paint['fill-outline-color'] = '#DCE0E6';
      return { ...layer, paint };
    }

    // 2) OpenMapTiles yol sınıfları — sağlayıcının doğal minzoom değerleri korunur
    if (srcLayer === 'transportation' && layer.type === 'line') {
      const casing = isCasing(id);
      const tunnel = isTunnel(id);
      const bridge = isBridge(id);

      // Otoyollar (motorway): kalın turuncu
      if (/motorway/i.test(id) && !/link/i.test(id)) {
        updatedRoads++;
        paint['line-color'] = casing ? '#C2410C' : tunnel ? '#FDBA74' : '#F59E0B';
        paint['line-width'] = casing
          ? scaleWidth([[5, 2.2], [8, 4.2], [12, 7.6], [15, 13.5], [18, 22]])
          : scaleWidth([[5, 1.4], [8, 2.8], [12, 5.6], [15, 10.8], [18, 18.5]]);
        if (tunnel && !casing) paint['line-opacity'] = 0.8;
        roadSummary.push({ id, group: 'motorway', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }

      // Otoyol bağlantıları (motorway_link)
      if (/motorway.*link|link.*motorway/i.test(id)) {
        updatedRoads++;
        paint['line-color'] = casing ? '#C2410C' : '#FBBF24';
        paint['line-width'] = casing
          ? scaleWidth([[10, 2.4], [13, 5.0], [16, 9.2]])
          : scaleWidth([[10, 1.4], [13, 3.4], [16, 7.0]]);
        roadSummary.push({ id, group: 'motorway_link', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }

      // Ana arterler (trunk, primary): belirgin sarı
      if (/trunk|primary/i.test(id)) {
        updatedRoads++;
        const isLink = /link/i.test(id);
        paint['line-color'] = casing ? '#CA8A04' : tunnel ? '#FEF08A' : '#FDE047';
        paint['line-width'] = casing
          ? scaleWidth(isLink ? [[11, 2.2], [14, 4.6], [17, 8.5]] : [[7, 1.6], [10, 3.6], [13, 6.8], [16, 12], [18, 19]])
          : scaleWidth(isLink ? [[11, 1.2], [14, 3.0], [17, 6.2]] : [[7, 0.9], [10, 2.4], [13, 4.8], [16, 9.5], [18, 16]]);
        if (tunnel && !casing) paint['line-opacity'] = 0.8;
        roadSummary.push({ id, group: 'trunk_primary', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }

      // Bağlantı yolları (secondary, tertiary): beyaz dolgulu, belirgin gri kenarlıklı
      if (/secondary|tertiary/i.test(id)) {
        updatedRoads++;
        const isSec = /secondary/i.test(id);
        paint['line-color'] = casing ? (bridge ? '#8592A0' : '#9AA6B2') : '#FFFFFF';
        paint['line-width'] = casing
          ? scaleWidth(isSec ? [[9, 1.6], [12, 3.8], [14, 6.2], [16, 10], [18, 15.5]] : [[10, 1.4], [12, 3.0], [14, 5.2], [16, 8.6], [18, 13.5]])
          : scaleWidth(isSec ? [[9, 0.9], [12, 2.4], [14, 4.4], [16, 7.6], [18, 12.8]] : [[10, 0.8], [12, 1.8], [14, 3.5], [16, 6.4], [18, 10.8]]);
        delete paint['line-opacity'];
        roadSummary.push({ id, group: 'secondary_tertiary', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }

      // Ara sokaklar (minor, service): ince, beyaz dolgulu ve açık gri kenarlıklı — yapay minzoom/opacity YOK
      if (/minor|service/i.test(id)) {
        updatedRoads++;
        const isService = /service/i.test(id);
        paint['line-color'] = casing ? '#BAC4CE' : '#FFFFFF';
        paint['line-width'] = casing
          ? scaleWidth(isService ? [[12, 1.1], [14, 2.4], [16, 4.6], [18, 7.6]] : [[11, 1.2], [13, 2.6], [15, 4.8], [17, 7.8], [18, 11]])
          : scaleWidth(isService ? [[12, 0.5], [14, 1.4], [16, 3.0], [18, 5.6]] : [[11, 0.6], [13, 1.6], [15, 3.2], [17, 5.8], [18, 8.8]]);
        delete paint['line-opacity'];
        roadSummary.push({ id, group: 'minor_service', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }

      // Yaya yolları (path, pedestrian, track): ince açık gri
      if (/path|pedestrian|track|footway|steps/i.test(id)) {
        updatedRoads++;
        paint['line-color'] = '#B8C2CC';
        paint['line-opacity'] = 0.72;
        if (!casing) {
          paint['line-width'] = scaleWidth([[13, 0.7], [15, 1.1], [17, 1.8], [19, 2.8]]);
        }
        roadSummary.push({ id, group: 'pedestrian_path', minzoom: layer.minzoom ?? null });
        return { ...layer, paint };
      }
    }

    // 3) Sokak isimleri: yakınlaşıldığında net okunabilir
    if (srcLayer === 'transportation_name' && layer.type === 'symbol') {
      paint['text-color'] = '#1F2937';
      paint['text-halo-color'] = 'rgba(255,255,255,0.96)';
      paint['text-halo-width'] = 1.8;
      return { ...layer, paint, layout };
    }

    // 4) POI etiketleri sade kalsın
    if (srcLayer === 'poi' && layer.type === 'symbol') {
      paint['text-opacity'] = 0.78;
      paint['icon-opacity'] = 0.72;
      return { ...layer, minzoom: Math.max(layer.minzoom ?? 15, 15), paint };
    }

    return layer;
  });

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(style));
console.log(`Kaydedildi: ${OUT} (${fs.statSync(OUT).size} byte, ${style.layers.length} katman, ${updatedRoads} yol katmanı güncellendi, ${removedLayers} gereksiz katman kaldırıldı)`);
const byGroup = {};
for (const r of roadSummary) {
  byGroup[r.group] ??= [];
  byGroup[r.group].push(`${r.id}(mz:${r.minzoom})`);
}
for (const [g, list] of Object.entries(byGroup)) console.log(`  [${g}] ${list.length} katman: ${list.slice(0, 5).join(', ')}${list.length > 5 ? '…' : ''}`);
