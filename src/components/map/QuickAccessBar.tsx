'use client';
import { Bus, Construction, Footprints, MapPin, Navigation, Plus, Settings2, TrainFront, TramFront } from 'lucide-react';
import { REGIONAL_BUS_GROUPS, type RegionalBusGroup } from '@/config/regional-groups';
import { shortcutDisplayLabel, type FavoriteShortcut } from '@/hooks/useFavorites';

export interface QuickAccessBarProps {
  /** Aktif bölgesel grup (ör. 'kirazpinar-buses') veya aktif favori kısayol ID'si. */
  activeId: string | null;
  goToStopMode: boolean;
  tripPlannerOpen: boolean;
  shortcuts: FavoriteShortcut[];
  onSelectRegionalGroup: (group: RegionalBusGroup) => void;
  onSelectShortcut: (shortcut: FavoriteShortcut) => void;
  onToggleTripPlanner: () => void;
  onToggleGoToStop: () => void;
  onOpenAddModal: () => void;
  onOpenManageModal: () => void;
}

function ShortcutIcon({ s }: { s: FavoriteShortcut }) {
  if (s.kind === 'route') return <Bus size={12} className="shrink-0" />;
  if (s.kind === 'stop') return <MapPin size={12} className="shrink-0" />;
  if (s.railNetwork === 'akcaray') return <TramFront size={12} className="shrink-0" />;
  if (s.railNetwork === 'metro') return <Construction size={12} className="shrink-0" />;
  return <TrainFront size={12} className="shrink-0" />;
}

/**
 * Haritanın üst bölümündeki yatay kaydırılabilir hızlı erişim çubuğu.
 * - İlk sırada her zaman kalıcı ve varsayılan "Kirazpınar Otobüsleri" sekmesi yer alır.
 * - Yanında kullanıcının özel isimli favori durak, hat ve raylı sistem kısayolları sıralanır.
 * - "+" butonuyla yeni kısayol eklenir; "Durağa git" ile durağa ulaşma modu açılır.
 */
export function QuickAccessBar({
  activeId,
  goToStopMode,
  tripPlannerOpen,
  shortcuts,
  onSelectRegionalGroup,
  onSelectShortcut,
  onToggleTripPlanner,
  onToggleGoToStop,
  onOpenAddModal,
  onOpenManageModal,
}: QuickAccessBarProps) {
  return (
    <div
      className="pointer-events-auto flex items-center gap-1.5 overflow-x-auto pb-0.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      role="tablist"
      aria-label="Hızlı erişim çubuğu"
    >
      {/* 1. Varsayılan ve kalıcı bölgesel otobüs sekmeleri (Kirazpınar Otobüsleri) */}
      {REGIONAL_BUS_GROUPS.map((group) => {
        const active = activeId === group.id && !goToStopMode && !tripPlannerOpen;
        return (
          <button
            key={group.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectRegionalGroup(group)}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
              active
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-white text-ink hover:bg-mint'
            }`}
          >
            <Bus size={13} className="shrink-0" />
            <span>{group.label}</span>
          </button>
        );
      })}

      {/* 2. Uçtan uca toplu taşıma yolculuk planlama ("Yol tarifi") */}
      <button
        type="button"
        onClick={onToggleTripPlanner}
        aria-pressed={tripPlannerOpen}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
          tripPlannerOpen
            ? 'border-brand bg-brand text-white'
            : 'border-line bg-white text-brand hover:bg-mint'
        }`}
      >
        <Navigation size={13} className="shrink-0" />
        <span>Yol tarifi</span>
      </button>

      {/* 3. Durağa ulaşma modu */}
      <button
        type="button"
        onClick={onToggleGoToStop}
        aria-pressed={goToStopMode}
        className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
          goToStopMode
            ? 'border-blue-700 bg-blue-700 text-white'
            : 'border-line bg-white text-brand hover:bg-mint'
        }`}
      >
        <Footprints size={13} className="shrink-0" />
        <span>Durağa git</span>
      </button>

      {/* 3. Kullanıcının özel isimli favori kısayolları */}
      {shortcuts.map((s) => {
        const active = activeId === s.id;
        return (
          <button
            key={s.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelectShortcut(s)}
            title={`${shortcutDisplayLabel(s)} (${s.targetName})`}
            className={`inline-flex max-w-[160px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 py-1.5 text-xs font-semibold shadow-xs transition-colors ${
              active
                ? 'border-brand bg-brand text-white'
                : 'border-line bg-white text-ink hover:bg-mint'
            }`}
          >
            <ShortcutIcon s={s} />
            <span className="truncate">{shortcutDisplayLabel(s)}</span>
          </button>
        );
      })}

      {/* 4. Yeni kısayol ekle (+) */}
      <button
        type="button"
        onClick={onOpenAddModal}
        aria-label="Hızlı erişim kısayolu ekle"
        title="Favori kısayol ekle"
        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-dashed border-brand/50 bg-white px-2.5 py-1.5 text-xs font-semibold text-brand shadow-xs hover:bg-mint"
      >
        <Plus size={14} />
        <span className="hidden sm:inline">Ekle</span>
      </button>

      {/* 5. Kısayolları düzenle / sırala */}
      {shortcuts.length > 0 && (
        <button
          type="button"
          onClick={onOpenManageModal}
          aria-label="Kısayolları düzenle"
          title="Kısayolları düzenle ve sırala"
          className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-white text-muted shadow-xs hover:bg-mint hover:text-brand"
        >
          <Settings2 size={14} />
        </button>
      )}
    </div>
  );
}
