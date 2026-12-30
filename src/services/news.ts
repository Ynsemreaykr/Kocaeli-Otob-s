import type { NewsCategory, NewsItem } from '@/lib/types';
import { NEWS } from '@/data/news';

export const NEWS_CATEGORIES: { id: NewsCategory; label: string }[] = [
  { id: 'ulasim', label: 'Ulaşım' },
  { id: 'mahalle', label: 'Mahalle' },
  { id: 'duyurular', label: 'Duyurular' },
  { id: 'kampanyalar', label: 'Kampanyalar' },
];
export const categoryLabel = (c: NewsCategory) => NEWS_CATEGORIES.find((x) => x.id === c)?.label ?? c;

/** Haber veri kaynağı soyutlaması. PostgreSQL uygulaması aynı arayüzü uygulayacak. */
export interface NewsService {
  list(opts?: { category?: NewsCategory; now?: Date }): Promise<NewsItem[]>;
  getBySlug(slug: string): Promise<NewsItem | null>;
  latest(now?: Date): Promise<NewsItem | null>;
}

/** Sponsorlu içerikler yalnızca yayın aralığında listelenir. */
const isVisible = (n: NewsItem, now: Date) =>
  !n.sponsored || (new Date(n.sponsored.startsAt) <= now && now <= new Date(n.sponsored.endsAt));

class LocalNewsService implements NewsService {
  async list({ category, now = new Date() }: { category?: NewsCategory; now?: Date } = {}) {
    return NEWS.filter((n) => isVisible(n, now) && (!category || n.category === category))
      .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  }
  async getBySlug(slug: string) {
    return NEWS.find((n) => n.slug === slug) ?? null;
  }
  async latest(now = new Date()) {
    return (await this.list({ now })).find((n) => !n.sponsored) ?? null;
  }
}

export const newsService: NewsService = new LocalNewsService();
