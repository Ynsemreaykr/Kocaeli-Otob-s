import type { LatLng } from './types';

export function distanceMeters(a: LatLng, b: LatLng): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function formatDistance(m: number): string {
  return m < 1000 ? `${Math.round(m / 10) * 10} m` : `${(m / 1000).toFixed(1).replace('.', ',')} km`;
}

/** OSM yaya yol tarifi bağlantısı (harici, ücretsiz). */
export function osmDirectionsUrl(from: LatLng | null, to: LatLng): string {
  const f = from ? `${from.lat},${from.lng}` : '';
  return `https://www.openstreetmap.org/directions?engine=fossgis_osrm_foot&route=${f}%3B${to.lat}%2C${to.lng}`;
}
