'use client';
import { useState } from 'react';
import { ArrowLeftRight, Footprints, Heart, MapPin, Navigation, X } from 'lucide-react';
import { useLocation } from '@/hooks/useLocation';
import { useWalkRoute } from '@/hooks/useWalkRoute';
import { useFavorites } from '@/hooks/useFavorites';
import type { StopWithDistance } from '@/hooks/useSelectedStop';
import { distanceMeters, formatDistance, osmDirectionsUrl } from '@/lib/geo';
import { StopPicker } from './StopPicker';

export function NearestStopCard({ stop, stopName, stops, mode, onSelect, onClearManual }: {
  stop: StopWithDistance | null;
  stopName: string;
  stops: StopWithDistance[];
  mode: 'manual' | 'nearest' | 'default';
  onSelect: (id: string | null) => void;
  onClearManual?: () => void;
}) {
  const [picking, setPicking] = useState(false);
  const { position, status, request } = useLocation();
  const walk = useWalkRoute(position, stop);
  const fav = useFavorites();
  const crow = position && stop ? distanceMeters(position, stop) : null;

  const title = mode === 'nearest' ? 'En yakın durak' : mode === 'manual' ? 'Seçili durak' : 'Varsayılan durak';

  return (
    <section className="card p-4" aria-label={title}>
      <div className="flex items-start gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-mint text-brand"><MapPin size={22} /></span>
        <div className="min-w-0 flex-1">
          <p className="text-xs font-semibold uppercase tracking-wide text-muted">{title}</p>
          <h2 className="truncate text-lg font-bold leading-tight">{stopName}</h2>
          <p className="text-sm text-muted">Durak kodu: <b className="text-ink">{stop?.id ?? '—'}</b></p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {stop && (
            <button
              type="button"
              aria-label={fav.isStop(stop.id) ? 'Favorilerden çıkar' : 'Favorilere ekle'}
              onClick={() => fav.toggleStop({ id: stop.id, name: stop.name })}
              className="grid size-10 place-items-center rounded-full hover:bg-mint"
            >
              <Heart size={20} className={fav.isStop(stop.id) ? 'fill-danger text-danger' : 'text-muted'} />
            </button>
          )}
          {mode === 'manual' && (
            <button
              type="button"
              aria-label="Manuel durak seçimini kaldır"
              title="Seçimi kaldır"
              onClick={() => (onClearManual ? onClearManual() : onSelect(null))}
              className="grid size-10 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
            >
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 rounded-xl bg-page px-3 py-2 text-sm">
        <Footprints size={16} className="text-brand" />
        {!position ? (
          status === 'denied' || status === 'unavailable'
            ? <span className="text-muted">Konum izni yok. Durağı elle seçebilirsiniz.</span>
            : <button className="font-semibold text-brand" onClick={request}>Yürüyüş süresi için konumumu kullan</button>
        ) : walk.status === 'ok' ? (
          <span><b>{Math.max(1, Math.round(walk.route.durationSeconds / 60))} dk</b> yürüyüş · {formatDistance(walk.route.distanceMeters)}</span>
        ) : walk.status === 'loading' ? (
          <span className="text-muted">Yürüyüş rotası hesaplanıyor…</span>
        ) : (
          <span className="text-muted">
            Yürüyüş süresi hesaplanamadı{crow != null && <> · kuş uçuşu {formatDistance(crow)}</>}
          </span>
        )}
      </div>

      <div className="mt-3 grid grid-cols-2 gap-2">
        <a
          href={stop ? osmDirectionsUrl(position, stop) : '#'}
          target="_blank" rel="noopener noreferrer"
          className="flex items-center justify-center gap-2 rounded-xl bg-brand py-2.5 text-sm font-semibold text-white"
        >
          <Navigation size={16} /> Yol tarifi
        </a>
        <button onClick={() => setPicking(true)} className="flex items-center justify-center gap-2 rounded-xl border border-line py-2.5 text-sm font-semibold text-brand">
          <ArrowLeftRight size={16} /> Durak değiştir
        </button>
      </div>
      {picking && <StopPicker stops={stops} selectedId={stop?.id ?? ''} onSelect={onSelect} onClose={() => setPicking(false)} onUseNearest={() => onSelect(null)} />}
    </section>
  );
}
