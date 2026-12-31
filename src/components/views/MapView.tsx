'use client';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Bus, Clock, Construction, Footprints, Info, MapPin, Navigation, Route, SlidersHorizontal, Store, TrainFront, TramFront, X } from 'lucide-react';
import type { Arrival, Business, LatLng, OperatorKind, RouteDetail, RouteSummary, Stop, Vehicle } from '@/lib/types';
import type { RailNetwork, RailStation } from '@/lib/rail';
import type { SearchResultItem } from '@/app/api/search/route';
import type { TripMode, TripPlanResponse, TripPoint } from '@/lib/trip';
import { APP, DEFAULT_REGION } from '@/config/app';
import { DEFAULT_REGIONAL_BUS_GROUP, type RegionalBusGroup } from '@/config/regional-groups';
import marmarayRaw from '@/data/marmaray.json';
import metroRaw from '@/data/metro.json';
import akcarayRaw from '@/data/akcaray.json';
import { useFavorites, type FavoriteShortcut } from '@/hooks/useFavorites';
import { useLivePoll } from '@/hooks/useLivePoll';
import { useLocation } from '@/hooks/useLocation';
import { useMapInteractionProfile } from '@/hooks/useMapInteractionProfile';
import { useStoredState } from '@/hooks/useStoredState';
import { useWalkRoute } from '@/hooks/useWalkRoute';
import { useViewportStops } from '@/hooks/useViewportStops';
import {
  Map as TransitMap,
  type MapBus,
  type MapLine,
  type MapStop,
  type MarmarayLayerData,
  type MarmarayStation,
  type MetroLayerData,
  type MetroStation,
  type RailNetworkLayer,
} from '@/components/map/Map';
import { SearchBar } from '@/components/map/SearchBar';
import { QuickAccessBar } from '@/components/map/QuickAccessBar';
import { ShortcutModal } from '@/components/map/ShortcutModal';
import { TripPlannerPanel } from '@/components/map/TripPlannerPanel';
import { StopDrawer } from '@/components/map/StopDrawer';
import { StationInfoCard } from '@/components/map/StationInfoCard';
import { MetroStationCard } from '@/components/map/MetroStationCard';
import { RailStationCard } from '@/components/map/RailStationCard';
import { LiveStatus } from '@/components/transit/LiveStatus';
import { OperatorLegend, RouteBadge } from '@/components/transit/RouteBadge';
import { SchedulePanel } from '@/components/transit/SchedulePanel';
import { formatDistance, osmDirectionsUrl } from '@/lib/geo';

const MARMARAY = {
  lines: marmarayRaw.lines as [number, number][][],
  stations: marmarayRaw.stations as MarmarayStation[],
};

const METRO = {
  name: metroRaw.name,
  lengthKm: metroRaw.lengthKm,
  stationCount: metroRaw.stationCount,
  lines: metroRaw.lines as [number, number][][],
  stations: metroRaw.stations as MetroStation[],
};

const AKCARAY = akcarayRaw as unknown as RailNetwork;

const KINDS: { id: OperatorKind; label: string }[] = [
  { id: 'ulasimpark', label: 'UlaşımPark' },
  { id: 'kooperatif', label: 'Kooperatif' },
  { id: 'unknown', label: 'Diğer' },
];

/** Gerçek headSign metnini (ör. "KİRAZPINAR - BAYRAMOĞLU" veya "BAYRAMOĞLU-KİRAZPINAR") okunaklı yön başlığına dönüştürür. */
function formatDirectionHeading(headSign: string): string {
  const clean = (headSign || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s*[-–—]\s*/).filter(Boolean);
  const titleTr = (s: string) =>
    s
      .split(/\s+/)
      .map((w) => {
        if (/^(OSB|SGK|SSK|GTÜ|TCDD|A\.Ş\.)$/i.test(w)) return w.toLocaleUpperCase('tr-TR');
        const lower = w.toLocaleLowerCase('tr-TR');
        return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
      })
      .join(' ');
  return parts.length >= 2 ? parts.map(titleTr).join(' → ') : titleTr(clean);
}

/**
 * Ana sayfa (/) ve tam ekran harita (/harita) için ortak harita merkezli görünüm.
 * - Varsayılan açılış: "Kirazpınar Otobüsleri" hızlı erişim sekmesi (tüm aktif Kirazpınar araçları, güzergâh çizgisi yok, otomatik durak yok).
 * - Hat seçimi (`routeCode`) ve durak seçimi (`selectedStop`) bağımsız state'lerle yönetilir.
 * - "Durağa git" modu: yaya rotası (OpenRouteService) + otobüse yetişme tahmini + manuel başlangıç seçimi.
 */
export function MapView() {
  const searchParams = useSearchParams();
  const { position, request } = useLocation();
  const fav = useFavorites();
  const interaction = useMapInteractionProfile();

  // Katman açma/kapatma (Marmaray/Akçaray/Metro görünürlüğü kullanıcı kontrolündedir)
  // Duraklar görünürlüğü cihaza özel (localStorage) kalıcı saklanır; kullanıcı tekrar basana kadar kapalı kalır.
  const [stopsVisible, setStopsVisible, stopsPrefReady] = useStoredState<boolean>('kz:map:stopsVisible', true);
  const [layers, setLayers] = useState({ buses: true, routes: true, akcaray: true, marmaray: true, metro: true, biz: true });
  const [kinds, setKinds] = useState<OperatorKind[]>([]);

  // Aktif bölgesel otobüs grubu (varsayılan: Kirazpınar Otobüsleri) ve aktif hızlı erişim sekmesi
  const [activeRegionalGroup, setActiveRegionalGroup] = useState<RegionalBusGroup>(DEFAULT_REGIONAL_BUS_GROUP);
  const [activeQuickId, setActiveQuickId] = useState<string | null>(DEFAULT_REGIONAL_BUS_GROUP.id);

  // --- BAĞIMSIZ STATE 1: Hat odaklı takip ---
  const [routeCode, setRouteCode] = useState<string>('');
  const [selectedDirection, setSelectedDirection] = useState<string | null>(null);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(null);
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [routeDetail, setRouteDetail] = useState<RouteDetail | null>(null);
  const [routeScheduleOpen, setRouteScheduleOpen] = useState(false);
  /** Canlı otobüse tıklandığında otomatik zoom out (fitBounds) yapılmasın; yalnızca arama/favori seçiminde sığdır. */
  const [autoFitRoute, setAutoFitRoute] = useState(true);

  // --- BAĞIMSIZ STATE 2: Durak odaklı takip ---
  const [selectedStop, setSelectedStop] = useState<Stop | null>(null);
  const [stopArrivals, setStopArrivals] = useState<Arrival[]>([]);

  // --- DURAĞA ULAŞMA MODU ("Durağa git") ---
  const [goToStopMode, setGoToStopMode] = useState(false);
  const [walkTarget, setWalkTarget] = useState<(LatLng & { name: string }) | null>(null);
  const [manualOrigin, setManualOrigin] = useState<LatLng | null>(null);
  const [pickingOrigin, setPickingOrigin] = useState(false);

  // Raylı sistem istasyon seçimi + tek seferlik odaklama hedefi
  const [selectedStation, setSelectedStation] = useState<MarmarayStation | null>(null);
  const [selectedMetroStation, setSelectedMetroStation] = useState<MetroStation | null>(null);
  const [selectedRail, setSelectedRail] = useState<{ network: RailNetwork; station: RailStation } | null>(null);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number; key: string } | null>(null);

  // Kısayol ekleme / düzenleme modalı, harita sembol bilgi penceresi ve tam ekran (üst menü + arama gizleme)
  const [shortcutModal, setShortcutModal] = useState<'add' | 'manage' | null>(null);
  const [legendOpen, setLegendOpen] = useState(false);
  const [chromeHidden, setChromeHidden] = useState(false);

  // --- UÇTAN UCA YOLCULUK PLANLAMA ("Yol tarifi") ---
  const [tripOpen, setTripOpen] = useState(false);
  const [tripFrom, setTripFrom] = useState<TripPoint | null>(null);
  const [tripTo, setTripTo] = useState<TripPoint | null>(null);
  const [tripMode, setTripMode] = useState<TripMode>('transit');
  const [tripDepartureTime, setTripDepartureTime] = useState<string | null>(null);
  const [tripPicking, setTripPicking] = useState<'from' | 'to' | null>(null);
  const [tripPlan, setTripPlan] = useState<TripPlanResponse | null>(null);
  const [tripAltIdx, setTripAltIdx] = useState(0);
  const [tripActive, setTripActive] = useState(false);
  const [tripStepIdx, setTripStepIdx] = useState(0);
  const [tripLoading, setTripLoading] = useState(false);
  const [tripError, setTripError] = useState<string | null>(null);

  useEffect(() => {
    window.dispatchEvent(new CustomEvent('kz-chrome-toggle', { detail: { hidden: chromeHidden } }));
  }, [chromeHidden]);

  useEffect(() => {
    return () => {
      window.dispatchEvent(new CustomEvent('kz-chrome-toggle', { detail: { hidden: false } }));
    };
  }, []);

  const viewport = useViewportStops(interaction.stopMinZoom);
  const viewportStops = viewport.stops;

  const [panel, setPanel] = useState(false);
  const [businesses] = useState<Business[]>([]);

  useEffect(() => {
    fetch('/api/routes').then((r) => r.json()).then((j) => setRoutes(j.routes ?? [])).catch(() => {});
  }, []);

  // Seçili hat detayı (duraklar + yönler + 4 aşamalı güzergâh)
  useEffect(() => {
    setRouteDetail(null);
    if (!routeCode) return;
    const c = new AbortController();
    fetch(`/api/routes/${encodeURIComponent(routeCode)}`, { signal: c.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: RouteDetail | null) => {
        if (!d) return;
        setRouteDetail(d);
        setSelectedDirection((prev) => (prev && d.directions.some((x) => x.direction === prev) ? prev : d.directions[0]?.direction ?? null));
      })
      .catch(() => {});
    return () => c.abort();
  }, [routeCode]);

  // Tüm aktif takipleri temizle (raylı sistem katman görünürlüğüne dokunmaz)
  const resetAllTracking = useCallback(() => {
    setRouteCode('');
    setRouteDetail(null);
    setRouteScheduleOpen(false);
    setSelectedDirection(null);
    setSelectedBusId(null);
    setSelectedStop(null);
    setStopArrivals([]);
    setSelectedStation(null);
    setSelectedMetroStation(null);
    setSelectedRail(null);
    setGoToStopMode(false);
    setWalkTarget(null);
    setManualOrigin(null);
    setPickingOrigin(false);
    setTripOpen(false);
    setTripPicking(null);
    setTripPlan(null);
    setTripActive(false);
    setTripStepIdx(0);
    setTripError(null);
  }, []);

  const runTripPlan = useCallback(async () => {
    if (!tripFrom || !tripTo) return;
    setTripLoading(true);
    setTripError(null);
    setTripPicking(null);
    try {
      const r = await fetch('/api/trip', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          from: tripFrom,
          to: tripTo,
          mode: tripMode,
          departureTime: tripDepartureTime,
        }),
      });
      const j = await r.json();
      if (!r.ok) {
        setTripError(j.error || 'Yolculuk planı hesaplanamadı.');
        setTripPlan(null);
      } else {
        setTripPlan(j as TripPlanResponse);
        setTripAltIdx(0);
      }
    } catch {
      setTripError('Yolculuk planlama servisine bağlanılamadı.');
      setTripPlan(null);
    } finally {
      setTripLoading(false);
    }
  }, [tripFrom, tripTo, tripMode, tripDepartureTime]);

  const openTripTo = useCallback(
    (target: TripPoint) => {
      resetAllTracking();
      setTripTo(target);
      setTripOpen(true);
      if (positionRef.current) {
        setTripFrom({ lat: positionRef.current.lat, lng: positionRef.current.lng, label: 'Konumum (GPS)' });
      } else {
        request();
      }
    },
    [resetAllTracking, request],
  );

  const toggleTripPlanner = useCallback(() => {
    if (tripOpen) {
      setTripOpen(false);
      setTripPicking(null);
      setTripPlan(null);
      setTripError(null);
      return;
    }
    resetAllTracking();
    setTripOpen(true);
    if (position && !tripFrom) {
      setTripFrom({ lat: position.lat, lng: position.lng, label: 'Konumum (GPS)' });
    }
  }, [tripOpen, resetAllTracking, position, tripFrom]);

  // Hat seçimi: yürüyüş rotası (`goToStopMode`/`walkTarget`) ve açık durak paneli (`selectedStop`) BAĞIMSIZ olarak korunur!
  const selectRoute = useCallback(
    (code: string, direction?: string | null, busId?: string | null, opts?: { fit?: boolean }) => {
      setSelectedStation(null);
      setSelectedMetroStation(null);
      setSelectedRail(null);
      setPickingOrigin(false);
      setAutoFitRoute(opts?.fit ?? true);
      setRouteCode(code);
      setRouteScheduleOpen(false);
      setSelectedDirection(direction ?? null);
      setSelectedBusId(busId ?? null);
    },
    [],
  );

  const clearRoute = useCallback(() => {
    setRouteCode('');
    setRouteDetail(null);
    setRouteScheduleOpen(false);
    setSelectedDirection(null);
    setSelectedBusId(null);
    setActiveQuickId((prev) => (prev?.startsWith('route:') ? activeRegionalGroup.id : prev));
  }, [activeRegionalGroup.id]);

  const positionRef = useRef(position);
  positionRef.current = position;
  const manualOriginRef = useRef(manualOrigin);
  manualOriginRef.current = manualOrigin;

  // Durak odakla + isteğe bağlı olarak "Durağa git" modunu etkinleştir
  const focusStop = useCallback(
    (stop: Stop, opts?: { clearExistingRoute?: boolean; enableGoTo?: boolean; quickId?: string | null }) => {
      if (opts?.clearExistingRoute) {
        setRouteCode('');
        setRouteDetail(null);
        setSelectedDirection(null);
        setSelectedBusId(null);
      }
      setSelectedStation(null);
      setSelectedMetroStation(null);
      setSelectedRail(null);
      setSelectedStop(stop);
      if (opts?.quickId !== undefined) setActiveQuickId(opts.quickId);
      setFocusTarget({ lat: stop.lat, lng: stop.lng, zoom: 16, key: `stop-${stop.id}-${Date.now()}` });
      if (opts?.enableGoTo) {
        setGoToStopMode(true);
        setWalkTarget(stop);
        if (!positionRef.current && !manualOriginRef.current) request();
      }
    },
    [request],
  );

  // URL parametreleriyle (Favoriler / Hat detay sayfasından) tek seferlik açılış: ?durak=60512, ?durak=60512&git=1, ?hat=480, ?istasyon=marmaray:gebze
  // ÖNEMLİ: Tek seferlik tüketilir ve URL'den temizlenir; böylece GPS güncellemelerinde veya panel kapatıldıktan sonra durak tekrar otomatik açılmaz.
  const queryStopId = searchParams.get('durak');
  const queryGoTo = searchParams.get('git') === '1';
  const queryRoute = searchParams.get('hat');
  const queryStation = searchParams.get('istasyon');
  const consumedQueryRef = useRef('');

  useEffect(() => {
    const qKey = `${queryRoute ?? ''}|${queryStation ?? ''}|${queryStopId ?? ''}|${queryGoTo ? '1' : '0'}`;
    if (!queryRoute && !queryStation && !queryStopId) {
      consumedQueryRef.current = '';
      return;
    }
    if (consumedQueryRef.current === qKey) return;
    consumedQueryRef.current = qKey;

    // Tek seferlik sorgu parametrelerini adres çubuğundan temizle
    if (typeof window !== 'undefined' && window.location.search) {
      window.history.replaceState(null, '', window.location.pathname);
    }

    if (queryRoute) {
      resetAllTracking();
      setActiveQuickId(`route:${queryRoute}`);
      selectRoute(queryRoute);
      return;
    }
    if (queryStation) {
      const [net, stId] = queryStation.split(':');
      if (net === 'marmaray') {
        const st = MARMARAY.stations.find((s) => s.id === stId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, marmaray: true }));
          setSelectedStation(st);
          setActiveQuickId(`rail:marmaray:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `qm-${st.id}-${Date.now()}` });
        }
      } else if (net === 'metro') {
        const st = METRO.stations.find((s) => s.id === stId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, metro: true }));
          setSelectedMetroStation(st);
          setActiveQuickId(`rail:metro:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `qmt-${st.id}-${Date.now()}` });
        }
      } else if (net === 'akcaray') {
        const st = AKCARAY.stations.find((s) => s.id === stId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, akcaray: true }));
          setSelectedRail({ network: AKCARAY, station: st });
          setActiveQuickId(`rail:akcaray:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `qa-${st.id}-${Date.now()}` });
        }
      }
      return;
    }
    if (!queryStopId || !/^\d{1,8}$/.test(queryStopId)) return;
    const ctrl = new AbortController();
    fetch(`/api/stops/${queryStopId}/arrivals`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((env) => {
        const st = env?.data?.stop;
        if (st && st.lat != null && st.lng != null) {
          focusStop(
            { id: st.id, name: st.name, lat: st.lat, lng: st.lng, inRegion: false, routeCodes: [] },
            { clearExistingRoute: true, enableGoTo: queryGoTo, quickId: `stop:${st.id}` },
          );
        }
      })
      .catch(() => {});
    return () => ctrl.abort();
  }, [queryStopId, queryGoTo, queryRoute, queryStation, resetAllTracking, selectRoute, focusStop]);

  const activeRouteDir = useMemo(() => {
    if (!routeDetail?.directions.length) return null;
    return routeDetail.directions.find((d) => d.direction === selectedDirection) ?? routeDetail.directions[0];
  }, [routeDetail, selectedDirection]);

  // Canlı araç yoklama URL'si:
  // - Hat seçiliyse: yalnızca o hattın aktif tek yönünün canlı araçları (gidiş+dönüş birlikte sorgulanmaz)
  // - Durak seçiliyse (veya Durağa git modunda durak seçiliyse): arka plan grup sorgusunu DURDUR (yalnızca StopDrawer o durağı sorgular!)
  // - Aksi halde: aktif bölgesel otobüs grubu (varsayılan: Kirazpınar Otobüsleri)
  const liveUrl = useMemo(() => {
    if (!layers.buses) return null;
    if (routeCode) {
      const dir = activeRouteDir?.direction ?? selectedDirection ?? '0';
      return `/api/routes/${encodeURIComponent(routeCode)}/vehicles?direction=${encodeURIComponent(dir)}`;
    }
    if (selectedStop) return null;
    return activeRegionalGroup.vehiclesApiUrl;
  }, [layers.buses, routeCode, activeRouteDir?.direction, selectedDirection, selectedStop, activeRegionalGroup]);

  const live = useLivePoll<Vehicle[]>(liveUrl);
  const isLive = live.env?.status === 'live' && !live.clientError;

  // Yürüyüş rotası başlangıç noktası: manuel başlangıç varsa o, yoksa izinli GPS konumu
  const walkOrigin = manualOrigin ?? position;
  const walkOriginKind: 'gps' | 'manual' | 'none' = manualOrigin ? 'manual' : position ? 'gps' : 'none';
  const walk = useWalkRoute(walkTarget ? walkOrigin : null, walkTarget);

  const stopLookup = useMemo(() => {
    const m = new Map<string, Stop>();
    for (const s of viewportStops) m.set(s.id, s);
    if (routeDetail) {
      for (const d of routeDetail.directions) {
        for (const s of d.stops) {
          if (!m.has(s.id)) m.set(s.id, { ...s, inRegion: false, routeCodes: [routeDetail.code] });
        }
      }
    }
    if (selectedStop && !m.has(selectedStop.id)) m.set(selectedStop.id, selectedStop);
    return m;
  }, [viewportStops, routeDetail, selectedStop]);

  const handleStopClick = useCallback(
    (id: string) => {
      const found = stopLookup.get(id);
      if (!found) return;
      setSelectedStation(null);
      setSelectedMetroStation(null);
      setSelectedRail(null);
      setRouteScheduleOpen(false);
      setPickingOrigin(false);
      setSelectedStop(found);
      if (goToStopMode) {
        // Hedef durak değiştiğinde yürüyüş rotası yeni durağa güncellenir; varsa seçili hat bağımsız kalır
        setWalkTarget(found);
        if (!position && !manualOrigin) request();
      }
    },
    [stopLookup, goToStopMode, position, manualOrigin, request],
  );

  // Durak panelini kapat: durak seçimi, yürüyüş rotası ve durak araçları temizlenir; aktif hat varsa KORUNUR
  const closeStopDrawer = useCallback(() => {
    setSelectedStop(null);
    setStopArrivals([]);
    setWalkTarget(null);
    setGoToStopMode(false);
    setManualOrigin(null);
    setPickingOrigin(false);
    setActiveQuickId((prev) => (prev?.startsWith('stop:') ? (routeCode ? `route:${routeCode}` : activeRegionalGroup.id) : prev));
  }, [routeCode, activeRegionalGroup.id]);

  // "Durağa git" modunu aç/kapat (bağımsız yürüyüş rotası — yalnızca kullanıcı kapattığında temizlenir)
  const toggleGoToStopMode = useCallback(() => {
    if (goToStopMode) {
      setGoToStopMode(false);
      setWalkTarget(null);
      setManualOrigin(null);
      setPickingOrigin(false);
      return;
    }
    setSelectedStation(null);
    setSelectedMetroStation(null);
    setSelectedRail(null);
    setGoToStopMode(true);
    if (!position && !manualOrigin) request();
    if (selectedStop) {
      setWalkTarget(selectedStop);
    }
  }, [goToStopMode, selectedStop, position, manualOrigin, request]);

  // Hızlı erişim: Bölgesel grup sekmesi (Kirazpınar Otobüsleri)
  const handleSelectRegionalGroup = useCallback(
    (group: RegionalBusGroup) => {
      resetAllTracking();
      setActiveRegionalGroup(group);
      setActiveQuickId(group.id);
    },
    [resetAllTracking],
  );

  // Hızlı erişim: Kullanıcının favori kısayolu seçildiğinde önceki modu temizle ve yeni seçimi aç
  const handleSelectShortcut = useCallback(
    async (s: FavoriteShortcut) => {
      const keepGoTo = goToStopMode && s.kind === 'stop';
      resetAllTracking();
      setActiveQuickId(s.id);

      if (s.kind === 'route') {
        selectRoute(s.targetId);
        return;
      }

      if (s.kind === 'stop') {
        if (s.lat != null && s.lng != null) {
          focusStop(
            { id: s.targetId, name: s.targetName, lat: s.lat, lng: s.lng, inRegion: false, routeCodes: [] },
            { clearExistingRoute: true, enableGoTo: keepGoTo, quickId: s.id },
          );
          return;
        }
        // Eski kayıtlarda lat/lng yoksa tekil durak API'sinden al
        try {
          const r = await fetch(`/api/stops/${encodeURIComponent(s.targetId)}/arrivals`);
          if (r.ok) {
            const env = await r.json();
            const st = env?.data?.stop;
            if (st && st.lat != null && st.lng != null) {
              fav.updateShortcut(s.id, { lat: st.lat, lng: st.lng, targetName: st.name || s.targetName });
              focusStop(
                { id: st.id, name: st.name || s.targetName, lat: st.lat, lng: st.lng, inRegion: false, routeCodes: [] },
                { clearExistingRoute: true, enableGoTo: keepGoTo, quickId: s.id },
              );
            }
          }
        } catch {}
        return;
      }

      if (s.kind === 'rail') {
        if (s.railNetwork === 'marmaray') {
          const st = MARMARAY.stations.find((x) => x.id === s.targetId);
          if (st) {
            setLayers((l) => ({ ...l, marmaray: true }));
            setSelectedStation(st);
            setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `fav-m-${st.id}-${Date.now()}` });
          }
        } else if (s.railNetwork === 'metro') {
          const st = METRO.stations.find((x) => x.id === s.targetId);
          if (st) {
            setLayers((l) => ({ ...l, metro: true }));
            setSelectedMetroStation(st);
            setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `fav-mt-${st.id}-${Date.now()}` });
          }
        } else if (s.railNetwork === 'akcaray') {
          const st = AKCARAY.stations.find((x) => x.id === s.targetId);
          if (st) {
            setLayers((l) => ({ ...l, akcaray: true }));
            setSelectedRail({ network: AKCARAY, station: st });
            setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `fav-a-${st.id}-${Date.now()}` });
          }
        }
      }
    },
    [goToStopMode, resetAllTracking, selectRoute, focusStop, fav],
  );

  // Arama çubuğundan seçim işleyici
  const handleSearchSelect = useCallback(
    (item: SearchResultItem) => {
      setPanel(false);
      if (item.kind === 'bus_route' || item.kind === 'akcaray_line') {
        const code = item.routeCode ?? item.code ?? '';
        setSelectedStop(null);
        setStopArrivals([]);
        setActiveQuickId(`route:${code}`);
        selectRoute(code);
        return;
      }
      if (item.kind === 'bus_stop' && item.stopId && item.lat != null && item.lng != null) {
        focusStop(
          {
            id: item.stopId,
            name: item.title,
            lat: item.lat,
            lng: item.lng,
            inRegion: false,
            routeCodes: item.routeCodes ?? [],
          },
          { clearExistingRoute: true, enableGoTo: goToStopMode, quickId: `stop:${item.stopId}` },
        );
        return;
      }
      if (item.kind === 'marmaray_station' && item.stationId) {
        const st = MARMARAY.stations.find((s) => s.id === item.stationId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, marmaray: true }));
          setSelectedStation(st);
          setActiveQuickId(`rail:marmaray:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `marmaray-${st.id}-${Date.now()}` });
        }
        return;
      }
      if (item.kind === 'metro_station' && item.stationId) {
        const st = METRO.stations.find((s) => s.id === item.stationId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, metro: true }));
          setSelectedMetroStation(st);
          setActiveQuickId(`rail:metro:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `metro-${st.id}-${Date.now()}` });
        }
        return;
      }
      if (item.kind === 'akcaray_station' && item.stationId) {
        const st = AKCARAY.stations.find((s) => s.id === item.stationId);
        if (st) {
          resetAllTracking();
          setLayers((l) => ({ ...l, akcaray: true }));
          setSelectedRail({ network: AKCARAY, station: st });
          setActiveQuickId(`rail:akcaray:${st.id}`);
          setFocusTarget({ lat: st.lat, lng: st.lng, zoom: 15, key: `akcaray-${st.id}-${Date.now()}` });
        }
      }
    },
    [selectRoute, focusStop, goToStopMode, resetAllTracking],
  );

  // --- GÜZERGÂH ÇİZGİLERİ (BAĞIMSIZ KATMANLAR) ---
  // 0) Aktif yolculuk planı varsa: YALNIZCA seçilen alternatifin dilimlenmiş bacakları kendi renkleriyle çizilir!
  // 1) Seçili hat güzergâhı (`routeDetail`) ve yürüyüş rotası (`walk`) birbirinden bağımsızdır; ikisi aynı anda çizilebilir!
  // 2) "Kirazpınar Otobüsleri" (varsayılan) ve yalnızca durak modlarında otobüs güzergâhı çizilmez.
  const activeTripAlt = tripOpen && tripPlan ? tripPlan.alternatives[tripAltIdx] ?? tripPlan.alternatives[0] ?? null : null;

  const lines: MapLine[] = useMemo(() => {
    const out: MapLine[] = [];
    if (activeTripAlt) {
      for (const leg of activeTripAlt.legs) {
        if (leg.geometry && leg.geometry.length > 1) {
          out.push({
            id: `trip-${activeTripAlt.id}-${leg.id}`,
            points: leg.geometry,
            color: leg.color,
            weight: leg.mode === 'walk' ? 4 : 5,
            dashed: leg.mode === 'walk',
            casing: true,
          });
        }
      }
      return out;
    }
    if (layers.routes && routeDetail && activeRouteDir?.geometry && activeRouteDir.geometry.length > 1) {
      out.push({
        id: `route-${routeDetail.code}-${activeRouteDir.direction}`,
        points: activeRouteDir.geometry,
        color: routeDetail.operator.color,
        weight: 5,
        dashed: Boolean(activeRouteDir.geometryEstimated),
        casing: true,
      });
    }
    if (walk.status === 'ok') {
      out.push({
        id: 'walk',
        points: walk.route.geometry,
        color: '#2563EB',
        weight: 4,
        dashed: true,
        casing: true,
      });
    }
    return out;
  }, [activeTripAlt, layers.routes, routeDetail, activeRouteDir, walk]);

  // --- DURAK İŞARETÇİLERİ ---
  const mapStops: MapStop[] = useMemo(() => {
    if (!stopsPrefReady || !stopsVisible) return [];
    const byId = new Map<string, MapStop>();
    if (routeDetail && activeRouteDir && !/^T[123]$/i.test(routeDetail.code)) {
      for (const s of activeRouteDir.stops) {
        byId.set(s.id, {
          id: s.id,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          selected: selectedStop?.id === s.id,
          highlighted: true,
          alwaysVisible: true,
        });
      }
    } else if (viewport.visible) {
      for (const s of viewportStops) {
        byId.set(s.id, {
          id: s.id,
          name: s.name,
          lat: s.lat,
          lng: s.lng,
          selected: selectedStop?.id === s.id,
        });
      }
    }
    if (selectedStop) {
      byId.set(selectedStop.id, {
        id: selectedStop.id,
        name: selectedStop.name,
        lat: selectedStop.lat,
        lng: selectedStop.lng,
        selected: true,
        highlighted: true,
        alwaysVisible: true,
      });
    }
    return [...byId.values()];
  }, [stopsPrefReady, stopsVisible, routeDetail, activeRouteDir, viewport.visible, viewportStops, selectedStop]);

  // --- CANLI OTOBÜS İŞARETÇİLERİ (busId üzerinden tekilleştirilmiş) ---
  const mapBuses: MapBus[] = useMemo(() => {
    if (!layers.buses) return [];
    const byBusId = new Map<string, MapBus>();

    // 1) Seçili hattın veya aktif bölgesel grubun (Kirazpınar Otobüsleri) canlı araçları
    if (isLive && live.env?.data) {
      for (const v of live.env.data) {
        if (kinds.length && !kinds.includes(v.operator.kind)) continue;
        byBusId.set(v.busId, {
          id: v.busId,
          code: v.displayRouteCode,
          lat: v.position.lat,
          lng: v.position.lng,
          bearing: v.bearing,
          color: v.operator.color,
          direction: v.direction,
          selected: selectedBusId === v.busId,
          dimmed: Boolean(routeCode && selectedBusId && selectedBusId !== v.busId),
          title: `${v.displayRouteCode}${v.plate ? ` · ${v.plate}` : ''}`,
        });
      }
    }

    // 2) Seçili durağa yaklaşan tüm hatların gerçek GPS konumları (aynı busId iki kez eklenmez)
    if (selectedStop && stopArrivals.length > 0) {
      for (const a of stopArrivals) {
        if (!a.position || byBusId.has(a.busId)) continue;
        if (kinds.length && !kinds.includes(a.operator.kind)) continue;
        byBusId.set(a.busId, {
          id: a.busId,
          code: a.displayRouteCode,
          lat: a.position.lat,
          lng: a.position.lng,
          bearing: a.bearing,
          color: a.operator.color,
          direction: a.direction,
          selected: false,
          dimmed: false,
          title: `${a.displayRouteCode} · ${a.headSign}${a.etaMinutes != null ? ` · ${a.etaMinutes} dk` : ''}`,
        });
      }
    }

    return [...byBusId.values()];
  }, [layers.buses, isLive, live.env, kinds, selectedBusId, routeCode, selectedStop, stopArrivals]);

  const marmarayLayer: MarmarayLayerData = useMemo(
    () => ({
      lines: MARMARAY.lines,
      stations: MARMARAY.stations,
      visible: layers.marmaray,
      selectedStationId: selectedStation?.id ?? null,
    }),
    [layers.marmaray, selectedStation?.id],
  );

  const metroLayer: MetroLayerData = useMemo(
    () => ({
      lines: METRO.lines,
      stations: METRO.stations,
      visible: layers.metro,
      selectedStationId: selectedMetroStation?.id ?? null,
    }),
    [layers.metro, selectedMetroStation?.id],
  );

  const railNetworks: RailNetworkLayer[] = useMemo(
    () => [
      {
        network: AKCARAY,
        visible: layers.akcaray,
        selectedStationId: selectedRail?.network.id === AKCARAY.id ? selectedRail.station.id : null,
      },
    ],
    [layers.akcaray, selectedRail],
  );

  const tripPoints = useMemo(() => {
    if (!tripOpen) return [];
    if (activeTripAlt) return activeTripAlt.keyPoints;
    const pts: { lat: number; lng: number; label: string; role: 'origin' | 'destination' | 'board' | 'alight' | 'transfer' }[] = [];
    if (tripFrom) pts.push({ ...tripFrom, role: 'origin' });
    if (tripTo) pts.push({ ...tripTo, role: 'destination' });
    return pts;
  }, [tripOpen, activeTripAlt, tripFrom, tripTo]);

  const fitKey = activeTripAlt
    ? `trip-${tripPlan?.computedAt}-${activeTripAlt.id}`
    : routeDetail && activeRouteDir && autoFitRoute
      ? `route-${routeDetail.code}-${activeRouteDir.direction}`
      : undefined;
  const fitPoints = useMemo<[number, number][]>(() => {
    if (activeTripAlt) {
      const pts = activeTripAlt.legs.flatMap((l) => l.geometry ?? [[l.from.lat, l.from.lng], [l.to.lat, l.to.lng]] as [number, number][]);
      return pts;
    }
    if (!activeRouteDir) return [];
    return activeRouteDir.geometry ?? activeRouteDir.stops.map((s) => [s.lat, s.lng] as [number, number]);
  }, [activeTripAlt, activeRouteDir]);

  const missingGeometry = Boolean(routeDetail && activeRouteDir && !activeRouteDir.geometry);

  const toggleRouteDirection = useCallback(() => {
    if (!routeDetail || routeDetail.directions.length < 2) return;
    const curDir = activeRouteDir?.direction ?? selectedDirection;
    const curIdx = routeDetail.directions.findIndex((d) => d.direction === curDir);
    const nextDir = routeDetail.directions[(curIdx + 1) % routeDetail.directions.length];
    if (nextDir) {
      setSelectedDirection(nextDir.direction);
      setSelectedBusId(null);
    }
  }, [routeDetail, activeRouteDir?.direction, selectedDirection]);

  return (
    <div
      className={`relative min-h-[440px] overflow-hidden ${
        chromeHidden
          ? 'h-[calc(100dvh-68px-env(safe-area-inset-bottom))]'
          : 'h-[calc(100dvh-65px-68px-env(safe-area-inset-bottom))]'
      }`}
    >
      <TransitMap
        className="h-full w-full"
        center={DEFAULT_REGION.center}
        zoom={14}
        stopMinZoom={interaction.stopMinZoom}
        stops={mapStops}
        buses={mapBuses}
        lines={lines}
        tripPoints={tripPoints}
        marmaray={marmarayLayer}
        metro={metroLayer}
        railNetworks={railNetworks}
        businesses={layers.biz ? businesses : []}
        user={position}
        manualOrigin={manualOrigin}
        pickingOrigin={pickingOrigin || Boolean(tripPicking)}
        fitKey={fitKey}
        fitPoints={fitPoints}
        focusTarget={focusTarget}
        showBaseSwitcher={true}
        onStopClick={handleStopClick}
        onBusClick={(b) => {
          setActiveQuickId(`route:${b.code}`);
          // Canlı otobüse tıklandığında mevcut zoom korunur (otomatik zoom out yapılmaz)
          selectRoute(b.code, b.direction, b.id, { fit: false });
        }}
        onMarmarayStationClick={(st) => {
          setSelectedStop(null);
          setStopArrivals([]);
          setSelectedMetroStation(null);
          setSelectedRail(null);
          setSelectedStation(st);
        }}
        onMetroStationClick={(st) => {
          setSelectedStop(null);
          setStopArrivals([]);
          setSelectedStation(null);
          setSelectedRail(null);
          setSelectedMetroStation(st);
        }}
        onRailStationClick={(network, station) => {
          setSelectedStop(null);
          setStopArrivals([]);
          setSelectedStation(null);
          setSelectedMetroStation(null);
          setSelectedRail({ network, station });
        }}
        onMapClick={(latlng) => {
          if (tripPicking) {
            const label = `Seçilen konum (${latlng.lat.toFixed(4)}, ${latlng.lng.toFixed(4)})`;
            if (tripPicking === 'from') setTripFrom({ ...latlng, label });
            else setTripTo({ ...latlng, label });
            setTripPicking(null);
            return;
          }
          if (pickingOrigin) {
            setManualOrigin(latlng);
            setPickingOrigin(false);
            return;
          }
          if (selectedStation || selectedMetroStation || selectedRail || panel) {
            setSelectedStation(null);
            setSelectedMetroStation(null);
            setSelectedRail(null);
            setPanel(false);
            setSelectedBusId(null);
            return;
          }
          setSelectedBusId(null);
          // Boş harita alanına tek tık: üst başlık (bildirim çubuğu) ve hat/durak arama çubuğunu gizle / göster
          setChromeHidden((h) => !h);
        }}
        onBoundsChange={viewport.onBoundsChange}
        onLocate={request}
      />

      {/* Üst bölüm: Genel arama çubuğu + Hızlı erişim çubuğu + aktif mod özetleri (boş tıklamada gizlenir) */}
      {!chromeHidden && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[650] space-y-1.5 p-2.5 pr-14">
        <div className="flex items-start gap-1.5">
          <div className="min-w-0 flex-1">
            <SearchBar onSelect={handleSearchSelect} />
          </div>
          <button
            className={`pointer-events-auto grid size-[42px] shrink-0 place-items-center rounded-2xl border shadow-xs ${
              panel ? 'border-brand bg-brand text-white' : 'border-line bg-white text-brand'
            }`}
            onClick={() => setPanel((p) => !p)}
            aria-label="Filtreler ve katmanlar"
            aria-expanded={panel}
          >
            {panel ? <X size={18} /> : <SlidersHorizontal size={18} />}
          </button>
        </div>

        {/* Yatay kaydırılabilir hızlı erişim çubuğu (Kirazpınar Otobüsleri + Yol tarifi + Durağa git + Favori kısayollar + Ekle) */}
        <QuickAccessBar
          activeId={activeQuickId}
          goToStopMode={goToStopMode}
          tripPlannerOpen={tripOpen}
          shortcuts={fav.shortcuts}
          onSelectRegionalGroup={handleSelectRegionalGroup}
          onSelectShortcut={handleSelectShortcut}
          onToggleTripPlanner={toggleTripPlanner}
          onToggleGoToStop={toggleGoToStopMode}
          onOpenAddModal={() => setShortcutModal('add')}
          onOpenManageModal={() => setShortcutModal('manage')}
        />

        {/* Durağa git yönlendirme çubuğu (henüz durak seçilmediyse veya manuel başlangıç bekleniyorsa) */}
        {goToStopMode && (!selectedStop || pickingOrigin) && (
          <div className="pointer-events-auto card flex items-center gap-2 border-blue-200 bg-blue-50/95 px-3 py-2 text-xs text-blue-950 shadow-xs">
            <Footprints size={15} className="shrink-0 text-blue-700" />
            <p className="min-w-0 flex-1 leading-snug">
              {pickingOrigin
                ? 'Başlangıç konumunuzu belirlemek için haritada bulunduğunuz noktaya dokunun.'
                : 'Ulaşmak istediğiniz otobüs durağını haritadan, aramadan veya favorilerden seçin.'}
            </p>
            <button
              type="button"
              onClick={() => {
                if (pickingOrigin) setPickingOrigin(false);
                else toggleGoToStopMode();
              }}
              aria-label="Kapat"
              className="grid size-6 shrink-0 place-items-center rounded-full text-blue-700 hover:bg-blue-100"
            >
              <X size={14} />
            </button>
          </div>
        )}

        {/* Kompakt seçili hat bilgi paneli (Yön değiştir + Sefer saatleri kontrolleriyle) */}
        {routeDetail ? (
          <div className="pointer-events-auto card space-y-2 px-3 py-2 shadow-sm">
            <div className="flex items-center gap-2">
              <RouteBadge code={routeDetail.code} operator={routeDetail.operator} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-xs font-bold text-ink">
                  {activeRouteDir?.headSign
                    ? formatDirectionHeading(activeRouteDir.headSign)
                    : routeDetail.name || `${routeDetail.code} Hattı`}
                </p>
                <p className="truncate text-[11px] text-muted">
                  {isLive ? `${live.env?.data?.length ?? 0} canlı araç` : 'Canlı araç verisi yok'}
                  {activeRouteDir ? ` · ${activeRouteDir.stops.length} durak` : ''}
                  {missingGeometry && ' · Güzergâh yok'}
                </p>
              </div>
              {routeDetail.directions.length > 1 && (
                <button
                  type="button"
                  onClick={toggleRouteDirection}
                  aria-label="Yön değiştir"
                  title="Yön değiştir"
                  className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-line bg-white px-2.5 text-[11px] font-semibold text-ink hover:bg-mint hover:text-brand"
                >
                  <ArrowLeftRight size={13} />
                  <span className="hidden sm:inline">Yön değiştir</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setRouteScheduleOpen((v) => {
                    const next = !v;
                    if (next) {
                      setSelectedStop(null);
                      setStopArrivals([]);
                    }
                    return next;
                  });
                }}
                aria-label="Sefer saatleri"
                title="Sefer saatleri"
                aria-expanded={routeScheduleOpen}
                style={
                  routeScheduleOpen
                    ? { background: routeDetail.operator.color, borderColor: routeDetail.operator.color, color: '#FFFFFF' }
                    : { borderColor: `${routeDetail.operator.color}55`, color: routeDetail.operator.color }
                }
                className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border bg-white px-2.5 text-[11px] font-semibold transition-colors hover:opacity-90"
              >
                <Clock size={13} />
                <span className="hidden sm:inline">Sefer saatleri</span>
              </button>
              <Link href={`/hatlar/${encodeURIComponent(routeDetail.code)}`} className="hidden shrink-0 text-xs font-semibold text-brand md:inline">
                Detay
              </Link>
              <button
                type="button"
                onClick={clearRoute}
                aria-label="Hat seçimini kapat"
                className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
              >
                <X size={16} />
              </button>
            </div>
          </div>
        ) : liveUrl && !selectedStop && !tripOpen ? (
          <div className="pointer-events-auto inline-flex">
            <div className="rounded-full border border-line bg-white/95 px-2.5 py-0.5 shadow-xs">
              <LiveStatus env={live.env} loading={live.loading} clientError={live.clientError} onRefresh={live.refresh} />
            </div>
          </div>
        ) : null}

        {/* Detaylı filtre ve katman paneli */}
        {panel && (
          <div className="pointer-events-auto card max-h-[55dvh] space-y-3 overflow-y-auto p-3 text-sm shadow-md">
            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted">Görüntüleme katmanları</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    ['buses', 'Canlı otobüsler', Bus, 'bg-brand border-brand'],
                    ['stops', 'Duraklar', MapPin, 'bg-brand border-brand'],
                    ['routes', 'Güzergâhlar', Route, 'bg-brand border-brand'],
                    ['akcaray', 'Akçaray', TramFront, 'bg-akcaray border-akcaray'],
                    ['marmaray', 'Marmaray', TrainFront, 'bg-marmaray border-marmaray'],
                    ['metro', 'Gebze–Darıca Metrosu', Construction, 'bg-metro border-metro'],
                    ['biz', 'İşletmeler', Store, 'bg-brand border-brand'],
                  ] as const
                ).map(([k, label, Icon, activeCls]) => {
                  const isOn = k === 'stops' ? stopsVisible : layers[k];
                  return (
                    <button
                      key={k}
                      onClick={() => {
                        if (k === 'stops') setStopsVisible((v) => !v);
                        else setLayers((l) => ({ ...l, [k]: !l[k] }));
                      }}
                      className={`flex items-center gap-1 rounded-full border px-2.5 py-1 text-xs font-semibold ${
                        isOn ? `${activeCls} text-white` : 'border-line bg-white text-ink'
                      }`}
                    >
                      <Icon size={13} /> {label}
                    </button>
                  );
                })}
              </div>
              {stopsVisible && !routeDetail && !viewport.visible && (
                <p className="mt-1 text-[11px] text-muted">Duraklar zoom {interaction.stopMinZoom} ve üzerinde görünür.</p>
              )}
              {layers.biz && !businesses.length && <p className="mt-1 text-[11px] text-muted">Henüz kayıtlı işletme yok.</p>}
            </div>

            <div>
              <p className="mb-1.5 text-xs font-semibold text-muted">İşletme türü</p>
              <div className="flex flex-wrap gap-1.5">
                {KINDS.map((k) => (
                  <button
                    key={k.id}
                    onClick={() => setKinds((p) => (p.includes(k.id) ? p.filter((x) => x !== k.id) : [...p, k.id]))}
                    className={`rounded-full border px-2.5 py-1 text-xs font-semibold ${
                      kinds.includes(k.id) ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-muted" htmlFor="route-sel">
                Hızlı hat seçimi
              </label>
              <select
                id="route-sel"
                value={routeCode}
                onChange={(e) => {
                  if (e.target.value) {
                    setActiveQuickId(`route:${e.target.value}`);
                    selectRoute(e.target.value);
                  } else {
                    clearRoute();
                  }
                }}
                className="w-full rounded-lg border border-line bg-white px-2.5 py-2 text-xs"
              >
                <option value="">Tümü ({activeRegionalGroup.label})</option>
                {routes.map((r) => (
                  <option key={r.code} value={r.code}>
                    {r.code}
                    {r.name ? ` — ${r.name}` : r.source === 'announced' ? ' — (duyuruldu)' : ''}
                  </option>
                ))}
              </select>
            </div>

            <div className="border-t border-line pt-2">
              <OperatorLegend />
            </div>
          </div>
        )}
        </div>
      )}

      {/* Uçtan uca toplu taşıma yolculuk planlama paneli ("Yol tarifi") */}
      {tripOpen && (
        <div
          className={`pointer-events-none absolute bottom-2 left-2 z-[648] flex ${
            chromeHidden ? 'top-2.5' : 'top-[104px]'
          }`}
        >
          <TripPlannerPanel
            from={tripFrom}
            to={tripTo}
            mode={tripMode}
            departureTime={tripDepartureTime}
            pickingField={tripPicking}
            userPosition={position}
            plan={tripPlan}
            selectedAltIdx={tripAltIdx}
            activeTrip={tripActive}
            activeStepIdx={tripStepIdx}
            loading={tripLoading}
            error={tripError}
            onChangeFrom={(pt) => {
              setTripFrom(pt);
              setTripPlan(null);
              setTripActive(false);
            }}
            onChangeTo={(pt) => {
              setTripTo(pt);
              setTripPlan(null);
              setTripActive(false);
            }}
            onSwap={() => {
              setTripFrom(tripTo);
              setTripTo(tripFrom);
              setTripPlan(null);
              setTripActive(false);
            }}
            onChangeMode={(m) => {
              setTripMode(m);
              setTripPlan(null);
              setTripActive(false);
            }}
            onChangeDepartureTime={(t) => {
              setTripDepartureTime(t);
              setTripPlan(null);
              setTripActive(false);
            }}
            onPickOnMap={(f) => setTripPicking(f)}
            onUseGpsForFrom={() => {
              if (position) {
                setTripFrom({ lat: position.lat, lng: position.lng, label: 'Konumum (GPS)' });
                setTripPlan(null);
              } else {
                request();
              }
            }}
            onSelectAlt={(idx) => {
              setTripAltIdx(idx);
              setTripActive(false);
              setTripStepIdx(0);
            }}
            onStartTrip={() => {
              const leg0 = activeTripAlt?.legs[0];
              setTripActive(true);
              setTripStepIdx(0);
              if (!position) request();
              if (leg0) {
                setFocusTarget({ lat: leg0.from.lat, lng: leg0.from.lng, zoom: 16, key: `tstep-0-${Date.now()}` });
              }
            }}
            onStopTrip={() => {
              setTripActive(false);
              setTripStepIdx(0);
            }}
            onStepChange={(idx) => {
              setTripStepIdx(idx);
              const leg = activeTripAlt?.legs[idx];
              if (leg) {
                setFocusTarget({ lat: leg.from.lat, lng: leg.from.lng, zoom: 16, key: `tstep-${idx}-${Date.now()}` });
              }
            }}
            onSubmit={runTripPlan}
            onClose={toggleTripPlanner}
          />
        </div>
      )}

      {/* Ayrı, dar ve dikey Sefer Saatleri penceresi (haritayı kapatmaz; mobilde <=%75, masaüstünde 320px) */}
      {routeDetail && routeScheduleOpen && (
        <div
          className={`pointer-events-none absolute bottom-2 left-2 z-[645] flex ${
            chromeHidden ? 'top-2.5' : 'top-[158px]'
          }`}
        >
          <SchedulePanel
            routeCode={routeDetail.code}
            accentColor={routeDetail.operator.color}
            initialDirection={selectedDirection}
            onDirectionChange={(dir) => {
              setSelectedDirection(dir);
              setSelectedBusId(null);
            }}
            onClose={() => setRouteScheduleOpen(false)}
            className="max-h-full w-[74vw] max-w-[320px] md:w-[320px]"
          />
        </div>
      )}

      {/* Sol taraftan açılan dar ve dikey Marmaray sefer saatleri penceresi (otobüs sefer penceresiyle aynı) */}
      {!selectedStop && selectedStation && (
        <div
          className={`pointer-events-none absolute bottom-2 left-2 z-[642] flex ${
            chromeHidden ? 'top-2.5' : routeDetail ? 'top-[158px]' : 'top-[104px]'
          }`}
        >
          <StationInfoCard
            station={selectedStation}
            onClose={() => setSelectedStation(null)}
            onWalkToStation={() => {
              if (!position) request();
              setWalkTarget(selectedStation);
            }}
            onPlanTripTo={() =>
              openTripTo({
                lat: selectedStation.lat,
                lng: selectedStation.lng,
                label: `${selectedStation.name} (Marmaray)`,
              })
            }
            onSelectBusStop={(st) => {
              // Yakındaki otobüs durağına geç: canlı otobüsler gösterilir, güzergâh otomatik çizilmez
              focusStop(
                { id: st.id, name: st.name, lat: st.lat, lng: st.lng, inRegion: false, routeCodes: st.routeCodes },
                { clearExistingRoute: true, quickId: `stop:${st.id}` },
              );
            }}
          />
        </div>
      )}

      {/* Sol taraftan açılan kompakt seçili durak paneli (hat seçilse bile açık kalır!) */}
      {selectedStop && (
        <div
          className={`pointer-events-none absolute bottom-2 left-2 z-[640] flex ${
            chromeHidden ? 'top-2.5' : routeDetail ? 'top-[158px]' : 'top-[104px]'
          }`}
        >
          <StopDrawer
            key={selectedStop.id}
            stop={selectedStop}
            onClose={closeStopDrawer}
            onArrivalsChange={setStopArrivals}
            goToMode={goToStopMode}
            walkState={walk}
            walkOrigin={walkOrigin}
            walkOriginKind={walkOriginKind}
            pickingOrigin={pickingOrigin}
            onToggleGoToMode={toggleGoToStopMode}
            onStartPickOrigin={() => setPickingOrigin((p) => !p)}
            onUseGpsOrigin={() => {
              setManualOrigin(null);
              setPickingOrigin(false);
              if (!position) request();
            }}
            onPlanTripTo={() =>
              openTripTo({ lat: selectedStop.lat, lng: selectedStop.lng, label: selectedStop.name })
            }
            onSelectRoute={(code, dir) => {
              setActiveQuickId(`route:${code}`);
              selectRoute(code, dir);
            }}
          />
        </div>
      )}

      {/* Alt alan: Yürüyüş rotası (yalnızca istasyon yürüyüşünde) + Raylı sistem istasyon kartları / Renk açıklaması */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-[600] space-y-2 p-3 pr-16">
        {walkTarget && !selectedStop && (
          <div className="pointer-events-auto card flex items-center gap-2 px-3 py-2 text-xs">
            <Footprints size={15} className="shrink-0 text-brand" />
            <div className="min-w-0 flex-1">
              {!walkOrigin ? (
                <span>Yürüyüş rotası için konum izni gerekiyor.</span>
              ) : walk.status === 'ok' ? (
                <span>
                  <b>{walkTarget.name}</b>: <b>{Math.max(1, Math.round(walk.route.durationSeconds / 60))} dk</b> ·{' '}
                  {formatDistance(walk.route.distanceMeters)}
                </span>
              ) : walk.status === 'loading' ? (
                <span>Yürüyüş rotası hesaplanıyor…</span>
              ) : walk.status === 'error' ? (
                <span className="text-danger">
                  {walk.message}{' '}
                  <a
                    href={osmDirectionsUrl(walkOrigin, walkTarget)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-0.5 font-semibold text-brand underline"
                  >
                    <Navigation size={11} /> OSM’de aç
                  </a>
                </span>
              ) : null}
            </div>
            <button onClick={() => setWalkTarget(null)} aria-label="Yürüyüş rotasını kapat" className="text-muted">
              <X size={15} />
            </button>
          </div>
        )}

        {!selectedStop && selectedRail ? (
          <RailStationCard
            network={selectedRail.network}
            station={selectedRail.station}
            onClose={() => setSelectedRail(null)}
            onWalkToStation={() => {
              if (!position) request();
              setWalkTarget(selectedRail.station);
            }}
            onPlanTripTo={() =>
              openTripTo({
                lat: selectedRail.station.lat,
                lng: selectedRail.station.lng,
                label: `${selectedRail.station.name} (${selectedRail.network.shortName})`,
              })
            }
            onSelectBusStop={(stopId) => {
              const nb = selectedRail.station.nearbyBusStops.find((x) => x.id === stopId);
              const fallback = nb
                ? { id: nb.id, name: nb.name, lat: selectedRail.station.lat, lng: selectedRail.station.lng, inRegion: false, routeCodes: nb.routeCodes }
                : null;
              setSelectedRail(null);
              const found = stopLookup.get(stopId) ?? fallback;
              if (found) setSelectedStop(found);
            }}
          />
        ) : !selectedStop && selectedMetroStation ? (
          <MetroStationCard
            station={selectedMetroStation}
            lineName={METRO.name}
            lengthKm={METRO.lengthKm}
            stationCount={METRO.stationCount}
            onClose={() => setSelectedMetroStation(null)}
            onSelectBusStop={(stopId) => {
              const nb = selectedMetroStation.nearbyBusStops.find((x) => x.id === stopId);
              const fallback = nb
                ? { id: nb.id, name: nb.name, lat: selectedMetroStation.lat, lng: selectedMetroStation.lng, inRegion: false, routeCodes: nb.routeCodes }
                : null;
              setSelectedMetroStation(null);
              const found = stopLookup.get(stopId) ?? fallback;
              if (found) setSelectedStop(found);
            }}
          />
        ) : !selectedStop && !selectedStation ? (
          <div className="pointer-events-auto inline-flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLegendOpen(true)}
              aria-label="Harita sembolleri ve renk açıklaması"
              title="Harita açıklaması"
              className="grid size-10 place-items-center rounded-full border border-line bg-white text-brand shadow-sm transition-colors hover:bg-mint"
            >
              <Info size={19} />
            </button>
            <button
              type="button"
              onClick={() => setStopsVisible((v) => !v)}
              aria-pressed={stopsVisible}
              aria-label={stopsVisible ? 'Durakları gizle' : 'Durakları göster'}
              title={stopsVisible ? 'Durakları gizle' : 'Durakları göster'}
              className={`inline-flex h-10 items-center gap-1.5 rounded-full border px-3 text-xs font-semibold shadow-sm transition-colors ${
                stopsVisible
                  ? 'border-brand bg-brand text-white hover:opacity-95'
                  : 'border-line bg-white text-muted hover:bg-mint hover:text-brand'
              }`}
            >
              <MapPin size={15} />
              <span>{stopsVisible ? 'Duraklar' : 'Duraklar kapalı'}</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Ekran ortasında açılan Harita Sembolleri ve Renk Açıklaması penceresi */}
      {legendOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Harita açıklaması"
          className="fixed inset-0 z-[900] flex items-center justify-center bg-black/40 p-4"
          onClick={(e) => {
            if (e.target === e.currentTarget) setLegendOpen(false);
          }}
        >
          <div className="card w-full max-w-sm overflow-hidden shadow-xl">
            <div className="flex items-center justify-between border-b border-line bg-white px-4 py-3">
              <div className="flex items-center gap-2">
                <span className="grid size-7 place-items-center rounded-full bg-mint text-brand">
                  <Info size={15} />
                </span>
                <h2 className="text-sm font-bold text-ink">Harita Açıklaması</h2>
              </div>
              <button
                type="button"
                onClick={() => setLegendOpen(false)}
                aria-label="Harita açıklamasını kapat"
                className="grid size-8 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
              >
                <X size={18} />
              </button>
            </div>
            <div className="space-y-3 bg-white p-4 text-xs">
              <div className="space-y-2">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Otobüs İşletmeleri</p>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="size-3.5 shrink-0 rounded-sm bg-up" />
                  <span><b>UlaşımPark</b> — Büyükşehir belediye otobüsleri</span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="size-3.5 shrink-0 rounded-sm bg-koop" />
                  <span><b>Kooperatif</b> — Özel halk / kooperatif otobüsleri</span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="size-3.5 shrink-0 rounded-sm bg-gray-500" />
                  <span><b>Diğer</b> — İşletmesi doğrulanamayan araçlar</span>
                </div>
              </div>

              <div className="space-y-2 border-t border-line pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted">Durak ve İstasyon Sembolleri</p>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="grid size-5 shrink-0 place-items-center">
                    <i className="size-3.5 rounded-[3px] border-2 border-brand bg-white" />
                  </span>
                  <span><b>Otobüs durağı</b></span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full bg-marmaray text-white">
                    <TrainFront size={11} />
                  </span>
                  <span><b>Marmaray</b> — Halkalı – Gebze banliyö treni</span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="grid size-5 shrink-0 place-items-center rounded-md bg-akcaray text-white">
                    <TramFront size={11} />
                  </span>
                  <span><b>Akçaray</b> — İzmit tramvay ağı (T1, T2, T3)</span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full border-2 border-metro bg-white text-[10px] font-extrabold leading-none text-metro">
                    M
                  </span>
                  <span><b>Gebze–Darıca Metrosu</b> — Yapım aşamasında (kesikli hat)</span>
                </div>
                <div className="flex items-center gap-2.5 text-ink">
                  <span className="grid size-5 shrink-0 place-items-center rounded-full border border-metro bg-white text-[10px] font-extrabold leading-none text-metro ring-1 ring-marmaray">
                    ⇄
                  </span>
                  <span><b>Aktarma istasyonu</b> — Raylı sistem bağlantısı</span>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Kısayol ekleme / düzenleme modalı */}
      {shortcutModal && (
        <ShortcutModal
          initialTab={shortcutModal}
          shortcuts={fav.shortcuts}
          onSave={fav.upsertShortcut}
          onUpdate={fav.updateShortcut}
          onRemove={fav.removeShortcut}
          onMove={fav.moveShortcut}
          onClose={() => setShortcutModal(null)}
        />
      )}
    </div>
  );
}
