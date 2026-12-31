'use client';
import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import * as maplibregl from 'maplibre-gl';
import { maplibreGL } from '@maplibre/maplibre-gl-leaflet';
import { Layers, LocateFixed, MapPin, X } from 'lucide-react';
import type { Business, LatLng } from '@/lib/types';
import type { RailNetwork, RailStation } from '@/lib/rail';
import { COLORS } from '@/config/app';
import { DEFAULT_MAP_PROVIDER, getMapProvider, MAP_PROVIDERS, type BaseMapId } from '@/config/map-providers';
import type { MapInteractionProfile } from '@/config/map-interaction';
import { useMapInteractionProfile } from '@/hooks/useMapInteractionProfile';

// MapLibre GL v5 worker URL (Next.js Webpack ortamında worker'ın 404/hataya düşmesini önler)
if (typeof window !== 'undefined' && typeof maplibregl.setWorkerUrl === 'function') {
  maplibregl.setWorkerUrl('/maplibre-gl-worker.mjs');
}

export type { BaseMapId };

export interface MapBounds {
  south: number;
  west: number;
  north: number;
  east: number;
  zoom: number;
}

export interface MapBus {
  id: string;
  code: string;
  lat: number;
  lng: number;
  bearing: number | null;
  color: string;
  direction?: string | null;
  title?: string;
  selected?: boolean;
  dimmed?: boolean;
}

export interface MapStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  selected?: boolean;
  highlighted?: boolean;
  dimmed?: boolean;
  /** true ise genel zoom eşiğinden (stopMinZoom) bağımsız olarak her zoom seviyesinde gösterilir. */
  alwaysVisible?: boolean;
  subtitle?: string;
}

export interface MapLine {
  id: string;
  points: [number, number][];
  color: string;
  weight?: number;
  dashed?: boolean;
  dimmed?: boolean;
  /** Kontrast dış kenarlık (casing). Varsayılan: true */
  casing?: boolean;
}

export interface MarmarayStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
  displayCoordinates?: { lat: number; lng: number };
}

export interface MarmarayLayerData {
  lines: [number, number][][];
  stations: MarmarayStation[];
  visible?: boolean;
  selectedStationId?: string | null;
}

export interface MetroNearbyStop {
  id: string;
  name: string;
  distanceMeters: number;
  routeCodes: string[];
}

export interface MetroStation {
  id: string;
  order: number;
  name: string;
  altName?: string | null;
  lat: number;
  lng: number;
  displayCoordinates?: { lat: number; lng: number };
  marmarayTransfer?: boolean;
  transfers: { name: string; kind: string }[];
  nearbyBusStops: MetroNearbyStop[];
}

export interface MetroLayerData {
  lines: [number, number][][];
  stations: MetroStation[];
  visible?: boolean;
  selectedStationId?: string | null;
}

export interface RailNetworkLayer {
  network: RailNetwork;
  visible?: boolean;
  selectedStationId?: string | null;
}

export interface MapTripPoint {
  lat: number;
  lng: number;
  label: string;
  role: 'origin' | 'destination' | 'board' | 'alight' | 'transfer';
}

export interface MapCanvasProps {
  center: LatLng;
  zoom?: number;
  stops?: MapStop[];
  /** Otobüs duraklarının gösterileceği minimum zoom seviyesi (varsayılan APP.stopMinZoom = 15). */
  stopMinZoom?: number;
  buses?: MapBus[];
  lines?: MapLine[];
  /** Yolculuk planlamasındaki biniş, iniş, aktarma, başlangıç ve hedef işaretçileri. */
  tripPoints?: MapTripPoint[];
  marmaray?: MarmarayLayerData | null;
  metro?: MetroLayerData | null;
  railNetworks?: RailNetworkLayer[];
  businesses?: Business[];
  user?: (LatLng & { accuracy?: number }) | null;
  /** GPS izni yoksa kullanıcının haritadan seçtiği manuel yürüyüş başlangıç noktası. */
  manualOrigin?: LatLng | null;
  /** Haritadan manuel başlangıç noktası seçimi aktifken imleci değiştirir. */
  pickingOrigin?: boolean;
  /** Değiştiğinde haritayı fitPoints'e sığdırır. Veri yenilemelerinde değiştirilmemelidir. */
  fitKey?: string;
  fitPoints?: [number, number][];
  /** Değiştiğinde haritayı tek bir konuma odaklar (ör. aranan durak veya istasyon). */
  focusTarget?: { lat: number; lng: number; zoom?: number; key: string } | null;
  /** Katman seçici butonu gösterilsin mi? Varsayılan: false */
  showBaseSwitcher?: boolean;
  defaultBaseMap?: BaseMapId;
  onStopClick?: (id: string) => void;
  onStopHover?: (id: string | null) => void;
  onBusClick?: (bus: MapBus) => void;
  onMarmarayStationClick?: (station: MarmarayStation) => void;
  onMetroStationClick?: (station: MetroStation) => void;
  onRailStationClick?: (network: RailNetwork, station: RailStation) => void;
  onMapClick?: (latlng: LatLng) => void;
  onBoundsChange?: (bounds: MapBounds) => void;
  onLocate?: () => void;
  interactive?: boolean;
  className?: string;
}

const esc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

function supportsWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    return Boolean(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}

function createBaseLayer(id: BaseMapId): { layer: L.Layer; attribution?: string } {
  const cfg = getMapProvider(id);
  const osmFallback = () => {
    const osm = getMapProvider('osm');
    return { layer: L.tileLayer(osm.url, { maxZoom: osm.maxZoom, attribution: osm.attribution }) };
  };

  if (cfg.kind === 'raster') {
    return {
      layer: L.tileLayer(cfg.url, { maxZoom: cfg.maxZoom, attribution: cfg.attribution }),
    };
  }

  if (supportsWebGL() && typeof maplibreGL === 'function') {
    try {
      const layer = maplibreGL({
        style: cfg.url,
        attributionControl: false,
      } as any);
      return { layer, attribution: cfg.attribution };
    } catch (e) {
      console.warn('[MapCanvas] Vektör harita başlatılamadı, OSM yedeğine dönülüyor:', e);
      return osmFallback();
    }
  }
  console.warn('[MapCanvas] WebGL desteklenmiyor, OSM yedeğine dönülüyor.');
  return osmFallback();
}

function busIcon(b: MapBus) {
  const arrow =
    b.bearing != null && b.bearing !== 0
      ? `<svg class="kz-bus__arrow" viewBox="0 0 60 60" style="transform:rotate(${b.bearing}deg)"><path d="M30 2 L36 12 L24 12 Z" fill="${b.color}" stroke="#fff" stroke-width="1.5"/></svg>`
      : '';
  const cls = `kz-bus${b.dimmed ? ' kz-bus--dim' : ''}${b.selected ? ' kz-bus--selected' : ''}`;
  return L.divIcon({
    className: '',
    html: `<div class="${cls}" style="width:38px;height:38px">${arrow}<span class="kz-bus__label" style="background:${b.color}">${esc(b.code)}</span></div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });
}

function stopIcon(s: MapStop, profile: MapInteractionProfile) {
  const hit = profile.stopHitPx;
  const visual = profile.stopVisualPx;
  const cls = s.selected
    ? 'kz-stop kz-stop--selected'
    : s.highlighted
      ? 'kz-stop kz-stop--route'
      : s.dimmed
        ? 'kz-stop kz-stop--dim'
        : 'kz-stop';
  return L.divIcon({
    className: '',
    html: `<div class="kz-hit-wrap"><div class="${cls}" style="--kz-stop-size:${visual}px"></div></div>`,
    iconSize: [hit, hit],
    iconAnchor: [hit / 2, hit / 2],
  });
}

/** Raylı sistem güzergâh kalınlığı: uzak 1.5px, orta 2px, yakın 2.5px, seçili 3px. */
function railWeight(zoom: number, selected: boolean): number {
  if (selected) return 3;
  if (zoom <= 11) return 1.5;
  if (zoom <= 14) return 2;
  return 2.5;
}

const SVG_TRAIN = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="3" width="16" height="15" rx="3"/><path d="M4 11h16"/><path d="M12 3v8"/><path d="m8 19-2 3"/><path d="m16 19 2 3"/><circle cx="8.5" cy="14.5" r="1"/><circle cx="15.5" cy="14.5" r="1"/></svg>';
const SVG_TRAM = '<svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M8 2h8"/><path d="M12 2v3"/><rect x="4" y="5" width="16" height="13" rx="2.5"/><path d="M4 12h16"/><path d="m8 18-2 3"/><path d="m16 18 2 3"/><circle cx="8.5" cy="15" r="1"/><circle cx="15.5" cy="15" r="1"/></svg>';

function marmarayStationIcon(selected: boolean, hitPx: number, detailed: boolean) {
  const inner = detailed
    ? `<div class="kz-marmaray-badge${selected ? ' kz-marmaray-dot--selected' : ''}">${SVG_TRAIN}</div>`
    : `<div class="kz-marmaray-dot${selected ? ' kz-marmaray-dot--selected' : ''}"></div>`;
  return L.divIcon({
    className: '',
    html: `<div class="kz-station-hit">${inner}</div>`,
    iconSize: [hitPx, hitPx],
    iconAnchor: [hitPx / 2, hitPx / 2],
  });
}

function metroStationIcon(station: MetroStation, selected: boolean, hitPx: number, detailed: boolean) {
  if (station.marmarayTransfer) {
    return L.divIcon({
      className: '',
      html: `<div class="kz-station-hit"><div class="kz-metro-transfer${selected ? ' kz-metro-transfer--selected' : ''}" title="Marmaray Aktarma">⇄</div></div>`,
      iconSize: [hitPx, hitPx],
      iconAnchor: [hitPx / 2, hitPx / 2],
    });
  }
  const inner = detailed
    ? `<div class="kz-metro-badge${selected ? ' kz-metro-dot--selected' : ''}">M</div>`
    : `<div class="kz-metro-dot${selected ? ' kz-metro-dot--selected' : ''}"></div>`;
  return L.divIcon({
    className: '',
    html: `<div class="kz-station-hit">${inner}</div>`,
    iconSize: [hitPx, hitPx],
    iconAnchor: [hitPx / 2, hitPx / 2],
  });
}

function railStationIcon(color: string, selected: boolean, hitPx: number, detailed: boolean, hasTransfer = false) {
  if (hasTransfer && detailed) {
    return L.divIcon({
      className: '',
      html: `<div class="kz-station-hit"><div class="kz-metro-transfer${selected ? ' kz-metro-transfer--selected' : ''}" style="border-color:${color};color:${color};box-shadow:0 0 0 2px #FFFFFF,0 2px 6px rgba(0,0,0,.3)" title="Aktarma İstasyonu">⇄</div></div>`,
      iconSize: [hitPx, hitPx],
      iconAnchor: [hitPx / 2, hitPx / 2],
    });
  }
  const inner = detailed
    ? `<div class="kz-rail-badge${selected ? ' kz-rail-dot--selected' : ''}" style="background:${color}">${SVG_TRAM}</div>`
    : `<div class="kz-rail-dot${selected ? ' kz-rail-dot--selected' : ''}" style="background:${color}"></div>`;
  return L.divIcon({
    className: '',
    html: `<div class="kz-station-hit">${inner}</div>`,
    iconSize: [hitPx, hitPx],
    iconAnchor: [hitPx / 2, hitPx / 2],
  });
}

/** Leaflet + OpenFreeMap (MapLibre GL) + Zoom bazlı durak gösterimi + Raylı sistem katmanları. */
export default function MapCanvas(p: MapCanvasProps) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.Layer | null>(null);
  const baseAttrRef = useRef<string | null>(null);
  const layers = useRef<{
    marmarayLines?: L.LayerGroup;
    metroLines?: L.LayerGroup;
    railLines?: L.LayerGroup;
    lines?: L.LayerGroup;
    marmarayStations?: L.LayerGroup;
    metroStations?: L.LayerGroup;
    railStations?: L.LayerGroup;
    stops?: L.LayerGroup;
    biz?: L.LayerGroup;
    buses?: L.LayerGroup;
    user?: L.LayerGroup;
  }>({});
  const firstUser = useRef(true);
  const lastFitKey = useRef<string | undefined>(undefined);
  const lastFocusKey = useRef<string | undefined>(undefined);

  const cbRef = useRef(p);
  cbRef.current = p;

  const profile = useMapInteractionProfile();
  const profileRef = useRef(profile);
  profileRef.current = profile;

  const isDraggingRef = useRef(false);
  const lastDragEndRef = useRef(0);

  const [baseMap, setBaseMap] = useState<BaseMapId>(p.defaultBaseMap ?? DEFAULT_MAP_PROVIDER);
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [currentZoom, setCurrentZoom] = useState<number>(p.zoom ?? 15);
  const [nearbyStopChoices, setNearbyStopChoices] = useState<MapStop[] | null>(null);
  const stopMinZoom = p.stopMinZoom ?? profile.stopMinZoom;

  // Harita kurulumu
  useEffect(() => {
    if (!el.current || map.current) return;
    let boundsTimer: ReturnType<typeof setTimeout> | null = null;

    const m = L.map(el.current, {
      center: [p.center.lat, p.center.lng],
      zoom: p.zoom ?? 15,
      minZoom: 8,
      maxZoom: 19,
      zoomControl: false,
      dragging: p.interactive !== false,
      scrollWheelZoom: p.interactive !== false,
      attributionControl: true,
    });
    L.control.zoom({ position: 'topright' }).addTo(m);
    m.attributionControl.setPrefix(false);

    layers.current.marmarayLines = L.layerGroup().addTo(m);
    layers.current.metroLines = L.layerGroup().addTo(m);
    layers.current.railLines = L.layerGroup().addTo(m);
    layers.current.lines = L.layerGroup().addTo(m);
    layers.current.marmarayStations = L.layerGroup().addTo(m);
    layers.current.metroStations = L.layerGroup().addTo(m);
    layers.current.railStations = L.layerGroup().addTo(m);
    layers.current.stops = L.layerGroup().addTo(m);
    layers.current.biz = L.layerGroup().addTo(m);
    layers.current.buses = L.layerGroup().addTo(m);
    layers.current.user = L.layerGroup().addTo(m);

    const emitBounds = () => {
      if (boundsTimer) clearTimeout(boundsTimer);
      boundsTimer = setTimeout(() => {
        if (!map.current) return;
        const z = m.getZoom();
        setCurrentZoom(z);
        const b = m.getBounds();
        cbRef.current.onBoundsChange?.({
          south: b.getSouth(),
          west: b.getWest(),
          north: b.getNorth(),
          east: b.getEast(),
          zoom: z,
        });
      }, 220);
    };

    m.on('dragstart', () => {
      isDraggingRef.current = true;
      setNearbyStopChoices(null);
    });
    m.on('dragend', () => {
      isDraggingRef.current = false;
      lastDragEndRef.current = Date.now();
    });
    m.on('moveend zoomend', emitBounds);
    m.on('zoomend', () => {
      setCurrentZoom(m.getZoom());
      setNearbyStopChoices(null);
    });
    m.on('click', (e: L.LeafletMouseEvent) => {
      if (isDraggingRef.current || Date.now() - lastDragEndRef.current < profileRef.current.dragGuardMs) return;
      setNearbyStopChoices(null);
      cbRef.current.onMapClick?.({ lat: e.latlng.lat, lng: e.latlng.lng });
    });

    map.current = m;
    setCurrentZoom(m.getZoom());
    emitBounds();

    // Üst menü gizlenip harita yüksekliği değiştiğinde Leaflet + MapLibre boyutunu anında güncelle
    const ro = typeof ResizeObserver !== 'undefined' && el.current
      ? new ResizeObserver(() => {
          m.invalidateSize({ animate: false });
        })
      : null;
    if (ro && el.current) ro.observe(el.current);

    return () => {
      ro?.disconnect();
      if (boundsTimer) clearTimeout(boundsTimer);
      m.remove();
      map.current = null;
      baseLayerRef.current = null;
      baseAttrRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Altlık harita katmanı değişimi (üstteki tüm ulaşım katmanları korunur)
  useEffect(() => {
    const m = map.current;
    if (!m) return;
    if (baseLayerRef.current) {
      m.removeLayer(baseLayerRef.current);
      baseLayerRef.current = null;
    }
    if (baseAttrRef.current) {
      m.attributionControl.removeAttribution(baseAttrRef.current);
      baseAttrRef.current = null;
    }
    const { layer, attribution } = createBaseLayer(baseMap);
    layer.addTo(m);
    if (attribution) {
      m.attributionControl.addAttribution(attribution);
      baseAttrRef.current = attribution;
    }
    if ('bringToBack' in layer && typeof (layer as any).bringToBack === 'function') {
      (layer as any).bringToBack();
    }
    const glMap = (layer as any).getMaplibreMap?.();
    let loaded = false;
    if (glMap) {
      glMap.on('load', () => {
        loaded = true;
      });
      glMap.on('error', (ev: any) => {
        const msg = ev?.error?.message || '';
        console.warn('[MapCanvas] OpenFreeMap hatası:', msg || ev);
        if (!loaded && baseLayerRef.current === layer) {
          setBaseMap('osm');
        }
      });
    }
    baseLayerRef.current = layer;
  }, [baseMap]);

  // Marmaray demiryolu güzergâhı (ince, kesintisiz #7C3AED) ve istasyonlar
  useEffect(() => {
    const lg = layers.current.marmarayLines;
    const sg = layers.current.marmarayStations;
    if (!lg || !sg) return;
    lg.clearLayers();
    sg.clearLayers();

    const mData = p.marmaray;
    if (!mData || mData.visible === false) return;

    const w = railWeight(currentZoom, Boolean(mData.selectedStationId));
    for (const seg of mData.lines) {
      if (seg.length < 2) continue;
      // İnce beyaz kenarlık + kesintisiz mor hat
      L.polyline(seg, {
        color: '#FFFFFF',
        weight: w + 1.5,
        opacity: 0.78,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(lg);
      L.polyline(seg, {
        color: COLORS.marmaray,
        weight: w,
        opacity: 0.95,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(lg);
    }

    const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
    for (const st of mData.stations) {
      const selected = mData.selectedStationId === st.id;
      const pos = st.displayCoordinates ?? st;
      const detailed = currentZoom >= 13;
      const mk = L.marker([pos.lat, pos.lng], {
        icon: marmarayStationIcon(selected, profile.stationHitPx, detailed),
        zIndexOffset: selected ? 750 : 450,
        title: `${st.name} (Marmaray)`,
      });
      if (canHover) {
        mk.bindTooltip(`<b>${esc(st.name)}</b> · Marmaray`, {
          direction: 'top',
          offset: [0, -7],
          className: 'kz-marmaray-tip',
        });
      }
      mk.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (isDraggingRef.current || Date.now() - lastDragEndRef.current < profileRef.current.dragGuardMs) return;
        setNearbyStopChoices(null);
        cbRef.current.onMarmarayStationClick?.(st);
      });
      mk.addTo(sg);
    }
  }, [p.marmaray, currentZoom, profile.stationHitPx]);

  // Gebze OSB – Darıca Sahil Metro Hattı (kesikli #BE185D, yapım aşamasında)
  useEffect(() => {
    const lg = layers.current.metroLines;
    const sg = layers.current.metroStations;
    if (!lg || !sg) return;
    lg.clearLayers();
    sg.clearLayers();

    const mData = p.metro;
    if (!mData || mData.visible === false) return;

    const w = railWeight(currentZoom, Boolean(mData.selectedStationId));
    for (const seg of mData.lines) {
      if (seg.length < 2) continue;
      L.polyline(seg, {
        color: '#FFFFFF',
        weight: w + 1.5,
        opacity: 0.78,
        dashArray: '6 5',
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(lg);
      L.polyline(seg, {
        color: COLORS.metro,
        weight: w,
        opacity: 0.95,
        dashArray: '6 5',
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(lg);
    }

    const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
    for (const st of mData.stations) {
      const selected = mData.selectedStationId === st.id;
      const pos = st.displayCoordinates ?? st;
      const detailed = currentZoom >= 13;
      const mk = L.marker([pos.lat, pos.lng], {
        icon: metroStationIcon(st, selected, profile.stationHitPx, detailed),
        zIndexOffset: st.marmarayTransfer ? 780 : selected ? 760 : 480,
        title: `${st.name} (Gebze–Darıca Metrosu · Yapım aşamasında)`,
      });
      if (canHover) {
        const label = st.marmarayTransfer ? `${st.name} ⇄` : st.name;
        mk.bindTooltip(`<b>${esc(label)}</b> · Yapım aşamasında`, {
          direction: 'top',
          offset: [0, -8],
          className: 'kz-metro-tip',
        });
      }
      mk.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        if (isDraggingRef.current || Date.now() - lastDragEndRef.current < profileRef.current.dragGuardMs) return;
        setNearbyStopChoices(null);
        cbRef.current.onMetroStationClick?.(st);
      });
      mk.addTo(sg);
    }
  }, [p.metro, currentZoom, profile.stationHitPx]);

  // Genel raylı sistem katmanları (Akçaray ve ileride eklenecek diğer şehirlerin metro/tramvay ağları)
  useEffect(() => {
    const lg = layers.current.railLines;
    const sg = layers.current.railStations;
    if (!lg || !sg) return;
    lg.clearLayers();
    sg.clearLayers();

    const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
    for (const item of p.railNetworks ?? []) {
      if (item.visible === false) continue;
      const net = item.network;
      const dashArray = net.dashed ? '6 5' : undefined;
      const w = railWeight(currentZoom, Boolean(item.selectedStationId));
      for (const seg of net.segments) {
        if (seg.length < 2) continue;
        L.polyline(seg, {
          color: '#FFFFFF',
          weight: w + 1.5,
          opacity: 0.78,
          dashArray,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(lg);
        L.polyline(seg, {
          color: net.color,
          weight: w,
          opacity: 0.96,
          dashArray,
          lineCap: 'round',
          lineJoin: 'round',
          interactive: false,
        }).addTo(lg);
      }

      for (const st of net.stations) {
        const selected = item.selectedStationId === st.id;
        const pos = st.displayCoordinates ?? st;
        const detailed = currentZoom >= 13;
        const hasTransfer = (st.transfers?.length ?? 0) > 0;
        const mk = L.marker([pos.lat, pos.lng], {
          icon: railStationIcon(net.color, selected, profile.stationHitPx, detailed, hasTransfer),
          zIndexOffset: selected ? 760 : 470,
          title: `${st.name} (${net.shortName})`,
        });
        if (canHover) {
          const lineList = st.lines.length ? ` · ${st.lines.join(', ')}` : '';
          mk.bindTooltip(`<b>${esc(st.name)}</b>${esc(lineList)}`, {
            direction: 'top',
            offset: [0, -7],
            className: 'kz-rail-tip',
          });
        }
        mk.on('click', (e) => {
          L.DomEvent.stopPropagation(e);
          if (isDraggingRef.current || Date.now() - lastDragEndRef.current < profileRef.current.dragGuardMs) return;
          setNearbyStopChoices(null);
          cbRef.current.onRailStationClick?.(net, st);
        });
        mk.addTo(sg);
      }
    }
  }, [p.railNetworks, currentZoom, profile.stationHitPx]);

  // Otobüs güzergâh & yürüyüş çizgileri (kontrast dış kenarlıklı)
  useEffect(() => {
    const g = layers.current.lines;
    if (!g) return;
    g.clearLayers();
    for (const l of p.lines ?? []) {
      if (l.points.length < 2) continue;
      const w = l.weight ?? 4;
      const op = l.dimmed ? 0.25 : 0.92;
      if (l.casing !== false && !l.dimmed) {
        L.polyline(l.points, {
          color: '#FFFFFF',
          weight: w + 4,
          opacity: 0.9,
          lineCap: 'round',
          lineJoin: 'round',
          dashArray: l.dashed ? '6 8' : undefined,
          interactive: false,
        }).addTo(g);
      }
      L.polyline(l.points, {
        color: l.color,
        weight: l.dimmed ? Math.max(2, w - 1) : w,
        opacity: op,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: l.dashed ? '6 8' : undefined,
        interactive: false,
      }).addTo(g);
    }
  }, [p.lines]);

  // Otobüs durakları: alwaysVisible olanlar (seçili hat/durak) her zoom'da, diğerleri zoom >= stopMinZoom iken gösterilir
  useEffect(() => {
    const g = layers.current.stops;
    const m = map.current;
    if (!g || !m) return;
    g.clearLayers();

    const canHover = typeof window !== 'undefined' && window.matchMedia('(hover: hover)').matches;
    const visibleStops = (p.stops ?? []).filter((s) => s.alwaysVisible || currentZoom >= stopMinZoom);

    for (const s of visibleStops) {
      const mk = L.marker([s.lat, s.lng], {
        icon: stopIcon(s, profile),
        zIndexOffset: s.selected ? 650 : s.highlighted ? 350 : 150,
        title: s.name,
      });

      if (!cbRef.current.onStopHover && !cbRef.current.onStopClick) {
        mk.bindTooltip(`<b>${esc(s.name)}</b><br/><small>Durak ${esc(s.id)}${s.subtitle ? ' · ' + esc(s.subtitle) : ''}</small>`);
      }

      mk.on('click', (e: L.LeafletMouseEvent) => {
        L.DomEvent.stopPropagation(e);
        if (isDraggingRef.current || Date.now() - lastDragEndRef.current < profileRef.current.dragGuardMs) return;

        // Çakışan yakın durak kontrolü (ekran piksel mesafesi — latLngToContainerPoint her zaman tutarlıdır)
        const clickPt = m.latLngToContainerPoint([s.lat, s.lng]);
        const radius = profileRef.current.overlapRadiusPx;
        const candidates = visibleStops
          .map((cand) => {
            const pt = m.latLngToContainerPoint([cand.lat, cand.lng]);
            return { stop: cand, dist: Math.hypot(pt.x - clickPt.x, pt.y - clickPt.y) };
          })
          .filter((x) => x.dist <= radius)
          .sort((a, b) => a.dist - b.dist);

        if (candidates.length > 1) {
          setNearbyStopChoices(candidates.slice(0, 6).map((x) => x.stop));
          return;
        }
        setNearbyStopChoices(null);
        const winner = candidates[0]?.stop ?? s;
        cbRef.current.onStopClick?.(winner.id);
      });

      if (canHover) {
        mk.on('mouseover', () => cbRef.current.onStopHover?.(s.id));
        mk.on('mouseout', () => cbRef.current.onStopHover?.(null));
      }

      mk.addTo(g);
    }
  }, [p.stops, currentZoom, stopMinZoom, profile]);

  // Canlı otobüs işaretçileri (zoom eşiğinden bağımsız, her zaman görünür)
  useEffect(() => {
    const g = layers.current.buses;
    if (!g) return;
    g.clearLayers();
    for (const b of p.buses ?? []) {
      const mk = L.marker([b.lat, b.lng], {
        icon: busIcon(b),
        zIndexOffset: b.selected ? 1400 : b.dimmed ? 800 : 1000,
        title: b.title ?? b.code,
      }).bindTooltip(esc(b.title ?? b.code), { direction: 'top', offset: [0, -14] });
      mk.on('click', (e) => {
        L.DomEvent.stopPropagation(e);
        cbRef.current.onBusClick?.(b);
      });
      mk.addTo(g);
    }
  }, [p.buses]);

  // İşletmeler katmanı
  useEffect(() => {
    const g = layers.current.biz;
    if (!g) return;
    g.clearLayers();
    for (const b of p.businesses ?? []) {
      L.marker([b.lat, b.lng], {
        icon: L.divIcon({ className: '', html: '<div class="kz-biz"></div>', iconSize: [18, 18], iconAnchor: [9, 9] }),
      })
        .bindTooltip(`${b.sponsored ? '<span style="color:#D97706;font-weight:700">Sponsorlu</span><br/>' : ''}<b>${esc(b.name)}</b>`)
        .addTo(g);
    }
  }, [p.businesses]);

  // Kullanıcı GPS konumu ve manuel yürüyüş başlangıç noktası
  useEffect(() => {
    const g = layers.current.user;
    if (!g || !map.current) return;
    g.clearLayers();
    if (p.user) {
      if (p.user.accuracy && p.user.accuracy < 500) {
        L.circle([p.user.lat, p.user.lng], { radius: p.user.accuracy, color: '#2563EB', weight: 1, fillOpacity: 0.08 }).addTo(g);
      }
      L.marker([p.user.lat, p.user.lng], {
        icon: L.divIcon({ className: '', html: '<div class="kz-user"></div>', iconSize: [16, 16], iconAnchor: [8, 8] }),
        zIndexOffset: 2000,
        title: 'Konumunuz',
      }).addTo(g);
      if (firstUser.current && !p.fitKey) {
        firstUser.current = false;
        map.current.setView([p.user.lat, p.user.lng], Math.max(map.current.getZoom(), 15));
      }
    }
    if (p.manualOrigin) {
      L.marker([p.manualOrigin.lat, p.manualOrigin.lng], {
        icon: L.divIcon({
          className: '',
          html: '<div style="width:16px;height:16px;border-radius:9999px;background:#2563EB;border:3px solid #fff;box-shadow:0 0 0 3px rgba(37,99,235,.3)"></div>',
          iconSize: [16, 16],
          iconAnchor: [8, 8],
        }),
        zIndexOffset: 2100,
        title: 'Başlangıç noktası',
      })
        .bindTooltip('Başlangıç', { direction: 'top', offset: [0, -8] })
        .addTo(g);
    }
    for (const tp of p.tripPoints ?? []) {
      const cfg =
        tp.role === 'origin'
          ? { bg: '#064E3B', text: 'A', tip: `Başlangıç: ${tp.label}` }
          : tp.role === 'destination'
            ? { bg: '#DC2626', text: 'B', tip: `Hedef: ${tp.label}` }
            : tp.role === 'transfer'
              ? { bg: '#D97706', text: '⇄', tip: `Aktarma: ${tp.label}` }
              : tp.role === 'board'
                ? { bg: '#1EA9BD', text: '↑', tip: `Biniş: ${tp.label}` }
                : { bg: '#006633', text: '↓', tip: `İniş: ${tp.label}` };
      L.marker([tp.lat, tp.lng], {
        icon: L.divIcon({
          className: '',
          html: `<div style="width:22px;height:22px;border-radius:9999px;background:${cfg.bg};color:#fff;border:2.5px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center;font:800 11px/1 system-ui">${cfg.text}</div>`,
          iconSize: [22, 22],
          iconAnchor: [11, 11],
        }),
        zIndexOffset: 2200,
        title: cfg.tip,
      })
        .bindTooltip(esc(cfg.tip), { direction: 'top', offset: [0, -10] })
        .addTo(g);
    }
  }, [p.user, p.manualOrigin, p.tripPoints, p.fitKey]);

  // Yalnızca fitKey değiştiğinde fitBounds (canlı veri güncellemelerinde zoom/pan korunur)
  useEffect(() => {
    if (!map.current || !p.fitKey || p.fitKey === lastFitKey.current || !p.fitPoints?.length) return;
    lastFitKey.current = p.fitKey;
    map.current.fitBounds(L.latLngBounds(p.fitPoints), { padding: [36, 36], maxZoom: 16 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.fitKey]);

  // Yalnızca focusTarget.key değiştiğinde tek noktaya odaklan (canlı yenilemede zoom bozulmaz)
  useEffect(() => {
    const ft = p.focusTarget;
    if (!map.current || !ft || ft.key === lastFocusKey.current) return;
    lastFocusKey.current = ft.key;
    map.current.setView([ft.lat, ft.lng], ft.zoom ?? 16, { animate: true });
  }, [p.focusTarget]);

  const locate = () => {
    if (p.user && map.current) map.current.setView([p.user.lat, p.user.lng], 16);
    p.onLocate?.();
  };

  return (
    <div className={`relative ${p.pickingOrigin ? 'cursor-crosshair' : ''} ${p.className ?? ''}`}>
      <div ref={el} className={`absolute inset-0 ${p.pickingOrigin ? '[&_.leaflet-grab]:!cursor-crosshair' : ''}`} role="application" aria-label="Harita" />

      {/* Çakışan yakın duraklar için kompakt seçim listesi (yanlış durağın otomatik seçilmesini önler) */}
      {nearbyStopChoices && nearbyStopChoices.length > 1 && (
        <div
          role="dialog"
          aria-label="Yakın durak seçimi"
          className="pointer-events-auto card absolute bottom-16 left-1/2 z-[680] w-[78vw] max-w-[300px] -translate-x-1/2 overflow-hidden shadow-lg"
        >
          <div className="flex items-center justify-between border-b border-line bg-page px-3 py-2 text-xs font-bold text-ink">
            <span className="flex items-center gap-1.5">
              <MapPin size={13} className="text-brand" /> Durak seçin ({nearbyStopChoices.length})
            </span>
            <button
              type="button"
              onClick={() => setNearbyStopChoices(null)}
              aria-label="Durak seçimini kapat"
              className="grid size-6 place-items-center rounded-full text-muted hover:bg-white hover:text-ink"
            >
              <X size={14} />
            </button>
          </div>
          <ul className="max-h-52 divide-y divide-line overflow-y-auto">
            {nearbyStopChoices.map((st) => (
              <li key={st.id}>
                <button
                  type="button"
                  onClick={() => {
                    setNearbyStopChoices(null);
                    cbRef.current.onStopClick?.(st.id);
                  }}
                  className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs hover:bg-mint"
                >
                  <span className="truncate font-semibold text-ink">{st.name}</span>
                  <span className="shrink-0 text-[11px] tabular-nums text-muted">{st.id}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {p.showBaseSwitcher && (
        <div className="absolute bottom-20 right-2.5 z-[650] flex flex-col items-end gap-1.5">
          {switcherOpen && (
            <div className="card w-52 p-1.5 text-xs shadow-sm" role="menu" aria-label="Harita türü">
              <p className="px-2 py-1 font-semibold text-muted">Harita türü</p>
              {MAP_PROVIDERS.map((bm) => (
                <button
                  key={bm.id}
                  role="menuitemradio"
                  aria-checked={baseMap === bm.id}
                  onClick={() => {
                    setBaseMap(bm.id);
                    setSwitcherOpen(false);
                  }}
                  className={`flex w-full flex-col rounded-lg px-2 py-1.5 text-left ${
                    baseMap === bm.id ? 'bg-mint text-brand' : 'hover:bg-page'
                  }`}
                >
                  <span className="font-semibold">{bm.label}</span>
                  <span className="text-[10px] text-muted">{bm.desc}</span>
                </button>
              ))}
            </div>
          )}
          <button
            onClick={() => setSwitcherOpen((o) => !o)}
            className={`grid size-10 place-items-center rounded-lg border bg-white ${
              switcherOpen ? 'border-brand text-brand' : 'border-line text-ink'
            }`}
            aria-label="Harita katmanı seç"
            aria-expanded={switcherOpen}
            title="Harita katmanı"
          >
            <Layers size={19} />
          </button>
        </div>
      )}

      <button
        onClick={locate}
        className="absolute bottom-6 right-2.5 z-[650] grid size-10 place-items-center rounded-lg border border-line bg-white text-brand"
        aria-label="Konumuma dön"
        title="Konumuma dön"
      >
        <LocateFixed size={20} />
      </button>
    </div>
  );
}
