/**
 * Genel raylı sistem veri modeli (tramvay, metro, banliyö, füniküler).
 * İleride diğer şehirlerin metro ve tramvay ağlarının da aynı katman ve kart
 * altyapısıyla eklenebilmesi için şehir/sistem bağımsız tasarlanmıştır.
 */

export type RailMode = 'tram' | 'metro' | 'commuter' | 'funicular';
export type RailStatus = 'operational' | 'under_construction' | 'planned';

export interface RailLineMeta {
  code: string;
  name: string;
  routeId?: string | null;
  stationCount?: number;
}

export interface RailTransfer {
  name: string;
  kind: 'tram' | 'metro' | 'marmaray' | 'train' | 'bus_terminal';
}

export interface RailNearbyBusStop {
  id: string;
  name: string;
  distanceMeters: number;
  routeCodes: string[];
}

export interface RailStation {
  id: string;
  name: string;
  altName?: string | null;
  /** Doğrulanmış gerçek istasyon/giriş koordinatı (yol tarifi için kullanılır). */
  lat: number;
  lng: number;
  /** Güzergâh çizgisine hizalanmış görsel işaretçi koordinatı (veri hazırlığında hesaplanır). */
  displayCoordinates?: { lat: number; lng: number };
  snapOffsetMeters?: number;
  /** İstasyondan geçen raylı sistem hat kodları (ör. ['T1', 'T2', 'T3']). */
  lines: string[];
  transfers: RailTransfer[];
  nearbyBusStops: RailNearbyBusStop[];
  /** Birden fazla sistem/hat arası önemli aktarma noktası mı? */
  transferHub?: boolean;
}

export interface RailNetwork {
  id: string;
  city: string;
  name: string;
  shortName: string;
  mode: RailMode;
  modeLabel: string;
  status: RailStatus;
  statusLabel: string;
  color: string;
  dashed: boolean;
  /** Canlı araç/varış API desteği doğrulandı mı? */
  liveSupported: boolean;
  liveNote?: string;
  linesMeta: RailLineMeta[];
  /** Tekilleştirilmiş kesintisiz ray segmentleri ([lat, lng][]). */
  segments: [number, number][][];
  stations: RailStation[];
  sources: string[];
  generatedAt: string;
}
