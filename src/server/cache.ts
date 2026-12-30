import 'server-only';

/**
 * Süreç içi ortak önbellek + eş zamanlı istek birleştirme + son başarılı veri deposu.
 * Çoklu sunucu kurulumunda Redis vb. ile değiştirilebilir (aynı arayüz).
 */
interface Entry<T> { value: T; storedAt: number }

const g = globalThis as unknown as {
  __kzCache?: Map<string, Entry<unknown>>;
  __kzInflight?: Map<string, Promise<unknown>>;
  __kzLastGood?: Map<string, Entry<unknown>>;
  __kzCooldown?: { until: number; kind: string } | null;
};
const cache = (g.__kzCache ??= new Map());
const inflight = (g.__kzInflight ??= new Map());
const lastGood = (g.__kzLastGood ??= new Map());

export function getFresh<T>(key: string, ttlMs: number): Entry<T> | null {
  const e = cache.get(key) as Entry<T> | undefined;
  return e && Date.now() - e.storedAt < ttlMs ? e : null;
}

export function setFresh<T>(key: string, value: T) {
  const e = { value, storedAt: Date.now() };
  cache.set(key, e);
  lastGood.set(key, e);
  if (cache.size > 500) cache.delete(cache.keys().next().value!);
}

export function getLastGood<T>(key: string): Entry<T> | null {
  return (lastGood.get(key) as Entry<T>) ?? null;
}

/** Aynı anahtar için devam eden isteği paylaşır. */
export function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key) as Promise<T> | undefined;
  if (existing) return existing;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

export function getCooldown() {
  const c = g.__kzCooldown;
  return c && c.until > Date.now() ? c : null;
}
export function setCooldown(ms: number, kind: string) {
  g.__kzCooldown = { until: Date.now() + ms, kind };
}
