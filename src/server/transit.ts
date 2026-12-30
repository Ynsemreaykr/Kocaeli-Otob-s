import 'server-only';
import type { Arrival, LiveEnvelope, RouteDetail, RouteDirection, RouteSummary, Stop, StopArrivals, Vehicle } from '@/lib/types';
import { APP } from '@/config/app';
import { kentkartLive, num } from './kentkart';
import { getGtfsRoute, getStop, regionRoutes, regionStops, routeIdByCode, routePatterns, shortNameOfRouteId, stopsInBbox } from './gtfs';
import { resolveDirectionGeometry } from './route-geometry';
import { operatorForRouteId } from './operators';
import { distanceMeters } from '@/lib/geo';

/** İş mantığı: GTFS statik verisi + KentKart canlı verisi birleşimi. */

/** Haritada "Kirazpınar hatları" seçildiğinde takip edilecek öncelikli Kirazpınar hatları. */
export const KIRAZPINAR_PRIMARY_ROUTES = ['480', '410', '431', '407', '411', '480A', '41BÇ', '41BD'];

export function listStops(near?: { lat: number; lng: number }): (Stop & { distanceMeters?: number })[] {
  const list = regionStops().map((s) => ({
    id: s.id,
    name: s.name,
    lat: s.lat,
    lng: s.lng,
    inRegion: true,
    routeCodes: [...new Set(s.routeIds.map((r) => shortNameOfRouteId(r) ?? r))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })),
  }));
  if (!near) return list.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
  return list.map((s) => ({ ...s, distanceMeters: Math.round(distanceMeters(near, s)) })).sort((a, b) => a.distanceMeters! - b.distanceMeters!);
}

export function listStopsInBbox(south: number, west: number, north: number, east: number, limit?: number) {
  return stopsInBbox(south, west, north, east, limit);
}

export function listRoutes(): RouteSummary[] {
  const gtfs: RouteSummary[] = regionRoutes().map((r) => ({
    code: r.shortName,
    routeId: r.id,
    name: r.longName,
    operator: operatorForRouteId(r.id),
    source: 'gtfs',
    servesKirazpinar: Boolean(r.servesKirazpinar),
  }));
  const known = new Set(gtfs.map((r) => r.code));
  const announced: RouteSummary[] = APP.announcedRoutes
    .filter((a) => !known.has(a.code))
    .map((a) => {
      const routeId = routeIdByCode(a.code);
      return {
        code: a.code,
        routeId,
        name: '',
        operator: operatorForRouteId(routeId),
        source: 'announced',
        servesKirazpinar: true,
        announcement: { newsSlug: a.newsSlug },
      };
    });
  return [...gtfs, ...announced];
}

// ---- KentKart ham tipleri (kısmi) ----
interface RawClosest {
  stopInfo?: { busStopid?: string; busStopName?: string; lat?: string; lng?: string };
  busList?: any[];
  routeList?: any[];
}
interface RawRouteInfo {
  pathList?: any[];
}

export function getStopArrivals(stopId: string): Promise<LiveEnvelope<StopArrivals>> {
  return kentkartLive<RawClosest, StopArrivals>(
    `closest:${stopId}`,
    '/bus/closest',
    { busStopId: stopId, authType: '4' },
    (raw) => {
      const local = getStop(stopId);
      const arrivals: Arrival[] = (raw.busList ?? []).map((b) => {
        const lat = num(b.lat), lng = num(b.lng);
        return {
          busId: String(b.busId ?? ''),
          plate: String(b.plate ?? ''),
          routeCode: String(b.routeCode ?? ''),
          displayRouteCode: String(b.displayRouteCode ?? ''),
          headSign: String(b.headSign || b.displayName || ''),
          etaMinutes: num(b.timeDiff),
          stopsAway: num(b.stopDiff),
          position: lat !== null && lng !== null ? { lat, lng } : null,
          bearing: num(b.bearing),
          direction: b.direction != null ? String(b.direction) : null,
          shapeId: b.shapeId ? String(b.shapeId) : null,
          accessible: String(b.disabledPerson) === '1',
          operator: operatorForRouteId(String(b.routeCode ?? '')),
        };
      });
      arrivals.sort((a, b) => (a.etaMinutes ?? 1e9) - (b.etaMinutes ?? 1e9));
      return {
        stop: {
          id: stopId,
          name: raw.stopInfo?.busStopName || local?.name || stopId,
          lat: num(raw.stopInfo?.lat) ?? local?.lat ?? null,
          lng: num(raw.stopInfo?.lng) ?? local?.lng ?? null,
        },
        arrivals,
        servingRoutes: (raw.routeList ?? []).map((r) => ({
          code: String(r.displayRouteCode ?? ''),
          headSign: String(r.headSign || r.name || ''),
          nextTripTime: r.nextTripArrivalTime || null,
          operator: operatorForRouteId(String(r.routeCode ?? '')),
        })),
      };
    },
    (v) => v.arrivals.length === 0,
  );
}

interface RouteInfoMapped {
  paths: { direction: string; headSign: string; vehicles: Vehicle[]; stops: RouteDirection['stops']; points: [number, number][] }[];
}

function getRouteInfo(code: string, direction: string) {
  const routeId = routeIdByCode(code);
  const operator = operatorForRouteId(routeId);
  return kentkartLive<RawRouteInfo, RouteInfoMapped>(
    `route:${code}:${direction}`,
    '/v2.0/route/info',
    { lang: 'tr', direction, displayRouteCode: code, resultType: '011000' },
    (raw) => ({
      paths: (raw.pathList ?? []).map((p) => ({
        direction: String(p.direction ?? direction),
        headSign: String(p.headSign ?? ''),
        vehicles: (p.busList ?? [])
          .map((b: any) => ({ b, lat: num(b.lat), lng: num(b.lng) }))
          .filter((x: any) => x.lat !== null && x.lng !== null)
          .map(({ b, lat, lng }: any) => ({
            busId: String(b.busId ?? ''),
            plate: String(b.plateNumber ?? ''),
            position: { lat, lng },
            bearing: num(b.bearing),
            label: String(b.busLabel ?? p.headSign ?? ''),
            direction: String(p.direction ?? direction),
            displayRouteCode: code,
            operator,
          })),
        stops: (p.busStopList ?? [])
          .map((s: any) => ({ id: String(s.stopId), name: String(s.stopName ?? ''), lat: num(s.lat), lng: num(s.lng) }))
          .filter((s: any) => s.lat !== null && s.lng !== null),
        points: (p.pointList ?? [])
          .map((pt: any) => [num(pt.lat ?? pt[0]), num(pt.lng ?? pt.lon ?? pt[1])])
          .filter((pt: any) => pt[0] !== null && pt[1] !== null),
      })),
    }),
    (v) => v.paths.length === 0,
  );
}

export async function getRouteVehicles(code: string, directions: string[] = ['0', '1']): Promise<LiveEnvelope<Vehicle[]>> {
  const results = await Promise.all(directions.map((d) => getRouteInfo(code, d)));
  const vehicles = results.flatMap((r) => r.data?.paths.flatMap((p) => p.vehicles) ?? []);
  const unique = [...new Map(vehicles.map((v) => [`${v.busId}-${v.displayRouteCode}`, v])).values()];
  const worst = results.find((r) => r.status === 'error') ?? results.find((r) => r.status === 'stale');
  const base = worst ?? results[0];
  const times = results.map((r) => r.lastSuccessAt).filter(Boolean) as string[];
  return {
    status: base.status === 'error' && unique.length ? 'stale' : base.status,
    data: base.status === 'error' && !unique.length ? null : unique,
    lastSuccessAt: times.sort()[0] ?? null,
    servedAt: new Date().toISOString(),
    ...(worst?.error ? { error: worst.error } : {}),
  };
}

/**
 * Birden fazla hattın (ör. Kirazpınar ana hatları) tüm güzergâh boyunca — bölge dışı dahil —
 * canlı araçlarını kontrollü (en fazla 10 hat) ve önbellekli olarak toplar.
 */
export async function getMultiRouteVehicles(codes: string[]): Promise<LiveEnvelope<Vehicle[]>> {
  const limited = [...new Set(codes)].slice(0, 10);
  if (!limited.length) {
    return { status: 'live', data: [], lastSuccessAt: new Date().toISOString(), servedAt: new Date().toISOString() };
  }
  const results = await Promise.all(limited.map((c) => getRouteVehicles(c, ['0', '1'])));
  const vehicles = results.flatMap((r) => r.data ?? []);
  const unique = [...new Map(vehicles.map((v) => [`${v.busId}-${v.displayRouteCode}`, v])).values()];
  const anyLive = results.some((r) => r.status === 'live');
  const anyStale = results.some((r) => r.status === 'stale');
  const firstErr = results.find((r) => r.error && r.error.kind !== 'empty')?.error;
  const times = results.map((r) => r.lastSuccessAt).filter(Boolean) as string[];
  return {
    status: anyLive ? 'live' : anyStale || unique.length ? 'stale' : 'error',
    data: !anyLive && !anyStale && !unique.length ? null : unique,
    lastSuccessAt: times.sort().at(-1) ?? null,
    servedAt: new Date().toISOString(),
    ...(firstErr ? { error: firstErr } : {}),
  };
}

/** İstenen hatların doğrulanmış GTFS güzergâh geometrilerini döndürür (KentKart'a istek atmaz). */
export function getRoutesShapes(codes: string[]) {
  const out: { code: string; direction: string; headSign: string; color: string; operatorKind: string; geometry: [number, number][] }[] = [];
  for (const code of [...new Set(codes)].slice(0, 20)) {
    const routeId = routeIdByCode(code);
    if (!routeId) continue;
    const op = operatorForRouteId(routeId);
    for (const p of routePatterns(routeId)) {
      if (p.geometry && p.geometry.length > 1) {
        out.push({
          code,
          direction: p.direction,
          headSign: p.headSign,
          color: op.color,
          operatorKind: op.kind,
          geometry: p.geometry,
        });
      }
    }
  }
  return out;
}

/** Bir duraktan geçen tüm hatların işletme renkli rozetlerini GTFS statik indeksinden üretir. */
function stopRouteBadges(stopId: string, fallbackCode: string, fallbackColor: string): { code: string; color: string }[] {
  const st = getStop(stopId);
  const rawCodes = st?.routeIds?.length
    ? [...new Set(st.routeIds.map((r) => shortNameOfRouteId(r) ?? r))]
    : [fallbackCode];
  if (!rawCodes.includes(fallbackCode)) rawCodes.push(fallbackCode);
  return rawCodes
    .sort((a, b) => a.localeCompare(b, 'tr', { numeric: true }))
    .slice(0, 12)
    .map((c) => {
      const rid = routeIdByCode(c);
      const op = rid ? operatorForRouteId(rid) : null;
      return { code: c, color: op?.color ?? (c === fallbackCode ? fallbackColor : '#6B7280') };
    });
}

export async function getRouteDetail(code: string): Promise<RouteDetail | null> {
  const summary = listRoutes().find((r) => r.code === code);
  const routeId = summary?.routeId ?? routeIdByCode(code);
  const gtfsRoute = routeId ? getGtfsRoute(routeId) : null;
  const patterns = routeId ? routePatterns(routeId) : [];
  const routeOp = operatorForRouteId(routeId);

  const live = await Promise.all(['0', '1'].map((d) => getRouteInfo(code, d)));
  const livePaths = live.flatMap((l) => l.data?.paths ?? []);
  const anyVehicles = livePaths.some((p) => p.vehicles.length > 0);
  const liveOk = live.some((l) => l.status === 'live');

  let directions: RouteDirection[];
  if (patterns.length) {
    directions = await Promise.all(
      patterns.map(async (p) => {
        const kk = livePaths.find((lp) => lp.direction === p.direction);
        const resolved = await resolveDirectionGeometry({
          routeCode: code,
          direction: p.direction,
          kentkartPoints: kk && kk.points.length > 1 ? kk.points : null,
          gtfsGeometry: p.geometry,
          stops: p.stops,
        });
        return {
          direction: p.direction,
          headSign: p.headSign,
          stops: p.stops.map((s) => ({
            ...s,
            routeBadges: stopRouteBadges(s.id, code, routeOp.color),
          })),
          geometry: resolved.geometry,
          geometrySource: resolved.source,
          geometryEstimated: resolved.estimated,
          stopsSource: 'gtfs' as const,
        };
      }),
    );
  } else {
    const seen = new Set<string>();
    const uniqueLive = livePaths.filter((p) => p.stops.length && !seen.has(p.direction) && seen.add(p.direction));
    directions = await Promise.all(
      uniqueLive.map(async (p) => {
        const stops = p.stops as RouteDirection['stops'];
        const resolved = await resolveDirectionGeometry({
          routeCode: code,
          direction: p.direction,
          kentkartPoints: p.points.length > 1 ? p.points : null,
          gtfsGeometry: null,
          stops,
        });
        return {
          direction: p.direction,
          headSign: p.headSign,
          stops: stops.map((s) => ({
            ...s,
            routeBadges: stopRouteBadges(s.id, code, routeOp.color),
          })),
          geometry: resolved.geometry,
          geometrySource: resolved.source,
          geometryEstimated: resolved.estimated,
          stopsSource: 'kentkart' as const,
        };
      }),
    );
  }

  if (!summary && !gtfsRoute && directions.length === 0) return null;

  const announced = APP.announcedRoutes.find((a) => a.code === code);
  const liveStatus: RouteDetail['liveStatus'] = anyVehicles
    ? 'active'
    : directions.length && liveOk
      ? 'defined_no_vehicles'
      : announced
        ? 'announced'
        : 'unknown';

  return {
    code,
    routeId,
    name: gtfsRoute?.longName || directions[0]?.headSign || summary?.name || '',
    operator: operatorForRouteId(routeId),
    source: summary?.source ?? (gtfsRoute ? 'gtfs' : 'announced'),
    servesKirazpinar: summary?.servesKirazpinar ?? Boolean(gtfsRoute?.servesKirazpinar),
    ...(announced ? { announcement: { newsSlug: announced.newsSlug } } : {}),
    directions,
    liveStatus,
  };
}
