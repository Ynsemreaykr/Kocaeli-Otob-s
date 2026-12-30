'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { LiveEnvelope } from '@/lib/types';
import { APP } from '@/config/app';

export interface LivePollState<T> {
  env: LiveEnvelope<T> | null;
  loading: boolean;
  /** Tarayıcı ↔ bizim sunucu arası bağlantı hatası (çevrimdışı vb.) */
  clientError: string | null;
  refresh: () => void;
}

/**
 * Canlı veri yoklayıcı. Sayfa arka plandayken durur, görünür olunca hemen yeniler.
 * Ağ çevrimdışıyken istek atmaz.
 */
export function useLivePoll<T>(url: string | null, intervalMs: number = APP.liveRefreshMs): LivePollState<T> {
  const [env, setEnv] = useState<LiveEnvelope<T> | null>(null);
  const [loading, setLoading] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const ctrl = useRef<AbortController | null>(null);
  const urlRef = useRef(url);
  urlRef.current = url;

  const run = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current);
    const u = urlRef.current;
    if (!u) return;
    const schedule = () => {
      if (!document.hidden) timer.current = setTimeout(run, intervalMs);
    };
    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setClientError('Çevrimdışısınız. Canlı veri alınamıyor.');
      schedule();
      return;
    }
    ctrl.current?.abort();
    const c = new AbortController();
    ctrl.current = c;
    setLoading(true);
    try {
      const res = await fetch(u, { signal: c.signal, cache: 'no-store' });
      const j = (await res.json()) as LiveEnvelope<T>;
      if (urlRef.current !== u) return;
      if (j && 'status' in j) setEnv(j);
      setClientError(null);
    } catch (e: any) {
      if (e?.name === 'AbortError') return;
      setClientError('Sunucuya ulaşılamadı.');
      // Eski veriyi "canlı" gibi göstermemek için durumu stale'e çek.
      setEnv((prev) => (prev && prev.status === 'live' ? { ...prev, status: 'stale' } : prev));
    } finally {
      if (ctrl.current === c) setLoading(false);
      schedule();
    }
  }, [intervalMs]);

  useEffect(() => {
    setEnv(null);
    run();
    const onVis = () => {
      if (document.hidden) {
        if (timer.current) clearTimeout(timer.current);
      } else run();
    };
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('online', run);
    return () => {
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('online', run);
      if (timer.current) clearTimeout(timer.current);
      ctrl.current?.abort();
    };
  }, [url, run]);

  return { env, loading, clientError, refresh: run };
}
