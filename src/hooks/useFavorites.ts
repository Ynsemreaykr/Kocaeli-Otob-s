'use client';
import { useCallback, useEffect, useMemo } from 'react';
import { useStoredState } from './useStoredState';

export interface FavStop {
  id: string;
  name: string;
}

export type ShortcutKind = 'stop' | 'route' | 'rail';
export type RailNetworkId = 'marmaray' | 'akcaray' | 'metro';

export interface FavoriteShortcut {
  /** Benzersiz kısayol anahtarı (ör. stop:60512, route:480, rail:marmaray:gebze). */
  id: string;
  kind: ShortcutKind;
  /** Kullanıcının verdiği özel isim (ör. Ev, Okul, İş). Boşsa targetName gösterilir. */
  customName: string;
  /** Gerçek durak kodu, hat kodu veya istasyon ID'si. */
  targetId: string;
  /** Gerçek durak, hat veya istasyon adı. */
  targetName: string;
  lat?: number;
  lng?: number;
  railNetwork?: RailNetworkId;
  color?: string;
}

export function makeShortcutId(kind: ShortcutKind, targetId: string, railNetwork?: RailNetworkId): string {
  if (kind === 'rail') return `rail:${railNetwork ?? 'marmaray'}:${targetId}`;
  return `${kind}:${targetId}`;
}

export function shortcutDisplayLabel(s: FavoriteShortcut): string {
  const custom = s.customName.trim();
  if (custom) return custom;
  if (s.kind === 'route') return s.targetId;
  return s.targetName || s.targetId;
}

/**
 * Birleşik favori ve hızlı erişim kısayolları yönetimi (localStorage).
 * Hem Hızlı Erişim Çubuğu hem Favoriler sayfası aynı veri modelini kullanır.
 * Eski `kz:fav:stops` ve `kz:fav:routes` kayıtları ilk yüklemede otomatik aktarılır.
 */
export function useFavorites() {
  const [shortcuts, setShortcuts, ready] = useStoredState<FavoriteShortcut[]>('kz:fav:shortcuts', []);

  // Eski localStorage anahtarlarından tek seferlik geri uyumlu aktarım + kaldırılabilir varsayılan "Gebze Marmaray" kısayolu
  useEffect(() => {
    if (!ready) return;
    try {
      const migrated = localStorage.getItem('kz:fav:migrated_v2');
      const seededMarmaray = localStorage.getItem('kz:fav:seeded_gebze_marmaray');
      const imported: FavoriteShortcut[] = [];

      if (!migrated) {
        const legacyStopsRaw = localStorage.getItem('kz:fav:stops');
        const legacyRoutesRaw = localStorage.getItem('kz:fav:routes');
        if (legacyStopsRaw) {
          const legacyStops = JSON.parse(legacyStopsRaw) as FavStop[];
          for (const st of legacyStops) {
            if (!st?.id) continue;
            imported.push({
              id: makeShortcutId('stop', st.id),
              kind: 'stop',
              customName: '',
              targetId: st.id,
              targetName: st.name || `Durak ${st.id}`,
            });
          }
        }
        if (legacyRoutesRaw) {
          const legacyRoutes = JSON.parse(legacyRoutesRaw) as string[];
          for (const code of legacyRoutes) {
            if (!code) continue;
            imported.push({
              id: makeShortcutId('route', code),
              kind: 'route',
              customName: '',
              targetId: code,
              targetName: `${code} Hattı`,
            });
          }
        }
        localStorage.setItem('kz:fav:migrated_v2', '1');
      }

      if (!seededMarmaray) {
        imported.push({
          id: makeShortcutId('rail', '6764109168', 'marmaray'),
          kind: 'rail',
          customName: 'Gebze Marmaray',
          targetId: '6764109168',
          targetName: 'Gebze',
          lat: 40.783871,
          lng: 29.410758,
          railNetwork: 'marmaray',
          color: '#7C3AED',
        });
        localStorage.setItem('kz:fav:seeded_gebze_marmaray', '1');
      }

      if (imported.length > 0) {
        setShortcuts((prev) => {
          const existing = new Set(prev.map((x) => x.id));
          const merged = [...prev];
          for (const it of imported) {
            if (!existing.has(it.id)) merged.push(it);
          }
          return merged;
        });
      }
    } catch {}
  }, [ready, setShortcuts]);

  const stops = useMemo<FavStop[]>(
    () =>
      shortcuts
        .filter((s) => s.kind === 'stop')
        .map((s) => ({ id: s.targetId, name: s.targetName })),
    [shortcuts],
  );

  const routes = useMemo<string[]>(
    () => shortcuts.filter((s) => s.kind === 'route').map((s) => s.targetId),
    [shortcuts],
  );

  const isStop = useCallback((id: string) => shortcuts.some((s) => s.kind === 'stop' && s.targetId === id), [shortcuts]);
  const isRoute = useCallback((code: string) => shortcuts.some((s) => s.kind === 'route' && s.targetId === code), [shortcuts]);
  const isRail = useCallback(
    (railNetwork: RailNetworkId, stationId: string) =>
      shortcuts.some((s) => s.kind === 'rail' && s.railNetwork === railNetwork && s.targetId === stationId),
    [shortcuts],
  );

  const upsertShortcut = useCallback(
    (item: Omit<FavoriteShortcut, 'id'> & { id?: string }) => {
      const id = item.id ?? makeShortcutId(item.kind, item.targetId, item.railNetwork);
      setShortcuts((prev) => {
        const idx = prev.findIndex((x) => x.id === id);
        if (idx >= 0) {
          const next = [...prev];
          next[idx] = { ...prev[idx], ...item, id };
          return next;
        }
        return [...prev, { ...item, id }];
      });
    },
    [setShortcuts],
  );

  const updateShortcut = useCallback(
    (id: string, patch: Partial<Omit<FavoriteShortcut, 'id'>>) => {
      setShortcuts((prev) =>
        prev.map((x) => {
          if (x.id !== id) return x;
          const updated = { ...x, ...patch };
          const nextId = makeShortcutId(updated.kind, updated.targetId, updated.railNetwork);
          return { ...updated, id: nextId };
        }),
      );
    },
    [setShortcuts],
  );

  const removeShortcut = useCallback(
    (id: string) => {
      setShortcuts((prev) => prev.filter((x) => x.id !== id));
    },
    [setShortcuts],
  );

  const moveShortcut = useCallback(
    (id: string, delta: -1 | 1) => {
      setShortcuts((prev) => {
        const idx = prev.findIndex((x) => x.id === id);
        const target = idx + delta;
        if (idx < 0 || target < 0 || target >= prev.length) return prev;
        const next = [...prev];
        const [moved] = next.splice(idx, 1);
        next.splice(target, 0, moved);
        return next;
      });
    },
    [setShortcuts],
  );

  const toggleStop = useCallback(
    (s: FavStop & { lat?: number; lng?: number }) => {
      const id = makeShortcutId('stop', s.id);
      setShortcuts((prev) =>
        prev.some((x) => x.id === id)
          ? prev.filter((x) => x.id !== id)
          : [...prev, { id, kind: 'stop', customName: '', targetId: s.id, targetName: s.name, lat: s.lat, lng: s.lng }],
      );
    },
    [setShortcuts],
  );

  const toggleRoute = useCallback(
    (code: string, name?: string, color?: string) => {
      const id = makeShortcutId('route', code);
      setShortcuts((prev) =>
        prev.some((x) => x.id === id)
          ? prev.filter((x) => x.id !== id)
          : [...prev, { id, kind: 'route', customName: '', targetId: code, targetName: name || `${code} Hattı`, color }],
      );
    },
    [setShortcuts],
  );

  const toggleRail = useCallback(
    (railNetwork: RailNetworkId, stationId: string, name: string, lat?: number, lng?: number, color?: string) => {
      const id = makeShortcutId('rail', stationId, railNetwork);
      setShortcuts((prev) =>
        prev.some((x) => x.id === id)
          ? prev.filter((x) => x.id !== id)
          : [...prev, { id, kind: 'rail', customName: '', targetId: stationId, targetName: name, lat, lng, railNetwork, color }],
      );
    },
    [setShortcuts],
  );

  return {
    ready,
    shortcuts,
    stops,
    routes,
    isStop,
    isRoute,
    isRail,
    upsertShortcut,
    updateShortcut,
    removeShortcut,
    moveShortcut,
    toggleStop,
    toggleRoute,
    toggleRail,
  };
}
