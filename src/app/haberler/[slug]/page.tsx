import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';
import { categoryLabel, newsService } from '@/services/news';
import { listRoutes } from '@/server/transit';
import { NewsCover } from '@/components/news/NewsCover';
import { SponsoredTag } from '@/components/news/NewsCards';
import { ShareButton } from '@/components/news/ShareButton';
import { RouteBadge } from '@/components/transit/RouteBadge';
import { COLORS } from '@/config/app';

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const n = await newsService.getBySlug((await params).slug);
  return n ? { title: n.title, description: n.summary } : {};
}

export async function generateStaticParams() {
  return (await newsService.list()).map((n) => ({ slug: n.slug }));
}

export default async function Page({ params }: Props) {
  const n = await newsService.getBySlug((await params).slug);
  if (!n) notFound();
  const routes = listRoutes();

  return (
    <article className="mx-auto max-w-2xl space-y-4">
      <Link href="/haberler" className="inline-flex items-center gap-1 text-sm font-semibold text-brand"><ArrowLeft size={16} /> Haberler</Link>
      <div className="flex items-center gap-2">
        <span className="rounded-full bg-mint px-2.5 py-0.5 text-xs font-semibold text-brand">{categoryLabel(n.category)}</span>
        {n.sponsored && <SponsoredTag />}
        <time className="text-xs text-muted" dateTime={n.publishedAt}>{new Date(n.publishedAt).toLocaleDateString('tr-TR', { day: 'numeric', month: 'long', year: 'numeric' })}</time>
      </div>
      <h1 className="text-2xl font-bold leading-tight">{n.title}</h1>
      <NewsCover cover={n.cover} className="aspect-[16/9] w-full rounded-2xl" />
      <div className="space-y-3 text-[15px] leading-relaxed">
        {n.body.map((p, i) => <p key={i}>{p}</p>)}
      </div>

      {n.relatedRoutes.length > 0 && (
        <section className="card p-4">
          <h2 className="mb-2 text-sm font-bold">İlgili hatlar</h2>
          <div className="flex flex-wrap gap-2">
            {n.relatedRoutes.map((code) => {
              const r = routes.find((x) => x.code === code);
              return (
                <Link key={code} href={`/hatlar/${encodeURIComponent(code)}`} aria-label={`${code} hat detayı`}>
                  <RouteBadge code={code} operator={r?.operator ?? { color: COLORS.unknown, name: 'İşletme doğrulanamadı' }} />
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {n.sourceNote && <p className="text-xs text-muted">{n.sourceNote}</p>}
      <div className="flex items-center gap-2">
        <ShareButton title={n.title} text={n.summary} />
        <Link href="/haberler" className="rounded-xl px-3 py-2 text-sm font-semibold text-brand">Tüm haberler</Link>
      </div>
    </article>
  );
}
