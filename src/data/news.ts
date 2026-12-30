import type { NewsItem } from '@/lib/types';

/**
 * İlk sürüm haber içerikleri. İleride PostgreSQL + yönetim paneline taşınacak
 * (bkz. src/services/news.ts → NewsService arayüzü).
 */
export const NEWS: NewsItem[] = [
  {
    slug: 'kirazpinara-iki-yeni-otobus-hatti-geliyor',
    title: 'Kirazpınar’a iki yeni otobüs hattı geliyor',
    category: 'ulasim',
    summary: '41BÇ ve 41BD hatları mahallemizin ulaşım ağına katılıyor.',
    body: [
      "Kirazpınar'ın ulaşım ağına 41BÇ ve 41BD numaralı iki yeni otobüs hattının eklenmesi bekleniyor.",
      'Hatlara ilişkin güzergâh, durak ve sefer bilgileri kesinleştikçe Kirazpınar Ulaşım üzerinden takip edilebilecek.',
    ],
    relatedRoutes: ['41BÇ', '41BD'],
    publishedAt: '2026-12-30',
    // Lisansı doğrulanmış gerçek bir UlaşımPark filo fotoğrafı henüz yok.
    // UlaşımPark sitesi "Tüm hakları saklıdır" ibaresi taşıyor; izin alınmadan kullanılmamalı.
    // Fotoğraf sağlandığında örnek:
    // cover: { src: '/news/ulasimpark-filo.jpg', alt: 'UlaşımPark şehir içi otobüsü', credit: '…',
    //          sourceUrl: '…', license: '…', representative: true },
    cover: null,
    sourceNote: 'Bu haber proje sahibinin sağladığı bilgiye dayanmaktadır.',
  },
];
