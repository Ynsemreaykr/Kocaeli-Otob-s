'use client';
import Link from 'next/link';
import { ArrowLeftRight, Bus, Construction, TrainFront, X } from 'lucide-react';
import type { MetroStation } from '@/components/map/Map';
import { useStoredState } from '@/hooks/useStoredState';

export function MetroStationCard({
  station,
  lineName,
  lengthKm,
  stationCount,
  onClose,
  onSelectBusStop,
}: {
  station: MetroStation;
  lineName: string;
  lengthKm: number;
  stationCount: number;
  onClose: () => void;
  onSelectBusStop?: (stopId: string) => void;
}) {
  const [, setSelectedStop] = useStoredState<string | null>('kz:selectedStop', null);

  return (
    <section
      aria-label={`${station.name} metro istasyonu`}
      className="pointer-events-auto card w-full max-w-md overflow-hidden shadow-md"
    >
      {/* Üst başlık */}
      <div className="flex items-start gap-2.5 border-b border-line bg-white p-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-pink-50 text-metro">
          <TrainFront size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5">
            <h3 className="truncate text-sm font-bold leading-snug">{station.name}</h3>
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-[10px] font-bold text-metro">
              <Construction size={11} /> Yapım aşamasında
            </span>
          </div>
          <p className="text-xs text-muted">
            {lineName} · {String(lengthKm).replace('.', ',')} km · {stationCount} istasyon
          </p>
          {station.altName && station.altName !== station.name && (
            <p className="text-[11px] text-muted">Diğer kaynaklarda: {station.altName}</p>
          )}
        </div>
        <button
          onClick={onClose}
          aria-label="Metro istasyon kartını kapat"
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-page"
        >
          <X size={18} />
        </button>
      </div>

      {/* Gelecekteki aktarma bağlantıları */}
      {station.transfers.length > 0 && (
        <div className="border-b border-line bg-purple-50/60 px-3 py-2 text-xs">
          <p className="mb-1 flex items-center gap-1 font-semibold text-marmaray">
            <ArrowLeftRight size={13} /> Planlanan aktarma bağlantıları
          </p>
          <ul className="space-y-0.5 text-ink">
            {station.transfers.map((t) => (
              <li key={t.name} className="flex items-center gap-1.5">
                <span className={`size-2 rounded-full ${t.kind === 'marmaray' ? 'bg-marmaray' : 'bg-metro'}`} />
                {t.name}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Mevcut yakın otobüs durakları */}
      <div className="max-h-44 overflow-y-auto p-3">
        <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-muted">
          <Bus size={13} className="text-brand" /> Mevcut yakın otobüs durakları
        </p>
        {station.nearbyBusStops.length > 0 ? (
          <ul className="space-y-1.5">
            {station.nearbyBusStops.map((s) => (
              <li key={s.id} className="flex items-center gap-2 rounded-xl border border-line bg-page px-2.5 py-1.5 text-xs">
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold text-ink">{s.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    Durak {s.id} · ~{s.distanceMeters} m{s.routeCodes.length ? ` · ${s.routeCodes.slice(0, 6).join(', ')}` : ''}
                  </p>
                </div>
                {onSelectBusStop ? (
                  <button
                    type="button"
                    onClick={() => onSelectBusStop(s.id)}
                    className="shrink-0 rounded-lg bg-mint px-2 py-1 font-semibold text-brand"
                  >
                    Varışlar
                  </button>
                ) : (
                  <Link
                    href="/"
                    onClick={() => setSelectedStop(s.id)}
                    className="shrink-0 rounded-lg bg-mint px-2 py-1 font-semibold text-brand"
                  >
                    Varışlar
                  </Link>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-xs text-muted">Yakınında kayıtlı otobüs durağı bulunamadı.</p>
        )}
      </div>

      {/* Bilgilendirme notu (aktif yolculuk seçeneği değildir) */}
      <div className="border-t border-line bg-page px-3 py-2 text-[11px] text-muted">
        Metro hattı henüz hizmete açılmamıştır. Canlı sefer, varış süresi veya aktif yolculuk planlaması sunulmamaktadır.
      </div>
    </section>
  );
}
