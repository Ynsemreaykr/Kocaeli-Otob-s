'use client';
import Link from 'next/link';
import { ArrowLeftRight, Bus, Footprints, Navigation, TramFront, X } from 'lucide-react';
import type { RailNetwork, RailStation } from '@/lib/rail';
import { useLocation } from '@/hooks/useLocation';
import { useStoredState } from '@/hooks/useStoredState';
import { osmDirectionsUrl } from '@/lib/geo';

/**
 * Genel raylı sistem istasyon bilgi kartı (Akçaray ve ileride eklenecek diğer şehirlerin
 * tramvay/metro hatları için ortak bileşen).
 */
export function RailStationCard({
  network,
  station,
  onClose,
  onSelectBusStop,
  onWalkToStation,
  onPlanTripTo,
}: {
  network: RailNetwork;
  station: RailStation;
  onClose: () => void;
  onSelectBusStop?: (stopId: string) => void;
  onWalkToStation?: () => void;
  onPlanTripTo?: () => void;
}) {
  const { position } = useLocation();
  const [, setSelectedStop] = useStoredState<string | null>('kz:selectedStop', null);

  return (
    <section
      aria-label={`${station.name} ${network.shortName} istasyonu`}
      className="pointer-events-auto card w-full max-w-md overflow-hidden shadow-md"
    >
      {/* Üst başlık */}
      <div className="flex items-start gap-2.5 border-b border-line bg-white p-3">
        <span
          className="grid size-9 shrink-0 place-items-center rounded-xl text-white"
          style={{ background: network.color }}
        >
          <TramFront size={18} />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="truncate text-sm font-bold leading-snug">{station.name}</h3>
          <p className="text-xs font-medium" style={{ color: network.color }}>
            {network.name} · {network.modeLabel}
          </p>
        </div>
        <button
          onClick={onClose}
          aria-label="İstasyon kartını kapat"
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-page"
        >
          <X size={18} />
        </button>
      </div>

      {/* İstasyondan geçen raylı sistem hatları */}
      {station.lines.length > 0 && (
        <div className="border-b border-line bg-white px-3 py-2">
          <p className="mb-1.5 text-[11px] font-semibold text-muted">İstasyondan geçen hatlar</p>
          <div className="flex flex-wrap gap-1.5">
            {station.lines.map((code) => {
              const meta = network.linesMeta.find((l) => l.code === code);
              return (
                <Link
                  key={code}
                  href={`/hatlar/${encodeURIComponent(code)}`}
                  className="inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-bold text-white"
                  style={{ background: network.color }}
                  title={meta?.name ?? code}
                >
                  <span>{code}</span>
                  {meta?.name && <span className="max-w-[170px] truncate font-normal text-white/90">{meta.name}</span>}
                </Link>
              );
            })}
          </div>
        </div>
      )}

      {/* Aktarma bağlantıları */}
      {station.transfers.length > 0 && (
        <div className="border-b border-line bg-blue-50/70 px-3 py-2 text-xs">
          <p className="mb-1 flex items-center gap-1 font-semibold" style={{ color: network.color }}>
            <ArrowLeftRight size={13} /> Aktarma bağlantıları
          </p>
          <ul className="space-y-0.5 text-ink">
            {station.transfers.map((t) => (
              <li key={t.name} className="flex items-center gap-1.5">
                <span className="size-2 rounded-full" style={{ background: network.color }} />
                {t.name}
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Yakındaki otobüs durakları */}
      <div className="max-h-40 overflow-y-auto p-3">
        <p className="mb-1.5 flex items-center gap-1 text-xs font-semibold text-muted">
          <Bus size={13} className="text-brand" /> Yakındaki otobüs durakları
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

      {/* Canlı veri notu + Yol tarifi */}
      {!network.liveSupported && (
        <div className="border-t border-line bg-page px-3 py-1.5 text-[11px] text-muted">
          Canlı tramvay konumu ve varış süresi KentKart API tarafından sunulmamaktadır.
        </div>
      )}

      <div className="grid grid-cols-2 gap-2 border-t border-line bg-white p-2.5 text-xs font-semibold">
        {onWalkToStation && (
          <button
            type="button"
            onClick={onWalkToStation}
            className="flex items-center justify-center gap-1.5 rounded-xl py-2 text-white"
            style={{ background: network.color }}
          >
            <Footprints size={14} /> Yürüyüş rotası
          </button>
        )}
        {onPlanTripTo ? (
          <button
            type="button"
            onClick={onPlanTripTo}
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 text-white border-transparent'
            }`}
            style={onWalkToStation ? undefined : { background: network.color }}
          >
            <Navigation size={14} /> Yol tarifi
          </button>
        ) : (
          <a
            href={osmDirectionsUrl(position, station)}
            target="_blank"
            rel="noopener noreferrer"
            className={`flex items-center justify-center gap-1.5 rounded-xl border border-line py-2 text-brand hover:bg-mint ${
              onWalkToStation ? '' : 'col-span-2 text-white border-transparent'
            }`}
            style={onWalkToStation ? undefined : { background: network.color }}
          >
            <Navigation size={14} /> Yol tarifi
          </a>
        )}
      </div>
    </section>
  );
}
