import 'server-only';
import {
  parseDepartureTime,
  type ScheduleDayGroup,
  type ScheduleDayKind,
  type ScheduleDeparture,
  type ScheduleDirection,
  type TransitSchedule,
} from '@/lib/schedule';
import { dedupe, getFresh, getLastGood, setFresh } from './cache';
import { REGION } from './kentkart';
import { distanceMeters } from '@/lib/geo';
import routesAll from '@/data/gtfs/routes-all.json';
import stopsAll from '@/data/gtfs/stops-all.json';
import marmarayRaw from '@/data/marmaray.json';
import marmarayOffsetsRaw from '@/data/marmaray-offsets.json';

type CompactStop = [string, string, number, number, number, string[]];
const ALL_STOPS = stopsAll as unknown as CompactStop[];
const ALL_ROUTES = routesAll as { shortName: string; longName: string }[];

const BASE = process.env.KENTKART_BASE_URL || 'https://service.kentkart.com/rl1/api';
const TIMEOUT = Number(process.env.KENTKART_TIMEOUT_MS) || 15000;
/** Statik tarife önbellek süresi: 1 saat (her kullanıcı için yeniden sorgulama yapılmaz). */
const SCHEDULE_TTL_MS = Number(process.env.SCHEDULE_CACHE_TTL_MS) || 60 * 60 * 1000;

const DAY_LABELS: Record<ScheduleDayKind, string> = {
  weekday: 'Hafta içi',
  saturday: 'Cumartesi',
  sunday: 'Pazar',
  holiday: 'Resmî tatil',
  night: 'Gece seferleri',
};

function classifyKentKartDay(desc: string): ScheduleDayKind | null {
  const s = (desc || '').trim();
  if (!s) return null;
  // KentKart standardı: "MTWTFss" = Hafta içi, "mtwtfSs" = Cumartesi, "mtwtfsS" = Pazar
  if (s === 'MTWTFss' || (/^M.*F/.test(s) && !s.includes('S'))) return 'weekday';
  if (s === 'mtwtfSs' || (s.length === 7 && s[5] === 'S' && s[6] === 's')) return 'saturday';
  if (s === 'mtwtfsS' || (s.length === 7 && s[6] === 'S' && s[5] === 's')) return 'sunday';
  if (/tatil|bayram|holiday/i.test(s)) return 'holiday';
  if (s === 'MTWTFSS') return 'weekday';
  return 'weekday';
}

function parseKentKartDateTime(raw?: string): string {
  if (raw && /^\d{14}$/.test(raw)) {
    const y = raw.slice(0, 4);
    const mo = raw.slice(4, 6);
    const d = raw.slice(6, 8);
    const h = raw.slice(8, 10);
    const mi = raw.slice(10, 12);
    const s = raw.slice(12, 14);
    return `${y}-${mo}-${d}T${h}:${mi}:${s}+03:00`;
  }
  return new Date().toISOString();
}

async function fetchKentKartDirectionSchedule(
  displayRouteCode: string,
  direction: '0' | '1',
): Promise<{ dir: ScheduleDirection | null; updatedAt: string | null }> {
  const qs = new URLSearchParams({
    region: REGION,
    lang: 'tr',
    direction,
    displayRouteCode,
    resultType: '111111',
  });
  const res = await fetch(`${BASE}/v2.0/route/info?${qs}`, {
    signal: AbortSignal.timeout(TIMEOUT),
    headers: { Accept: 'application/json', 'User-Agent': 'KirazpinarUlasim/0.3' },
    cache: 'no-store',
  });
  if (!res.ok) throw new Error(`KentKart HTTP ${res.status}`);
  const j = await res.json();
  if (String(j?.result?.code) !== '0') {
    throw new Error(`KentKart code ${j?.result?.code}`);
  }
  const updatedAt = parseKentKartDateTime(j?.result?.dateTime);
  const p = j?.pathList?.[0];
  if (!p) return { dir: null, updatedAt };

  const stops: any[] = Array.isArray(p.busStopList) ? p.busStopList : [];
  const originStop = stops[0]?.stopName ? String(stops[0].stopName).trim() : null;
  const destinationStop = stops.length > 1 && stops[stops.length - 1]?.stopName
    ? String(stops[stops.length - 1].stopName).trim()
    : null;

  const rawSchedules: any[] = Array.isArray(p.scheduleList) ? p.scheduleList : [];
  const byKind = new Map<ScheduleDayKind, ScheduleDayGroup>();

  for (const sch of rawSchedules) {
    const kind = classifyKentKartDay(String(sch.description ?? ''));
    if (!kind) continue;
    const rawTimes: any[] = Array.isArray(sch.timeList) ? sch.timeList : [];
    const deps: ScheduleDeparture[] = [];
    for (const item of rawTimes) {
      const parsed = parseDepartureTime(String(item.departureTime ?? ''));
      if (!parsed) continue;
      deps.push({
        time: parsed.time,
        sortMinutes: parsed.sortMinutes,
        variant: item.tripHeadSign ? String(item.tripHeadSign).trim() : null,
        tripId: item.tripId ? String(item.tripId) : null,
      });
    }
    deps.sort((a, b) => a.sortMinutes - b.sortMinutes);
    if (!deps.length) continue;

    const existing = byKind.get(kind);
    if (!existing) {
      byKind.set(kind, {
        kind,
        label: DAY_LABELS[kind],
        rawCode: String(sch.description ?? ''),
        departures: deps,
      });
    } else {
      // Aynı gün grubundan birden fazla kayıt gelirse saat+varyant tekilleştir
      const seen = new Set(existing.departures.map((d) => `${d.time}|${d.variant ?? ''}`));
      for (const d of deps) {
        const k = `${d.time}|${d.variant ?? ''}`;
        if (!seen.has(k)) {
          seen.add(k);
          existing.departures.push(d);
        }
      }
      existing.departures.sort((a, b) => a.sortMinutes - b.sortMinutes);
    }
  }

  const order: ScheduleDayKind[] = ['weekday', 'saturday', 'sunday', 'holiday', 'night'];
  const days = order.map((k) => byKind.get(k)).filter((x): x is ScheduleDayGroup => Boolean(x));
  if (!days.length) return { dir: null, updatedAt };

  return {
    updatedAt,
    dir: {
      direction: String(p.direction ?? direction),
      headSign: String(p.headSign ?? p.direction_name ?? '').trim() || `${displayRouteCode} Yön ${direction}`,
      originStop,
      destinationStop,
      days,
    },
  };
}

/**
 * Bir otobüs veya Akçaray tramvay hattı için doğrulanmış planlanan sefer saatlerini getirir.
 * Ortak sunucu önbelleği (1 saat TTL) ve eş zamanlı istek birleştirme kullanır.
 */
export async function getRouteSchedule(rawCode: string): Promise<TransitSchedule> {
  const code = rawCode.trim();
  const key = `schedule:route:${code.toUpperCase()}`;
  const fresh = getFresh<TransitSchedule>(key, SCHEDULE_TTL_MS);
  if (fresh) return fresh.value;

  const summary = ALL_ROUTES.find((r) => r.shortName.toUpperCase() === code.toUpperCase());
  const mode: 'bus' | 'tram' = /^T[123]$/i.test(code) ? 'tram' : 'bus';
  const name = summary?.longName || `${code} Hattı`;

  try {
    return await dedupe(key, async () => {
      const [d0, d1] = await Promise.allSettled([
        fetchKentKartDirectionSchedule(code, '0'),
        fetchKentKartDirectionSchedule(code, '1'),
      ]);
      const directions: ScheduleDirection[] = [];
      let updatedAt: string | null = null;

      for (const r of [d0, d1]) {
        if (r.status === 'fulfilled') {
          if (!updatedAt && r.value.updatedAt) updatedAt = r.value.updatedAt;
          if (r.value.dir) directions.push(r.value.dir);
        }
      }

      const result: TransitSchedule = {
        mode,
        code,
        name,
        status: directions.length > 0 ? 'available' : 'unavailable',
        source: 'KentKart resmî sefer tarifesi (Kocaeli)',
        updatedAt,
        note:
          directions.length > 0
            ? 'Saatler hattın başlangıç durağından planlanan kalkış saatleridir; ara duraklara varış süresi değildir.'
            : 'Bu hat için doğrulanmış sefer tarifesi bulunamadı.',
        directions,
      };
      setFresh(key, result);
      return result;
    });
  } catch {
    const lg = getLastGood<TransitSchedule>(key);
    if (lg) return lg.value;
    return {
      mode,
      code,
      name,
      status: 'unavailable',
      source: 'KentKart resmî sefer tarifesi (Kocaeli)',
      updatedAt: null,
      note: 'Sefer saatleri şu anda KentKart sunucusundan alınamadı. Lütfen daha sonra tekrar deneyin.',
      directions: [],
    };
  }
}

export interface MarmarayNearbyBusStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  routeCodes: string[];
}

export interface MarmarayStationScheduleResponse {
  station: { id: string; name: string; lat: number; lng: number; order: number; totalStations: number };
  schedule: TransitSchedule;
  officialLinks: { label: string; url: string }[];
  nearbyBusStops: MarmarayNearbyBusStop[];
}

interface RawMarmarayStation {
  id: string;
  name: string;
  lat: number;
  lng: number;
}

const MARMARAY_STATIONS = marmarayRaw.stations as RawMarmarayStation[];

interface MarmarayOffsetStation {
  id: string;
  name: string;
  gebzeToHalkaliOffsetMin: number;
  halkaliToGebzeOffsetMin: number;
}
interface MarmarayDirRule {
  first: string;
  regularEnd: string;
  intervalMin: number;
  lateRegular: string[];
  lateWeekendNight: string[];
}
const MARMARAY_OFFSETS = marmarayOffsetsRaw as {
  source: string;
  gebzeToHalkali: MarmarayDirRule;
  halkaliToGebze: MarmarayDirRule;
  stations: MarmarayOffsetStation[];
};

function hhmmToMin(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  const raw = h * 60 + m;
  return h < 3 ? raw + 1440 : raw;
}

function minToDeparture(totalMin: number, variant?: string): ScheduleDeparture {
  const norm = ((totalMin % 1440) + 1440) % 1440;
  const h = Math.floor(norm / 60);
  const m = norm % 60;
  return {
    time: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
    sortMinutes: h < 3 ? norm + 1440 : norm,
    variant: variant ?? null,
  };
}

function buildMarmarayDays(rule: MarmarayDirRule, offsetMin: number): ScheduleDayGroup[] {
  const start = hhmmToMin(rule.first);
  const end = hhmmToMin(rule.regularEnd);
  const baseRegular: ScheduleDeparture[] = [];
  for (let t = start; t <= end; t += rule.intervalMin) {
    baseRegular.push(minToDeparture(t + offsetMin));
  }

  const weekdayDeps: ScheduleDeparture[] = [
    ...baseRegular,
    ...rule.lateRegular.map((s) => minToDeparture(hhmmToMin(s) + offsetMin)),
  ];

  const weekendNightDeps: ScheduleDeparture[] = [
    ...baseRegular,
    ...rule.lateWeekendNight.map((s) => minToDeparture(hhmmToMin(s) + offsetMin, 'Gece seferi')),
  ];

  return [
    { kind: 'weekday', label: 'Hafta içi', departures: weekdayDeps },
    { kind: 'saturday', label: 'Cumartesi (+Gece)', departures: weekendNightDeps },
    { kind: 'sunday', label: 'Pazar', departures: weekdayDeps },
  ];
}

function foldTr(s: string): string {
  return s
    .toLocaleLowerCase('tr-TR')
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .trim();
}

/**
 * Marmaray istasyonu için planlanan referans sefer saatleri ve yakın otobüs durakları.
 * - İBB Açık Veri Portalı (`public-transport-gtfs-data / stop_times.csv`) gerçek 43 istasyon geçiş süreleri
 *   ve TCDD Taşımacılık güncel ilk/son sefer tarifesi kullanılır.
 * - Gerçek zamanlı tren konumu değildir; kullanıcıya açıkça planlanan referans tarife olduğu ve resmî TCDD bağlantıları sunulur.
 */
export function getMarmarayStationSchedule(stationId: string): MarmarayStationScheduleResponse | null {
  const q = foldTr(stationId);
  let idx = MARMARAY_STATIONS.findIndex((s) => s.id === stationId);
  if (idx < 0) idx = MARMARAY_STATIONS.findIndex((s) => foldTr(s.name) === q);
  if (idx < 0) idx = MARMARAY_STATIONS.findIndex((s) => foldTr(s.name).includes(q));
  if (idx < 0) return null;
  const st = MARMARAY_STATIONS[idx];

  const offsetRow =
    MARMARAY_OFFSETS.stations.find((x) => x.id === st.id) ??
    MARMARAY_OFFSETS.stations.find((x) => foldTr(x.name) === foldTr(st.name));

  const gebzeIdx = MARMARAY_STATIONS.findIndex((s) => foldTr(s.name) === 'gebze');
  const halkaliIdx = MARMARAY_STATIONS.findIndex((s) => foldTr(s.name) === 'halkali');
  const isFirstGebze = gebzeIdx === 0;

  const directions: ScheduleDirection[] = [];
  if (idx !== halkaliIdx) {
    directions.push({
      direction: 'halkali',
      headSign: `${st.name} → Halkalı Yönü`,
      originStop: st.name,
      destinationStop: 'Halkalı',
      days: buildMarmarayDays(MARMARAY_OFFSETS.gebzeToHalkali, offsetRow?.gebzeToHalkaliOffsetMin ?? 0),
    });
  }
  if (idx !== gebzeIdx) {
    directions.push({
      direction: 'gebze',
      headSign: `${st.name} → Gebze Yönü`,
      originStop: st.name,
      destinationStop: 'Gebze',
      days: buildMarmarayDays(MARMARAY_OFFSETS.halkaliToGebze, offsetRow?.halkaliToGebzeOffsetMin ?? 0),
    });
  }

  // İstasyona en yakın gerçek Kocaeli GTFS otobüs durakları (600m içi, en fazla 5 durak)
  const nearbyBusStops: MarmarayNearbyBusStop[] = ALL_STOPS
    .map((s) => ({
      id: s[0],
      name: s[1],
      lat: s[2],
      lng: s[3],
      distanceMeters: Math.round(distanceMeters(st, { lat: s[2], lng: s[3] })),
      routeCodes: s[5] ?? [],
    }))
    .filter((s) => s.distanceMeters <= 600)
    .sort((a, b) => a.distanceMeters - b.distanceMeters)
    .slice(0, 5);

  const schedule: TransitSchedule = {
    mode: 'marmaray',
    code: 'Marmaray',
    name: `${st.name} Marmaray İstasyonu`,
    status: 'available',
    source: 'TCDD / İBB Açık Veri GTFS (Planlanan referans tarife)',
    officialUrl: 'https://www.tcddtasimacilik.gov.tr/marmaray/tr/neredennereye',
    updatedAt: null,
    note:
      'TCDD güncel ilk/son sefer tarifesi ve İBB Açık Veri istasyon geçiş sürelerine dayalı planlanan referans saatlerdir (±2–5 dk değişebilir). Canlı tren konumu değildir.',
    directions,
  };

  return {
    station: {
      id: st.id,
      name: st.name,
      lat: st.lat,
      lng: st.lng,
      order: isFirstGebze ? idx + 1 : MARMARAY_STATIONS.length - idx,
      totalStations: MARMARAY_STATIONS.length,
    },
    schedule,
    officialLinks: [
      { label: 'TCDD Nereden Nereye Sorgulama', url: 'https://www.tcddtasimacilik.gov.tr/marmaray/tr/neredennereye' },
      { label: 'TCDD Günlük Tren Saatleri', url: 'https://www.tcddtasimacilik.gov.tr/marmaray/tr/gunluk_tren_saatleri' },
    ],
    nearbyBusStops,
  };
}
