import 'server-only';
import type { LatLng, WalkRoute } from '@/lib/types';
import { dedupe } from './cache';

/**
 * OpenRouteService (HeiGIT) yaya rotası servisi.
 * - API anahtarı yalnızca sunucuda `ORS_API_KEY` ortam değişkeninden okunur; asla istemciye veya loglara yazılmaz.
 * - Güncel uç nokta: https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson
 * - İstek sınırları: dakikalık 40, günlük 2000 istek (yapılandırılabilir, ortak önbellekli ve tekilleştirilmiş).
 */

const ORS_FOOT_URL =
  process.env.ORS_FOOT_URL || 'https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson';
const CACHE_TTL_MS = 15 * 60_000;
const PER_MINUTE_LIMIT = Number(process.env.ORS_PER_MINUTE_LIMIT) || 40;
const DAILY_LIMIT = Number(process.env.ORS_DAILY_LIMIT) || 2000;

export class WalkRouteError extends Error {
  constructor(
    public kind: 'not_configured' | 'rate_limited' | 'forbidden' | 'timeout' | 'network' | 'no_route' | 'upstream',
    message: string,
  ) {
    super(message);
  }
}

interface QuotaState {
  minuteTimestamps: number[];
  dayKey: string;
  dayCount: number;
}

const g = globalThis as unknown as {
  __kzOrsCache?: Map<string, { at: number; value: WalkRoute }>;
  __kzOrsQuota?: QuotaState;
};

const cache = (g.__kzOrsCache ??= new Map<string, { at: number; value: WalkRoute }>());

function todayKey(): string {
  return new Date().toISOString().slice(0, 10);
}

function getQuota(): QuotaState {
  const day = todayKey();
  if (!g.__kzOrsQuota || g.__kzOrsQuota.dayKey !== day) {
    g.__kzOrsQuota = { minuteTimestamps: [], dayKey: day, dayCount: 0 };
  }
  const now = Date.now();
  g.__kzOrsQuota.minuteTimestamps = g.__kzOrsQuota.minuteTimestamps.filter((t) => now - t < 60_000);
  return g.__kzOrsQuota;
}

function consumeQuota(): { ok: true } | { ok: false; reason: 'minute' | 'day' } {
  const q = getQuota();
  if (q.dayCount >= DAILY_LIMIT) return { ok: false, reason: 'day' };
  if (q.minuteTimestamps.length >= PER_MINUTE_LIMIT) return { ok: false, reason: 'minute' };
  q.minuteTimestamps.push(Date.now());
  q.dayCount += 1;
  return { ok: true };
}

function readApiKey(): string | null {
  const raw = (process.env.ORS_API_KEY || '').trim();
  if (!raw || raw === 'BURAYA_VERDIGIM_API_ANAHTARINI_YAZ') return null;
  return raw;
}

export function orsConfigured(): boolean {
  return Boolean(readApiKey());
}

export async function getWalkRoute(from: LatLng, to: LatLng): Promise<WalkRoute> {
  const key = readApiKey();
  if (!key) {
    throw new WalkRouteError('not_configured', 'Yürüyüş rotası servisi yapılandırılmadı (ORS_API_KEY).');
  }

  // ~11 m hassasiyetle önbellekleme (aynı yürüyüş rotası tekrar kota tüketmez)
  const ck = [from.lat, from.lng, to.lat, to.lng].map((n) => n.toFixed(4)).join(',');
  const hit = cache.get(ck);
  if (hit && Date.now() - hit.at < CACHE_TTL_MS) return hit.value;

  return dedupe(`ors:walk:${ck}`, async () => {
    const quota = consumeQuota();
    if (!quota.ok) {
      throw new WalkRouteError(
        'rate_limited',
        quota.reason === 'day'
          ? 'Günlük yürüyüş rotası sorgu sınırına (2000/gün) ulaşıldı.'
          : 'Dakikalık yürüyüş rotası sorgu sınırına (40/dk) ulaşıldı. Kısa süre sonra tekrar deneyin.',
      );
    }

    let res: Response;
    try {
      res = await fetch(ORS_FOOT_URL, {
        method: 'POST',
        headers: {
          Authorization: key,
          'Content-Type': 'application/json',
          Accept: 'application/geo+json, application/json',
        },
        body: JSON.stringify({
          coordinates: [
            [from.lng, from.lat],
            [to.lng, to.lat],
          ],
        }),
        signal: AbortSignal.timeout(10000),
        cache: 'no-store',
      });
    } catch (e: any) {
      if (e?.name === 'TimeoutError') throw new WalkRouteError('timeout', 'Rota servisi zaman aşımına uğradı.');
      throw new WalkRouteError('network', 'Rota servisine bağlanılamadı.');
    }

    if (res.status === 429) throw new WalkRouteError('rate_limited', 'Rota servisi istek sınırı aşıldı.');
    if (res.status === 401 || res.status === 403) {
      throw new WalkRouteError('forbidden', 'Rota servisi anahtarı geçersiz veya yetkisiz.');
    }
    if (res.status === 404) throw new WalkRouteError('no_route', 'Yürüyüş rotası bulunamadı.');
    if (!res.ok) throw new WalkRouteError('upstream', `Rota servisi hatası (HTTP ${res.status}).`);

    const j = await res.json();
    const f = j?.features?.[0];
    const coords = f?.geometry?.coordinates;
    const summary = f?.properties?.summary;
    if (!Array.isArray(coords) || coords.length < 2 || !summary) {
      throw new WalkRouteError('no_route', 'Yürüyüş rotası bulunamadı.');
    }

    const value: WalkRoute = {
      geometry: coords.map(([lng, lat]: [number, number]) => [lat, lng]),
      distanceMeters: Number(summary.distance) || 0,
      durationSeconds: Number(summary.duration) || 0,
      provider: 'openrouteservice',
    };

    cache.set(ck, { at: Date.now(), value });
    if (cache.size > 500) cache.delete(cache.keys().next().value!);
    return value;
  });
}
