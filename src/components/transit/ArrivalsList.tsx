'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Accessibility, ChevronRight, SlidersHorizontal } from 'lucide-react';
import type { Arrival, OperatorKind } from '@/lib/types';
import { RouteBadge } from './RouteBadge';

const KIND_LABEL: Record<OperatorKind, string> = { ulasimpark: 'UlaşımPark', kooperatif: 'Kooperatif', unknown: 'Diğer' };

export function ArrivalCard({ a, stale }: { a: Arrival; stale?: boolean }) {
  return (
    <Link href={`/hatlar/${encodeURIComponent(a.displayRouteCode)}`}
      className={`card flex items-center gap-3 p-3 hover:border-brand/40 ${stale ? 'opacity-60' : ''}`}
      style={{ borderLeft: `4px solid ${a.operator.color}` }}>
      <RouteBadge code={a.displayRouteCode} operator={a.operator} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold">{a.headSign}</p>
        <p className="flex items-center gap-1 text-xs text-muted">
          {a.stopsAway != null && <span>{a.stopsAway === 0 ? 'Durakta' : `${a.stopsAway} durak kaldı`}</span>}
          <span>· {a.operator.kind === 'unknown' ? 'İşletme doğrulanamadı' : a.operator.name}</span>
          {a.accessible && <Accessibility size={12} aria-label="Engelli erişimli" />}
        </p>
      </div>
      <div className="text-right">
        {a.etaMinutes != null ? (
          <>
            <p className="text-xl font-bold leading-none" style={{ color: stale ? undefined : '#064E3B' }}>{a.etaMinutes <= 0 ? 'Şimdi' : a.etaMinutes}</p>
            {a.etaMinutes > 0 && <p className="text-[11px] text-muted">dk</p>}
          </>
        ) : <p className="text-xs text-muted">—</p>}
      </div>
      <ChevronRight size={16} className="text-muted" />
    </Link>
  );
}

/** Yaklaşan otobüsler: ETA'ya göre sıralı, hat/işletme filtreli. */
export function ArrivalsList({ arrivals, stale, loading, emptyText = 'Bu durağa şu anda yaklaşan otobüs görünmüyor.' }: {
  arrivals: Arrival[]; stale?: boolean; loading?: boolean; emptyText?: string;
}) {
  const [showFilter, setShowFilter] = useState(false);
  const [kinds, setKinds] = useState<OperatorKind[]>([]);
  const [routes, setRoutes] = useState<string[]>([]);

  const allRoutes = useMemo(() => [...new Set(arrivals.map((a) => a.displayRouteCode))].sort((a, b) => a.localeCompare(b, 'tr', { numeric: true })), [arrivals]);
  const allKinds = useMemo(() => [...new Set(arrivals.map((a) => a.operator.kind))], [arrivals]);
  const list = arrivals.filter((a) => (!kinds.length || kinds.includes(a.operator.kind)) && (!routes.length || routes.includes(a.displayRouteCode)));
  const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const activeCount = kinds.length + routes.length;

  return (
    <section aria-label="Yaklaşan otobüsler">
      <div className="mb-2 flex items-center">
        <h2 className="text-base font-bold">Yaklaşan otobüsler</h2>
        <button onClick={() => setShowFilter((s) => !s)} className={`ml-auto flex items-center gap-1 rounded-full px-3 py-1 text-sm font-semibold ${activeCount ? 'bg-brand text-white' : 'bg-mint text-brand'}`}>
          <SlidersHorizontal size={14} /> Filtre{activeCount ? ` (${activeCount})` : ''}
        </button>
      </div>
      {showFilter && (
        <div className="card mb-3 space-y-2 p-3">
          <div className="flex flex-wrap gap-2">
            {allKinds.map((k) => (
              <button key={k} onClick={() => setKinds((p) => toggle(p, k))}
                className={`rounded-full border px-3 py-1 text-xs font-semibold ${kinds.includes(k) ? 'border-brand bg-brand text-white' : 'border-line'}`}>{KIND_LABEL[k]}</button>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            {allRoutes.map((r) => (
              <button key={r} onClick={() => setRoutes((p) => toggle(p, r))}
                className={`rounded-lg border px-2.5 py-1 text-xs font-bold ${routes.includes(r) ? 'border-brand bg-brand text-white' : 'border-line'}`}>{r}</button>
            ))}
          </div>
          {activeCount > 0 && <button className="text-xs font-semibold text-danger" onClick={() => { setKinds([]); setRoutes([]); }}>Filtreleri temizle</button>}
        </div>
      )}
      <div className="space-y-2">
        {list.map((a) => <ArrivalCard key={`${a.busId}-${a.routeCode}`} a={a} stale={stale} />)}
        {!list.length && !loading && <p className="card p-4 text-center text-sm text-muted">{arrivals.length ? 'Filtreye uyan otobüs yok.' : emptyText}</p>}
        {!list.length && loading && (
          <div className="space-y-2" aria-label="Yükleniyor">
            {[0, 1, 2].map((i) => (
              <div key={i} className="card flex items-center gap-3 p-3.5">
                <span className="h-8 w-12 animate-pulse rounded-lg bg-mint" />
                <div className="flex-1 space-y-1.5">
                  <span className="block h-3.5 w-2/3 animate-pulse rounded bg-page" />
                  <span className="block h-2.5 w-1/3 animate-pulse rounded bg-page" />
                </div>
                <span className="h-5 w-10 animate-pulse rounded bg-mint" />
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
