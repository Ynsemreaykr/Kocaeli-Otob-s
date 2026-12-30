'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, Bus, Construction, Footprints, Heart, MapPin, Pencil, Plus, TrainFront, TramFront, Trash2 } from 'lucide-react';
import type { RouteSummary, StopArrivals } from '@/lib/types';
import { APP } from '@/config/app';
import { shortcutDisplayLabel, useFavorites, type FavoriteShortcut } from '@/hooks/useFavorites';
import { useLivePoll } from '@/hooks/useLivePoll';
import { ArrivalCard } from '@/components/transit/ArrivalsList';
import { BusStopSignIcon } from '@/components/transit/BusStopSignIcon';
import { LiveErrorNote, LiveStatus } from '@/components/transit/LiveStatus';
import { RouteBadge } from '@/components/transit/RouteBadge';
import { ShortcutModal } from '@/components/map/ShortcutModal';

function FavStopBlock({
  shortcut,
  live,
  onEdit,
  onRemove,
  favRoutes,
}: {
  shortcut: FavoriteShortcut;
  live: boolean;
  onEdit: () => void;
  onRemove: () => void;
  favRoutes: string[];
}) {
  const p = useLivePoll<StopArrivals>(live ? `/api/stops/${shortcut.targetId}/arrivals` : null);
  const stale = p.env?.status !== 'live' || !!p.clientError;
  const arrivals = p.env?.data?.arrivals ?? [];
  const sorted = favRoutes.length
    ? [...arrivals].sort(
        (a, b) =>
          Number(favRoutes.includes(b.displayRouteCode)) - Number(favRoutes.includes(a.displayRouteCode)) ||
          (a.etaMinutes ?? 1e9) - (b.etaMinutes ?? 1e9),
      )
    : arrivals;
  const label = shortcutDisplayLabel(shortcut);

  return (
    <section className="space-y-2">
      <div className="flex items-start gap-2.5">
        <BusStopSignIcon size="sm" />
        <Link href={`/?durak=${shortcut.targetId}`} className="min-w-0 flex-1">
          <h3 className="break-words text-sm font-bold leading-snug text-ink">{label}</h3>
          <p className="truncate text-xs text-muted">
            {shortcut.customName.trim() ? `${shortcut.targetName} · ` : ''}Durak {shortcut.targetId}
          </p>
        </Link>
        <Link
          href={`/?durak=${shortcut.targetId}&git=1`}
          className="inline-flex shrink-0 items-center gap-1 rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
          title="Durağa yürüyüş rotası ve yetişme tahmini"
        >
          <Footprints size={12} /> Durağa git
        </Link>
        <button
          type="button"
          onClick={onEdit}
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-mint hover:text-brand"
          aria-label={`${label} düzenle`}
        >
          <Pencil size={15} />
        </button>
        <button
          type="button"
          onClick={onRemove}
          className="grid size-8 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-danger"
          aria-label={`${label} favorilerden kaldır`}
        >
          <Trash2 size={15} />
        </button>
      </div>
      {live ? (
        <>
          <LiveStatus env={p.env} loading={p.loading} clientError={p.clientError} onRefresh={p.refresh} />
          <LiveErrorNote env={p.env} clientError={p.clientError} />
          <div className="space-y-2">
            {sorted.slice(0, 4).map((a) => (
              <ArrivalCard key={a.busId + a.routeCode} a={a} stale={stale} />
            ))}
            {p.env && !arrivals.length && <p className="card p-3 text-center text-sm text-muted">Yaklaşan otobüs görünmüyor.</p>}
          </div>
        </>
      ) : (
        <p className="text-xs text-muted">Sorgu yükünü sınırlamak için canlı veri ilk {APP.maxFavoriteStopsLive} favori durakta gösterilir.</p>
      )}
    </section>
  );
}

/**
 * Favoriler sayfası — haritadaki Hızlı Erişim Çubuğu ile aynı birleşik `useFavorites()`
 * (`kz:fav:shortcuts`) veri modelini paylaşır.
 */
export function FavoritesView() {
  const fav = useFavorites();
  const [routes, setRoutes] = useState<RouteSummary[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<FavoriteShortcut | null>(null);

  useEffect(() => {
    fetch('/api/routes').then((r) => r.json()).then((j) => setRoutes(j.routes ?? [])).catch(() => {});
  }, []);

  if (!fav.ready) return null;

  const stopShortcuts = fav.shortcuts.filter((s) => s.kind === 'stop');
  const routeShortcuts = fav.shortcuts.filter((s) => s.kind === 'route');
  const railShortcuts = fav.shortcuts.filter((s) => s.kind === 'rail');

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold text-ink">Favoriler</h1>
          <p className="text-xs text-muted">Eklediğiniz kısayollar haritanın üstündeki hızlı erişim çubuğunda da görünür.</p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditing(null);
            setModalOpen(true);
          }}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-brand px-3.5 py-2 text-xs font-semibold text-white"
        >
          <Plus size={14} /> Kısayol ekle
        </button>
      </div>

      {/* Hızlı erişim sıralama listesi */}
      {fav.shortcuts.length > 0 && (
        <section className="space-y-2.5">
          <h2 className="text-base font-bold text-ink">Hızlı erişim sırası</h2>
          <ul className="space-y-1.5">
            {fav.shortcuts.map((s, idx) => {
              const label = shortcutDisplayLabel(s);
              const href =
                s.kind === 'stop'
                  ? `/?durak=${s.targetId}`
                  : s.kind === 'route'
                    ? `/?hat=${encodeURIComponent(s.targetId)}`
                    : `/?istasyon=${s.railNetwork}:${encodeURIComponent(s.targetId)}`;
              return (
                <li key={s.id} className="card flex items-center gap-2 px-3 py-2">
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint text-brand">
                    {s.kind === 'route' ? (
                      <Bus size={15} />
                    ) : s.kind === 'stop' ? (
                      <MapPin size={15} />
                    ) : s.railNetwork === 'akcaray' ? (
                      <TramFront size={15} />
                    ) : s.railNetwork === 'metro' ? (
                      <Construction size={15} />
                    ) : (
                      <TrainFront size={15} />
                    )}
                  </span>
                  <Link href={href} className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-ink">{label}</p>
                    <p className="truncate text-[11px] text-muted">
                      {s.kind === 'stop'
                        ? `${s.targetName} · Durak ${s.targetId}`
                        : s.kind === 'route'
                          ? `${s.targetId} · ${s.targetName}`
                          : `${s.targetName} (${s.railNetwork})`}
                    </p>
                  </Link>
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => fav.moveShortcut(s.id, -1)}
                    aria-label={`${label} yukarı taşı`}
                    className="grid size-7 place-items-center rounded-full text-muted hover:bg-page hover:text-ink disabled:opacity-30"
                  >
                    <ArrowUp size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={idx === fav.shortcuts.length - 1}
                    onClick={() => fav.moveShortcut(s.id, 1)}
                    aria-label={`${label} aşağı taşı`}
                    className="grid size-7 place-items-center rounded-full text-muted hover:bg-page hover:text-ink disabled:opacity-30"
                  >
                    <ArrowDown size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(s);
                      setModalOpen(true);
                    }}
                    aria-label={`${label} düzenle`}
                    className="grid size-7 place-items-center rounded-full text-muted hover:bg-mint hover:text-brand"
                  >
                    <Pencil size={14} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fav.removeShortcut(s.id)}
                    aria-label={`${label} kaldır`}
                    className="grid size-7 place-items-center rounded-full text-muted hover:bg-red-50 hover:text-danger"
                  >
                    <Trash2 size={14} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {/* Favori duraklar (canlı varışlar) */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">Favori duraklar</h2>
        {!stopShortcuts.length ? (
          <div className="card flex flex-col items-center gap-2 p-6 text-center text-sm text-muted">
            <Heart className="text-brand" /> Henüz favori durağınız yok. “Kısayol ekle” ile özel isimli (Ev, Okul, İş) durak ekleyebilirsiniz.
          </div>
        ) : (
          <div className="grid gap-6 md:grid-cols-2">
            {stopShortcuts.map((s, i) => (
              <div key={s.id} className="card p-4">
                <FavStopBlock
                  shortcut={s}
                  live={i < APP.maxFavoriteStopsLive}
                  onEdit={() => {
                    setEditing(s);
                    setModalOpen(true);
                  }}
                  onRemove={() => fav.removeShortcut(s.id)}
                  favRoutes={fav.routes}
                />
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Favori hatlar */}
      <section className="space-y-3">
        <h2 className="text-base font-bold text-ink">Favori hatlar</h2>
        {!routeShortcuts.length ? (
          <p className="text-sm text-muted">Henüz favori hattınız yok.</p>
        ) : (
          <ul className="space-y-2">
            {routeShortcuts.map((s) => {
              const r = routes.find((x) => x.code === s.targetId);
              const label = shortcutDisplayLabel(s);
              return (
                <li key={s.id} className="card flex items-center gap-3 p-3">
                  <Link href={`/?hat=${encodeURIComponent(s.targetId)}`} className="flex min-w-0 flex-1 items-center gap-3">
                    <RouteBadge code={s.targetId} operator={r?.operator ?? { color: s.color || '#6B7280', name: '' }} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{label}</p>
                      <p className="truncate text-xs text-muted">{r?.name || s.targetName}</p>
                    </div>
                  </Link>
                  <Link
                    href={`/hatlar/${encodeURIComponent(s.targetId)}?sekme=seferler`}
                    className="shrink-0 rounded-full bg-mint px-2.5 py-1 text-xs font-semibold text-brand hover:bg-brand hover:text-white"
                  >
                    Sefer saatleri
                  </Link>
                  <Link href={`/hatlar/${encodeURIComponent(s.targetId)}`} className="shrink-0 text-xs font-semibold text-brand hover:underline">
                    Detay
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(s);
                      setModalOpen(true);
                    }}
                    className="grid size-8 place-items-center rounded-full text-muted hover:bg-mint hover:text-brand"
                    aria-label={`${label} düzenle`}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fav.removeShortcut(s.id)}
                    className="grid size-8 place-items-center rounded-full text-muted hover:text-danger"
                    aria-label={`${label} favorilerden kaldır`}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>

      {/* Favori raylı sistem istasyonları */}
      {railShortcuts.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-base font-bold text-ink">Favori raylı sistem istasyonları</h2>
          <ul className="space-y-2">
            {railShortcuts.map((s) => {
              const label = shortcutDisplayLabel(s);
              return (
                <li key={s.id} className="card flex items-center gap-3 p-3">
                  <Link
                    href={`/?istasyon=${s.railNetwork}:${encodeURIComponent(s.targetId)}`}
                    className="flex min-w-0 flex-1 items-center gap-3"
                  >
                    <span
                      className="grid size-9 shrink-0 place-items-center rounded-xl text-white"
                      style={{ background: s.color || '#7C3AED' }}
                    >
                      {s.railNetwork === 'akcaray' ? (
                        <TramFront size={16} />
                      ) : s.railNetwork === 'metro' ? (
                        <Construction size={16} />
                      ) : (
                        <TrainFront size={16} />
                      )}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink">{label}</p>
                      <p className="truncate text-xs text-muted">
                        {s.targetName} · {s.railNetwork}
                      </p>
                    </div>
                  </Link>
                  <button
                    type="button"
                    onClick={() => {
                      setEditing(s);
                      setModalOpen(true);
                    }}
                    className="grid size-8 place-items-center rounded-full text-muted hover:bg-mint hover:text-brand"
                    aria-label={`${label} düzenle`}
                  >
                    <Pencil size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={() => fav.removeShortcut(s.id)}
                    className="grid size-8 place-items-center rounded-full text-muted hover:text-danger"
                    aria-label={`${label} favorilerden kaldır`}
                  >
                    <Trash2 size={15} />
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      {modalOpen && (
        <ShortcutModal
          initialTab="add"
          editingShortcut={editing}
          shortcuts={fav.shortcuts}
          onSave={fav.upsertShortcut}
          onUpdate={fav.updateShortcut}
          onRemove={fav.removeShortcut}
          onMove={fav.moveShortcut}
          onClose={() => {
            setModalOpen(false);
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}
