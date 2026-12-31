import type { LatLng } from './types';
import type { FareTable } from '@/config/fares';

export type TripMode = 'transit' | 'walk';
export type TripLegMode = 'walk' | 'bus' | 'tram' | 'marmaray';
export type TripAlternativeTag = 'fastest' | 'fewest_transfers' | 'least_walking';

export interface TripPoint extends LatLng {
  label: string;
  stopId?: string;
}

export interface TripLeg {
  id: string;
  mode: TripLegMode;
  from: TripPoint;
  to: TripPoint;
  /** Yalnızca bu yolculukta kullanılan dilimlenmiş gerçek güzergâh geometrisi. */
  geometry: [number, number][] | null;
  /** Yürüyüş bacağında ORS rotası alınamadıysa true (sahte çizgi/süre üretilmez). */
  geometryUnavailable?: boolean;
  /** İşletme/tür rengi: #1EA9BD, #006633, #7C3AED, #EA580C, #2563EB */
  color: string;
  /** Otobüs/tramvay hat kodu (ör. "480", "T1") veya "Marmaray". */
  routeCode?: string;
  /** Gidiş/dönüş yön başlığı. */
  headSign?: string;
  direction?: string;
  operatorName?: string;
  /** Biniş ile iniş arasındaki durak sayısı. */
  stopCount?: number;
  /** Mesafe (metre). Gerçek ORS veya güzergâh geometrisinden hesaplanır. */
  distanceMeters: number | null;
  /** Tahmini süre (dakika). Veri doğrulanamıyorsa null olabilir. */
  durationMinutes: number | null;
  /** Bekleme süresi (dakika). */
  waitMinutes?: number | null;
  /** Bekleme süresi kaynağı. */
  waitSource?: 'live' | 'scheduled' | 'unverified';
  /** Planlanan veya canlı kalkış saati/notu (ör. "14:15" veya "4 dk (canlı)"). */
  departureNote?: string;
  /** Profil bazlı tahmini biniş ücreti (TL). Marmaray için null. */
  fare?: FareTable | null;
}

export interface TripAlternative {
  id: string;
  tags: TripAlternativeTag[];
  /** Toplam tahmini süre (dakika). Eksik/doğrulanamayan veri varsa null. */
  totalDurationMinutes: number | null;
  /** Toplam gerçek yürüyüş mesafesi (metre). ORS başarısızsa null. */
  totalWalkMeters: number | null;
  transferCount: number;
  /** Aktarma yapılan durak/istasyon adları. */
  transferPoints: TripPoint[];
  /** Biniş/iniş/aktarma harita işaretçileri. */
  keyPoints: (TripPoint & { role: 'origin' | 'destination' | 'board' | 'alight' | 'transfer' })[];
  /** Toplam bekleme süresi (dakika). */
  totalWaitMinutes: number | null;
  /** Profil bazlı toplam tahmini Kocaeli toplu taşıma ücreti (TL). */
  totalFare: FareTable;
  /** Marmaray bacağı içeriyorsa ücretin üstüne TCDD kademeli tarifesi eklenir. */
  hasUnpricedLeg: boolean;
  /** Marmaray veya ORS eksikliği varsa kesin süre garanti edilmez. */
  hasUnverifiedData: boolean;
  notes: string[];
  legs: TripLeg[];
}

export interface TripPlanRequest {
  from: TripPoint;
  to: TripPoint;
  mode: TripMode;
  /** null/undefined: Şimdi yola çık; "HH:MM": planlanan hareket saati. */
  departureTime?: string | null;
}

export interface TripPlanResponse {
  from: TripPoint;
  to: TripPoint;
  mode: TripMode;
  departureTime: string | null;
  alternatives: TripAlternative[];
  warnings: string[];
  computedAt: string;
}
