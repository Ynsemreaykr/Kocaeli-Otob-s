---
trigger: always_on
description: Kirazpınar Ulaşım projesi için kalıcı özellik envanteri (FEATURES.md) ve geliştirme kuralları
---

# Kirazpınar Ulaşım — Kalıcı Proje Kuralları

1. **`FEATURES.md` Senkronizasyonu (Zorunlu):**
   - Bu projede herhangi bir özellik eklendiğinde, değiştirildiğinde, devre dışı bırakıldığında veya kaldırıldığında proje kök dizinindeki `FEATURES.md` dosyasını da mutlaka güncelle.
   - Her özellik kaydında şu alanları koru: Özellik adı, Açıklama, Çalışma mantığı, Kullanılan API veya veri kaynağı, İlgili kod dosyaları, Özel kurallar ve kullanıcı tercihleri, Geliştirme durumu (`Tamamlandı`, `Kısmen tamamlandı`, `Planlandı`, `Kaldırıldı`).
   - Gerçekte çalışmayan veya eksik harici bağımlılığı olan özellikleri `Tamamlandı` olarak işaretleme.
   - `FEATURES.md` gelecekteki Android ve iOS uygulamaları için temel fonksiyonel gereksinim dokümanıdır; bu netliği koru.
   - `FEATURES.md`, `README.md` veya kural dosyalarında API anahtarı, parola veya gizli bilgi saklama.

2. **Çalışan Altyapıyı ve Veri Doğruluğunu Koru:**
   - Mevcut `README.md` dosyasını koru.
   - Sahte otobüs, güzergâh, tren veya varış verisi üretme; gerçek geometrisi olmayan hatlarda durakları düz çizgiyle birleştirme.
   - `next dev` çalışırken aynı `.next` dizininde `next build` çalıştırma.
