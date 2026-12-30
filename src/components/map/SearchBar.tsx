'use client';
import { useEffect, useRef, useState } from 'react';
import { Bus, Construction, MapPin, Search, TrainFront, TramFront, X } from 'lucide-react';
import type { SearchResultItem } from '@/app/api/search/route';

type Category = 'all' | 'bus' | 'stop' | 'rail';

const TABS: { id: Category; label: string }[] = [
  { id: 'all', label: 'Tümü' },
  { id: 'bus', label: 'Otobüsler' },
  { id: 'stop', label: 'Duraklar' },
  { id: 'rail', label: 'Raylı sistemler' },
];

export function SearchBar({ onSelect }: { onSelect: (item: SearchResultItem) => void }) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Category>('all');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&category=${category}`, { signal: ctrl.signal });
        if (res.ok) {
          const j = await res.json();
          setResults(j.results ?? []);
        }
      } catch (e: any) {
        if (e?.name !== 'AbortError') setResults([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 160);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, category]);

  const pick = (item: SearchResultItem) => {
    setOpen(false);
    setQuery('');
    setResults([]);
    onSelect(item);
  };

  return (
    <div ref={boxRef} className="pointer-events-auto relative w-full">
      <div className="card flex items-center gap-2 px-3 py-2 shadow-xs">
        <Search size={16} className="shrink-0 text-brand" aria-hidden />
        <input
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            setQuery(e.target.value);
            setOpen(true);
          }}
          placeholder="Hat, durak veya istasyon ara..."
          aria-label="Hat, durak veya istasyon ara"
          className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted outline-none"
        />
        {query && (
          <button
            type="button"
            onClick={() => {
              setQuery('');
              setResults([]);
            }}
            aria-label="Aramayı temizle"
            className="grid size-6 shrink-0 place-items-center rounded-full text-muted hover:bg-page"
          >
            <X size={15} />
          </button>
        )}
      </div>

      {open && (query.trim().length > 0 || results.length > 0) && (
        <div className="card mt-1.5 overflow-hidden shadow-md">
          {/* Kategori sekmeleri */}
          <div className="flex gap-1 overflow-x-auto border-b border-line bg-page px-2 py-1.5 text-[11px] font-semibold">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setCategory(t.id)}
                className={`shrink-0 rounded-full px-2.5 py-1 ${
                  category === t.id ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-mint'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          {/* Sonuç listesi (mobilde haritayı aşırı kaplamaz) */}
          <ul className="max-h-[42dvh] overflow-y-auto divide-y divide-line" role="listbox" aria-label="Arama sonuçları">
            {loading && !results.length ? (
              <li className="px-3 py-4 text-center text-xs text-muted">Aranıyor…</li>
            ) : !results.length ? (
              <li className="px-3 py-4 text-center text-xs text-muted">Eşleşen hat, durak veya istasyon bulunamadı.</li>
            ) : (
              results.map((it) => (
                <li key={it.id}>
                  <button
                    type="button"
                    onClick={() => pick(it)}
                    className="flex w-full items-center gap-2.5 px-3 py-2 text-left hover:bg-mint/60"
                  >
                    {it.kind === 'bus_route' || it.kind === 'akcaray_line' ? (
                      <span
                        className="inline-flex min-w-11 shrink-0 items-center justify-center rounded-lg px-1.5 py-1 text-xs font-bold text-white"
                        style={{ background: it.color }}
                      >
                        {it.code}
                      </span>
                    ) : (
                      <span
                        className="grid size-8 shrink-0 place-items-center rounded-lg text-white"
                        style={{ background: it.color }}
                      >
                        {it.kind === 'bus_stop' ? (
                          <MapPin size={15} />
                        ) : it.kind === 'akcaray_station' ? (
                          <TramFront size={15} />
                        ) : it.kind === 'metro_station' ? (
                          <Construction size={15} />
                        ) : it.kind === 'marmaray_station' ? (
                          <TrainFront size={15} />
                        ) : (
                          <Bus size={15} />
                        )}
                      </span>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className="truncate text-xs font-semibold text-ink">{it.title}</span>
                        {it.badge && (
                          <span
                            className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-bold ${
                              it.kind === 'metro_station' ? 'bg-pink-50 text-metro' : 'bg-mint text-brand'
                            }`}
                          >
                            {it.badge}
                          </span>
                        )}
                      </div>
                      <p className="truncate text-[11px] text-muted">{it.subtitle}</p>
                    </div>
                  </button>
                </li>
              ))
            )}
          </ul>
        </div>
      )}
    </div>
  );
}
