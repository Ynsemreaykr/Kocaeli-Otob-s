import type { Metadata } from 'next';
import Link from 'next/link';
import type { NewsCategory } from '@/lib/types';
import { NEWS_CATEGORIES, newsService } from '@/services/news';
import { NewsCard } from '@/components/news/NewsCards';

export const metadata: Metadata = { title: 'Haberler' };

export default async function Page({ searchParams }: { searchParams: Promise<{ kategori?: string }> }) {
  const { kategori } = await searchParams;
  const category = NEWS_CATEGORIES.find((c) => c.id === kategori)?.id as NewsCategory | undefined;
  const items = await newsService.list({ category });
  const chip = (active: boolean) => `shrink-0 rounded-full border px-4 py-1.5 text-sm font-semibold ${active ? 'border-brand bg-brand text-white' : 'border-line bg-white text-ink'}`;

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold">Haberler</h1>
      <nav className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1" aria-label="Kategori filtreleri">
        <Link href="/haberler" className={chip(!category)}>Tümü</Link>
        {NEWS_CATEGORIES.map((c) => (
          <Link key={c.id} href={`/haberler?kategori=${c.id}`} className={chip(category === c.id)}>{c.label}</Link>
        ))}
      </nav>
      <div className="grid gap-4 md:grid-cols-2">
        {items.map((n) => <NewsCard key={n.slug} item={n} />)}
      </div>
      {!items.length && <p className="card p-6 text-center text-sm text-muted">Bu kategoride henüz haber yok.</p>}
    </div>
  );
}
