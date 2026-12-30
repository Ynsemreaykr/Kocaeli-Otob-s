/**
 * Harita durak ve raylı sistem istasyonu etkileşim eşikleri (merkezi yapılandırma).
 * Masaüstü (fare / pointer: fine) ve mobil (dokunmatik / pointer: coarse) cihazlar için
 * görsel ikon boyutu ile tıklanabilir etkileşim alanını birbirinden ayırır.
 */

export interface MapInteractionProfile {
  kind: 'desktop' | 'mobile';
  /** Otobüs duraklarının haritada görünmeye başlayacağı minimum zoom seviyesi. */
  stopMinZoom: number;
  /** Durak görsel ikon boyutu (px). */
  stopVisualPx: number;
  /** Durak görünmez tıklanabilir/dokunulabilir alanı (px x px). */
  stopHitPx: number;
  /** Marmaray, Akçaray ve metro istasyonları için görünmez etkileşim alanı (px x px). */
  stationHitPx: number;
  /** Çakışan yakın durakları tespit etme piksel yarıçapı. */
  overlapRadiusPx: number;
  /** Harita kaydırma (drag) sonrası yanlışlıkla tıklamayı engelleyen koruma süresi (ms). */
  dragGuardMs: number;
}

export const MAP_INTERACTION: Record<'desktop' | 'mobile', MapInteractionProfile> = {
  desktop: {
    kind: 'desktop',
    stopMinZoom: 14,
    stopVisualPx: 12,
    stopHitPx: 24,
    stationHitPx: 24,
    overlapRadiusPx: 16,
    dragGuardMs: 180,
  },
  mobile: {
    kind: 'mobile',
    stopMinZoom: 15,
    stopVisualPx: 14,
    stopHitPx: 44,
    stationHitPx: 44,
    overlapRadiusPx: 26,
    dragGuardMs: 220,
  },
} as const;

/**
 * Dokunmatik / mobil cihaz tespiti: `pointer: coarse` medya sorgusu ve ekran boyutundan yararlanır.
 */
export function detectMapInteractionProfile(): MapInteractionProfile {
  if (typeof window === 'undefined') return MAP_INTERACTION.desktop;
  const coarse = window.matchMedia?.('(pointer: coarse)')?.matches ?? false;
  const narrow = window.innerWidth < 768;
  return coarse || narrow ? MAP_INTERACTION.mobile : MAP_INTERACTION.desktop;
}
