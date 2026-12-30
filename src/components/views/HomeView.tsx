'use client';
import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { Maximize2 } from 'lucide-react';
import type { NewsItem, RouteDetail, StopArrivals } from '@/lib/types';
import type { RailNetwork, RailStation } from '@/lib/rail';
import { APP, DEFAULT_REGION } from '@/config/app';
import marmarayRaw from '@/data/marmaray.json';
import metroRaw from '@/data/metro.json';
import akcarayRaw from '@/data/akcaray.json';
import { useLivePoll } from '@/hooks/useLivePoll';
import { useSelectedStop } from '@/hooks/useSelectedStop';
import { useLocation } from '@/hooks/useLocation';
import { useViewportStops } from '@/hooks/useViewportStops';
import { LiveErrorNote, LiveStatus } from '@/components/transit/LiveStatus';
import { NearestStopCard } from '@/components/transit/NearestStopCard';
import { ArrivalsList } from '@/components/transit/ArrivalsList';
import { OperatorLegend } from '@/components/transit/RouteBadge';
import { NewsPreviewCard } from '@/components/news/NewsCards';
import { StationInfoCard } from '@/components/map/StationInfoCard';
import { MetroStationCard } from '@/components/map/MetroStationCard';
import { RailStationCard } from '@/components/map/RailStationCard';
import {
  Map,
  type MapBus,
  type MapLine,
  type MapStop,
  type MarmarayLayerData,
  type MarmarayStation,
  type MetroLayerData,
  type MetroStation,
  type RailNetworkLayer,
} from '@/components/map/Map';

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

export function HomeView({ latestNews }: { latestNews: NewsItem | null }) {
  const sel = useSelectedStop();
  const { position, request } = useLocation();
  const viewport = useViewportStops(APP.stopMinZoom);
  const live = useLivePoll<StopArrivals>(sel.ready ? `/api/stops/${sel.stopId}/arrivals` : null);
  const data = live.env?.data;
  const stale = live.env?.status !== 'live' || !!live.clientError;

  // Ön izleme haritasında otobüs / Marmaray istasyonu seçimi
  const [previewRouteCode, setPreviewRouteCode] = useState<string | null>(null);
  const [previewDirection, setPreviewDirection] = useState<string | null>(null);
  const [previewRoute, setPreviewRoute] = useState<RouteDetail | null>(null);
  const [selectedStation, setSelectedStation] = useState<MarmarayStation | null>(null);
  const [selectedMetroStation, setSelectedMetroStation] = useState<MetroStation | null>(null);
  const [selectedRail, setSelectedRail] = useState<{ network: RailNetwork; station: RailStation } | null>(null);

  useEffect(() => {
    setPreviewRoute(null);
    if (!previewRouteCode) return;
    fetch(`/api/routes/${encodeURIComponent(previewRouteCode)}`)
      .then((r) => (r.ok ? r.json() : null))
      .then(setPreviewRoute)
      .catch(() => {});
  }, [previewRouteCode]);

  const center = sel.stop ?? (data?.stop.lat ? { lat: data.stop.lat, lng: data.stop.lng! } : DEFAULT_REGION.center);

  const buses: MapBus[] = useMemo(
    () =>
      (stale ? [] : (data?.arrivals ?? []))
        .filter((a) => a.position)
        .map((a) => ({
          id: a.busId,
          code: a.displayRouteCode,
          lat: a.position!.lat,
          lng: a.position!.lng,
          bearing: a.bearing,
          color: a.operator.color,
          direction: a.direction,
          selected: previewRouteCode === a.displayRouteCode,
          dimmed: Boolean(previewRouteCode && previewRouteCode !== a.displayRouteCode),
          title: `${a.displayRouteCode} · ${a.headSign}`,
        })),
    [data, stale, previewRouteCode],
  );

  // Yalnızca zoom >= APP.stopMinZoom iken görüntülenen alandaki duraklar gösterilir
  const stops: MapStop[] = useMemo(() => {
    if (!viewport.visible) return [];
    return viewport.stops.map((s) => ({
      id: s.id,
      name: s.name,
      lat: s.lat,
      lng: s.lng,
      selected: sel.mode === 'manual' && s.id === sel.stopId,
    }));
  }, [viewport.visible, viewport.stops, sel.mode, sel.stopId]);

  const lines: MapLine[] = useMemo(() => {
    if (!previewRoute) return [];
    const dirs = previewDirection
      ? previewRoute.directions.filter((d) => d.direction === previewDirection)
      : previewRoute.directions;
    return dirs
      .filter((d) => d.geometry && d.geometry.length > 1)
      .map((d) => ({
        id: `prev-${previewRoute.code}-${d.direction}`,
        points: d.geometry!,
        color: previewRoute.operator.color,
        weight: 4,
        casing: true,
      }));
  }, [previewRoute, previewDirection]);

  const marmarayLayer: MarmarayLayerData = useMemo(
    () => ({
      lines: MARMARAY.lines,
      stations: MARMARAY.stations,
      visible: true,
      selectedStationId: selectedStation?.id ?? null,
    }),
    [selectedStation?.id],
  );

  const metroLayer: MetroLayerData = useMemo(
    () => ({
      lines: METRO.lines,
      stations: METRO.stations,
      visible: true,
      selectedStationId: selectedMetroStation?.id ?? null,
    }),
    [selectedMetroStation?.id],
  );

  const railNetworks: RailNetworkLayer[] = useMemo(
    () => [
      {
        network: AKCARAY,
        visible: true,
        selectedStationId: selectedRail?.network.id === AKCARAY.id ? selectedRail.station.id : null,
      },
    ],
    [selectedRail],
  );

  return (
    <div className="space-y-4 md:grid md:grid-cols-2 md:gap-6 md:space-y-0">
      <div className="space-y-4">
        <LiveStatus env={live.env} loading={live.loading} clientError={live.clientError} onRefresh={live.refresh} />
        <LiveErrorNote env={live.env} clientError={live.clientError} />
        <NearestStopCard
          stop={sel.stop}
          stopName={sel.stop?.name ?? data?.stop.name ?? 'Durak yükleniyor…'}
          stops={sel.stops}
          mode={sel.mode}
          onSelect={sel.select}
          onClearManual={() => {
            sel.select(null);
            setPreviewRouteCode(null);
            setPreviewDirection(null);
          }}
        />
        <ArrivalsList arrivals={data?.arrivals ?? []} stale={stale} loading={!live.env} />
      </div>

      <div className="space-y-4">
        <section aria-label="Canlı harita">
          <div className="mb-2 flex items-center">
            <h2 className="text-base font-bold">Canlı harita</h2>
            <Link href="/harita" className="ml-auto flex items-center gap-1 text-sm font-semibold text-brand">
              <Maximize2 size={14} /> Tam ekran
            </Link>
          </div>
          <div className="card overflow-hidden">
            <Map
              className="h-56 md:h-80"
              center={center}
              zoom={15}
              stopMinZoom={APP.stopMinZoom}
              stops={stops}
              buses={buses}
              lines={lines}
              marmaray={marmarayLayer}
              metro={metroLayer}
              railNetworks={railNetworks}
              user={position}
              fitKey={sel.stopId}
              fitPoints={[[center.lat, center.lng]]}
              onBoundsChange={viewport.onBoundsChange}
              onStopClick={sel.select}
              onBusClick={(b) => {
                setSelectedStation(null);
                setSelectedMetroStation(null);
                setSelectedRail(null);
                setPreviewRouteCode((prev) => (prev === b.code ? null : b.code));
                setPreviewDirection(b.direction ?? null);
              }}
              onMarmarayStationClick={(st) => {
                setSelectedMetroStation(null);
                setSelectedRail(null);
                setSelectedStation(st);
              }}
              onMetroStationClick={(st) => {
                setSelectedStation(null);
                setSelectedRail(null);
                setSelectedMetroStation(st);
              }}
              onRailStationClick={(network, station) => {
                setSelectedStation(null);
                setSelectedMetroStation(null);
                setSelectedRail({ network, station });
              }}
              onMapClick={() => {
                setPreviewRouteCode(null);
                setSelectedStation(null);
                setSelectedMetroStation(null);
                setSelectedRail(null);
              }}
              onLocate={request}
            />
          </div>
          {selectedRail && (
            <div className="mt-2">
              <RailStationCard
                network={selectedRail.network}
                station={selectedRail.station}
                onClose={() => setSelectedRail(null)}
                onSelectBusStop={(id) => {
                  setSelectedRail(null);
                  sel.select(id);
                }}
              />
            </div>
          )}
          {selectedMetroStation && (
            <div className="mt-2">
              <MetroStationCard
                station={selectedMetroStation}
                lineName={METRO.name}
                lengthKm={METRO.lengthKm}
                stationCount={METRO.stationCount}
                onClose={() => setSelectedMetroStation(null)}
                onSelectBusStop={(id) => {
                  setSelectedMetroStation(null);
                  sel.select(id);
                }}
              />
            </div>
          )}
          {selectedStation && (
            <div className="mt-2">
              <StationInfoCard station={selectedStation} onClose={() => setSelectedStation(null)} />
            </div>
          )}
          <div className="mt-2">
            <OperatorLegend />
          </div>
        </section>
        {latestNews && <NewsPreviewCard item={latestNews} />}
      </div>
    </div>
  );
}
