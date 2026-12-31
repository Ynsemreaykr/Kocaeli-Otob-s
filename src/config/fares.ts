/**
 * Kocaeli Büyükşehir Belediyesi / UKOME güncel toplu taşıma ücret tarifeleri (referans).
 * - KentKart API'si doğrudan ücret alanı döndürmediği için merkezi yapılandırmada tutulur.
 * - UKOME tarife güncellemelerinde yalnızca bu dosya güncellenerek tüm yolculuk planları yenilenir.
 * - Marmaray ücretleri durak sayısına göre TCDD kademeli İstanbulkart tarifesine tabi olduğundan
 *   sabit ücret varsayımı yapılmaz; ayrı not olarak belirtilir.
 */

export type FareProfile = 'full' | 'student' | 'teacher' | 'senior60';

export const FARE_PROFILES: { id: FareProfile; label: string }[] = [
  { id: 'full', label: 'Tam' },
  { id: 'student', label: 'Öğrenci' },
  { id: 'teacher', label: 'Öğretmen' },
  { id: 'senior60', label: '60+' },
];

export interface FareTable {
  full: number;
  student: number;
  teacher: number;
  senior60: number;
}

export const FARE_META = {
  source: 'Kocaeli Büyükşehir Belediyesi / UKOME referans tarifesi (2026)',
  disclaimer:
    'Referans biniş ücretleridir; belediye sosyal destek indirimi, aktarma indirimi veya uzun mesafe kademelerine göre karttan düşen tutar farklılık gösterebilir.',
} as const;

/** Kocaeli şehir içi belediye (UlaşımPark) ve kooperatif/ÖHO otobüsleri. */
const CITY_BUS_FARE: FareTable = {
  full: 50.0,
  student: 24.5, // 32,50 TL tarife, KBB sosyal desteği ile karttan düşen net 24,50 TL
  teacher: 24.5,
  senior60: 24.5,
};

/** İzmit Akçaray tramvay hatları (T1, T2, T3). */
const AKCARAY_FARE: FareTable = {
  full: 43.0,
  student: 24.5,
  teacher: 24.5,
  senior60: 24.5,
};

/** Özel uzun mesafe / şehirler arası hat istisnaları. */
const ROUTE_FARE_OVERRIDES: Record<string, FareTable> = {
  '200': {
    full: 180.0,
    student: 117.0,
    teacher: 117.0,
    senior60: 117.0,
  },
};

/**
 * Bir yolculuk bacağının (otobüs / tramvay / yürüyüş / Marmaray) profil bazlı ücretini döndürür.
 * Marmaray için null döner (TCDD durak sayısına göre kademeli tarife).
 */
export function getLegFare(mode: 'walk' | 'bus' | 'tram' | 'marmaray', routeCode?: string): FareTable | null {
  if (mode === 'walk') return { full: 0, student: 0, teacher: 0, senior60: 0 };
  if (mode === 'marmaray') return null;
  if (mode === 'tram') return AKCARAY_FARE;
  const code = (routeCode || '').trim().toUpperCase();
  if (code && ROUTE_FARE_OVERRIDES[code]) return ROUTE_FARE_OVERRIDES[code];
  return CITY_BUS_FARE;
}

export function formatTRY(amount: number): string {
  return `${amount.toLocaleString('tr-TR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} ₺`;
}
