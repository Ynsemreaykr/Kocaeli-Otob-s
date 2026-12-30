'use client';
import { useEffect, useState } from 'react';
import type { LatLng, WalkRoute } from '@/lib/types';

export type WalkState =
  | { status: 'idle' | 'loading' }
  | { status: 'ok'; route: WalkRoute }
  | { status: 'error'; kind: string; message: string };

/** Sunucu üzerinden ORS yaya rotası. Rota yoksa süre/rota GÖSTERİLMEZ. */
export function useWalkRoute(from: LatLng | null, to: LatLng | null): WalkState {
  const [state, setState] = useState<WalkState>({ status: 'idle' });
  // ~50 m altındaki konum değişimlerinde yeniden sorgulama
  const key = from && to ? [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(3)).join(',') : null;
  useEffect(() => {
    if (!key || !from || !to) return setState({ status: 'idle' });
    const c = new AbortController();
    setState({ status: 'loading' });
    fetch(`/api/walk?from=${from.lat},${from.lng}&to=${to.lat},${to.lng}`, { signal: c.signal })
      .then(async (r) => {
        const j = await r.json();
        setState(r.ok ? { status: 'ok', route: j.route } : { status: 'error', kind: j.error?.kind ?? 'error', message: j.error?.message ?? 'Rota alınamadı' });
      })
      .catch((e) => { if (e.name !== 'AbortError') setState({ status: 'error', kind: 'network', message: 'Rota alınamadı' }); });
    return () => c.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return state;
}
