'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, ChevronDown, ChevronUp, Clock, ExternalLink, Info, MapPin, X } from 'lucide-react';
import {
  findNextDeparture,
  pickDefaultDayKind,
  type ScheduleDayKind,
  type TransitSchedule,
} from '@/lib/schedule';

export interface SchedulePanelProps {
  /** Hat kodu (ör. "410", "480", "200", "41BÇ", "T1"). */
  routeCode: string;
  /** İşletme rengi (#1EA9BD UlaşımPark, #006633 Kooperatif, #6B7280 doğrulanamayan). */
  accentColor?: string;
  /** Haritada seçili yön varsa varsayılan yön olarak eşleştirilir ve dışarıdan değişince senkron kalır. */
  initialDirection?: string | null;
  /** Kullanıcı panel içinden yön değiştirirse üst bileşene bildirir. */
  onDirectionChange?: (direction: string) => void;
  /** Ayrı pencere olarak açıldığında sağ üstte X kapatma butonu gösterir. */
  onClose?: () => void;
  /** Pencere dış kapsayıcısı için ek sınıf (ör. harita üzeri dar dikey pencere). */
  className?: string;
}

function fmtDateTimeTR(iso: string | null): string {
  if (!iso) return 'Bilinmiyor';
  try {
    return new Intl.DateTimeFormat('tr-TR', {
      timeZone: 'Europe/Istanbul',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

function formatHeading(headSign: string): string {
  const clean = (headSign || '').trim();
  if (!clean) return '';
  const parts = clean.split(/\s*[-–—]\s*/).filter(Boolean);
  const titleTr = (s: string) =>
    s
      .split(/\s+/)
      .map((w) => {
        if (/^(OSB|SGK|SSK|GTÜ|TCDD|A\.Ş\.)$/i.test(w)) return w.toLocaleUpperCase('tr-TR');
        const lower = w.toLocaleLowerCase('tr-TR');
        return lower.charAt(0).toLocaleUpperCase('tr-TR') + lower.slice(1);
      })
      .join(' ');
  return parts.length >= 2 ? parts.map(titleTr).join(' → ') : titleTr(clean);
}

/**
 * Tek sütunlu, dikey kaydırılabilir, işletme renkli sefer saatleri penceresi.
 * - Başlık, yön değiştirme ve gün filtreleri üstte sabit kalır; yalnızca saat listesi kaydırılır.
 * - Her satırda kesinlikle tek bir kalkış saati bulunur.
 * - Sıradaki planlanan kalkış işletme rengiyle vurgulanır ve otomatik olarak görünür alana kaydırılır.
 * - Uzun güzergâh varyantları ilgili saat satırında açılabilir detay olarak sunulur.
 */
export function SchedulePanel({
  routeCode,
  accentColor = '#064E3B',
  initialDirection,
  onDirectionChange,
  onClose,
  className = '',
}: SchedulePanelProps) {
  const [data, setData] = useState<TransitSchedule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [dirIdx, setDirIdx] = useState(0);
  const [dayKind, setDayKind] = useState<ScheduleDayKind>('weekday');
  const [expandedRow, setExpandedRow] = useState<number | null>(null);
  const nextRowRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    setLoading(true);
    setError(null);
    setExpandedRow(null);
    fetch(`/api/routes/${encodeURIComponent(routeCode)}/schedule`, { signal: ctrl.signal })
      .then(async (r) => {
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        return (await r.json()) as TransitSchedule;
      })
      .then((sch) => {
        if (!active) return;
        setData(sch);
        const preferredIdx =
          initialDirection != null
            ? Math.max(
                0,
                sch.directions.findIndex((d) => d.direction === initialDirection),
              )
            : 0;
        setDirIdx(preferredIdx);
        const firstDir = sch.directions[preferredIdx] ?? sch.directions[0];
        if (firstDir) {
          setDayKind(pickDefaultDayKind(firstDir.days.map((d) => d.kind)));
        }
      })
      .catch((e) => {
        if (!active || e?.name === 'AbortError') return;
        setError('Sefer saatleri alınamadı.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routeCode]);

  // Haritadan yön değiştirildiğinde yeniden istek atmadan seçili yönü senkronize et
  useEffect(() => {
    if (!data || initialDirection == null) return;
    const idx = data.directions.findIndex((d) => d.direction === initialDirection);
    if (idx >= 0) {
      setDirIdx(idx);
      setExpandedRow(null);
      const kinds = data.directions[idx].days.map((x) => x.kind);
      setDayKind((prev) => (kinds.includes(prev) ? prev : pickDefaultDayKind(kinds)));
    }
  }, [data, initialDirection]);

  const activeDir = data?.directions[dirIdx] ?? data?.directions[0] ?? null;
  const availableDays = useMemo(() => activeDir?.days ?? [], [activeDir]);
  const activeDay = useMemo(
    () => availableDays.find((d) => d.kind === dayKind) ?? availableDays[0] ?? null,
    [availableDays, dayKind],
  );

  const todayKind = useMemo(() => pickDefaultDayKind(availableDays.map((d) => d.kind)), [availableDays]);
  const isTodaySelected = activeDay?.kind === todayKind;

  const nextInfo = useMemo(
    () => (activeDay ? findNextDeparture(activeDay.departures) : { nextIndex: -1, remainingMinutes: null, first: null, last: null }),
    [activeDay],
  );

  // Pencere açıldığında veya gün/yön değiştiğinde sıradaki seferi otomatik olarak görünür hale getir
  useEffect(() => {
    if (!isTodaySelected || nextInfo.nextIndex < 0) return;
    const timer = setTimeout(() => {
      nextRowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(timer);
  }, [isTodaySelected, nextInfo.nextIndex, dirIdx, dayKind, loading]);

  const switchDirection = () => {
    if (!data || data.directions.length < 2) return;
    const nextIdx = (dirIdx + 1) % data.directions.length;
    setDirIdx(nextIdx);
    setExpandedRow(null);
    const nextDir = data.directions[nextIdx];
    if (nextDir) {
      const kinds = nextDir.days.map((x) => x.kind);
      if (!kinds.includes(dayKind)) setDayKind(pickDefaultDayKind(kinds));
      onDirectionChange?.(nextDir.direction);
    }
  };

  return (
    <aside
      aria-label={`${routeCode} hareket saatleri`}
      className={`pointer-events-auto flex flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-lg ${className}`}
    >
      {/* SABİT ÜST BÖLÜM: Başlık + Yön değiştirme + Gün filtreleri */}
      <div className="shrink-0 border-b border-line bg-white">
        {/* Başlık satırı */}
        <div className="flex items-center gap-2 px-3 py-2.5">
          <span
            className="inline-flex min-w-10 shrink-0 items-center justify-center rounded-lg px-2 py-1 text-xs font-extrabold text-white"
            style={{ background: accentColor }}
          >
            {routeCode}
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="truncate text-xs font-bold leading-tight text-ink">Hareket Saatleri</h3>
            {activeDir && (
              <p className="truncate text-[11px] font-semibold" style={{ color: accentColor }}>
                {formatHeading(activeDir.headSign)}
              </p>
            )}
          </div>
          {data && data.directions.length > 1 && (
            <button
              type="button"
              onClick={switchDirection}
              aria-label="Tarife yönünü değiştir"
              title="Yön değiştir"
              className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-white text-ink hover:bg-page"
              style={{ color: accentColor }}
            >
              <ArrowLeftRight size={15} />
            </button>
          )}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Sefer saatlerini kapat"
              className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
            >
              <X size={18} />
            </button>
          )}
        </div>

        {/* Kalkış durağı + gün filtreleri */}
        {activeDir && availableDays.length > 0 && (
          <div className="space-y-2 border-t border-line bg-page px-3 py-2">
            <p className="flex items-center gap-1 text-[11px] text-muted">
              <MapPin size={12} className="shrink-0" style={{ color: accentColor }} />
              <span className="truncate">
                Kalkış: <b className="text-ink">{activeDir.originStop || activeDir.headSign}</b>
              </span>
            </p>

            {/* Gün filtre sekmeleri (işletme rengiyle aktif vurgu) */}
            <div className="grid grid-cols-3 gap-1" role="tablist" aria-label="Tarife günü">
              {availableDays.map((g) => {
                const selected = activeDay?.kind === g.kind;
                return (
                  <button
                    key={g.kind}
                    type="button"
                    role="tab"
                    aria-selected={selected}
                    onClick={() => {
                      setDayKind(g.kind);
                      setExpandedRow(null);
                    }}
                    style={selected ? { background: accentColor, borderColor: accentColor, color: '#FFFFFF' } : undefined}
                    className={`truncate rounded-lg border px-2 py-1.5 text-center text-[11px] font-semibold transition-colors ${
                      selected ? 'shadow-xs' : 'border-line bg-white text-ink hover:bg-page'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* KAYDIRILABİLİR TEK SÜTUNLU SAAT LİSTESİ */}
      <div className="min-h-0 flex-1 overflow-y-auto" aria-label="Planlanan kalkış saatleri">
        {loading ? (
          <div className="divide-y divide-line" aria-label="Hareket saatleri yükleniyor">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="flex items-center justify-between px-3 py-2.5">
                <span className="h-4 w-16 animate-pulse rounded bg-page" />
                <span className="h-4 w-10 animate-pulse rounded-full bg-mint" />
              </div>
            ))}
          </div>
        ) : error || !data ? (
          <p className="py-8 text-center text-xs text-danger">{error || 'Sefer verisi alınamadı.'}</p>
        ) : data.status !== 'available' || !activeDir || !activeDay ? (
          <div className="space-y-2 p-3 text-xs text-muted">
            <p className="font-semibold text-ink">{data.note || 'Bu hat için doğrulanmış sefer tarifesi bulunamadı.'}</p>
            {data.officialUrl && (
              <a
                href={data.officialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold underline"
                style={{ color: accentColor }}
              >
                Resmî tarife sayfasını aç <ExternalLink size={12} />
              </a>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {activeDay.departures.map((dep, idx) => {
              const isNext = isTodaySelected && idx === nextInfo.nextIndex;
              const isPast = isTodaySelected && (nextInfo.nextIndex === -1 || idx < nextInfo.nextIndex);
              const isExpanded = expandedRow === idx;
              return (
                <li
                  key={`${dep.time}-${idx}`}
                  ref={isNext ? nextRowRef : undefined}
                  style={
                    isNext
                      ? { backgroundColor: `${accentColor}16`, borderLeft: `4px solid ${accentColor}` }
                      : { borderLeft: '4px solid transparent' }
                  }
                  className={`px-3 py-2 transition-colors ${isPast ? 'opacity-45' : ''}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Clock
                        size={14}
                        className="shrink-0"
                        style={{ color: isNext ? accentColor : '#6B7280' }}
                      />
                      <span
                        className={`text-sm tabular-nums ${isNext ? 'font-extrabold' : 'font-semibold text-ink'}`}
                        style={isNext ? { color: accentColor } : undefined}
                      >
                        {dep.time}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {isNext && (
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold text-white"
                          style={{ background: accentColor }}
                        >
                          {nextInfo.remainingMinutes === 0
                            ? 'Şimdi'
                            : nextInfo.remainingMinutes != null
                              ? `${nextInfo.remainingMinutes} dk`
                              : 'Sıradaki'}
                        </span>
                      )}
                      {dep.variant && (
                        <button
                          type="button"
                          onClick={() => setExpandedRow(isExpanded ? null : idx)}
                          aria-expanded={isExpanded}
                          className="inline-flex items-center gap-0.5 rounded-full border border-line bg-white px-2 py-0.5 text-[10px] font-semibold text-ink hover:bg-page"
                        >
                          Detay
                          {isExpanded ? <ChevronUp size={11} /> : <ChevronDown size={11} />}
                        </button>
                      )}
                    </div>
                  </div>

                  {/* Uzun güzergâh varyantı: satır içinde açılabilir detay */}
                  {dep.variant && isExpanded && (
                    <p
                      className="mt-1.5 rounded-lg bg-white px-2.5 py-1.5 text-[11px] leading-snug text-ink border border-line"
                      style={{ borderLeftColor: accentColor, borderLeftWidth: '3px' }}
                    >
                      {dep.variant}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* SABİT ALT BİLGİ NOTU */}
      {data && data.status === 'available' && (
        <div className="shrink-0 border-t border-line bg-page px-3 py-1.5 text-[10px] leading-snug text-muted">
          <p className="flex items-start gap-1">
            <Info size={11} className="mt-0.5 shrink-0" style={{ color: accentColor }} />
            <span>Başlangıç durağından planlanan kalkış saatleridir · {fmtDateTimeTR(data.updatedAt)}</span>
          </p>
        </div>
      )}
    </aside>
  );
}
