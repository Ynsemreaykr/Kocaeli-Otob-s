'use client';
import { useEffect, useMemo, useState } from 'react';
import { Bus, Clock, ExternalLink, Footprints, Heart, Info, Navigation, TrainFront, X } from 'lucide-react';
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
 * Tüm Marmaray istasyonları (Gebze, Darıca, Osmangazi, Fatih, Çayırova ve diğerleri) için
 * genel sefer bilgisi, yön seçimi, resmî TCDD bağlantısı ve yakın otobüs durakları kartı.
 * - Doğrulanmış tarife verisi varsa sıradaki kalkışı, kalan süreyi, sonraki 3 seferi ve ilk/son seferi gösterir.
 * - Resmî kaynak erişilemezse sabit sefer aralığı varsayarak saat UYDURMAZ; resmî TCDD bağlantısını sunar.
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

  useEffect(() => {
    let active = true;
    const ctrl = new AbortController();
    setLoading(true);
    setDirIdx(0);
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
  const upcomingThree = useMemo(() => {
    if (!activeDay || nextInfo.nextIndex < 0) return [];
    return activeDay.departures.slice(nextInfo.nextIndex + 1, nextInfo.nextIndex + 4);
  }, [activeDay, nextInfo.nextIndex]);

  const isFav = fav.isRail('marmaray', station.id);

  return (
    <section
      aria-label={`${station.name} Marmaray istasyonu`}
      className="pointer-events-auto card flex max-h-[62dvh] w-full max-w-md flex-col overflow-hidden shadow-lg"
    >
      {/* Üst başlık */}
      <div className="flex items-start gap-2.5 border-b border-line bg-white p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-purple-50 text-marmaray">
          <TrainFront size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-snug text-ink">{station.name}</h3>
          <p className="text-xs font-medium text-marmaray">
            Marmaray · Banliyö Treni
            {info ? ` · ${info.station.order}/${info.station.totalStations}` : ''}
          </p>
        </div>
        <button
          type="button"
          onClick={() => fav.toggleRail('marmaray', station.id, station.name, station.lat, station.lng, '#7C3AED')}
          aria-label={isFav ? 'Favorilerden çıkar' : 'Favorilere ekle'}
          className="grid size-8 shrink-0 place-items-center rounded-full hover:bg-purple-50"
        >
          <Heart size={16} className={isFav ? 'fill-danger text-danger' : 'text-muted'} />
        </button>
        <button
          type="button"
          onClick={onClose}
          aria-label="İstasyon kartını kapat"
          className="grid size-8 shrink-0 place-items-center rounded-full text-muted hover:bg-page"
        >
          <X size={18} />
        </button>
      </div>

      {/* Kaydırılabilir içerik: Yönler + Planlanan seferler + Yakın otobüs durakları */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {/* Tren yönü seçimi */}
        {directions.length > 0 && (
          <div className="flex gap-1.5" role="tablist" aria-label="Marmaray yönü">
            {directions.map((d, i) => (
              <button
                key={d.direction}
                type="button"
                role="tab"
                aria-selected={dirIdx === i}
                onClick={() => setDirIdx(i)}
                className={`min-w-0 flex-1 truncate rounded-xl border px-2.5 py-1.5 text-center text-[11px] font-semibold ${
                  dirIdx === i ? 'border-marmaray bg-marmaray text-white' : 'border-line bg-white text-ink hover:bg-purple-50'
                }`}
              >
                {d.headSign}
              </button>
            ))}
          </div>
        )}

        {/* Planlanan sefer saatleri bölümü */}
        {loading ? (
          <p className="py-3 text-center text-muted">Marmaray sefer bilgisi yükleniyor…</p>
        ) : info?.schedule.status === 'available' && activeDay ? (
          <div className="space-y-2 rounded-xl border border-purple-200 bg-purple-50/50 p-2.5">
            <div className="flex flex-wrap gap-1">
              {activeDir?.days.map((g) => (
                <button
                  key={g.kind}
                  type="button"
                  onClick={() => setDayKind(g.kind)}
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                    activeDay.kind === g.kind ? 'bg-marmaray text-white' : 'bg-white text-ink'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
            {nextInfo.nextIndex >= 0 && (
              <div className="flex items-center justify-between rounded-lg bg-white px-2.5 py-2">
                <div>
                  <p className="text-[10px] text-muted">Sıradaki planlanan kalkış</p>
                  <p className="text-sm font-bold text-marmaray">{activeDay.departures[nextInfo.nextIndex].time}</p>
                </div>
                {nextInfo.remainingMinutes != null && (
                  <span className="rounded-full bg-purple-100 px-2.5 py-1 text-xs font-bold text-marmaray">
                    {nextInfo.remainingMinutes === 0 ? 'Şimdi' : `${nextInfo.remainingMinutes} dk sonra`}
                  </span>
                )}
              </div>
            )}
            {upcomingThree.length > 0 && (
              <p className="text-[11px] text-ink">
                Sonraki 3 sefer: <b>{upcomingThree.map((u) => u.time).join(' · ')}</b>
              </p>
            )}
            <p className="text-[11px] text-muted">
              İlk sefer: <b className="text-ink">{nextInfo.first}</b> · Son sefer: <b className="text-ink">{nextInfo.last}</b>
            </p>
            <p className="text-[10px] leading-snug text-muted">
              {info.schedule.note || 'Planlanan referans tarifedir; gerçek zamanlı tren konumu değildir.'}
            </p>
            {info.officialLinks?.[0] && (
              <a
                href={info.officialLinks[0].url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[10px] font-semibold text-marmaray hover:underline"
              >
                <Clock size={11} /> TCDD resmî saatlerden doğrula <ExternalLink size={10} />
              </a>
            )}
          </div>
        ) : (
          <div className="space-y-2 rounded-xl border border-purple-200 bg-purple-50/50 p-2.5">
            <p className="flex items-start gap-1.5 leading-snug text-ink">
              <Info size={14} className="mt-0.5 shrink-0 text-marmaray" />
              <span>
                {info?.schedule.note ||
                  'Resmî TCDD Marmaray sefer verisine doğrudan erişilemiyor. Saatler sabit aralık varsayılarak uydurulmaz.'}
              </span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {(info?.officialLinks ?? [
                { label: 'TCDD Nereden Nereye Sorgulama', url: 'https://www.tcddtasimacilik.gov.tr/marmaray/tr/neredennereye' },
              ]).map((lnk) => (
                <a
                  key={lnk.url}
                  href={lnk.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-marmaray px-2.5 py-1.5 text-[11px] font-semibold text-white hover:opacity-95"
                >
                  <Clock size={12} /> {lnk.label} <ExternalLink size={11} />
                </a>
              ))}
            </div>
            <p className="text-[10px] text-muted">
              Gerçek zamanlı Marmaray tren konumu bu sürümde desteklenmemektedir.
            </p>
          </div>
        )}

        {/* Yakındaki otobüs durakları (otobüs aktarma bağlantıları — güzergâh otomatik çizilmez) */}
        {info && info.nearbyBusStops.length > 0 && (
          <div className="space-y-1.5">
            <p className="flex items-center gap-1 font-bold text-ink">
              <Bus size={13} className="text-brand" /> Yakındaki otobüs durakları
            </p>
            <ul className="space-y-1">
              {info.nearbyBusStops.map((st) => (
                <li key={st.id} className="flex items-center gap-2 rounded-xl border border-line bg-page px-2.5 py-1.5">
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
                      className="shrink-0 rounded-lg bg-mint px-2.5 py-1 text-[11px] font-semibold text-brand hover:bg-brand hover:text-white"
                    >
                      Otobüsler
                    </button>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>

      {/* Alt yol tarifi butonları — uygulama içi harita üzerinden */}
      <div className="grid grid-cols-2 gap-2 border-t border-line bg-white p-2.5 text-xs font-semibold">
        {onWalkToStation && (
          <button
            type="button"
            onClick={onWalkToStation}
            className="flex items-center justify-center gap-1.5 rounded-xl bg-marmaray py-2 text-white"
          >
            <Footprints size={14} /> Yürüyüş rotası
          </button>
        )}
        {onPlanTripTo ? (
          <button
            type="button"
            onClick={onPlanTripTo}
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 bg-marmaray text-white border-transparent hover:bg-marmaray'
            }`}
          >
            <Navigation size={14} /> Yol tarifi
          </button>
        ) : (
          <a
            href={osmDirectionsUrl(position, station)}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 bg-marmaray text-white border-transparent hover:bg-marmaray'
            }`}
          >
            <Navigation size={14} /> Yol tarifi
          </a>
        )}
      </div>
    </section>
  );
}
