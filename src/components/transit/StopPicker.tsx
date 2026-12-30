'use client';
import { useMemo, useState } from 'react';
import { Search, X, Navigation } from 'lucide-react';
import type { StopWithDistance } from '@/hooks/useSelectedStop';
import { formatDistance, distanceMeters } from '@/lib/geo';
import { useLocation } from '@/hooks/useLocation';

export function StopPicker({ stops, selectedId, onSelect, onClose, onUseNearest }: {
  stops: StopWithDistance[]; selectedId: string; onSelect: (id: string) => void; onClose: () => void; onUseNearest?: () => void;
}) {
  const [q, setQ] = useState('');
  const { position, status, request } = useLocation();
  const list = useMemo(() => {
    const norm = (s: string) => s.toLocaleLowerCase('tr');
    const withD = stops.map((s) => ({ ...s, d: position ? distanceMeters(position, s) : null }));
    const filtered = q ? withD.filter((s) => norm(s.name).includes(norm(q)) || s.id.includes(q) || s.routeCodes.some((r) => norm(r) === norm(q))) : withD;
    return filtered.sort((a, b) => (a.d ?? 0) - (b.d ?? 0) || a.name.localeCompare(b.name, 'tr'));
  }, [stops, q, position]);

  return (
    <div className="fixed inset-0 z-[1100] flex items-end justify-center bg-black/30 md:items-center" role="dialog" aria-modal aria-label="Durak seç" onClick={onClose}>
      <div className="flex max-h-[85dvh] w-full max-w-lg flex-col rounded-t-2xl bg-white md:rounded-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 border-b border-line p-4">
          <h2 className="text-lg font-bold">Durak seç</h2>
          <button className="ml-auto text-muted" onClick={onClose} aria-label="Kapat"><X /></button>
        </div>
        <div className="space-y-2 p-4 pb-2">
          <label className="flex items-center gap-2 rounded-xl border border-line px-3 py-2">
            <Search size={16} className="text-muted" />
            <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Durak adı, kodu veya hat no" className="w-full bg-transparent outline-none" />
          </label>
          {onUseNearest && (
            <button
              onClick={() => { if (status !== 'granted') request(); onUseNearest(); onClose(); }}
              className="flex w-full items-center gap-2 rounded-xl bg-mint px-3 py-2 text-sm font-semibold text-brand"
            >
              <Navigation size={16} /> En yakın durağı otomatik seç {status === 'denied' && <span className="font-normal text-danger">(konum izni reddedildi)</span>}
            </button>
          )}
        </div>
        <ul className="overflow-y-auto px-2 pb-4">
          {list.map((s) => (
            <li key={s.id}>
              <button onClick={() => { onSelect(s.id); onClose(); }}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-mint ${s.id === selectedId ? 'bg-mint' : ''}`}>
                <span className="flex-1">
                  <span className="block font-semibold">{s.name}</span>
                  <span className="block text-xs text-muted">Durak {s.id} · {s.routeCodes.slice(0, 8).join(', ')}{s.routeCodes.length > 8 ? '…' : ''}</span>
                </span>
                {s.d != null && <span className="text-xs text-muted" title="Kuş uçuşu mesafe">{formatDistance(s.d)}</span>}
              </button>
            </li>
          ))}
          {!list.length && <li className="p-4 text-center text-sm text-muted">Durak bulunamadı.</li>}
        </ul>
      </div>
    </div>
  );
}
