'use client';
import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpDown,
  Bus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Crosshair,
  Footprints,
  MapPin,
  Navigation,
  Play,
  Search,
  Square,
  TrainFront,
  TramFront,
  Wallet,
  X,
} from 'lucide-react';
import type { SearchResultItem } from '@/app/api/search/route';
import type { LatLng } from '@/lib/types';
import { FARE_PROFILES, formatTRY, type FareProfile } from '@/config/fares';
import type { TripAlternativeTag, TripMode, TripPlanResponse, TripPoint } from '@/lib/trip';
import { formatDistance } from '@/lib/geo';

const TAG_LABELS: Record<TripAlternativeTag, string> = {
  fastest: 'En hızlı',
  fewest_transfers: 'En az aktarmalı',
  least_walking: 'En az yürüyüş',
};

export interface TripPlannerPanelProps {
  from: TripPoint | null;
  to: TripPoint | null;
  mode: TripMode;
  departureTime: string | null;
  pickingField: 'from' | 'to' | null;
  userPosition: LatLng | null;
  plan: TripPlanResponse | null;
  selectedAltIdx: number;
  /** "Başla" ile aktif adım adım yolculuk rehberi açık mı? */
  activeTrip: boolean;
  activeStepIdx: number;
  loading: boolean;
  error: string | null;
  onChangeFrom: (pt: TripPoint | null) => void;
  onChangeTo: (pt: TripPoint | null) => void;
  onSwap: () => void;
  onChangeMode: (m: TripMode) => void;
  onChangeDepartureTime: (t: string | null) => void;
  onPickOnMap: (field: 'from' | 'to' | null) => void;
  onUseGpsForFrom: () => void;
  onSelectAlt: (idx: number) => void;
  onStartTrip: () => void;
  onStopTrip: () => void;
  onStepChange: (idx: number) => void;
  onSubmit: () => void;
  onClose: () => void;
}

function PointSearchBox({
  placeholder,
  value,
  picking,
  showGps,
  onSelect,
  onPickMap,
  onUseGps,
}: {
  placeholder: string;
  value: TripPoint | null;
  picking: boolean;
  showGps?: boolean;
  onSelect: (pt: TripPoint | null) => void;
  onPickMap: () => void;
  onUseGps?: () => void;
}) {
  const [text, setText] = useState(value?.label ?? '');
  const [open, setOpen] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);

  useEffect(() => {
    setText(value?.label ?? '');
  }, [value?.label, value?.lat, value?.lng]);

  useEffect(() => {
    const q = text.trim();
    if (!open || !q || q === value?.label) {
      setResults([]);
      return;
    }
    const ctrl = new AbortController();
    const t = setTimeout(async () => {
      try {
        const r = await fetch(`/api/search?q=${encodeURIComponent(q)}&category=all`, { signal: ctrl.signal });
        if (r.ok) {
          const j = await r.json();
          // Yalnızca koordinatı olan durak veya istasyonları göster (metro yapım aşamasında olduğundan hariç!)
          const pts = (j.results ?? []).filter(
            (x: SearchResultItem) =>
              x.lat != null && x.lng != null && x.kind !== 'metro_station',
          );
          setResults(pts.slice(0, 8));
        }
      } catch {}
    }, 150);
    return () => {
      clearTimeout(t);
      ctrl.abort();
    };
  }, [text, open, value?.label]);

  return (
    <div className="relative">
      <div className="flex items-center gap-1 rounded-xl border border-line bg-page px-2 py-1.5">
        <Search size={13} className="shrink-0 text-muted" />
        <input
          type="text"
          value={text}
          onFocus={() => setOpen(true)}
          onBlur={() => setTimeout(() => setOpen(false), 180)}
          onChange={(e) => {
            setText(e.target.value);
            setOpen(true);
            if (!e.target.value.trim()) onSelect(null);
          }}
          placeholder={placeholder}
          className="min-w-0 flex-1 bg-transparent text-xs text-ink placeholder:text-muted outline-none"
        />
        {showGps && onUseGps && (
          <button
            type="button"
            onClick={onUseGps}
            title="GPS konumumu kullan"
            aria-label="GPS konumumu kullan"
            className="grid size-6 shrink-0 place-items-center rounded-full bg-white text-brand hover:bg-mint"
          >
            <Crosshair size={13} />
          </button>
        )}
        <button
          type="button"
          onClick={onPickMap}
          title="Haritadan seç"
          aria-label="Haritadan seç"
          className={`grid size-6 shrink-0 place-items-center rounded-full ${
            picking ? 'bg-brand text-white' : 'bg-white text-brand hover:bg-mint'
          }`}
        >
          <MapPin size={13} />
        </button>
      </div>

      {open && results.length > 0 && (
        <ul className="card absolute inset-x-0 top-full z-20 mt-1 max-h-44 divide-y divide-line overflow-y-auto shadow-md">
          {results.map((it) => (
            <li key={it.id}>
              <button
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  onSelect({
                    lat: it.lat!,
                    lng: it.lng!,
                    label: it.title,
                    stopId: it.stopId ?? it.stationId,
                  });
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 px-2.5 py-1.5 text-left text-xs hover:bg-mint"
              >
                <span className="size-2 shrink-0 rounded-full" style={{ background: it.color }} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold text-ink">{it.title}</span>
                  <span className="block truncate text-[10px] text-muted">{it.subtitle}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * Harita üzerinde sol taraftan açılan kompakt uçtan uca toplu taşıma yolculuk planlama paneli.
 */
export function TripPlannerPanel({
  from,
  to,
  mode,
  departureTime,
  pickingField,
  plan,
  selectedAltIdx,
  activeTrip,
  activeStepIdx,
  loading,
  error,
  onChangeFrom,
  onChangeTo,
  onSwap,
  onChangeMode,
  onChangeDepartureTime,
  onPickOnMap,
  onUseGpsForFrom,
  onSelectAlt,
  onStartTrip,
  onStopTrip,
  onStepChange,
  onSubmit,
  onClose,
}: TripPlannerPanelProps) {
  const [timeMode, setTimeMode] = useState<'now' | 'planned'>(departureTime ? 'planned' : 'now');
  const [fareProfile, setFareProfile] = useState<FareProfile>('full');
  const activeAlt = plan?.alternatives[selectedAltIdx] ?? plan?.alternatives[0] ?? null;

  const formatAltFare = (alt: NonNullable<typeof activeAlt>) => {
    const amt = alt.totalFare?.[fareProfile] ?? 0;
    if (amt === 0 && !alt.hasUnpricedLeg) return 'Ücretsiz';
    if (amt === 0 && alt.hasUnpricedLeg) return 'Marmaray tarifesi';
    return alt.hasUnpricedLeg ? `${formatTRY(amt)} + Marmaray` : formatTRY(amt);
  };

  // Aktif yolculuk ("Başla") görünümü: kompakt adım adım rehber
  if (activeTrip && activeAlt) {
    const legs = activeAlt.legs;
    const step = legs[activeStepIdx] ?? legs[0];
    return (
      <aside
        aria-label="Aktif yolculuk rehberi"
        className="pointer-events-auto flex max-h-full w-[78vw] max-w-[340px] flex-col overflow-hidden rounded-2xl border border-brand/30 bg-white shadow-lg md:w-[350px]"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-line bg-brand px-3 py-2.5 text-white">
          <div className="min-w-0">
            <p className="text-[11px] text-white/80">
              Adım {activeStepIdx + 1} / {legs.length}
              {activeAlt.totalDurationMinutes != null ? ` · Toplam ~${activeAlt.totalDurationMinutes} dk` : ''}
            </p>
            <h2 className="truncate text-xs font-bold">
              {from?.label} → {to?.label}
            </h2>
          </div>
          <button
            type="button"
            onClick={onStopTrip}
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-white/25"
          >
            <Square size={11} className="fill-white" /> Bitir
          </button>
        </div>

        <div className="space-y-3 p-3 text-xs">
          {step && (
            <div
              className="rounded-xl border border-line bg-page p-3"
              style={{ borderLeft: `4px solid ${step.color}` }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                  {step.mode === 'walk' ? (
                    <>
                      <Footprints size={14} className="text-blue-600" /> Yürüyüş
                    </>
                  ) : (
                    <>
                      <span
                        style={{ background: step.color }}
                        className="rounded px-1.5 py-0.5 text-[11px] font-bold text-white"
                      >
                        {step.routeCode}
                      </span>
                      <span className="truncate">{step.headSign}</span>
                    </>
                  )}
                </span>
                {step.durationMinutes != null && (
                  <span className="shrink-0 font-extrabold text-brand">~{step.durationMinutes} dk</span>
                )}
              </div>
              <p className="mt-1.5 font-semibold text-ink">
                {step.from.label} → {step.to.label}
              </p>
              <p className="mt-0.5 text-[11px] text-muted">
                {step.stopCount ? `${step.stopCount} durak · ` : ''}
                {step.distanceMeters != null ? formatDistance(step.distanceMeters) : ''}
                {step.mode !== 'walk' && step.fare ? ` · ${formatTRY(step.fare[fareProfile])}` : ''}
                {step.mode === 'marmaray' ? ' · Marmaray tarifesi' : ''}
              </p>
              {step.departureNote && (
                <p className="mt-1 text-[11px] font-semibold text-brand">{step.departureNote}</p>
              )}
            </div>
          )}

          {/* Tarife özeti */}
          <div className="flex items-center justify-between rounded-xl border border-line bg-white px-3 py-2 text-[11px]">
            <span className="inline-flex items-center gap-1 text-muted">
              <Wallet size={13} className="text-brand" />
              Tahmini ücret ({FARE_PROFILES.find((p) => p.id === fareProfile)?.label}):
            </span>
            <b className="text-ink">{formatAltFare(activeAlt)}</b>
          </div>

          {/* Önceki / Sonraki adım kontrolleri */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              disabled={activeStepIdx <= 0}
              onClick={() => onStepChange(activeStepIdx - 1)}
              className="inline-flex items-center justify-center gap-1 rounded-xl border border-line bg-white py-2 text-xs font-semibold text-ink hover:bg-page disabled:opacity-40"
            >
              <ChevronLeft size={14} /> Önceki
            </button>
            {activeStepIdx < legs.length - 1 ? (
              <button
                type="button"
                onClick={() => onStepChange(activeStepIdx + 1)}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand py-2 text-xs font-semibold text-white"
              >
                Sonraki <ChevronRight size={14} />
              </button>
            ) : (
              <button
                type="button"
                onClick={onStopTrip}
                className="inline-flex items-center justify-center gap-1 rounded-xl bg-brand py-2 text-xs font-semibold text-white"
              >
                Yolculuğu bitir
              </button>
            )}
          </div>
        </div>
      </aside>
    );
  }

  return (
    <aside
      aria-label="Yol tarifi ve yolculuk planlama"
      className="pointer-events-auto flex max-h-full w-[78vw] max-w-[340px] flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-lg md:w-[350px]"
    >
      {/* Üst başlık */}
      <div className="flex shrink-0 items-center justify-between border-b border-line px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className="grid size-7 place-items-center rounded-lg bg-mint text-brand">
            <Navigation size={15} />
          </span>
          <h2 className="text-xs font-bold text-ink">Yol Tarifi</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Yol tarifini kapat"
          className="grid size-7 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
        >
          <X size={17} />
        </button>
      </div>

      {/* Sabit form alanı */}
      <div className="shrink-0 space-y-2 border-b border-line bg-white p-3">
        <div className="flex items-center gap-1.5">
          <div className="min-w-0 flex-1 space-y-1.5">
            <PointSearchBox
              placeholder="Başlangıç (durak, istasyon veya harita)"
              value={from}
              picking={pickingField === 'from'}
              showGps
              onSelect={onChangeFrom}
              onPickMap={() => onPickOnMap(pickingField === 'from' ? null : 'from')}
              onUseGps={onUseGpsForFrom}
            />
            <PointSearchBox
              placeholder="Hedef (durak, istasyon veya harita)"
              value={to}
              picking={pickingField === 'to'}
              onSelect={onChangeTo}
              onPickMap={() => onPickOnMap(pickingField === 'to' ? null : 'to')}
            />
          </div>
          <button
            type="button"
            onClick={onSwap}
            aria-label="Başlangıç ve hedefi değiştir"
            title="Başlangıç ve hedefi değiştir"
            className="grid size-8 shrink-0 place-items-center rounded-full border border-line bg-page text-brand hover:bg-mint"
          >
            <ArrowUpDown size={14} />
          </button>
        </div>

        {pickingField && (
          <p className="rounded-lg bg-mint px-2.5 py-1 text-[11px] font-medium text-brand">
            {pickingField === 'from' ? 'Başlangıç' : 'Hedef'} noktasını seçmek için haritaya dokunun.
          </p>
        )}

        {/* Mod + hareket saati seçimi */}
        <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
          <button
            type="button"
            onClick={() => onChangeMode('transit')}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
              mode === 'transit' ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'
            }`}
          >
            <Bus size={12} /> Toplu taşıma
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('walk')}
            className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-1 ${
              mode === 'walk' ? 'border-blue-700 bg-blue-700 text-white' : 'border-line bg-white text-ink'
            }`}
          >
            <Footprints size={12} /> Yürüyüş
          </button>

          <div className="ml-auto flex items-center gap-1">
            <button
              type="button"
              onClick={() => {
                setTimeMode('now');
                onChangeDepartureTime(null);
              }}
              className={`rounded-full px-2 py-1 text-[10px] ${
                timeMode === 'now' ? 'bg-mint text-brand' : 'text-muted hover:bg-page'
              }`}
            >
              Şimdi
            </button>
            <button
              type="button"
              onClick={() => {
                setTimeMode('planned');
                if (!departureTime) onChangeDepartureTime('08:30');
              }}
              className={`inline-flex items-center gap-0.5 rounded-full px-2 py-1 text-[10px] ${
                timeMode === 'planned' ? 'bg-mint text-brand' : 'text-muted hover:bg-page'
              }`}
            >
              <Clock size={10} /> Saat
            </button>
          </div>
        </div>

        {timeMode === 'planned' && (
          <div className="flex items-center gap-2 text-xs">
            <label htmlFor="trip-dep-time" className="text-[11px] font-semibold text-muted">
              Planlanan hareket:
            </label>
            <input
              id="trip-dep-time"
              type="time"
              value={departureTime ?? '08:30'}
              onChange={(e) => onChangeDepartureTime(e.target.value || null)}
              className="rounded-lg border border-line bg-page px-2 py-1 text-xs font-semibold text-ink"
            />
          </div>
        )}

        <button
          type="button"
          disabled={!from || !to || loading}
          onClick={onSubmit}
          className="w-full rounded-xl bg-brand py-2 text-xs font-bold text-white disabled:opacity-40"
        >
          {loading ? 'Yolculuk hesaplanıyor…' : 'Yolculuk planla'}
        </button>
      </div>

      {/* Kaydırılabilir sonuçlar alanı */}
      <div className="min-h-0 flex-1 space-y-2.5 overflow-y-auto p-3 text-xs">
        {error && (
          <div role="alert" className="flex items-start gap-1.5 rounded-xl border border-red-200 bg-red-50 p-2.5 text-danger">
            <AlertTriangle size={14} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {plan?.warnings.map((w, i) => (
          <div key={i} className="flex items-start gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px] text-amber-900">
            <AlertTriangle size={13} className="mt-0.5 shrink-0 text-sponsor" />
            <span>{w}</span>
          </div>
        ))}

        {loading && (
          <div className="space-y-2" aria-label="Yolculuk seçenekleri hesaplanıyor">
            {[0, 1].map((i) => (
              <div key={i} className="h-20 animate-pulse rounded-xl border border-line bg-page" />
            ))}
          </div>
        )}

        {/* Alternatif kartları */}
        {!loading && plan && plan.alternatives.length > 0 && (
          <>
            {/* Yolcu ücret tarifesi seçici: Tam / Öğrenci / Öğretmen / 60+ */}
            <div className="space-y-1">
              <div className="flex items-center justify-between text-[10px] font-semibold text-muted">
                <span className="inline-flex items-center gap-1">
                  <Wallet size={11} className="text-brand" /> Ücret tarifesi
                </span>
                <span>UKOME referans</span>
              </div>
              <div className="grid grid-cols-4 gap-1 rounded-xl bg-page p-1" role="tablist" aria-label="Ücret tarifesi seçimi">
                {FARE_PROFILES.map((fp) => (
                  <button
                    key={fp.id}
                    type="button"
                    role="tab"
                    aria-selected={fareProfile === fp.id}
                    onClick={() => setFareProfile(fp.id)}
                    className={`rounded-lg py-1 text-[11px] font-semibold transition-colors ${
                      fareProfile === fp.id ? 'bg-brand text-white shadow-xs' : 'text-ink hover:bg-mint'
                    }`}
                  >
                    {fp.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              {plan.alternatives.map((alt, idx) => {
                const selected = idx === selectedAltIdx;
                const transitLegs = alt.legs.filter((l) => l.mode !== 'walk');
                return (
                  <button
                    key={alt.id}
                    type="button"
                    onClick={() => onSelectAlt(idx)}
                    className={`w-full rounded-xl border p-2.5 text-left transition-colors ${
                      selected ? 'border-brand bg-mint/50 shadow-xs' : 'border-line bg-white hover:bg-page'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex flex-wrap gap-1">
                        {alt.tags.map((t) => (
                          <span
                            key={t}
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                              selected ? 'bg-brand text-white' : 'bg-mint text-brand'
                            }`}
                          >
                            {TAG_LABELS[t]}
                          </span>
                        ))}
                        {alt.transferCount === 0 && transitLegs.length > 0 && (
                          <span className="rounded-full bg-page px-2 py-0.5 text-[10px] font-semibold text-muted">
                            Aktarmasız
                          </span>
                        )}
                        {alt.transferCount > 0 && (
                          <span className="rounded-full bg-page px-2 py-0.5 text-[10px] font-semibold text-muted">
                            {alt.transferCount} aktarma
                          </span>
                        )}
                      </div>
                      <div className="shrink-0 text-right">
                        <span className="block text-sm font-extrabold leading-tight text-brand">
                          {alt.totalDurationMinutes != null ? `~${alt.totalDurationMinutes} dk` : 'Süre belirsiz'}
                        </span>
                        <span className="block text-[11px] font-bold text-ink">{formatAltFare(alt)}</span>
                      </div>
                    </div>

                    {/* Kullanılan hat rozetleri */}
                    <div className="mt-1.5 flex flex-wrap items-center gap-1">
                      {transitLegs.length === 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-md bg-blue-600 px-1.5 py-0.5 text-[10px] font-bold text-white">
                          <Footprints size={10} /> Yürüyüş
                        </span>
                      ) : (
                        transitLegs.map((l) => (
                          <span
                            key={l.id}
                            style={{ background: l.color }}
                            className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold text-white"
                          >
                            {l.mode === 'marmaray' ? (
                              <TrainFront size={10} />
                            ) : l.mode === 'tram' ? (
                              <TramFront size={10} />
                            ) : (
                              <Bus size={10} />
                            )}
                            {l.routeCode}
                          </span>
                        ))
                      )}
                    </div>

                    <p className="mt-1 text-[11px] text-muted">
                      {alt.totalWalkMeters != null ? `Yürüyüş: ${formatDistance(alt.totalWalkMeters)}` : 'Yürüyüş mesafesi alınamadı'}
                      {alt.totalWaitMinutes != null ? ` · Bekleme: ~${alt.totalWaitMinutes} dk` : ''}
                      {alt.transferPoints.length > 0 ? ` · Aktarma: ${alt.transferPoints.map((p) => p.label).join(', ')}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Seçili alternatifin Başla aksiyonu + adım adım detayları */}
            {activeAlt && (
              <div className="space-y-2 border-t border-line pt-2.5">
                <button
                  type="button"
                  onClick={onStartTrip}
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-brand py-2.5 text-xs font-bold text-white shadow-xs hover:opacity-95"
                >
                  <Play size={14} className="fill-white" /> Başla ({formatAltFare(activeAlt)})
                </button>
                <p className="text-[11px] font-bold text-ink">Yolculuk adımları</p>
                <ol className="space-y-1.5">
                  {activeAlt.legs.map((leg) => (
                    <li
                      key={leg.id}
                      className="rounded-xl border border-line bg-page px-2.5 py-2"
                      style={{ borderLeft: `3.5px solid ${leg.color}` }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 font-bold text-ink">
                          {leg.mode === 'walk' ? (
                            <>
                              <Footprints size={12} className="text-blue-600" /> Yürüyüş
                            </>
                          ) : (
                            <>
                              <span
                                style={{ background: leg.color }}
                                className="rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                              >
                                {leg.routeCode}
                              </span>
                              <span className="truncate text-[11px]">{leg.headSign}</span>
                            </>
                          )}
                        </span>
                        <span className="shrink-0 text-[11px] font-bold text-brand">
                          {leg.durationMinutes != null ? `~${leg.durationMinutes} dk` : '—'}
                          {leg.mode !== 'walk' && leg.fare ? ` · ${formatTRY(leg.fare[fareProfile])}` : ''}
                        </span>
                      </div>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {leg.from.label} → {leg.to.label}
                        {leg.stopCount ? ` · ${leg.stopCount} durak` : ''}
                        {leg.distanceMeters != null ? ` · ${formatDistance(leg.distanceMeters)}` : ''}
                      </p>
                      {leg.departureNote && (
                        <p className="mt-0.5 text-[10px] font-medium text-brand">{leg.departureNote}</p>
                      )}
                      {leg.geometryUnavailable && (
                        <p className="mt-0.5 text-[10px] text-danger">Gerçek yaya rotası alınamadı.</p>
                      )}
                    </li>
                  ))}
                </ol>
                {activeAlt.notes.map((n, i) => (
                  <p key={i} className="text-[10px] leading-snug text-muted">
                    • {n}
                  </p>
                ))}
              </div>
            )}
          </>
        )}
      </div>
    </aside>
  );
}
