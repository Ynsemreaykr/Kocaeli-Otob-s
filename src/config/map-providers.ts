/**
 * Değiştirilebilir harita sağlayıcı yapılandırması.
 *
 * Varsayılan sağlayıcı `NEXT_PUBLIC_DEFAULT_MAP_PROVIDER` ortam değişkeniyle
 * kod değişikliği yapmadan değiştirilebilir.
 *
 * Not: Ekomobil / KentKart web uygulamaları ücretli Google Maps Platform kullanmaktadır;
 * bu projede yalnızca ücretsiz, API anahtarsız ve açık atıflı sağlayıcılar varsayılan
 * olarak tanımlanmıştır.
 */

export type BaseMapId = 'esri-street' | 'esri-topo' | 'transit' | 'liberty' | 'terrain' | 'satellite' | 'osm';

export interface MapProviderConfig {
  id: BaseMapId;
  label: string;
  desc: string;
  kind: 'raster' | 'vector';
  /** Raster için tile URL şablonu, vector için MapLibre style URL'si. */
  url: string;
  maxZoom: number;
  attribution: string;
}

export const MAP_PROVIDERS: MapProviderConfig[] = [
  {
    id: 'transit',
    label: 'Standart (Sade Zemin)',
    desc: 'Düz #F8F9FA zemin · Arazi gölgesiz vektör',
    kind: 'vector',
    url: '/maps/transit-style.json',
    maxZoom: 19,
    attribution:
      '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
  },
  {
    id: 'esri-street',
    label: 'Yol + Arazi (Esri)',
    desc: 'Esri World Street Map · Arazi gölgeli',
    kind: 'raster',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: 'Harita: &copy; Esri, HERE, Garmin, FAO, NOAA, USGS, &copy; OpenStreetMap katkıda bulunanlar',
  },
  {
    id: 'esri-topo',
    label: 'Sade Topo (Esri)',
    desc: 'Esri World Topo',
    kind: 'raster',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: 'Harita: &copy; Esri, HERE, Garmin, Intermap, &copy; OpenStreetMap katkıda bulunanlar',
  },
  {
    id: 'liberty',
    label: 'Liberty (Vektör)',
    desc: 'OpenFreeMap Liberty',
    kind: 'vector',
    url: 'https://tiles.openfreemap.org/styles/liberty',
    maxZoom: 19,
    attribution:
      '<a href="https://openfreemap.org" target="_blank" rel="noopener noreferrer">OpenFreeMap</a> &copy; <a href="https://www.openmaptiles.org/" target="_blank" rel="noopener noreferrer">OpenMapTiles</a> &copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
  },
  {
    id: 'terrain',
    label: 'Arazi (OpenTopoMap)',
    desc: 'Topografik yükselti haritası',
    kind: 'raster',
    url: 'https://tile.opentopomap.org/{z}/{x}/{y}.png',
    maxZoom: 17,
    attribution:
      'Veri: &copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>, SRTM | Stil: &copy; <a href="https://opentopomap.org">OpenTopoMap</a> (CC-BY-SA)',
  },
  {
    id: 'satellite',
    label: 'Uydu',
    desc: 'Esri World Imagery',
    kind: 'raster',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    maxZoom: 19,
    attribution: 'Uydu: &copy; Esri, Maxar, Earthstar Geographics, GIS User Community',
  },
  {
    id: 'osm',
    label: 'OpenStreetMap',
    desc: 'Klasik raster (yedek)',
    kind: 'raster',
    url: 'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    maxZoom: 19,
    attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> katkıda bulunanlar',
  },
];

const ENV_PROVIDER = process.env.NEXT_PUBLIC_DEFAULT_MAP_PROVIDER as BaseMapId | undefined;

export const DEFAULT_MAP_PROVIDER: BaseMapId = MAP_PROVIDERS.some((p) => p.id === ENV_PROVIDER)
  ? ENV_PROVIDER!
  : 'transit';

export function getMapProvider(id: BaseMapId): MapProviderConfig {
  return MAP_PROVIDERS.find((p) => p.id === id) ?? MAP_PROVIDERS[0];
}
