import 'server-only';
import type { LiveEnvelope, LiveErrorKind } from '@/lib/types';
import { dedupe, getCooldown, getFresh, getLastGood, setCooldown, setFresh } from './cache';

/** KentKart HTTP istemcisi. Yalnızca sunucuda çalışır. */
const BASE = process.env.KENTKART_BASE_URL || 'https://service.kentkart.com/rl1/api';
export const REGION = process.env.KENTKART_REGION || '004';
const TTL = Number(process.env.KENTKART_CACHE_TTL_MS) || 15000;
const TIMEOUT = Number(process.env.KENTKART_TIMEOUT_MS) || 15000;
const COOLDOWN = Number(process.env.KENTKART_COOLDOWN_MS) || 60000;

export class KentKartError extends Error {
  constructor(
    public kind: LiveErrorKind,
    message: string,
    public detail?: { httpStatus?: number; resultCode?: string; cause?: string },
  ) {
    super(message);
  }
}

const MESSAGES: Record<LiveErrorKind, string> = {
  rate_limited: 'KentKart istek sınırına ulaşıldı (429). Bir süre sonra tekrar denenecek.',
  forbidden: 'KentKart erişimi reddetti (403).',
  timeout: 'KentKart yanıt vermedi (zaman aşımı).',
  network: 'KentKart sunucusuna bağlanılamadı.',
  upstream_http: 'KentKart beklenmeyen bir HTTP yanıtı döndürdü.',
  upstream_code: 'KentKart isteği başarısız olarak işaretledi.',
  bad_response: 'KentKart yanıtı çözümlenemedi.',
  empty: 'KentKart boş sonuç döndürdü.',
  cooldown: 'Erişim kısıtlaması nedeniyle KentKart sorguları geçici olarak durduruldu.',
};

async function fetchOnce(url: string): Promise<any> {
  const t0 = Date.now();
  let res: Response;
  try {
    res = await fetch(url, {
      signal: AbortSignal.timeout(TIMEOUT),
      headers: { Accept: 'application/json', 'User-Agent': 'KirazpinarUlasim/0.2' },
      cache: 'no-store',
    });
  } catch (e: any) {
    const ms = Date.now() - t0;
    const cause = e?.cause?.code || e?.code || e?.name || 'unknown';
    console.error(`[KentKart] ${url} -> FETCH_ERR (${ms}ms) cause=${cause} msg=${e?.message}`);
    if (e?.name === 'TimeoutError' || e?.name === 'AbortError' || cause === 'UND_ERR_CONNECT_TIMEOUT') {
      throw new KentKartError('timeout', MESSAGES.timeout, { cause });
    }
    throw new KentKartError('network', MESSAGES.network, { cause });
  }

  if (res.status === 429) {
    console.error(`[KentKart] ${url} -> HTTP 429 (${Date.now() - t0}ms)`);
    setCooldown(COOLDOWN, 'rate_limited');
    throw new KentKartError('rate_limited', MESSAGES.rate_limited, { httpStatus: 429 });
  }
  if (res.status === 403) {
    console.error(`[KentKart] ${url} -> HTTP 403 (${Date.now() - t0}ms)`);
    setCooldown(COOLDOWN, 'forbidden');
    throw new KentKartError('forbidden', MESSAGES.forbidden, { httpStatus: 403 });
  }
  if (!res.ok) {
    console.error(`[KentKart] ${url} -> HTTP ${res.status} (${Date.now() - t0}ms)`);
    throw new KentKartError('upstream_http', `${MESSAGES.upstream_http} (HTTP ${res.status})`, { httpStatus: res.status });
  }

  let json: any;
  try {
    json = await res.json();
  } catch (e: any) {
    console.error(`[KentKart] ${url} -> JSON_PARSE_ERR (${Date.now() - t0}ms) ${e?.message}`);
    throw new KentKartError('bad_response', MESSAGES.bad_response, { httpStatus: res.status });
  }

  const code = json?.result?.code;
  if (code === undefined) {
    console.error(`[KentKart] ${url} -> MISSING_RESULT_CODE (${Date.now() - t0}ms)`);
    throw new KentKartError('bad_response', MESSAGES.bad_response, { httpStatus: res.status });
  }
  if (String(code) !== '0') {
    console.error(`[KentKart] ${url} -> RESULT_CODE=${code} msg=${json?.result?.message ?? ''} (${Date.now() - t0}ms)`);
    throw new KentKartError('upstream_code', `${MESSAGES.upstream_code} (code ${code}: ${json?.result?.message ?? ''})`, {
      httpStatus: res.status,
      resultCode: String(code),
    });
  }
  return json;
}

/** Geçici TCP/reset hatalarında en fazla 1 kez kısa beklemeli yeniden deneme (429/403'te asla denenmez). */
async function rawGet(path: string, params: Record<string, string>): Promise<any> {
  const url = `${BASE}${path}?${new URLSearchParams(params)}`;
  try {
    return await fetchOnce(url);
  } catch (e) {
    if (e instanceof KentKartError && (e.kind === 'network' || e.kind === 'timeout')) {
      await new Promise((r) => setTimeout(r, 400));
      return await fetchOnce(url);
    }
    throw e;
  }
}

export async function kentkartLive<TRaw, T>(
  key: string,
  path: string,
  params: Record<string, string>,
  map: (raw: TRaw) => T,
  isEmpty?: (v: T) => boolean,
): Promise<LiveEnvelope<T>> {
  const servedAt = new Date().toISOString();
  const fresh = getFresh<T>(key, TTL);
  const wrapFresh = (v: T, at: number): LiveEnvelope<T> => ({
    status: 'live',
    data: v,
    lastSuccessAt: new Date(at).toISOString(),
    servedAt,
    ...(isEmpty?.(v) ? { error: { kind: 'empty' as const, message: MESSAGES.empty } } : {}),
  });
  if (fresh) return wrapFresh(fresh.value, fresh.storedAt);

  const fail = (kind: LiveErrorKind, message: string): LiveEnvelope<T> => {
    const lg = getLastGood<T>(key);
    return lg
      ? { status: 'stale', data: lg.value, lastSuccessAt: new Date(lg.storedAt).toISOString(), servedAt, error: { kind, message } }
      : { status: 'error', data: null, lastSuccessAt: null, servedAt, error: { kind, message } };
  };

  const cd = getCooldown();
  if (cd) return fail('cooldown', `${MESSAGES.cooldown} (${cd.kind})`);

  try {
    const value = await dedupe(key, async () => {
      const raw = await rawGet(path, { ...params, region: REGION });
      const v = map(raw as TRaw);
      setFresh(key, v);
      return v;
    });
    return wrapFresh(value, Date.now());
  } catch (e) {
    if (e instanceof KentKartError) return fail(e.kind, e.message);
    return fail('bad_response', MESSAGES.bad_response);
  }
}

/** API sayısal alanları string döndürebilir. */
export const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
