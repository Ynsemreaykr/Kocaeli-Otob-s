'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCallback, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowLeftRight,
  Bus,
  ChevronLeft,
  Clock,
  Home,
  Info,
  MapPin,
  Newspaper,
  RefreshCw,
  Share2,
  Star,
} from 'lucide-react';
import type { GeometrySource, RouteDetail, Vehicle } from '@/lib/types';
import { DEFAULT_REGION } from '@/config/app';
import marmarayRaw from '@/data/marmaray.json';
import metroRaw from '@/data/metro.json';
import { useLivePoll } from '@/hooks/useLivePoll';
import { useFavorites } from '@/hooks/useFavorites';
import { useLocation } from '@/hooks/useLocation';
import {
  Map,
  type MapBus,
  type MapLine,
  type MapStop,
  type MarmarayLayerData,
  type MarmarayStation,
  type MetroLayerData,
  type MetroStation,
} from '@/components/map/Map';
import { RouteBadge } from '@/components/transit/RouteBadge';
import { SchedulePanel } from '@/components/transit/SchedulePanel';

const SOURCE_LABELS: Record<Exclude<GeometrySource, null>, string> = {
  kentkart: 'KentKart doğrulanmış güzergâh',
  gtfs: 'Kocaeli GTFS doğrulanmış güzergâh',
  osm: 'OpenStreetMap doğrulanmış güzergâh',
  estimated_ors: 'Tahmini güzergâh (OpenRouteService)',
  estimated_osrm: 'Tahmini güzergâh (OSRM yol rotalama)',
};

const MARMARAY: MarmarayLayerData = {
  lines: marmarayRaw.lines as [number, number][][],
  stations: marmarayRaw.stations as MarmarayStation[],
  visible: true,
};

const METRO: MetroLayerData = {
  lines: metroRaw.lines as [number, number][][],
  stations: metroRaw.stations as MetroStation[],
  visible: true,
};

/**
 * Ekomobil mobil tasarım dilini esas alan, tam responsive hat detay ekranı.
 * - Mobil: Üstte tam ekran harita + yüzen başlık ve sağ üst aksiyon butonları,
 *   altta çekilebilir/genişletilebilir beyaz Bottom Sheet (Hat rozeti, Hareket Saatleri,
 *   Yön Değiştir, Favorilere Ekle/Çıkar, Paylaş, D ikonlu durak satırları ve o duraktan geçen hat rozetleri).
 * - Masaüstü: Sol tarafta sabit detay paneli, sağ tarafta tam boy canlı harita.
 */
export function RouteDetailView({ detail }: { detail: RouteDetail }) {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialTab =
    searchParams.get('sekme') === 'seferler'
      ? 'schedule'
      : searchParams.get('sekme') === 'araclar'
        ? 'vehicles'
        : 'stops';

  const [activeTab, setActiveTab] = useState<'stops' | 'vehicles' | 'schedule'>(initialTab);
  const [dirIdx, setDirIdx] = useState(0);
  const [sheetExpanded, setSheetExpanded] = useState(false);
  const [copied, setCopied] = useState(false);
  const [focusTarget, setFocusTarget] = useState<{ lat: number; lng: number; zoom?: number; key: string } | null>(null);

  const fav = useFavorites();
  const { position, request } = useLocation();

  const activeDir = detail.directions[dirIdx] ?? detail.directions[0] ?? null;
  const live = useLivePoll<Vehicle[]>(
    `/api/routes/${encodeURIComponent(detail.code)}/vehicles${activeDir ? `?direction=${activeDir.direction}` : ''}`,
  );
  const isLive = live.env?.status === 'live' && !live.clientError;
  const vehicles = live.env?.data ?? [];

  const buses: MapBus[] = useMemo(
    () =>
      (isLive ? vehicles : []).map((v) => ({
        id: v.busId,
        code: v.displayRouteCode,
        lat: v.position.lat,
        lng: v.position.lng,
        bearing: v.bearing,
        color: v.operator.color,
        direction: v.direction,
        title: `${v.displayRouteCode} · ${v.plate || v.busId} · ${v.label}`,
      })),
    [isLive, vehicles],
  );

  // Seçilen yöndeki bütün duraklar haritada gösterilir
  const stops: MapStop[] = useMemo(
    () =>
      (activeDir?.stops ?? []).map((s, idx) => ({
        id: s.id,
        name: `${idx + 1}. ${s.name}`,
        lat: s.lat,
        lng: s.lng,
        highlighted: true,
        alwaysVisible: true,
      })),
    [activeDir],
  );

  const lines: MapLine[] = useMemo(
    () =>
      activeDir?.geometry && activeDir.geometry.length > 1
        ? [
            {
              id: `dir-${detail.code}-${activeDir.direction}`,
              points: activeDir.geometry,
              color: detail.operator.color,
              weight: 5,
              dashed: Boolean(activeDir.geometryEstimated),
              casing: true,
            },
          ]
        : [],
    [activeDir, detail.code, detail.operator.color],
  );

  const fitPoints = useMemo<[number, number][]>(() => {
    if (activeDir?.geometry?.length) return activeDir.geometry;
    if (activeDir?.stops.length) return activeDir.stops.map((s) => [s.lat, s.lng]);
    return [[DEFAULT_REGION.center.lat, DEFAULT_REGION.center.lng]];
  }, [activeDir]);

  const toggleDirection = useCallback(() => {
    if (detail.directions.length < 2) return;
    setDirIdx((prev) => (prev + 1) % detail.directions.length);
  }, [detail.directions.length]);

  const handleShare = useCallback(async () => {
    const title = `${detail.code} — ${activeDir?.headSign || detail.name}`;
    const url = typeof window !== 'undefined' ? window.location.href : '';
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {}
  }, [detail.code, detail.name, activeDir?.headSign]);

  const displayTitle = activeDir?.headSign || detail.name || `${detail.code} Hattı`;
  const isFav = fav.isRoute(detail.code);
  const routeTypeLabel = /^T[123]$/i.test(detail.code) ? 'Tramvay Hattı' : 'Otobüs Hattı';

  const statusNote =
    detail.liveStatus === 'announced'
      ? 'Bu hat duyurulmuştur ancak henüz doğrulanmış aktif sefer verisi bulunmamaktadır.'
      : detail.liveStatus === 'defined_no_vehicles'
        ? 'Hat KentKart sisteminde tanımlıdır; şu anda canlı konum bildiren aktif araç görünmüyor.'
        : null;

  return (
    <div className="relative flex h-[calc(100dvh-65px-68px-env(safe-area-inset-bottom))] min-h-[500px] flex-col overflow-hidden bg-page md:flex-row">
      {/* HARİTA ALANI (Mobilde tam ekran arka plan, masaüstünde sağ taraf) */}
      <div className="relative min-h-0 flex-1 md:order-2">
        <Map
          className="h-full w-full"
          center={activeDir?.stops[0] ?? DEFAULT_REGION.center}
          zoom={13}
          stopMinZoom={0}
          stops={stops}
          buses={buses}
          lines={lines}
          marmaray={MARMARAY}
          metro={METRO}
          user={position}
          fitKey={`${detail.code}-${activeDir?.direction ?? 'none'}`}
          fitPoints={fitPoints}
          focusTarget={focusTarget}
          showBaseSwitcher={true}
          onStopClick={(id) => router.push(`/?durak=${id}`)}
          onLocate={request}
        />

        {/* Ekomobil tarzı üst yüzen başlık çubuğu */}
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[650] p-2.5 pr-14">
          <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-line bg-white/95 px-2.5 py-2 shadow-sm backdrop-blur-xs">
            <button
              type="button"
              onClick={() => router.back()}
              aria-label="Geri dön"
              className="grid size-8 shrink-0 place-items-center rounded-full text-brand hover:bg-mint"
            >
              <ChevronLeft size={22} />
            </button>
            <h1 className="min-w-0 flex-1 truncate text-sm font-bold tracking-tight text-ink">
              {displayTitle}
            </h1>
            <span className="hidden shrink-0 rounded-full bg-mint px-2 py-0.5 text-[11px] font-semibold text-brand sm:inline-flex">
              {isLive ? `${vehicles.length} canlı araç` : 'Canlı araç yok'}
            </span>
          </div>
        </div>

        {/* Ekomobil tarzı sağ dikey yuvarlak harita aksiyon butonları */}
        <div className="pointer-events-none absolute right-2.5 top-[116px] z-[640] flex flex-col gap-2">
          <Link
            href="/"
            aria-label="Ana haritaya dön"
            title="Ana haritaya dön"
            className="pointer-events-auto grid size-10 place-items-center rounded-full border border-line bg-white text-brand shadow-sm hover:bg-mint"
          >
            <Home size={18} />
          </Link>
          <button
            type="button"
            onClick={live.refresh}
            aria-label="Canlı veriyi yenile"
            title="Canlı veriyi yenile"
            className="pointer-events-auto grid size-10 place-items-center rounded-full border border-line bg-white text-blue-600 shadow-sm hover:bg-blue-50"
          >
            <RefreshCw size={18} className={live.loading ? 'animate-spin' : ''} />
          </button>
        </div>
      </div>

      {/* EKOMOBİL TARZI ALT PANEL (Mobilde Bottom Sheet, Masaüstünde sol yan panel) */}
      <section
        aria-label="Hat detay paneli"
        className={`relative z-[660] flex flex-col overflow-hidden rounded-t-3xl border-t border-line bg-white shadow-[0_-6px_24px_rgba(0,0,0,0.12)] transition-[height] duration-200 md:order-1 md:h-full md:w-[410px] md:shrink-0 md:rounded-none md:border-r md:border-t-0 md:shadow-none ${
          sheetExpanded ? 'h-[78%]' : 'h-[50%]'
        }`}
      >
        {/* Mobil tutamaç çizgisi (genişlet / daralt) */}
        <button
          type="button"
          onClick={() => setSheetExpanded((v) => !v)}
          aria-label={sheetExpanded ? 'Paneli küçült' : 'Paneli büyüt'}
          className="flex w-full shrink-0 justify-center py-2 md:hidden"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300" />
        </button>

        {/* Üst hat başlığı + yuvarlak Hareket Saatleri butonu */}
        <div className="shrink-0 px-4 pt-1 pb-2 md:pt-4">
          <div className="flex items-start gap-3">
            <div className="pt-0.5">
              <RouteBadge code={detail.code} operator={detail.operator} size="md" />
            </div>
            <div className="min-w-0 flex-1">
              <h2 className="line-clamp-2 text-[15px] font-bold leading-snug text-ink">{displayTitle}</h2>
              <p className="mt-0.5 text-xs text-muted">
                {routeTypeLabel} · {detail.operator.name}
              </p>
            </div>

            {/* Ekomobil tarzı belirgin yuvarlak Hareket Saatleri butonu */}
            <button
              type="button"
              onClick={() => setActiveTab((t) => (t === 'schedule' ? 'stops' : 'schedule'))}
              aria-pressed={activeTab === 'schedule'}
              className="flex shrink-0 flex-col items-center gap-1"
            >
              <span
                className={`grid size-12 place-items-center rounded-full text-white shadow-sm transition-transform active:scale-95 ${
                  activeTab === 'schedule' ? 'bg-brand ring-4 ring-mint' : 'bg-[#F05A66] ring-4 ring-rose-100'
                }`}
              >
                <Clock size={22} />
              </span>
              <span className="text-[10px] font-semibold leading-tight text-ink">Hareket Saatleri</span>
            </button>
          </div>

          {/* 3 Yuvarlak Hızlı Aksiyon: Yön Değiştir · Favorilere Ekle/Çıkar · Paylaş */}
          <div className="mt-2.5 flex items-center justify-between gap-2 border-b border-line pb-2.5">
            <div className="flex items-center gap-1.5 text-[11px] font-semibold">
              <button
                type="button"
                onClick={() => setActiveTab('stops')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                  activeTab === 'stops' ? 'bg-brand text-white' : 'bg-page text-ink hover:bg-mint'
                }`}
              >
                <MapPin size={12} /> Duraklar ({activeDir?.stops.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('vehicles')}
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 ${
                  activeTab === 'vehicles' ? 'bg-brand text-white' : 'bg-page text-ink hover:bg-mint'
                }`}
              >
                <Bus size={12} /> Canlı ({isLive ? vehicles.length : 0})
              </button>
            </div>

            <div className="flex items-start gap-2.5">
              {detail.directions.length > 1 && (
                <button
                  type="button"
                  onClick={toggleDirection}
                  aria-label="Yön Değiştir"
                  className="flex flex-col items-center gap-0.5 text-center"
                >
                  <span className="grid size-8 place-items-center rounded-full bg-emerald-100 text-emerald-700 hover:bg-emerald-200">
                    <ArrowLeftRight size={15} />
                  </span>
                  <span className="text-[9px] font-medium leading-tight text-muted">Yön Değiştir</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => fav.toggleRoute(detail.code, detail.name, detail.operator.color)}
                aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
                className="flex flex-col items-center gap-0.5 text-center"
              >
                <span
                  className={`grid size-8 place-items-center rounded-full ${
                    isFav ? 'bg-amber-400 text-white' : 'bg-amber-100 text-amber-600 hover:bg-amber-200'
                  }`}
                >
                  <Star size={15} className={isFav ? 'fill-white' : ''} />
                </span>
                <span className="text-[9px] font-medium leading-tight text-muted">
                  {isFav ? 'Favoride' : 'Favori'}
                </span>
              </button>
              <button
                type="button"
                onClick={handleShare}
                aria-label="Paylaş"
                className="flex flex-col items-center gap-0.5 text-center"
              >
                <span className="grid size-8 place-items-center rounded-full bg-sky-100 text-sky-600 hover:bg-sky-200">
                  <Share2 size={15} />
                </span>
                <span className="text-[9px] font-medium leading-tight text-muted">
                  {copied ? 'Kopyalandı' : 'Paylaş'}
                </span>
              </button>
            </div>
          </div>
        </div>

        {/* Kaydırılabilir içerik: Duraklar (Ekomobil D ikonu + hat rozetleri) / Canlı Araçlar / Hareket Saatleri */}
        <div className="min-h-0 flex-1 overflow-y-auto px-3 pb-4">
          {statusNote && (
            <div className="mb-2 flex items-start gap-2 rounded-xl border border-line bg-mint p-2.5 text-xs text-brand">
              <Info size={14} className="mt-0.5 shrink-0" />
              <div className="space-y-1">
                <p>{statusNote}</p>
                {detail.announcement && (
                  <Link href={`/haberler/${detail.announcement.newsSlug}`} className="inline-flex items-center gap-1 font-semibold underline">
                    <Newspaper size={13} /> İlgili haberi oku
                  </Link>
                )}
              </div>
            </div>
          )}

          {activeDir?.geometryEstimated && (
            <div role="note" className="mb-2 flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2 text-[11px] text-amber-900">
              <AlertTriangle size={13} className="mt-0.5 shrink-0 text-sponsor" />
              <span>
                <b>{activeDir.geometrySource ? SOURCE_LABELS[activeDir.geometrySource] : 'Tahmini güzergâh'}</b> (kesikli çizgi)
              </span>
            </div>
          )}

          {activeTab === 'schedule' ? (
            <div className="flex h-full flex-col pt-1">
              <button
                type="button"
                onClick={() => setActiveTab('stops')}
                className="mb-2 inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-brand hover:underline"
              >
                <ArrowLeft size={13} /> Durak listesine dön
              </button>
              <SchedulePanel
                routeCode={detail.code}
                accentColor={detail.operator.color}
                initialDirection={activeDir?.direction ?? null}
                onDirectionChange={(dir) => {
                  const idx = detail.directions.findIndex((d) => d.direction === dir);
                  if (idx >= 0) setDirIdx(idx);
                }}
                className="min-h-0 flex-1 shadow-xs"
              />
            </div>
          ) : activeTab === 'vehicles' ? (
            <div className="space-y-2 pt-1">
              <p className="text-xs text-muted">
                {isLive
                  ? `Seçili yönde ${vehicles.length} canlı araç konum bildiriyor.`
                  : 'Şu anda canlı konum bildiren araç görünmüyor.'}
              </p>
              {isLive && vehicles.length > 0 && (
                <ul className="space-y-1.5">
                  {vehicles.map((v) => (
                    <li key={v.busId}>
                      <button
                        type="button"
                        onClick={() =>
                          setFocusTarget({ lat: v.position.lat, lng: v.position.lng, zoom: 16, key: `veh-${v.busId}-${Date.now()}` })
                        }
                        className="flex w-full items-center justify-between rounded-xl border border-line bg-page px-3 py-2 text-left text-xs hover:bg-mint"
                      >
                        <span className="font-bold text-ink">{v.plate || `Araç ${v.busId}`}</span>
                        <span className="text-muted">{v.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ) : activeDir?.stops.length ? (
            <ol className="divide-y divide-line">
              {activeDir.stops.map((s, idx) => (
                <li key={`${s.id}-${idx}`} className="py-2.5">
                  <div className="flex items-start gap-2.5">
                    {/* Ekomobil tarzı D (Durak) ikonu + altında durak kodu */}
                    <button
                      type="button"
                      onClick={() =>
                        setFocusTarget({ lat: s.lat, lng: s.lng, zoom: 16, key: `st-${s.id}-${Date.now()}` })
                      }
                      title="Durağı haritada göster"
                      className="flex w-11 shrink-0 flex-col items-center gap-0.5 pt-0.5"
                    >
                      <span className="grid size-7 place-items-center rounded-md border-2 border-[#2563EB] bg-white text-xs font-extrabold text-[#2563EB]">
                        D
                      </span>
                      <span className="text-[10px] font-medium tabular-nums text-muted">{s.id}</span>
                    </button>

                    {/* Durak adı + o duraktan geçen hatların işletme renkli rozetleri */}
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/?durak=${s.id}`}
                        className="block truncate text-sm font-bold text-ink hover:text-brand"
                      >
                        {s.name}
                      </Link>
                      {s.routeBadges && s.routeBadges.length > 0 && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          {s.routeBadges.map((rb) => (
                            <Link
                              key={rb.code}
                              href={`/hatlar/${encodeURIComponent(rb.code)}`}
                              style={{ background: rb.color }}
                              className={`inline-flex min-w-8 items-center justify-center rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white ${
                                rb.code === detail.code ? 'ring-2 ring-brand/40' : ''
                              }`}
                            >
                              {rb.code}
                            </Link>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                </li>
              ))}
            </ol>
          ) : (
            <p className="py-6 text-center text-xs text-muted">Bu hat için henüz durak listesi bulunmuyor.</p>
          )}
        </div>
      </section>
    </div>
  );
}
