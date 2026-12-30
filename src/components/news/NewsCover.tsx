import { Bus } from 'lucide-react';
import type { CoverImage } from '@/lib/types';

/**
 * Haber kapak görseli. Lisansı doğrulanmış fotoğraf yoksa yer tutucu gösterilir
 * (yapay zekâ görseli veya izinsiz fotoğraf KULLANILMAZ).
 */
export function NewsCover({ cover, className = '', compact = false }: { cover: CoverImage | null; className?: string; compact?: boolean }) {
  if (!cover) {
    return (
      <div className={`grid place-items-center bg-mint text-brand ${className}`} aria-label="Kapak fotoğrafı henüz eklenmedi">
        <div className="flex flex-col items-center gap-1">
          <Bus size={compact ? 22 : 36} strokeWidth={1.5} />
          {!compact && <span className="text-xs font-medium text-muted">Fotoğraf bekleniyor</span>}
        </div>
      </div>
    );
  }
  return (
    <figure className={`relative overflow-hidden ${className}`}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={cover.src} alt={cover.alt} className="h-full w-full object-cover" loading="lazy" />
      {!compact && (
        <figcaption className="absolute inset-x-0 bottom-0 bg-black/55 px-2 py-1 text-[10px] text-white">
          {cover.representative && 'Temsili filo fotoğrafı · '}Foto: <a className="underline" href={cover.sourceUrl} target="_blank" rel="noopener noreferrer">{cover.credit}</a> · {cover.license}
        </figcaption>
      )}
    </figure>
  );
}
