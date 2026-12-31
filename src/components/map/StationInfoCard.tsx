'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Bus, Clock, ExternalLink, Footprints, Heart, Info, Navigation, TrainFront, X } from 'lucide-react';
import { useLocation } from '@/hooks/useLocation';
import { useFavorites } from '@/hooks/useFavorites';
import { findNextDeparture, pickDefaultDayKind, type ScheduleDayKind, type TransitSchedule } from '@/lib/schedule';
import { osmDirectionsUrl } from '@/lib/geo';
import type { MarmarayStation } from '@/components/map/Map';

interface NearbyStop {
  id: string;
  name: string;
  lat: number;
  lng: number;
  distanceMeters: number;
  routeCodes: string[];
}

interface MarmarayApiResponse {
  station: { id: string; name: string; lat: number; lng: number; order: number; totalStations: number };
  schedule: TransitSchedule;
  officialLinks: { label: string; url: string }[];
  nearbyBusStops: NearbyStop[];
}

/**
 * Tüm Marmaray istasyonları (Gebze, Darıca, Osmangazi, GTÜ-Fatih, Çayırova ve diğerleri) için
 * otobüs sefer saatleriyle aynı dar, dikey, tek sütunlu ve aşağı kaydırılabilir pencere.
 * - Üstte başlık, yön değiştirme, gün filtreleri ve sekmeler sabit kalır.
 * - Yalnızca saat listesi (veya yakın otobüsler) dikey kaydırılır; sıradaki sefer vurgulanıp otomatik görünür alana kayar.
 */
export function StationInfoCard({
  station,
  onClose,
  onWalkToStation,
  onPlanTripTo,
  onSelectBusStop,
}: {
  station: MarmarayStation;
  onClose: () => void;
  onWalkToStation?: () => void;
  onPlanTripTo?: () => void;
  onSelectBusStop?: (stop: { id: string; name: string; lat: number; lng: number; routeCodes: string[] }) => void;
}) {
  const { position } = useLocation();
  const fav = useFavorites();
  const [info, setInfo] = useState<MarmarayApiResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [dirIdx, setDirIdx] = useState(0);
  const [dayKind, setDayKind] = useState<ScheduleDayKind>('weekday');
  const [tab, setTab] = useState<'schedule' | 'buses'>('schedule');
  const nextRowRef = useRef<HTMLLIElement | null>(null);

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    setLoading(true);
    setDirIdx(0);
    setTab('schedule');
    fetch(`/api/marmaray/schedule?stationId=${encodeURIComponent(station.id)}`, { signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: MarmarayApiResponse | null) => {
        if (!active || !d) return;
        setInfo(d);
        const firstDir = d.schedule.directions[0];
        if (firstDir?.days.length) {
          setDayKind(pickDefaultDayKind(firstDir.days.map((x) => x.kind)));
        }
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      ctrl.abort();
    };
  }, [station.id]);

  const directions = info?.schedule.directions ?? [];
  const activeDir = directions[dirIdx] ?? directions[0] ?? null;
  const activeDay = useMemo(
    () => activeDir?.days.find((d) => d.kind === dayKind) ?? activeDir?.days[0] ?? null,
    [activeDir, dayKind],
  );
  const nextInfo = useMemo(
    () => (activeDay ? findNextDeparture(activeDay.departures) : { nextIndex: -1, remainingMinutes: null, first: null, last: null }),
    [activeDay],
  );

  // Pencere açıldığında veya yön/gün değiştiğinde sıradaki sefere otomatik kaydır
  useEffect(() => {
    if (tab !== 'schedule' || nextInfo.nextIndex < 0) return;
    const t = setTimeout(() => {
      nextRowRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' });
    }, 60);
    return () => clearTimeout(t);
  }, [tab, dirIdx, dayKind, nextInfo.nextIndex, station.id]);

  const isFav = fav.isRail('marmaray', station.id);
  const nearbyCount = info?.nearbyBusStops.length ?? 0;

  return (
    <aside
      aria-label={`${station.name} Marmaray sefer saatleri`}
      className="pointer-events-auto card flex max-h-full w-[74vw] max-w-[320px] flex-col overflow-hidden shadow-lg md:w-[320px]"
    >
      {/* Sabit üst başlık */}
      <div className="flex items-start gap-2 border-b border-line bg-white px-3 py-2.5">
        <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-purple-50 text-marmaray">
          <TrainFront size={16} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-snug text-ink">{station.name}</h3>
          <p className="text-[11px] font-medium text-marmaray">
            Marmaray{info ? ` · ${info.station.order}/${info.station.totalStations}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => fav.toggleRail('marmaray', station.id, station.name, station.lat, station.lng, '#7C3AED')}
          aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          className="grid size-7 shrink-0 place-items-center rounded-full hover:bg-purple-50"
        >
          <Heart size={15} className={isFav ? 'fill-danger text-danger' : 'text-muted'} />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="Marmaray penceresini kapat"
          className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-page"
        >
          <X size={16} />
        </button>
      </div>

      {/* Sabit sekme çubuğu (Sefer saatleri / Yakın otobüsler) */}
      <div className="grid grid-cols-2 border-b border-line bg-page p-1 text-[11px] font-semibold">
        <button
          type="button"
          onClick={() => setTab('schedule')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition-colors ${
            tab === 'schedule' ? 'bg-marmaray text-white shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          <Clock size={12} /> Sefer saatleri
        </button>
        <button
          type="button"
          onClick={() => setTab('buses')}
          className={`inline-flex items-center justify-center gap-1 rounded-lg py-1.5 transition-colors ${
            tab === 'buses' ? 'bg-brand text-white shadow-xs' : 'text-muted hover:text-ink'
          }`}
        >
          <Bus size={12} /> Otobüsler{nearbyCount > 0 ? ` (${nearbyCount})` : ''}
        </button>
      </div>

      {/* Sabit yön + gün filtreleri (yalnızca Sefer saatleri sekmesinde) */}
      {tab === 'schedule' && !loading && info?.schedule.status === 'available' && activeDir && (
        <div className="space-y-1.5 border-b border-line bg-white px-3 py-2 text-[11px]">
          <div className="flex items-center justify-between gap-1.5">
            <span className="min-w-0 flex-1 truncate font-bold text-ink">{activeDir.headSign}</span>
            {directions.length > 1 && (
              <button
                type="button"
                onClick={() => setDirIdx((i) => (i + 1) % directions.length)}
                className="inline-flex shrink-0 items-center gap-1 rounded-full border border-purple-200 bg-purple-50 px-2 py-0.5 text-[10px] font-semibold text-marmaray hover:bg-purple-100"
              >
                <ArrowLeftRight size={11} /> Yön değiştir
              </button>
            )}
          </div>

          <div className="flex flex-wrap gap-1">
            {activeDir.days.map((g) => (
              <button
                key={g.kind}
                type="button"
                onClick={() => setDayKind(g.kind)}
                className={`rounded-full px-2 py-0.5 text-[10px] font-semibold transition-colors ${
                  activeDay?.kind === g.kind
                    ? 'bg-marmaray text-white'
                    : 'border border-line bg-page text-ink hover:bg-purple-50'
                }`}
              >
                {g.label}
              </button>
            ))}
          </div>

          {activeDay && (
            <div className="flex items-center justify-between text-[10px] text-muted">
              <span>
                İlk <b className="text-ink">{nextInfo.first}</b> · Son <b className="text-ink">{nextInfo.last}</b>
              </span>
              {nextInfo.nextIndex >= 0 && nextInfo.remainingMinutes != null && (
                <span className="rounded-full bg-purple-100 px-2 py-0.5 font-bold text-marmaray">
                  {nextInfo.remainingMinutes === 0 ? 'Şimdi' : `${nextInfo.remainingMinutes} dk sonra`}
                </span>
              )}
            </div>
          )}
        </div>
      )}

      {/* Kaydırılabilir içerik: Tek sütunlu kalkış saatleri listesi VEYA yakın otobüs durakları */}
      <div className="min-h-0 flex-1 overflow-y-auto bg-white">
        {loading ? (
          <div className="space-y-1.5 p-3">
            {[0, 1, 2, 3, 4].map((i) => (
              <div key={i} className="h-8 animate-pulse rounded-lg bg-page" />
            ))}
          </div>
        ) : tab === 'schedule' ? (
          info?.schedule.status === 'available' && activeDay ? (
            <>
              <ul className="divide-y divide-line" aria-label="Marmaray kalkış saatleri">
                {activeDay.departures.map((dep, idx) => {
                  const isNext = idx === nextInfo.nextIndex;
                  const isPast = nextInfo.nextIndex >= 0 && idx < nextInfo.nextIndex;
                  return (
                    <li
                      key={`${dep.time}-${idx}`}
                      ref={isNext ? nextRowRef : undefined}
                      className={`flex items-center justify-between gap-2 px-3 py-2 text-xs ${
                        isNext
                          ? 'bg-purple-50 font-bold text-marmaray'
                          : isPast
                            ? 'text-muted/55'
                            : 'text-ink'
                      }`}
                    >
                      <span className="tabular-nums text-[13px] font-semibold">{dep.time}</span>
                      <div className="flex items-center gap-1.5">
                        {dep.variant && (
                          <span className="rounded-full bg-purple-100/70 px-1.5 py-0.5 text-[10px] font-semibold text-marmaray">
                            {dep.variant}
                          </span>
                        )}
                        {isNext && (
                          <span className="rounded-full bg-marmaray px-2 py-0.5 text-[10px] font-bold text-white">
                            {nextInfo.remainingMinutes === 0
                              ? 'Şimdi'
                              : nextInfo.remainingMinutes != null
                                ? `Sıradaki · ${nextInfo.remainingMinutes} dk`
                                : 'Sıradaki'}
                          </span>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
              <div className="space-y-1 border-t border-line bg-page px-3 py-2 text-[10px] text-muted">
                <p className="leading-snug">
                  {info.schedule.note || 'Planlanan referans tarifedir; gerçek zamanlı tren konumu değildir.'}
                </p>
                {info.officialLinks?.[0] && (
                  <a
                    href={info.officialLinks[0].url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 font-semibold text-marmaray hover:underline"
                  >
                    <Clock size={11} /> TCDD resmî saatlerden doğrula <ExternalLink size={10} />
                  </a>
                )}
              </div>
            </>
          ) : (
            <div className="space-y-2 p-3 text-xs">
              <p className="flex items-start gap-1.5 leading-snug text-ink">
                <Info size={14} className="mt-0.5 shrink-0 text-marmaray" />
                <span>{info?.schedule.note || 'Marmaray sefer verisi alınamadı.'}</span>
              </p>
              {info?.officialLinks?.[0] && (
                <a
                  href={info.officialLinks[0].url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-marmaray px-2.5 py-1.5 text-[11px] font-semibold text-white"
                >
                  <Clock size={12} /> {info.officialLinks[0].label} <ExternalLink size={11} />
                </a>
              )}
            </div>
          )
        ) : info && info.nearbyBusStops.length > 0 ? (
          <ul className="divide-y divide-line p-1.5 text-xs">
            {info.nearbyBusStops.map((st) => (
              <li key={st.id} className="flex items-center gap-2 px-1.5 py-2">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{st.name}</p>
                  <p className="truncate text-[10px] text-muted">
                    Durak {st.id} · ~{st.distanceMeters} m
                    {st.routeCodes.length > 0 ? ` · ${st.routeCodes.slice(0, 6).join(', ')}` : ''}
                  </p>
                </div>
                {onSelectBusStop && (
                  <button
                    type="button"
                    onClick={() => onSelectBusStop(st)}
                    className="shrink-0 rounded-lg bg-mint px-2 py-1 text-[11px] font-semibold text-brand hover:bg-brand hover:text-white"
                  >
                    Otobüsler
                  </button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-center text-xs text-muted">600 m içinde kayıtlı otobüs durağı bulunamadı.</p>
        )}
      </div>

      {/* Sabit alt yol tarifi çubuğu — uygulama içi harita üzerinden */}
      <div className="grid grid-cols-2 gap-1.5 border-t border-line bg-white p-2 text-[11px] font-semibold">
        {onWalkToStation && (
          <button
            type="button"
            onClick={onWalkToStation}
            className="flex items-center justify-center gap-1 rounded-xl bg-marmaray py-1.5 text-white"
          >
            <Footprints size={13} /> Yürüyüş rotası
          </button>
        )}
        {onPlanTripTo ? (
          <button
            type="button"
            onClick={onPlanTripTo}
            className={`flex items-center justify-center gap-1 rounded-xl border border-line py-1.5 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 bg-marmaray text-white border-transparent'
            }`}
          >
            <Navigation size={13} /> Yol tarifi
          </button>
        ) : (
          <a
            href={osmDirectionsUrl(position, station)}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-1 rounded-xl border border-line py-1.5 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 bg-marmaray text-white border-transparent'
            }`}
          >
            <Navigation size={13} /> Yol tarifi
          </a>
        )}
      </div>
    </aside>
  );
}
