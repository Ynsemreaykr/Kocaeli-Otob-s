'use client';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Bus, Construction, MapPin, Pencil, Plus, Search, TrainFront, TramFront, Trash2, X } from 'lucide-react';
import type { SearchResultItem } from '@/app/api/search/route';
import {
  shortcutDisplayLabel,
  type FavoriteShortcut,
  type RailNetworkId,
  type ShortcutKind,
} from '@/hooks/useFavorites';

const PRESET_NAMES = ['Ev', 'Okul', 'İş', 'Marmaray'];

export interface ShortcutModalProps {
  initialTab?: 'add' | 'manage';
  editingShortcut?: FavoriteShortcut | null;
  shortcuts: FavoriteShortcut[];
  onSave: (item: Omit<FavoriteShortcut, 'id'> & { id?: string }) => void;
  onUpdate: (id: string, patch: Partial<Omit<FavoriteShortcut, 'id'>>) => void;
  onRemove: (id: string) => void;
  onMove: (id: string, delta: -1 | 1) => void;
  onClose: () => void;
}

interface DraftTarget {
  kind: ShortcutKind;
  targetId: string;
  targetName: string;
  lat?: number;
  lng?: number;
  railNetwork?: RailNetworkId;
  color?: string;
}

function searchItemToTarget(it: SearchResultItem): DraftTarget | null {
  if (it.kind === 'bus_stop' && it.stopId) {
    return { kind: 'stop', targetId: it.stopId, targetName: it.title, lat: it.lat, lng: it.lng, color: it.color };
  }
  if (it.kind === 'bus_route' || it.kind === 'akcaray_line') {
    const code = it.routeCode ?? it.code;
    if (!code) return null;
    return { kind: 'route', targetId: code, targetName: it.title, color: it.color };
  }
  if (it.kind === 'marmaray_station' && it.stationId) {
    return { kind: 'rail', railNetwork: 'marmaray', targetId: it.stationId, targetName: it.title, lat: it.lat, lng: it.lng, color: it.color };
  }
  if (it.kind === 'akcaray_station' && it.stationId) {
    return { kind: 'rail', railNetwork: 'akcaray', targetId: it.stationId, targetName: it.title, lat: it.lat, lng: it.lng, color: it.color };
  }
  if (it.kind === 'metro_station' && it.stationId) {
    return { kind: 'rail', railNetwork: 'metro', targetId: it.stationId, targetName: it.title, lat: it.lat, lng: it.lng, color: it.color };
  }
  return null;
}

export function ShortcutModal({
  initialTab = 'add',
  editingShortcut = null,
  shortcuts,
  onSave,
  onUpdate,
  onRemove,
  onMove,
  onClose,
}: ShortcutModalProps) {
  const [tab, setTab] = useState<'add' | 'manage'>(editingShortcut ? 'add' : initialTab);
  const [editingId, setEditingId] = useState<string | null>(editingShortcut?.id ?? null);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [selected, setSelected] = useState<DraftTarget | null>(
    editingShortcut
      ? {
          kind: editingShortcut.kind,
          targetId: editingShortcut.targetId,
          targetName: editingShortcut.targetName,
          lat: editingShortcut.lat,
          lng: editingShortcut.lng,
          railNetwork: editingShortcut.railNetwork,
          color: editingShortcut.color,
        }
      : null,
  );
  const [customName, setCustomName] = useState(editingShortcut?.customName ?? '');

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults([]);
      setLoading(false);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(q)}&category=all`, { signal: ctrl.signal });
        if (res.ok) {
          const j = await res.json();
          setResults(j.results ?? []);
        }
      } catch (e: any) {
        if (e?.name !== 'AbortError') setResults([]);
      } finally {
        if (!ctrl.signal.aborted) setLoading(false);
      }
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [query]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    if (editingId) {
      onUpdate(editingId, { ...selected, customName: customName.trim() });
    } else {
      onSave({ ...selected, customName: customName.trim() });
    }
    onClose();
  };

  const startEdit = (s: FavoriteShortcut) => {
    setEditingId(s.id);
    setSelected({
      kind: s.kind,
      targetId: s.targetId,
      targetName: s.targetName,
      lat: s.lat,
      lng: s.lng,
      railNetwork: s.railNetwork,
      color: s.color,
    });
    setCustomName(s.customName);
    setQuery('');
    setTab('add');
  };

  return (
    <div
      className="fixed inset-0 z-[900] flex items-end justify-center bg-black/40 p-2 sm:items-center"
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı erişim kısayolları"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="flex max-h-[85dvh] w-full max-w-md flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-xl">
        {/* Başlık */}
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="text-sm font-bold text-ink">
            {editingId ? 'Kısayolu düzenle' : tab === 'add' ? 'Favori kısayol ekle' : 'Kısayolları yönet'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Kapat"
            className="grid size-8 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
          >
            <X size={18} />
          </button>
        </div>

        {/* Sekmeler */}
        {!editingId && (
          <div className="flex gap-1 border-b border-line bg-page px-3 py-2 text-xs font-semibold">
            <button
              type="button"
              onClick={() => setTab('add')}
              className={`flex items-center gap-1 rounded-full px-3 py-1 ${
                tab === 'add' ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-mint'
              }`}
            >
              <Plus size={13} /> Yeni ekle
            </button>
            <button
              type="button"
              onClick={() => setTab('manage')}
              className={`rounded-full px-3 py-1 ${
                tab === 'manage' ? 'bg-brand text-white' : 'bg-white text-ink hover:bg-mint'
              }`}
            >
              Kısayollarım ({shortcuts.length})
            </button>
          </div>
        )}

        {/* İçerik */}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {tab === 'add' ? (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* 1. Hedef arama */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-muted" htmlFor="shortcut-search">
                  Durak, hat veya istasyon seçin
                </label>
                <div className="flex items-center gap-2 rounded-xl border border-line bg-page px-3 py-2">
                  <Search size={15} className="shrink-0 text-brand" />
                  <input
                    id="shortcut-search"
                    type="search"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Örn: 60512, 480, Gebze Marmaray, Otogar..."
                    className="min-w-0 flex-1 bg-transparent text-sm text-ink placeholder:text-muted outline-none"
                  />
                </div>

                {query.trim().length > 0 && (
                  <ul className="max-h-44 overflow-y-auto rounded-xl border border-line bg-white divide-y divide-line">
                    {loading && !results.length ? (
                      <li className="px-3 py-3 text-center text-xs text-muted">Aranıyor…</li>
                    ) : !results.length ? (
                      <li className="px-3 py-3 text-center text-xs text-muted">Sonuç bulunamadı.</li>
                    ) : (
                      results.map((it) => {
                        const target = searchItemToTarget(it);
                        if (!target) return null;
                        return (
                          <li key={it.id}>
                            <button
                              type="button"
                              onClick={() => {
                                setSelected(target);
                                setQuery('');
                                setResults([]);
                              }}
                              className="flex w-full items-center gap-2 px-3 py-2 text-left text-xs hover:bg-mint/60"
                            >
                              <span
                                className="inline-flex min-w-8 shrink-0 items-center justify-center rounded-md px-1.5 py-0.5 text-[11px] font-bold text-white"
                                style={{ background: it.color }}
                              >
                                {it.kind === 'bus_route' || it.kind === 'akcaray_line' ? (
                                  it.code
                                ) : it.kind === 'bus_stop' ? (
                                  <MapPin size={12} />
                                ) : it.kind === 'metro_station' ? (
                                  <Construction size={12} />
                                ) : it.kind === 'akcaray_station' ? (
                                  <TramFront size={12} />
                                ) : (
                                  <TrainFront size={12} />
                                )}
                              </span>
                              <div className="min-w-0 flex-1">
                                <p className="truncate font-semibold text-ink">{it.title}</p>
                                <p className="truncate text-[10px] text-muted">{it.subtitle}</p>
                              </div>
                            </button>
                          </li>
                        );
                      })
                    )}
                  </ul>
                )}
              </div>

              {/* Seçilen gerçek öğe özeti */}
              {selected && (
                <div className="flex items-center gap-2 rounded-xl border border-brand/25 bg-mint/50 px-3 py-2 text-xs">
                  {selected.kind === 'route' ? (
                    <Bus size={15} className="shrink-0 text-brand" />
                  ) : selected.kind === 'stop' ? (
                    <MapPin size={15} className="shrink-0 text-brand" />
                  ) : (
                    <TrainFront size={15} className="shrink-0 text-brand" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-ink">{selected.targetName}</p>
                    <p className="text-[11px] text-muted">
                      {selected.kind === 'stop'
                        ? `Durak kodu: ${selected.targetId}`
                        : selected.kind === 'route'
                          ? `Hat: ${selected.targetId}`
                          : `İstasyon (${selected.railNetwork})`}
                    </p>
                  </div>
                </div>
              )}

              {/* 2. Özel isim */}
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-muted" htmlFor="shortcut-custom-name">
                  Kısayol adı (isteğe bağlı)
                </label>
                <input
                  id="shortcut-custom-name"
                  type="text"
                  maxLength={28}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Örn: Ev, Okul, İş, 480..."
                  className="w-full rounded-xl border border-line bg-white px-3 py-2 text-sm text-ink outline-none focus:border-brand"
                />
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_NAMES.map((preset) => (
                    <button
                      key={preset}
                      type="button"
                      onClick={() => setCustomName(preset)}
                      className="rounded-full border border-line bg-page px-2.5 py-0.5 text-[11px] font-semibold text-ink hover:bg-mint hover:text-brand"
                    >
                      {preset}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-xl border border-line px-4 py-2 text-xs font-semibold text-ink hover:bg-page"
                >
                  İptal
                </button>
                <button
                  type="submit"
                  disabled={!selected}
                  className="rounded-xl bg-brand px-4 py-2 text-xs font-semibold text-white disabled:opacity-40"
                >
                  {editingId ? 'Değişiklikleri kaydet' : 'Kısayol ekle'}
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-2">
              {!shortcuts.length ? (
                <p className="py-6 text-center text-xs text-muted">
                  Henüz özel kısayolunuz yok. “Yeni ekle” sekmesinden durak, hat veya istasyon ekleyebilirsiniz.
                </p>
              ) : (
                shortcuts.map((s, idx) => (
                  <div key={s.id} className="flex items-center gap-2 rounded-xl border border-line bg-white px-3 py-2">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-xs font-bold text-ink">{shortcutDisplayLabel(s)}</p>
                      <p className="truncate text-[11px] text-muted">
                        {s.kind === 'stop'
                          ? `${s.targetName} · Durak ${s.targetId}`
                          : s.kind === 'route'
                            ? `${s.targetId} · ${s.targetName}`
                            : `${s.targetName} · ${s.railNetwork}`}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => onMove(s.id, -1)}
                      aria-label={`${shortcutDisplayLabel(s)} yukarı taşı`}
                      className="grid size-7 place-items-center rounded-full text-muted hover:bg-page hover:text-ink disabled:opacity-30"
                    >
                      <ArrowUp size={14} />
                    </button>
                    <button
                      type="button"
                      disabled={idx === shortcuts.length - 1}
                      onClick={() => onMove(s.id, 1)}
                      aria-label={`${shortcutDisplayLabel(s)} aşağı taşı`}
                      className="grid size-7 place-items-center rounded-full text-muted hover:bg-page hover:text-ink disabled:opacity-30"
                    >
                      <ArrowDown size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => startEdit(s)}
                      aria-label={`${shortcutDisplayLabel(s)} düzenle`}
                      className="grid size-7 place-items-center rounded-full text-muted hover:bg-mint hover:text-brand"
                    >
                      <Pencil size={14} />
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemove(s.id)}
                      aria-label={`${shortcutDisplayLabel(s)} kaldır`}
                      className="grid size-7 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-danger"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
