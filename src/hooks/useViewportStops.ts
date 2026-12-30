'use client';
import { useCallback, useRef, useState } from 'react';
import type { Stop } from '@/lib/types';
import type { MapBounds } from '@/components/map/Map';
import { APP } from '@/config/app';

/**
 * Haritanın görüntülenen alanındaki (bbox) Kocaeli GTFS duraklarını statik API'den yükler.
 * Yalnızca zoom >= minZoom olduğunda durakları getirir; uzak zoom seviyelerinde durakları gizler.
 * Kirazpınar dışındaki bölgelerde de aynı davranış geçerlidir ve KentKart'a istek atmaz.
 */
export function useViewportStops(minZoom: number = APP.stopMinZoom) {
  const [stops, setStops] = useState<Stop[]>([]);
  const [total, setTotal] = useState(0);
  const [zoom, setZoom] = useState<number>(0);
  const lastKeyRef = useRef('');
  const abortRef = useRef<AbortController | null>(null);

  const onBoundsChange = useCallback(
    (b: MapBounds) => {
      setZoom(b.zoom);
      if (b.zoom < minZoom) {
        abortRef.current?.abort();
        lastKeyRef.current = '';
        setStops([]);
        setTotal(0);
        return;
      }

      const padLat = Math.max(0.002, (b.north - b.south) * 0.12);
      const padLng = Math.max(0.002, (b.east - b.west) * 0.12);
      const s = +(b.south - padLat).toFixed(4);
      const w = +(b.west - padLng).toFixed(4);
      const n = +(b.north + padLat).toFixed(4);
      const e = +(b.east + padLng).toFixed(4);
      const key = `${s},${w},${n},${e}`;
      if (key === lastKeyRef.current) return;
      lastKeyRef.current = key;

      abortRef.current?.abort();
      const c = new AbortController();
      abortRef.current = c;

      fetch(`/api/stops?bbox=${key}&limit=2000`, { signal: c.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((j) => {
          if (!j) return;
          setStops(j.stops ?? []);
          setTotal(j.totalInView ?? (j.stops?.length ?? 0));
        })
        .catch(() => {});
    },
    [minZoom],
  );

  return { stops, total, zoom, visible: zoom >= minZoom, onBoundsChange };
}
