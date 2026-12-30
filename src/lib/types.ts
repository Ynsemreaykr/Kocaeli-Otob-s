/** Paylaşılan veri modelleri (istemci + sunucu). */

export type OperatorKind = 'ulasimpark' | 'kooperatif' | 'unknown';

export interface Operator {
  kind: OperatorKind;
  agencyId: string | null;
  name: string;
  color: string;
}

export interface LatLng {
  lat: number;
  lng: number;
}

export interface Stop extends LatLng {
  id: string;
  name: string;
  inRegion: boolean;
  routeCodes: string[]; // displayRouteCode listesi
}

export interface RouteSummary {
  code: string; // displayRouteCode, ör. "480", "41BÇ"
  routeId: string | null; // GTFS route_id / KentKart routeCode
  name: string;
  operator: Operator;
  source: 'gtfs' | 'announced';
  servesKirazpinar?: boolean;
  announcement?: { newsSlug: string };
}

export interface Arrival {
  busId: string;
  plate: string;
  routeCode: string; // KentKart routeCode (GTFS route_id)
  displayRouteCode: string;
  headSign: string;
  etaMinutes: number | null;
  stopsAway: number | null;
  position: LatLng | null;
  bearing: number | null;
  direction: string | null;
  shapeId: string | null;
  accessible: boolean;
  operator: Operator;
}

export interface Vehicle {
  busId: string;
  plate: string;
  position: LatLng;
  bearing: number | null;
  label: string;
  direction: string;
  displayRouteCode: string;
  operator: Operator;
}

export interface StopArrivals {
  stop: { id: string; name: string; lat: number | null; lng: number | null };
  arrivals: Arrival[];
  servingRoutes: { code: string; headSign: string; nextTripTime: string | null; operator: Operator }[];
}

export type GeometrySource = 'kentkart' | 'gtfs' | 'osm' | 'estimated_ors' | 'estimated_osrm' | null;

export interface RouteDirection {
  direction: string;
  headSign: string;
  stops: {
    id: string;
    name: string;
    lat: number;
    lng: number;
    /** O duraktan geçen hatların işletme renkli rozetleri (GTFS statik indeksinden). */
    routeBadges?: { code: string; color: string }[];
  }[];
  /** Güzergâh geometrisi. Kaynak `estimated_*` ise tahmini kabul edilir ve kesikli çizilir. */
  geometry: [number, number][] | null;
  geometrySource: GeometrySource;
  geometryEstimated?: boolean;
  stopsSource: 'gtfs' | 'kentkart';
}

export interface RouteDetail extends RouteSummary {
  directions: RouteDirection[];
  liveStatus: 'active' | 'defined_no_vehicles' | 'announced' | 'unknown';
}

export type LiveErrorKind =
  | 'rate_limited'
  | 'forbidden'
  | 'timeout'
  | 'network'
  | 'upstream_http'
  | 'upstream_code'
  | 'bad_response'
  | 'empty'
  | 'cooldown';

export interface LiveEnvelope<T> {
  /** live: taze veri. stale: son başarılı veri (güncel değil). error: hiç veri yok. */
  status: 'live' | 'stale' | 'error';
  data: T | null;
  /** Gösterilen verinin KentKart'tan başarıyla alındığı zaman. */
  lastSuccessAt: string | null;
  servedAt: string;
  error?: { kind: LiveErrorKind; message: string };
}

export type NewsCategory = 'ulasim' | 'mahalle' | 'duyurular' | 'kampanyalar';

export interface CoverImage {
  src: string;
  alt: string;
  credit: string;
  sourceUrl: string;
  license: string;
  /** Fotoğraf ilgili hatta ait değilse "temsili filo fotoğrafı" notu gösterilir. */
  representative: boolean;
}

export interface Sponsorship {
  sponsorName: string;
  startsAt: string;
  endsAt: string;
}

export interface NewsItem {
  slug: string;
  title: string;
  category: NewsCategory;
  summary: string;
  body: string[];
  relatedRoutes: string[];
  publishedAt: string;
  /** null: lisansı doğrulanmış fotoğraf henüz sağlanmadı. */
  cover: CoverImage | null;
  sourceNote?: string;
  sponsored?: Sponsorship;
}

export interface Business extends LatLng {
  id: string;
  name: string;
  category: string;
  description?: string;
  sponsored?: Sponsorship;
}

export interface WalkRoute {
  geometry: [number, number][];
  distanceMeters: number;
  durationSeconds: number;
  provider: 'openrouteservice';
}
