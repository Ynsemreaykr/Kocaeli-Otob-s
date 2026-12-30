import Link from 'next/link';
import { ArrowRight, ChevronRight } from 'lucide-react';
import type { NewsItem } from '@/lib/types';
import { categoryLabel } from '@/services/news';
import { NewsCover } from './NewsCover';

export const SponsoredTag = () => (
  <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wide text-sponsor">Sponsorlu</span>
);

/** Ana sayfa: yatay, kompakt son haber kartı. */
export function NewsPreviewCard({ item }: { item: NewsItem }) {
  return (
    <section aria-label="Son haber">
      <div className="mb-2 flex items-center">
        <h2 className="text-base font-bold">Son haber</h2>
        <Link href="/haberler" className="ml-auto flex items-center gap-1 text-sm font-semibold text-brand">Tüm haberler <ArrowRight size={14} /></Link>
      </div>
      <Link href={`/haberler/${item.slug}`} className="card flex items-center gap-3 p-2.5 hover:border-brand/40">
        <NewsCover cover={item.cover} compact className="h-16 w-20 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="line-clamp-2 text-sm font-semibold leading-snug">{item.title}</p>
          <div className="mt-1 flex flex-wrap gap-1">
            {item.sponsored && <SponsoredTag />}
            {item.relatedRoutes.map((r) => (
              <span key={r} className="rounded bg-mint px-1.5 py-0.5 text-[11px] font-bold text-brand">{r}</span>
            ))}
          </div>
        </div>
        <ChevronRight size={16} className="text-muted" />
      </Link>
    </section>
  );
}

export function NewsCard({ item }: { item: NewsItem }) {
  return (
    <article className="card overflow-hidden">
      <Link href={`/haberler/${item.slug}`}>
        <NewsCover cover={item.cover} className="aspect-[16/9] w-full" />
      </Link>
      <div className="space-y-2 p-4">
        <div className="flex items-center gap-2">
          <span className="rounded-full bg-mint px-2.5 py-0.5 text-xs font-semibold text-brand">{categoryLabel(item.category)}</span>
          {item.sponsored && <SponsoredTag />}
          <time className="ml-auto text-xs text-muted" dateTime={item.publishedAt}>{new Date(item.publishedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
        </div>
        <h2 className="text-lg font-bold leading-snug"><Link href={`/haberler/${item.slug}`}>{item.title}</Link></h2>
        <p className="text-sm text-muted">{item.summary}</p>
        <Link href={`/haberler/${item.slug}`} className="inline-flex items-center gap-1 text-sm font-semibold text-brand">Haberi oku <ArrowRight size={14} /></Link>
      </div>
    </article>
  );
}
