'use client';
import dynamic from 'next/dynamic';
import type { MapCanvasProps } from './MapCanvas';

export type {
  MapBus,
  MapStop,
  MapLine,
  MapBounds,
  BaseMapId,
  MarmarayStation,
  MarmarayLayerData,
  MetroStation,
  MetroNearbyStop,
  MetroLayerData,
  RailNetworkLayer,
  MapCanvasProps,
} from './MapCanvas';

/** SSR olmadan Leaflet + MapLibre GL yükler. */
export const Map = dynamic<MapCanvasProps>(() => import('./MapCanvas'), {
  ssr: false,
  loading: () => <div className="grid h-full w-full place-items-center bg-mint text-sm text-muted">Harita yükleniyor…</div>,
});
