/**
 * Genel sefer saatleri veri modeli.
 * Otobüs hatları, Akçaray tramvay hatları ve Marmaray tarafından ortak kullanılır.
 * Yapım aşamasındaki metro hatlarında sefer saatleri sunulmaz.
 */

export type ScheduleDayKind = 'weekday' | 'saturday' | 'sunday' | 'holiday' | 'night';

export interface ScheduleDeparture {
  /** Planlanan kalkış saati ("HH:MM" biçiminde, ör. "06:45", gece seferinde "00:20" / "01:20"). */
  time: string;
  /** Gün içi dakika cinsinden sıralama değeri (03:00 öncesi gece seferleri için +1440). */
  sortMinutes: number;
  /** Varsa varyant / güzergâh açıklaması (ör. "ANADOLU OSB GİDER/KALKAR"). */
  variant?: string | null;
  /** Varsa sefer kimliği. */
  tripId?: string | null;
}

export interface ScheduleDayGroup {
  kind: ScheduleDayKind;
  label: string;
  /** Ham servis açıklaması (ör. KentKart "MTWTFss"). */
  rawCode?: string;
  departures: ScheduleDeparture[];
}

export interface ScheduleDirection {
  direction: string;
  headSign: string;
  originStop: string | null;
  destinationStop: string | null;
  days: ScheduleDayGroup[];
}

export interface TransitSchedule {
  mode: 'bus' | 'tram' | 'marmaray';
  code: string;
  name: string;
  status: 'available' | 'unavailable';
  /** Veri kaynağı açıklaması (ör. "KentKart resmî sefer tarifesi"). */
  source: string;
  /** Resmî sorgulama bağlantısı (özellikle kaynak erişilemiyorsa). */
  officialUrl?: string;
  /** Tarife verisinin sunucudan alındığı / güncellendiği tarih (ISO). */
  updatedAt: string | null;
  /** Kaynak erişilemez veya tarife boşsa şeffaf açıklama. */
  note?: string;
  directions: ScheduleDirection[];
}

/**
 * Türkiye saat diliminde (`Europe/Istanbul`) mevcut gün/saat bilgisini döndürür.
 */
export function getIstanbulNow(now: Date = new Date()): {
  dayOfWeek: number; // 0=Pazar ... 6=Cumartesi
  minutesOfDay: number;
  serviceMinutes: number; // 00:00-02:59 arası 1440+ olarak işlenir
  hhmm: string;
} {
  const fmt = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Europe/Istanbul',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const parts = Object.fromEntries(fmt.formatToParts(now).map((p) => [p.type, p.value]));
  const map: Record<string, number> = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const dayOfWeek = map[parts.weekday] ?? now.getDay();
  const h = Number(parts.hour) % 24;
  const m = Number(parts.minute) || 0;
  const minutesOfDay = h * 60 + m;
  const serviceMinutes = h < 3 ? minutesOfDay + 1440 : minutesOfDay;
  return {
    dayOfWeek,
    minutesOfDay,
    serviceMinutes,
    hhmm: `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`,
  };
}

/** Mevcut gün kategorisini seçer (varsa resmî tatil öncelikli, yoksa Pazar/Cumartesi/Hafta içi). */
export function pickDefaultDayKind(available: ScheduleDayKind[], now: Date = new Date()): ScheduleDayKind {
  if (!available.length) return 'weekday';
  const { dayOfWeek } = getIstanbulNow(now);
  const preferred: ScheduleDayKind =
    dayOfWeek === 0 ? 'sunday' : dayOfWeek === 6 ? 'saturday' : 'weekday';
  if (available.includes(preferred)) return preferred;
  return available[0];
}

/** HH:MM veya HH:MM:SS metnini HH:MM ve servis dakikasına çevirir. */
export function parseDepartureTime(raw: string): { time: string; sortMinutes: number } | null {
  const m = /^(\d{1,2}):(\d{2})(?::\d{2})?$/.exec((raw || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(min) || min > 59 || h > 29) return null;
  const displayH = h % 24;
  const time = `${String(displayH).padStart(2, '0')}:${String(min).padStart(2, '0')}`;
  const sortMinutes = h < 3 ? h * 60 + min + 1440 : h * 60 + min;
  return { time, sortMinutes };
}

/**
 * Verilen gün grubunda (yalnızca bugün seçiliyse) sıradaki planlanan kalkış indeksini ve
 * kalan dakikayı hesaplar.
 */
export function findNextDeparture(
  departures: ScheduleDeparture[],
  now: Date = new Date(),
): { nextIndex: number; remainingMinutes: number | null; first: string | null; last: string | null } {
  if (!departures.length) {
    return { nextIndex: -1, remainingMinutes: null, first: null, last: null };
  }
  const { serviceMinutes } = getIstanbulNow(now);
  const idx = departures.findIndex((d) => d.sortMinutes >= serviceMinutes);
  return {
    nextIndex: idx,
    remainingMinutes: idx >= 0 ? departures[idx].sortMinutes - serviceMinutes : null,
    first: departures[0].time,
    last: departures[departures.length - 1].time,
  };
}
