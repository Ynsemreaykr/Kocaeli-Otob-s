'use client';
import { useEffect } from 'react';
import Link from 'next/link';
import { AlertTriangle, Crosshair, Footprints, Heart, MapPin, Navigation, RefreshCw, X } from 'lucide-react';
import type { Arrival, LatLng, Stop, StopArrivals } from '@/lib/types';
import type { WalkState } from '@/hooks/useWalkRoute';
import { useLivePoll } from '@/hooks/useLivePoll';
import { useFavorites } from '@/hooks/useFavorites';
import { useLocation } from '@/hooks/useLocation';
import { RouteBadge } from '@/components/transit/RouteBadge';
import { BusStopSignIcon } from '@/components/transit/BusStopSignIcon';
import { fmtTime } from '@/components/transit/LiveStatus';
import { evaluateCatchStatus } from '@/lib/catch-estimate';
import { formatDistance, osmDirectionsUrl } from '@/lib/geo';

const EMPTY_ARRIVALS: Arrival[] = [];

export interface StopDrawerProps {
  stop: Pick<Stop, 'id' | 'name' | 'lat' | 'lng'>;
  onClose: () => void;
  onSelectRoute?: (code: string, direction?: string | null) => void;
  /** Durağa ulaşma modu ("Durağa git") açık mı? */
  goToMode?: boolean;
  /** Gerçek OpenRouteService yaya rotası durumu. */
  walkState?: WalkState;
  /** Yürüyüş başlangıç noktası (GPS veya manuel). */
  walkOrigin?: LatLng | null;
  walkOriginKind?: 'gps' | 'manual' | 'none';
  pickingOrigin?: boolean;
  onToggleGoToMode?: () => void;
  onStartPickOrigin?: () => void;
  onUseGpsOrigin?: () => void;
  /** Durağa kendi haritamız üzerinden toplu taşıma/yürüyüş yol tarifi açar. */
  onPlanTripTo?: () => void;
  /** Durağa yaklaşan canlı otobüsler güncellendikçe üst haritaya bildirilir (çift API isteği önlenir). */
  onArrivalsChange?: (arrivals: Arrival[]) => void;
}

/**
 * Harita üzerinde sol taraftan açılan kompakt seçili durak paneli.
 * - Mobil: ekran genişliğinin ~%68'ini kaplar, haritayı tamamen gizlemez.
 * - Masaüstü: daha geniş yan panel (w-96).
 * - Durağa ulaşma modu aktifken yürüyüş süresi/mesafesi ve otobüse yetişme tahmini gösterir.
 */
export function StopDrawer({
  stop,
  onClose,
  onSelectRoute,
  goToMode = false,
  walkState,
  walkOrigin,
  walkOriginKind = 'none',
  pickingOrigin = false,
  onToggleGoToMode,
  onStartPickOrigin,
  onUseGpsOrigin,
  onPlanTripTo,
  onArrivalsChange,
}: StopDrawerProps) {
  const live = useLivePoll<StopArrivals>(`/api/stops/${stop.id}/arrivals`);
  const fav = useFavorites();
  const { position } = useLocation();

  const env = live.env;
  const isLive = env?.status === 'live' && !live.clientError;
  const isStale = env?.status === 'stale' || (env?.status === 'live' && !!live.clientError);
  const isError = (env?.status === 'error' || (!env && !!live.clientError)) && !env?.data;
  const rawArrivals = env?.data?.arrivals;
  const arrivals = rawArrivals ?? EMPTY_ARRIVALS;
  const errMsg = live.clientError ?? (env?.error && env.error.kind !== 'empty' ? env.error.message : null);
  const stopName = env?.data?.stop.name || stop.name;

  useEffect(() => {
    onArrivalsChange?.(isLive && rawArrivals ? rawArrivals : EMPTY_ARRIVALS);
  }, [isLive, rawArrivals, onArrivalsChange]);

  useEffect(() => {
    return () => {
      onArrivalsChange?.(EMPTY_ARRIVALS);
    };
  }, [onArrivalsChange]);

  const walkOk = goToMode && walkState?.status === 'ok' ? walkState.route : null;
  const effectiveOrigin = walkOrigin ?? position;

  return (
    <aside
      aria-label={`${stopName} durak paneli`}
      className="pointer-events-auto flex max-h-full w-[68vw] max-w-[300px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-lg sm:w-80 sm:max-w-none md:w-96"
    >
      {/* Sadeleştirilmiş durak başlığı: özgün durak tabelası ikonu + çok satırlı durak adı + sağda favori/kapat */}
      <div className="border-b border-line bg-white px-3 py-2.5">
        <div className="flex items-start gap-2.5">
          <BusStopSignIcon />
          <div className="min-w-0 flex-1 pt-0.5">
            <h2 className="break-words text-sm font-bold leading-snug text-ink">{stopName}</h2>
            <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-muted">
              <span>
                Durak <b className="font-semibold text-ink">{stop.id}</b>
              </span>
              {goToMode && (
                <span className="rounded-full bg-blue-50 px-1.5 py-0.5 text-[10px] font-semibold text-blue-700">
                  Durağa git
                </span>
              )}
              <span className="inline-flex items-center gap-1 tabular-nums">
                {!env && live.loading ? (
                  <span className="inline-block h-2.5 w-10 animate-pulse rounded bg-mint" aria-label="Yükleniyor" />
                ) : env?.lastSuccessAt ? (
                  <span>{fmtTime(env.lastSuccessAt)}</span>
                ) : null}
                <button
                  type="button"
                  onClick={live.refresh}
                  aria-label="Yenile"
                  title="Verileri yenile"
                  className="grid size-5 place-items-center rounded-full text-brand hover:bg-mint"
                >
                  <RefreshCw size={11} className={live.loading ? 'animate-spin' : ''} />
                </button>
              </span>
            </div>
          </div>
          <div className="flex shrink-0 items-center gap-0.5">
            <button
              type="button"
              onClick={() => fav.toggleStop({ id: stop.id, name: stopName, lat: stop.lat, lng: stop.lng })}
              aria-label={fav.isStop(stop.id) ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              className="grid size-8 place-items-center rounded-full hover:bg-mint"
            >
              <Heart size={16} className={fav.isStop(stop.id) ? 'fill-danger text-danger' : 'text-muted'} />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Durak panelini kapat"
              className="grid size-8 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
            >
              <X size={17} />
            </button>
          </div>
        </div>
      </div>

      {/* Yalnızca eski veri veya bağlantı hatası durumunda uyarı şeridi göster */}
      {(isStale || isError) && (
        <div
          role="alert"
          className={`flex items-start gap-1.5 border-b px-3 py-1.5 text-[11px] ${
            isStale
              ? 'border-amber-100 bg-amber-50 text-amber-800'
              : 'border-red-100 bg-red-50 text-danger'
          }`}
        >
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span className="leading-snug">
            {isStale
              ? `${errMsg ? `${errMsg} ` : ''}Gösterilen veriler güncel değil (${fmtTime(env?.lastSuccessAt ?? null)}).`
              : errMsg || 'Canlı varış verisi alınamadı.'}
          </span>
        </div>
      )}

      {/* Durağa ulaşma modu: yürüyüş özeti + GPS / manuel başlangıç seçimi */}
      {goToMode && (
        <div className="space-y-1.5 border-b border-blue-100 bg-blue-50/70 px-3 py-2 text-[11px]">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1 font-bold text-blue-900">
              <Footprints size={13} /> Yaya rotası
            </span>
            <div className="flex items-center gap-1">
              {walkOriginKind === 'manual' && onUseGpsOrigin && (
                <button
                  type="button"
                  onClick={onUseGpsOrigin}
                  className="inline-flex items-center gap-0.5 rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-100"
                >
                  <Crosshair size={10} /> GPS
                </button>
              )}
              {onStartPickOrigin && (
                <button
                  type="button"
                  onClick={onStartPickOrigin}
                  className={`inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    pickingOrigin ? 'bg-blue-700 text-white' : 'bg-white text-blue-700 hover:bg-blue-100'
                  }`}
                >
                  <MapPin size={10} /> {pickingOrigin ? 'Haritaya dokun…' : 'Başlangıç seç'}
                </button>
              )}
            </div>
          </div>

          {walkOriginKind === 'none' ? (
            <p className="leading-snug text-blue-900">
              GPS konumu alınamadı. Konum izni verin veya <b>Başlangıç seç</b> ile haritadan konum işaretleyin.
            </p>
          ) : walkState?.status === 'loading' ? (
            <p className="text-blue-900">Gerçek yaya rotası hesaplanıyor…</p>
          ) : walkOk ? (
            <div className="space-y-0.5">
              <p className="text-blue-950">
                Tahmini yürüyüş: <b>{Math.max(1, Math.round(walkOk.durationSeconds / 60))} dk</b> ·{' '}
                <b>{formatDistance(walkOk.distanceMeters)}</b>
                <span className="ml-1 text-[10px] text-blue-700">({walkOriginKind === 'manual' ? 'manuel başlangıç' : 'GPS'})</span>
              </p>
              <p className="text-[10px] leading-snug text-blue-800/90">
                Tahmini varış ve yürüyüş süreleri değişebilir; kesin yetişme garantisi verilmez.
              </p>
            </div>
          ) : walkState?.status === 'error' ? (
            <p className="leading-snug text-danger">
              {walkState.message}{' '}
              <a
                href={osmDirectionsUrl(effectiveOrigin, stop)}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-brand underline"
              >
                OSM’de aç
              </a>
            </p>
          ) : null}
        </div>
      )}

      {/* Hata notu (canlı ama boş olmayan özel hata varsa) */}
      {!isStale && !isError && errMsg && (
        <div role="alert" className="flex items-start gap-1.5 border-b border-red-100 bg-red-50 px-3 py-1.5 text-[11px] text-danger">
          <AlertTriangle size={13} className="mt-0.5 shrink-0" />
          <span className="leading-snug">{errMsg}</span>
        </div>
      )}

      {/* Yaklaşan otobüsler — kompakt kaydırılabilir liste (ilk yüklemede skeleton, sonraki yenilemelerde mevcut veri korunur) */}
      <div className="min-h-0 flex-1 overflow-y-auto px-2 py-2">
        {!env && live.loading ? (
          <div className="space-y-1.5" aria-label="Yaklaşan otobüsler yükleniyor">
            {[0, 1, 2].map((i) => (
              <div key={i} className="flex items-center gap-2 rounded-xl border border-line bg-white px-2.5 py-2">
                <span className="h-6 w-10 animate-pulse rounded-lg bg-mint" />
                <div className="flex-1 space-y-1.5">
                  <span className="block h-3 w-3/4 animate-pulse rounded bg-page" />
                  <span className="block h-2.5 w-1/3 animate-pulse rounded bg-page" />
                </div>
                <span className="h-4 w-9 animate-pulse rounded bg-mint" />
              </div>
            ))}
          </div>
        ) : isError ? (
          <p className="py-6 text-center text-xs text-danger">Canlı varış verisi alınamadı.</p>
        ) : arrivals.length === 0 ? (
          <p className="py-6 text-center text-xs text-muted">Şu anda yaklaşan otobüs yok.</p>
        ) : (
          <ul className="space-y-1.5">
            {arrivals.map((a) => {
              const catchEst = walkOk && isLive ? evaluateCatchStatus(walkOk.durationSeconds, a.etaMinutes) : null;
              return (
                <li
                  key={`${a.busId}-${a.routeCode}`}
                  className={`rounded-xl border border-line bg-white px-2 py-1.5 ${isStale ? 'opacity-60' : ''}`}
                  style={{ borderLeft: `3px solid ${a.operator.color}` }}
                >
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectRoute?.(a.displayRouteCode, a.direction)}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left"
                      title="Güzergâhı haritada göster"
                    >
                      <RouteBadge code={a.displayRouteCode} operator={a.operator} size="sm" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-xs font-semibold leading-tight text-ink">{a.headSign}</span>
                        <span className="block truncate text-[10px] text-muted">
                          {a.stopsAway != null ? (a.stopsAway === 0 ? 'Durakta' : `${a.stopsAway} durak`) : '—'}
                        </span>
                      </span>
                    </button>
                    <div className="shrink-0 text-right">
                      {a.etaMinutes != null ? (
                        <span className="text-xs font-bold text-brand">
                          {a.etaMinutes <= 0 ? 'Şimdi' : `${a.etaMinutes} dk`}
                        </span>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      )}
                    </div>
                    <Link
                      href={`/hatlar/${encodeURIComponent(a.displayRouteCode)}`}
                      aria-label={`${a.displayRouteCode} hat detayı`}
                      className="shrink-0 text-[10px] font-semibold text-brand hover:underline"
                    >
                      Hat
                    </Link>
                  </div>
                  {catchEst && (
                    <div className="mt-1 flex items-center justify-between gap-1.5 pl-1">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${catchEst.badgeClass}`}>
                        {catchEst.label}
                      </span>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Kompakt alt yol tarifi çubuğu — uygulama içi harita üzerinden */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-line bg-white p-2 text-[11px] font-semibold">
        {onToggleGoToMode && (
          <button
            type="button"
            onClick={onToggleGoToMode}
            className={`flex items-center justify-center gap-1 rounded-xl py-1.5 ${
              goToMode ? 'bg-blue-700 text-white' : 'bg-brand text-white'
            }`}
          >
            <Footprints size={13} /> {goToMode ? 'Yürüyüşü kapat' : 'Durağa git'}
          </button>
        )}
        {onPlanTripTo ? (
          <button
            type="button"
            onClick={onPlanTripTo}
            className={`flex items-center justify-center gap-1 rounded-xl border border-line py-1.5 text-brand hover:bg-mint ${
              onToggleGoToMode ? '' : 'col-span-2 bg-brand text-white border-transparent'
            }`}
          >
            <Navigation size={13} /> Yol tarifi
          </button>
        ) : (
          <a
            href={osmDirectionsUrl(effectiveOrigin, stop)}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-1 rounded-xl border border-line py-1.5 text-brand hover:bg-mint ${
              onToggleGoToMode ? '' : 'col-span-2 bg-brand text-white border-transparent'
            }`}
          >
            <Navigation size={13} /> Yol tarifi
          </a>
        )}
      </div>
    </aside>
  );
}
