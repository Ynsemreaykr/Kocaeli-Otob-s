'use client';
import { useEffect, useMemo, useState } from 'react';
import type { Stop } from '@/lib/types';
import { DEFAULT_REGION } from '@/config/app';
import { useLocation } from './useLocation';
import { useStoredState } from './useStoredState';

export type StopWithDistance = Stop & { distanceMeters?: number };

let stopsPromise: Promise<StopWithDistance[]> | null = null;
export function loadStops(): Promise<StopWithDistance[]> {
  stopsPromise ??= fetch('/api/stops').then((r) => r.json()).then((j) => j.stops).catch((e) => { stopsPromise = null; throw e; });
  return stopsPromise;
}

export function useStops() {
  const [stops, setStops] = useState<StopWithDistance[]>([]);
  useEffect(() => { loadStops().then(setStops).catch(() => {}); }, []);
  return stops;
}

/**
 * Seçili durak: kullanıcı elle seçtiyse o; değilse GPS'e en yakın bölge durağı;
 * konum yoksa varsayılan durak.
 */
export function useSelectedStop() {
  const stops = useStops();
  const { position } = useLocation();
  const [manualId, setManualId, ready] = useStoredState<string | null>('kz:selectedStop', null);

  const nearest = useMemo(() => {
    if (!position || !stops.length) return null;
    const R = 6371000, rad = Math.PI / 180;
    let best: StopWithDistance | null = null;
    for (const s of stops) {
      const d = 2 * R * Math.asin(Math.sqrt(Math.sin(((s.lat - position.lat) * rad) / 2) ** 2 + Math.cos(position.lat * rad) * Math.cos(s.lat * rad) * Math.sin(((s.lng - position.lng) * rad) / 2) ** 2));
      if (!best || d < best.distanceMeters!) best = { ...s, distanceMeters: d };
    }
    return best;
  }, [position, stops]);

  const stopId = manualId ?? nearest?.id ?? DEFAULT_REGION.defaultStopId;
  const stop = stops.find((s) => s.id === stopId) ?? null;
  return {
    ready,
    stops,
    stopId,
    stop,
    mode: manualId ? ('manual' as const) : nearest ? ('nearest' as const) : ('default' as const),
    select: (id: string | null) => setManualId(id),
  };
}
