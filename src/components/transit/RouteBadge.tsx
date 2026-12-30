import { TrainFront, TramFront } from 'lucide-react';
import type { Operator } from '@/lib/types';

export function RouteBadge({
  code,
  operator,
  size = 'md',
}: {
  code: string;
  operator: Pick<Operator, 'color' | 'name'>;
  size?: 'sm' | 'md' | 'lg';
}) {
  const cls =
    size === 'lg'
      ? 'min-w-16 px-3 py-2 text-lg'
      : size === 'sm'
        ? 'min-w-9 px-1.5 py-0.5 text-xs'
        : 'min-w-13 px-2 py-1.5 text-base';
  return (
    <span
      className={`inline-flex items-center justify-center rounded-lg font-bold text-white ${cls}`}
      style={{ background: operator.color }}
      title={operator.name}
    >
      {code}
    </span>
  );
}

/** Harita açıklaması — ulaşım türlerine göre istasyon sembolleri ve işletme renkleri. */
export function OperatorLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5 text-xs text-muted">
      <span className="inline-flex items-center gap-1">
        <i className="size-2.5 rounded-sm bg-up" /> UlaşımPark
      </span>
      <span className="inline-flex items-center gap-1">
        <i className="size-2.5 rounded-sm bg-koop" /> Kooperatif
      </span>
      <span className="inline-flex items-center gap-1">
        <i className="size-3 rounded-[3px] border-2 border-brand bg-white" /> Otobüs durağı
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="grid size-4 place-items-center rounded-full bg-marmaray text-white">
          <TrainFront size={10} />
        </span>
        Marmaray
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="grid size-4 place-items-center rounded-full bg-akcaray text-white">
          <TramFront size={10} />
        </span>
        Akçaray
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="grid size-4 place-items-center rounded-full border-2 border-metro bg-white text-[9px] font-extrabold leading-none text-metro">
          M
        </span>
        Gebze–Darıca Metrosu — Yapım aşamasında
      </span>
      <span className="inline-flex items-center gap-1">
        <span className="grid size-4 place-items-center rounded-full border border-metro bg-white text-[9px] font-extrabold leading-none text-metro ring-1 ring-marmaray">
          ⇄
        </span>
        Aktarma
      </span>
    </div>
  );
}
