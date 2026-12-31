import region from './region.json';

export const REGIONS = [region] as const;
export const DEFAULT_REGION = region;

export const APP = {
  name: 'Kirazpınar Ulaşım',
  liveRefreshMs: Number(process.env.NEXT_PUBLIC_LIVE_REFRESH_MS) || 20000,
  /** Otobüs duraklarının haritada görünmeye başlayacağı minimum yakınlaştırma seviyesi. */
  stopMinZoom: Number(process.env.NEXT_PUBLIC_STOP_MIN_ZOOM) || 15,
  /** Marmaray istasyon isimlerinin haritada görünmeye başlayacağı minimum yakınlaştırma seviyesi. */
  marmarayLabelMinZoom: 13,
  /** Gebze–Darıca Metrosu istasyon isimlerinin görünmeye başlayacağı minimum yakınlaştırma seviyesi. */
  metroLabelMinZoom: 13,
  /** Yeni duyurulan, GTFS'te henüz bulunmayan hatlar. Duyuru ≠ aktif sefer. */
  announcedRoutes: [
    { code: '41BÇ', newsSlug: 'kirazpinara-iki-yeni-otobus-hatti-geliyor' },
    { code: '41BD', newsSlug: 'kirazpinara-iki-yeni-otobus-hatti-geliyor' },
  ],
  maxFavoriteStopsLive: 5,
  /** Otobüse yetişme tahmini güvenlik payları (dakika). */
  catchBusMargins: {
    /** Yürüyüş süresinin üzerine eklenen güvenli pay (dk). eta >= walkMin + comfortableBufferMin -> Muhtemelen yetişilebilir */
    comfortableBufferMin: 2,
    /** Sınırda yetişme alt eşiği (dk). eta >= walkMin + tightBufferMin -> Yetişmek zor olabilir */
    tightBufferMin: -1,
  },
} as const;

export const COLORS = {
  brand: '#064E3B',
  kooperatif: '#006633',
  ulasimpark: '#1EA9BD',
  marmaray: '#7C3AED',
  metro: '#BE185D',
  akcaray: '#1E3A8A',
  unknown: '#6B7280',
  sponsored: '#D97706',
  error: '#DC2626',
} as const;
