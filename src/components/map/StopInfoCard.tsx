'use client';
import Link from 'next/link';
import { AlertTriangle, ArrowRight, Footprints, Heart, MapPin, Navigation, RefreshCw, X } from 'lucide-react';
import type { Stop, StopArrivals } from '@/lib/types';
import { useLivePoll } from '@/hooks/useLivePoll';
import { useFavorites } from '@/hooks/useFavorites';
import { useLocation } from '@/hooks/useLocation';
import { useStoredState } from '@/hooks/useStoredState';
import { RouteBadge } from '@/components/transit/RouteBadge';
import { fmtTime } from '@/components/transit/LiveStatus';
import { osmDirectionsUrl } from '@/lib/geo';

export interface StopInfoCardProps {
  stop: Pick<Stop, 'id' | 'name' | 'lat' | 'lng'>;
  pinned: boolean;
  onClose: () => void;
  onPin: () => void;
  onSelectRoute?: (code: string, direction?: string | null) => void;
  onWalkToStop?: () => void;
  onMouseEnter?: () => void;
  onMouseLeave?: () => void;
}

/**
 * Harita üzerindeki interaktif durak bilgi kartı.
 * Yalnızca aktif (hover veya seçili) durak için /api/stops/[stopId]/arrivals sorgular.
 */
export function StopInfoCard({
  stop,
  pinned,
  onClose,
  onPin,
  onSelectRoute,
  onWalkToStop,
  onMouseEnter,
  onMouseLeave,
}: StopInfoCardProps) {
  const live = useLivePoll<StopArrivals>(`/api/stops/${stop.id}/arrivals`);
  const fav = useFavorites();
  const { position } = useLocation();
  const [, setSelectedStop] = useStoredState<string | null>('kz:selectedStop', null);

  const env = live.env;
  const isLive = env?.status === 'live' && !live.clientError;
  const isStale = env?.status === 'stale' || (env?.status === 'live' && !!live.clientError);
  const isError = (env?.status === 'error' || (!env && !!live.clientError)) && !env?.data;
  const arrivals = env?.data?.arrivals ?? [];
  const errMsg = live.clientError ?? (env?.error && env.error.kind !== 'empty' ? env.error.message : null);

  return (
    <section
      aria-label={`${stop.name} durak bilgi kartı`}
      onMouseEnter={onMouseEnter}
      onMouseLeave={onMouseLeave}
      onClick={() => { if (!pinned) onPin(); }}
      className="pointer-events-auto card w-full max-w-md overflow-hidden shadow-md"
    >
      {/* Üst başlık */}
      <div className="flex items-start gap-2.5 border-b border-line bg-white p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-mint text-brand">
          <MapPin size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-snug">{env?.data?.stop.name || stop.name}</h3>
          <p className="text-xs text-muted">
            Durak kodu: <b className="text-ink">{stop.id}</b>
          </p>
        </div>
        <button
          onClick={(e) => {
            e.stopPropagation();
            fav.toggleStop({ id: stop.id, name: stop.name });
          }}
          aria-label={fav.isStop(stop.id) ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          className="grid size-8 place-items-center rounded-full hover:bg-mint"
        >
          <Heart size={18} className={fav.isStop(stop.id) ? 'fill-danger text-danger' : 'text-muted'} />
        </button>
        <button
          onClick={(e) => {
            e.stopPropagation();
            onClose();
          }}
          aria-label="Durak kartını kapat"
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-page"
        >
          <X size={18} />
        </button>
      </div>

      {/* Sade güncelleme saati + yalnızca hata/eski veri uyarısı */}
      <div className="flex items-center gap-2 border-b border-line bg-page px-3 py-1.5 text-xs">
        {isStale ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
            <span className="size-1.5 rounded-full bg-amber-500" />
            Güncel değil
          </span>
        ) : isError ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-semibold text-danger">
            <span className="size-1.5 rounded-full bg-danger" />
            Bağlantı hatası
          </span>
        ) : null}
        {!env && live.loading ? (
          <span className="inline-block h-2.5 w-12 animate-pulse rounded bg-mint" />
        ) : env?.lastSuccessAt ? (
          <span className="tabular-nums text-muted">{fmtTime(env.lastSuccessAt)}</span>
        ) : null}
        <button
          onClick={(e) => {
            e.stopPropagation();
            live.refresh();
          }}
          className="ml-auto grid size-6 place-items-center rounded-full text-brand hover:bg-mint"
          aria-label="Durak verisini yenile"
        >
          <RefreshCw size={13} className={live.loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {/* Hata / Eski veri uyarısı */}
      {errMsg && (
        <div role="alert" className="flex items-start gap-1.5 bg-red-50 px-3 py-2 text-xs text-danger">
          <AlertTriangle size={14} className="mt-0.5 shrink-0" />
          <span>
            {errMsg}
            {isStale && env?.lastSuccessAt && ' Gösterilen veriler güncel değildir.'}
          </span>
        </div>
      )}

      {/* Yaklaşan otobüsler */}
      <div className="max-h-52 overflow-y-auto p-2.5">
        {!env && live.loading ? (
          <div className="space-y-1.5" aria-label="Yükleniyor">
            {[0, 1].map((i) => (
              <div key={i} className="h-9 animate-pulse rounded-lg bg-page" />
            ))}
          </div>
        ) : isError ? (
          <p className="py-4 text-center text-xs text-danger">Durak verisi alınamadı. Tekrar deneyebilirsiniz.</p>
        ) : arrivals.length === 0 ? (
          <p className="py-4 text-center text-xs text-muted">Bu durağa şu anda yaklaşan otobüs bulunmuyor.</p>
        ) : (
          <ul className="space-y-1.5">
            {arrivals.slice(0, 6).map((a) => (
              <li
                key={`${a.busId}-${a.routeCode}`}
                className={`flex items-center gap-2 rounded-xl border border-line bg-white p-2 ${isStale ? 'opacity-60' : ''}`}
                style={{ borderLeft: `4px solid ${a.operator.color}` }}
              >
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelectRoute?.(a.displayRouteCode, a.direction);
                  }}
                  className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  title="Güzergâhı haritada göster"
                >
                  <RouteBadge code={a.displayRouteCode} operator={a.operator} size="sm" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-xs font-semibold text-ink">{a.headSign}</span>
                    <span className="block text-[11px] text-muted">
                      {a.stopsAway != null ? (a.stopsAway === 0 ? 'Durakta' : `${a.stopsAway} durak`) : '—'} ·{' '}
                      {a.operator.kind === 'unknown' ? 'Doğrulanamadı' : a.operator.name}
                    </span>
                  </span>
                </button>
                <div className="shrink-0 text-right">
                  {a.etaMinutes != null ? (
                    <span className="text-sm font-bold text-brand">
                      {a.etaMinutes <= 0 ? 'Şimdi' : `${a.etaMinutes} dk`}
                    </span>
                  ) : (
                    <span className="text-xs text-muted">—</span>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Alt eylemler */}
      <div className="grid grid-cols-2 gap-2 border-t border-line bg-white p-2.5 text-xs font-semibold">
        {onWalkToStop ? (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onWalkToStop();
            }}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-white"
          >
            <Footprints size={14} /> Yol tarifi
          </button>
        ) : (
          <a
            href={osmDirectionsUrl(position, stop)}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-center gap-1.5 rounded-xl bg-brand py-2 text-white"
          >
            <Navigation size={14} /> Yol tarifi
          </a>
        )}
        <Link
          href="/"
          onClick={() => setSelectedStop(stop.id)}
          className="flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-brand hover:bg-mint"
        >
          Durak detayı <ArrowRight size={14} />
        </Link>
      </div>
    </section>
  );
}
