# Kirazpınar Ulaşım — Proje Kuralları (`AGENTS.md`)

Bu projede çalışan tüm yapay zekâ ajanları ve geliştiriciler aşağıdaki kurallara her oturumda uymak zorundadır.

## 1. Özellik Envanteri (`FEATURES.md`) Güncelleme Zorunluluğu

- Projenin kök dizinindeki `FEATURES.md` dosyası, hem web uygulamasının güncel durumunu hem de gelecekteki Android ve iOS uygulamalarının temel fonksiyonel gereksinimlerini tutar.
- **Her özellik ekleme, değiştirme, devre dışı bırakma veya kaldırma işleminde `FEATURES.md` dosyasını aynı çalışma kapsamında güncelle.**
- Her madde için şu alanları eksiksiz koru: *Özellik adı, Açıklama, Çalışma mantığı, Kullanılan API veya veri kaynağı, İlgili kod dosyaları, Özel kurallar ve kullanıcı tercihleri, Geliştirme durumu (`Tamamlandı`, `Kısmen tamamlandı`, `Planlandı`, `Kaldırıldı`)*.
- Gerçekte çalışmayan veya eksik bağımlılığı (ör. API anahtarı, izinli fotoğraf) bulunan hiçbir özelliği `Tamamlandı` olarak işaretleme.
- `FEATURES.md` veya `README.md` içerisinde asla API anahtarı, parola veya gizli bilgi saklama.
- Mevcut `README.md` dosyasını koru.

## 2. Veri Bütünlüğü ve Harici Servis Kuralları

- Sahte otobüs, sahte güzergâh, sahte tren veya sahte tahmini varış süresi üretme.
- Gerçek güzergâh geometrisi yoksa durakları veya istasyonları düz çizgilerle birleştirip gerçek güzergâh gibi sunma.
- Gerçek yürüyüş rotası alınamadığında kuş uçuşu mesafeyi yürüyüş rotası veya yürüyüş süresi olarak gösterme.
- KentKart ve OpenRouteService çağrılarını yalnızca Next.js sunucu katmanı (`src/server/`, `/api/*`) üzerinden yap; erişim kısıtlamalarını aşmaya çalışma.
- Eski (`stale`) verileri asla canlı veri gibi sunma; son başarılı güncelleme zamanını açıkça belirt.
- Google Maps API veya zorunlu ücretli harita servisleri kullanma; harita kaynak atıflarını görünür tut.

## 3. Geliştirme ve Derleme Güvenliği

- Geliştirme sunucusu (`next dev`) çalışırken aynı `.next` dizininde `next build` çalıştırma (`.next/static` dosyalarını ezerek CSS/JS 404 hatasına yol açar).
- Harita veya görsel arayüz değişikliklerini yalnızca `tsc` / build ile değil, mümkün olduğunda tarayıcı üzerinden de doğrula.
