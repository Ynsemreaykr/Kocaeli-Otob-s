import type { Business } from '@/lib/types';

/**
 * İşletme / sponsorlu konum servisi. İlk sürümde veri yoktur (reklam yayını kapsam dışı).
 * İleride PostgreSQL'den, yayın başlangıç/bitiş tarihlerine göre filtrelenerek gelecek.
 */
export interface BusinessService {
  listActive(now?: Date): Promise<Business[]>;
}

const BUSINESSES: Business[] = [];

export const businessService: BusinessService = {
  async listActive(now = new Date()) {
    return BUSINESSES.filter((b) => !b.sponsored || (new Date(b.sponsored.startsAt) <= now && now <= new Date(b.sponsored.endsAt)));
  },
};
