'use client';
import { useCallback, useEffect, useState } from 'react';

/** localStorage tabanlı, sekmeler arası senkron durum. */
export function useStoredState<T>(key: string, initial: T): [T, (v: T | ((p: T) => T)) => void, boolean] {
  const [value, setValue] = useState<T>(initial);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(key);
      if (raw != null) setValue(JSON.parse(raw));
    } catch {}
    setReady(true);
    const onStorage = (e: StorageEvent) => {
      if (e.key === key) try { setValue(e.newValue ? JSON.parse(e.newValue) : initial); } catch {}
    };
    const onLocal = (e: Event) => {
      const d = (e as CustomEvent).detail;
      if (d?.key === key) setValue(d.value);
    };
    window.addEventListener('storage', onStorage);
    window.addEventListener('kz-storage', onLocal);
    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('kz-storage', onLocal);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  const set = useCallback((v: T | ((p: T) => T)) => {
    setValue((prev) => {
      const next = typeof v === 'function' ? (v as (p: T) => T)(prev) : v;
      try { localStorage.setItem(key, JSON.stringify(next)); } catch {}
      queueMicrotask(() => window.dispatchEvent(new CustomEvent('kz-storage', { detail: { key, value: next } })));
      return next;
    });
  }, [key]);

  return [value, set, ready];
}
