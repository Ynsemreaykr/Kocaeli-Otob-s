# Kirazpınar Ulaşım

Kocaeli / Gebze **Kirazpınar Mahallesi** için mobil öncelikli, gerçek zamanlı toplu ulaşım ve mahalle haberleri web uygulaması (PWA).

## Mimari ve Teknoloji Yığını

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Stil:** Tailwind CSS v4 + Lucide Icons
- **Harita:** Leaflet + MapLibre GL Leaflet (`OpenFreeMap Bright` / `Liberty` vektör, `OpenStreetMap` raster yedek, `OpenTopoMap` arazi, `Esri World Imagery` uydu) + `Leaflet.markercluster` (durak gruplama ve spiderfy)
- **Yürüyüş Rotası:** OpenRouteService (`ORS_API_KEY` yalnızca sunucu tarafında)
- **Canlı Veri:** KentKart Kocaeli API (`region=004`) — yalnızca Next.js backend katmanı üzerinden, ortak önbellek + eş zamanlı istek birleştirme ile
- **Statik Veri:** Kocaeli GTFS (`Egezenn/kk-gtfs`) — durak koordinatları, hat-durak ilişkileri, işletme eşleşmeleri ve gerçek güzergâh geometrileri (`shapes.txt`)
- **PWA:** Web App Manifest (`src/app/manifest.ts`), Service Worker (`public/sw.js`), çevrimdışı sayfası (`/offline`), Android ve iOS kurulum yönlendirmesi
- **Gelecek Genişleme:** PostgreSQL'e taşınabilecek `NewsService` (`src/services/news.ts`) ve `BusinessService` (`src/services/business.ts`) arayüzleri; sponsorlu içerik ve harita işletme katmanı desteği

### Dizin Yapısı

- `src/app/` — Sayfalar (`/`, `/harita`, `/favoriler`, `/haberler`, `/haberler/[slug]`, `/hatlar/[routeCode]`, `/offline`) ve dahili API rotaları (`/api/*`)
- `src/server/` — Yalnızca sunucuda çalışan KentKart istemcisi, önbellek/birleştirme, GTFS okuyucu, işletme sınıflandırması, OpenRouteService istemcisi ve iş mantığı
- `src/services/` — `NewsService` ve `BusinessService` soyutlamaları
- `src/components/` — `layout/`, `map/`, `transit/`, `news/`, `views/`
- `src/hooks/` — `useLivePoll`, `useLocation`, `useSelectedStop`, `useWalkRoute`, `useFavorites`, `useStoredState`
- `src/config/` — `region.json` (yapılandırılabilir bölge sınırları) ve `app.ts`
- `src/data/` — GTFS'ten üretilmiş bölgesel JSON dosyaları (`src/data/gtfs/`) ve yerel haber verisi (`src/data/news.ts`)
- `scripts/` — `build-gtfs.mjs`, `make-icons.mjs`, `test-api.mjs`

## Kurulum ve Çalıştırma

```bash
npm install
cp .env.example .env.local
```

Gerekirse GTFS verisini yeniden indirmek/üretmek için (`src/config/region.json` değiştirildiğinde):

```bash
npm run gtfs
```

Geliştirme ve production çalıştırma:

```bash
npm run dev       # Geliştirme sunucusu
npm run lint      # TypeScript tip kontrolü (tsc --noEmit)
npm run build     # Production build
npm run start     # Production sunucusu
```

Canlı API ve sayfa doğrulama testi (sunucu çalışırken):

```bash
npm run test:api
```

## Environment Değişkenleri

Örnek dosya: `.env.example`

| Değişken | Varsayılan | Açıklama |
| --- | --- | --- |
| `ORS_API_KEY` | *(boş)* | Sunucu tarafı OpenRouteService API anahtarı. Tanımlı değilse yürüyüş rotası 501 döner; kuş uçuşu mesafe yürüyüş rotası olarak sunulmaz. |
| `KENTKART_BASE_URL` | `https://service.kentkart.com/rl1/api` | KentKart API taban adresi. |
| `KENTKART_REGION` | `004` | Kocaeli bölge kodu. |
| `KENTKART_CACHE_TTL_MS` | `15000` | Sunucu tarafı ortak önbellek süresi (ms). |
| `KENTKART_TIMEOUT_MS` | `15000` | KentKart HTTP istek zaman aşımı (ms). |
| `KENTKART_COOLDOWN_MS` | `60000` | 429 veya 403 alındıktan sonra istekleri geçici durdurma süresi (ms). |
| `NEXT_PUBLIC_LIVE_REFRESH_MS` | `20000` | İstemci canlı yenileme aralığı (ms). Doğrulanmış bir KentKart limiti değildir. |

## Dahili API Endpointleri

Tüm KentKart ve OpenRouteService çağrıları yalnızca bu uç noktalar üzerinden yapılır:

- `GET /api/stops?lat=...&lng=...` — Bölge durakları (konum verilirse mesafeye göre sıralı).
- `GET /api/stops?bbox=south,west,north,east&limit=900` — Kocaeli genelindeki 8.683 GTFS durağından haritanın görüntülenen alanındakileri dinamik olarak döndürür (KentKart sorgusu yapmaz).
- `GET /api/stops/[stopId]/arrivals` — Durağa yaklaşan otobüsler (KentKart `bus/closest`, önbellekli, `LiveEnvelope` formatında).
- `GET /api/routes` — Bölgedeki GTFS hatları (`servesKirazpinar` bayrağıyla) + duyurulan hatlar (`41BÇ`, `41BD`).
- `GET /api/routes/shapes?scope=kirazpinar|codes=...` — Doğrulanmış GTFS güzergâh geometrileri (`shapes.txt`, statik).
- `GET /api/routes/vehicles?scope=kirazpinar|codes=...` — Takip edilen hatların (480, 410, 431, 407, 411, 480A, 41BÇ, 41BD) Kocaeli genelindeki tüm canlı araç konumları (bölge dışı dahil, kontrollü ve önbellekli).
- `GET /api/routes/[routeCode]` — Hat detayı, yönler, duraklar, GTFS güzergâh geometrisi ve canlı durum.
- `GET /api/routes/[routeCode]/vehicles?direction=0|1` — Hattın canlı araç konumları (KentKart `v2.0/route/info`).
- `GET /api/walk?from=lat,lng&to=lat,lng` — OpenRouteService yaya rotası (anahtar yoksa `501`).

## İşletme ve Renk Sınıflandırması

- KentKart `routeCode` → GTFS `routes.txt` (`route_id`) → `agency_id` → `agency.txt` eşleşmesi kullanılır.
- `agency_id = 78` (UlaşımPark): `#1EA9BD`
- Kooperatifler (ör. `agency_id = 33`, `11` vb. `Koop.` içerenler): `#006633`
- İşletmesi doğrulanamayan hatlar: `#6B7280` (gri)
- Yalnızca KentKart `routeColor` alanına göre sınıflandırma yapılmaz.

## Gerçek API Test Sonuçları (2026-12-30)

`npm run build` sonrası production sunucusunda `node scripts/test-api.mjs` ile doğrulanmıştır:

- `GET /api/stops` → `200` (72 bölge durağı)
- `GET /api/stops?bbox=40.79,29.40,40.84,29.50` → `200` (589 Kocaeli GTFS durağı, 14 ms)
- `GET /api/routes` → `200` (53 hat: 18 Kirazpınar hattı dahil)
- `GET /api/routes/shapes?scope=kirazpinar` → `200` (12 doğrulanmış yön geometrisi)
- `GET /api/routes/vehicles?scope=kirazpinar` → `200`, `status=live`, 25 canlı araç (`480, 410, 431, 407, 411, 480A` — bölge dışı dahil)
- `GET /api/stops/60512/arrivals` → `200`, `status=live`, `705. SOKAK 4`, 25 yaklaşan araç (`553` kooperatif, `570` UlaşımPark, `411` kooperatif vb.)
- `GET /api/stops/60863/arrivals` → `200`, `status=live`, `EMLAK KONUT`, 2 yaklaşan araç (`480` UlaşımPark, `407` kooperatif)
- `GET /api/stops/60803/arrivals` → `200`, `status=live`, `EMLAK KONUT 1 YOLU`, 3 yaklaşan araç (`480` UlaşımPark, `407` kooperatif, `480A` doğrulanamayan)
- `GET /api/routes/480` → `200`, `UlaşımPark (#1EA9BD)`, yön 0: 110 durak / 284 nokta, yön 1: 109 durak / 277 nokta
- `GET /api/routes/480/vehicles` → `200`, `status=live`, 7 canlı araç
- `GET /api/routes/41BÇ` → `200`, `liveStatus=defined_no_vehicles`, KentKart'ta 1 yön ve 143 durak tanımlı, aktif araç yok (`pointList` boş olduğu için düz çizgi çizilmez)
- `GET /api/walk` → `501` (`ORS_API_KEY` tanımlı değil — beklenen davranış)
- Tüm sayfalar (`/`, `/harita`, `/favoriler`, `/haberler`, `/haberler/kirazpinara-iki-yeni-otobus-hatti-geliyor`, `/hatlar/480`, `/offline`, `/manifest.webmanifest`) → `200`

## Veri Kaynakları, Lisans ve Kalan Eksiklikler

1. **Haber kapak fotoğrafı (`src/data/news.ts`):**
   - `ulasimpark.com.tr` sayfaları *"© 2026 Ulaşım Park. Tüm hakları saklıdır"* ibaresi taşımaktadır. Wikimedia Commons'ta UlaşımPark/Kocaeli otobüsüne ait açık lisanslı fotoğraf bulunamamıştır.
   - Kullanım izni doğrulanmadan resmî siteden fotoğraf kopyalanmamış, yapay zekâ görseli de üretilmemiştir. İzinli veya proje sahibinin çektiği gerçek bir filo fotoğrafı `public/news/` altına eklendiğinde `src/data/news.ts` içindeki `cover` alanı (`representative: true` ile) doldurulabilir.
2. **OpenRouteService anahtarı:**
   - Uygulama içi yaya rotası ve yürüyüş süresi için `.env.local` içine `ORS_API_KEY` eklenmelidir. Anahtar yokken harici OpenStreetMap yol tarifi bağlantısı çalışmaya devam eder; kuş uçuşu mesafe yürüyüş süresi olarak gösterilmez.
3. **GTFS veri güncelliği ve lisans:**
   - Kullanılan `Egezenn/kk-gtfs` deposu üçüncü taraf bir kaynaktır (takvim aralığı `20261101–20261231`). `41BÇ` ve `41BD` hatları bu GTFS paketinde henüz yer almamakta, ancak KentKart canlı API'sinde tanımlı görünmektedir. Üretim öncesi resmî veri kaynağı ve yeniden kullanım koşulları doğrulanmalıdır.
4. **KentKart kullanım koşulları:**
   - 20 saniyelik yenileme aralığı başlangıç değeridir; KentKart'ın doğrulanmış bir kullanım limiti değildir. Canlı yayına geçmeden önce erişim ve kullanım koşulları netleştirilmelidir.
5. **Gelecek fazlar (ilk sürümde kapsam dışı):**
   - PostgreSQL veritabanı şeması ve haber/reklam yönetim paneli
   - Gerçek işletme / sponsorlu konum kayıtları
   - Çoklu sunucu ortamında Redis tabanlı paylaşımlı önbellek
