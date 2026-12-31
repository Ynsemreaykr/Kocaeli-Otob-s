# Kirazpınar Ulaşım — Özellik Envanteri (`FEATURES.md`)

Bu belge, **Kirazpınar Ulaşım** platformunun başlangıçtan bugüne kadar geliştirilen, değiştirilen, kaldırılan ve planlanan tüm özelliklerinin resmi envanteridir. Gelecekte geliştirilecek **Android** ve **iOS** uygulamaları için temel fonksiyonel gereksinim dokümanı olarak kullanılır.

> **Bakım kuralı:** Projede yeni bir özellik eklendiğinde, değiştirildiğinde veya kaldırıldığında bu dosya eş zamanlı güncellenir. Bu dosyada API anahtarı, parola veya gizli bilgi saklanmaz.

**Durum etiketleri:** `Tamamlandı` · `Kısmen tamamlandı` · `Planlandı` · `Kaldırıldı`

---

## 1. Ulaşım ve Canlı Otobüs Takibi

### 1.1. Harita Merkezli Ana Sayfa ve Seçili Durak Canlı Otobüs Listesi
- **Açıklama:** Ana sayfa (`/`) ve harita sayfası (`/harita`) ortak harita merkezli bileşeni (`MapView`) kullanır; açılışta kullanılabilir alanın tamamına yakınını canlı harita kaplar. Kullanıcı bir otobüs durağına tıkladığında sol taraftan açılan kompakt durak paneli (`StopDrawer`) içinde yaklaşan otobüsler tahmini varış süresine (dk) göre sıralı gösterilir.
- **Çalışma mantığı:** Başlangıçta panel kapalıdır ve hiçbir durak otomatik seçilmez. Kullanıcı bir durağa tıkladığında `StopDrawer` açılır ve `useLivePoll` ile yalnızca seçili durak için yapılandırılabilir aralıkta (varsayılan 20 sn) `/api/stops/[stopId]/arrivals` ucunu yoklar; panel `X` ile kapatıldığında bileşen kaldırıldığı için durak sorgulaması anında durdurulur.
- **Kullanılan API veya veri kaynağı:** `GET /api/stops/[stopId]/arrivals` → KentKart `GET /bus/closest` (`region=004`, `authType=4`) + GTFS işletme eşleşmesi.
- **İlgili kod dosyaları:** `src/app/page.tsx`, `src/app/harita/page.tsx`, `src/components/views/MapView.tsx`, `src/components/map/StopDrawer.tsx`, `src/hooks/useLivePoll.ts`, `src/app/api/stops/[stopId]/arrivals/route.ts`, `src/server/transit.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Sahte varış verisi üretilmez. Ana sayfada sabit yaklaşan otobüs listesi, en yakın durak kartı ve haber ön izlemesi bulunmaz.
- **Geliştirme durumu:** `Tamamlandı`

### 1.2. Canlı Veri Durumu ve Bayat (Stale) Veri Yönetimi
- **Açıklama:** Kullanıcının baktığı verinin canlı mı, güncel olmayan önbellek verisi mi, yoksa hata durumunda mı olduğunu açıkça gösterir.
- **Çalışma mantığı:** Sunucu her canlı yanıtı `LiveEnvelope<T>` (`status: 'live' | 'stale' | 'error'`, `lastSuccessAt`, `servedAt`, `error`) zarfında döndürür. Üst akış erişilemezse son başarılı veri tarih/saatiyle birlikte `Güncel değil` etiketiyle gösterilir ve kartlar soluklaştırılır.
- **Kullanılan API veya veri kaynağı:** Tüm canlı `/api/*` uç noktaları.
- **İlgili kod dosyaları:** `src/components/transit/LiveStatus.tsx`, `src/lib/types.ts`, `src/server/kentkart.ts`, `src/hooks/useLivePoll.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Eski veri hiçbir koşulda canlı veri gibi sunulmaz.
- **Geliştirme durumu:** `Tamamlandı`

### 1.3. Bölge Dışı Dahil Canlı Araç Takibi (Kirazpınar Ana Hatları)
- **Açıklama:** Kirazpınar'a hizmet veren ana hatların (`480`, `410`, `431`, `407`, `411`, `480A`, `41BÇ`, `41BD`) Gebze, Darıca, Çayırova vb. bölge dışındaki tüm gerçek canlı araç konumlarını haritada gösterir.
- **Çalışma mantığı:** `/api/routes/vehicles?scope=kirazpinar` uç noktası en fazla 10 hattın her iki yönü (`0`, `1`) için KentKart `v2.0/route/info` verisini ortak önbellek ve eş zamanlı istek birleştirme ile toplar. Araç hareket yönü `bearing` alanı mevcutsa yön okuyla gösterilir.
- **Kullanılan API veya veri kaynağı:** `GET /api/routes/vehicles`, `GET /api/routes/[routeCode]/vehicles` → KentKart `GET /v2.0/route/info`.
- **İlgili kod dosyaları:** `src/app/api/routes/vehicles/route.ts`, `src/app/api/routes/[routeCode]/vehicles/route.ts`, `src/server/transit.ts`, `src/components/views/MapView.tsx`, `src/components/map/MapCanvas.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Otobüsün fiziksel olarak Kirazpınar sınırları içinde bulunması şart koşulmaz. Canlı otobüslerin görünürlüğü durak zoom eşiğinden bağımsızdır.
- **Geliştirme durumu:** `Tamamlandı`

### 1.4. Hat Detay Sayfası (`/hatlar/[routeCode]`)
- **Açıklama:** Seçilen hattın her iki yöndeki durak listesini, güzergâh haritasını, canlı araçlarını ve duyuru/aktiflik durumunu gösterir.
- **Çalışma mantığı:** GTFS desenleri (`patterns.json`) ve `shapes.json` ile KentKart canlı araç/durak bilgisini birleştirir. GTFS'te henüz olmayan ancak KentKart'ta tanımlı yeni hatlar (`41BÇ`, `41BD`) `defined_no_vehicles` olarak ayırt edilir.
- **Kullanılan API veya veri kaynağı:** `GET /api/routes/[routeCode]`, `GET /api/routes/[routeCode]/vehicles`, GTFS `routes.txt` / `trips.txt` / `stop_times.txt` / `shapes.txt`.
- **İlgili kod dosyaları:** `src/app/hatlar/[routeCode]/page.tsx`, `src/components/views/RouteDetailView.tsx`, `src/app/api/routes/[routeCode]/route.ts`, `src/server/transit.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Yeni hat duyurusu ile aktif sefer durumu birbirinden ayrılır. Durak listesinden bir durağa tıklandığında o durak ana sayfada seçili durak yapılır.
- **Geliştirme durumu:** `Tamamlandı`

### 1.5. Genel Arama Sistemi ve Bağımsız Hat / Durak Takip Modları
- **Açıklama:** Haritanın üst bölümündeki kompakt arama çubuğu üzerinden tüm Kocaeli kapsamındaki otobüs hatları, duraklar, Marmaray, Akçaray ve yapım aşamasındaki Gebze–Darıca Metrosu istasyonlarında anlık arama yapılmasını ve bağımsız hat/durak takip modlarına geçilmesini sağlar.
- **Çalışma mantığı:**
  - **Statik arama (`GET /api/search`):** Sunucu belleğindeki tek seferlik indeks (`423` GTFS otobüs hattı + duyurulan `41BÇ`/`41BD`, `8.683` Kocaeli durağı, `43` Marmaray istasyonu, `T1`/`T2`/`T3` + `29` Akçaray istasyonu, `11` metro istasyonu) taranır. Türkçe karakter, büyük-küçük harf ve aksansız kısmi eşleşme (`480`, `480A`, `41BÇ`, `41BD`, `60512`, `kurucesme` vb.) desteklenir; kategoriler `Tümü`, `Otobüsler`, `Duraklar`, `Raylı sistemler` şeklindedir. Yapım aşamasındaki metro istasyonları sonuçlarda *Yapım aşamasında* etiketiyle gösterilir. Her harf girişinde KentKart'a canlı API isteği gönderilmez.
  - **Hat odaklı takip (`routeCode` state):** Bir hat seçildiğinde haritada kesinlikle **yalnızca aktif tek yönün** (`activeRouteDir`: seçili yön veya varsayılan ilk yön) güzergâhı, o yönün tüm durakları (genel `zoom >= 15` eşiğinden bağımsız) ve o yönün canlı otobüsleri (`?direction=...`) gösterilir; gidiş ve dönüş hiçbir aşamada aynı anda üst üste çizilmez ve diğer otobüs hatlarının güzergâhları/işaretçileri gizlenir. Harita aktif tek yön güzergâhını kapsayacak şekilde konumlanır; gidiş/dönüş yönü **Yön değiştir** ile değiştirilebilir.
  - **Hat üzerinde durak seçimi (`routeCode` + `selectedStop` bağımsız state):** Seçili hattın duraklarından birine tıklandığında sol `StopDrawer` açılır ve durağa yaklaşan tüm hatları listeler. İlk seçilen hattın güzergâhı korunur; diğer hatların güzergâh çizgileri kesinlikle çizilmez. Seçili duraktan geçen diğer hatların doğrulanmış canlı GPS araçları `busId` ile tekilleştirilerek haritada gösterilir.
  - **Doğrudan durak araması (`selectedStop` tek başına):** Harita durağa yakınlaşır (`zoom: 16`), `StopDrawer` açılır, yaklaşan tüm otobüslerin canlı konumları haritaya eklenir ve hiçbir otobüs güzergâhı çizilmez; arka plandaki Kirazpınar toplu araç yoklaması durdurulur.
  - **Raylı sistem araması:** Seçilen Marmaray, Akçaray veya Metro istasyonuna harita odaklanır, ilgili katman açılarak istasyon bilgi kartı açılır.
  - **Seçimlerin temizlenmesi:** `StopDrawer` `X` ile kapatıldığında durak seçimi ve ek araçlar temizlenir (hat seçimi varsa korunur) ve durak yoklaması durur. Hat paneli `X` ile kapatıldığında normal harita görünümüne dönülür; otomatik durak seçimi yapılmaz. URL üzerinden gelen tek seferlik parametreler (`?durak=`, `?hat=`, `?istasyon=`) bir kez tüketilip adres çubuğundan temizlenir (`history.replaceState`) ve `focusStop` GPS değişimlerinden bağımsız tutulur; böylece konum güncellemeleri veya panel kapatma sonrasında eski bir durak tekrar otomatik açılmaz.
- **Kullanılan API veya veri kaynağı:** `GET /api/search` (statik bellek indeksi), `GET /api/routes/[routeCode]`, `GET /api/routes/[routeCode]/vehicles`, `GET /api/stops/[stopId]/arrivals`.
- **İlgili kod dosyaları:** `src/app/api/search/route.ts`, `src/components/map/SearchBar.tsx`, `src/components/views/MapView.tsx`, `src/components/map/StopDrawer.tsx`, `src/components/map/MapCanvas.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Hat seçimi ve durak seçimi birbirinden bağımsız state'lerle yönetilir. Aynı otobüs `busId` ile tekilleştirilir, birden fazla kez işaretlenmez. Harita canlı veri yenilemelerinde yeniden yakınlaştırılmaz.
- **Geliştirme durumu:** `Tamamlandı`

### 1.6. Planlanan Sefer Saatleri Modülü (Otobüsler ve Akçaray)
- **Açıklama:** Kocaeli genelindeki otobüs hatları (`480`, `480A`, `410`, `431`, `200`, `41BÇ`, `41BD` dahil) ve aktif Akçaray tramvay hatları (`T1`, `T2`, `T3`) için gidiş-dönüş ve gün kategorisine göre (Hafta içi, Cumartesi, Pazar, varsa Resmî tatil) planlanan kalkış saatlerini sunar.
- **Çalışma mantığı:**
  - `GET /api/routes/[routeCode]/schedule` sunucu katmanında (`src/server/schedules.ts`) KentKart `v2.0/route/info?resultType=111111` üzerinden her iki yönün (`0` ve `1`) `scheduleList` (`MTWTFss` = Hafta içi, `mtwtfSs` = Cumartesi, `mtwtfsS` = Pazar), başlangıç/bitiş durağı (`busStopList`), varyant (`tripHeadSign`) ve sunucu tarihini çeker; 1 saat TTL ile ortak bellek önbelleğinde (`dedupe` + `lastGood`) saklar.
  - Ortak `SchedulePanel` bileşeni çok sütunlu saat kutucukları yerine **tek sütunlu, dikey kaydırılabilir (`overflow-y: auto`) liste** sunar; her satırda kesinlikle tek bir kalkış saati bulunur. Üstte başlık, yön değiştirme (`ArrowLeftRight`), kalkış durağı ve gün filtreleri (`Hafta içi / Cumartesi / Pazar`) sabit kalır; yalnızca saat listesi kaydırılır. Türkiye saat dilimine (`Europe/Istanbul`) göre bugünün gün kategorisi varsayılan seçilir, sıradaki sefer vurgulanır ve pencere açıldığında otomatik görünür alana kaydırılır (`scrollIntoView`). Uzun güzergâh varyantları ilgili saat satırında `Detay` butonuyla açılabilir.
  - **İşletme rengi vurgusu:** Aktif sefer vurguları, yön/gün seçimleri ve rozetler hat işletmesine göre renklenir: UlaşımPark `#1EA9BD` (mavi), Kooperatif `#006633` (yeşil), doğrulanamayan `#6B7280` (gri), Akçaray `#1E3A8A` (koyu lacivert).
  - **Harita entegrasyonu:** Seçili hat bilgi panelindeki **Sefer saatleri** (`Clock`) butonuna tıklandığında haritanın üzerinde ayrı, dar ve dikey bir bilgi penceresi açılır (masaüstünde `320 px`, mobilde ekran genişliğinin en fazla `%74`'ü; sağ üstte `X` kapatma butonu). Harita ve canlı otobüs takibi görünür kalır. **Yön değiştir** (`ArrowLeftRight`) ile KentKart ve GTFS yön eşleşmesine göre API `direction` parametresi (`0` ↔ `1`), başlık, güzergâh, duraklar, canlı araçlar ve açık sefer penceresi birlikte güncellenir. Haritadaki canlı bir otobüse tıklandığında ilgili hattın rotası gösterilir ancak haritada otomatik zoom out (`fitBounds`) yapılmaz; mevcut yakınlaştırma korunur.
  - **Favoriler entegrasyonu:** Favori hat satırlarından doğrudan `Sefer saatleri` sekmesine geçiş bağlantısı sunulur.
- **Kullanılan API veya veri kaynağı:** `GET /api/routes/[routeCode]/schedule` → KentKart `v2.0/route/info?resultType=111111`.
- **İlgili kod dosyaları:** `src/lib/schedule.ts`, `src/server/schedules.ts`, `src/app/api/routes/[routeCode]/schedule/route.ts`, `src/components/transit/SchedulePanel.tsx`, `src/components/views/RouteDetailView.tsx`, `src/components/views/MapView.tsx`, `src/components/views/FavoritesView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Planlanan başlangıç durağı kalkış saatleri canlı ara durak varış tahminlerinden açıkça ayrılır; eksik sefer saatleri uydurulmaz. Yapım aşamasındaki Gebze–Darıca Metrosu için sefer saatleri gösterilmez.
- **Geliştirme durumu:** `Tamamlandı`

---

## 2. Durak Yönetimi

### 2.1. Otomatik Durak Seçimi ve Ana Sayfa En Yakın Durak Kartı
- **Açıklama:** Açılışta GPS veya varsayılan durak üzerinden otomatik durak seçen ana sayfa en yakın durak kartı ve sabit otobüs listesi.
- **Çalışma mantığı:** Önceki sürümde `HomeView` + `NearestStopCard` + `useSelectedStop` ile çalışıyordu. Harita merkezli kullanıcı deneyimine geçilmesiyle birlikte ana sayfadan kaldırıldı; GPS artık yalnızca haritada kullanıcı konumunu göstermek ve "Konumuma dön" işlevi için kullanılır, otomatik durak seçmez.
- **Kullanılan API veya veri kaynağı:** `GET /api/stops`, `localStorage` (`kz:selectedStop` artık açılışta otomatik uygulanmaz).
- **İlgili kod dosyaları:** `src/components/views/HomeView.tsx` (ana sayfadan ayrıldı), `src/components/transit/NearestStopCard.tsx`, `src/hooks/useSelectedStop.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Kullanıcı açılışta hiçbir durak seçmeden haritayı inceleyebilir; bir durak paneli kapatıldığında başka bir durak otomatik seçilmez.
- **Geliştirme durumu:** `Kaldırıldı`

### 2.2. Cihaz-Duyarlı Durak & İstasyon Etkileşim Eşikleri, Görünmez Tıklama Alanı ve Çakışma Çözücü
- **Açıklama:** Haritada yalnızca görüntülenen alandaki (Kocaeli geneli, 8.683 GTFS durağı) durakları masaüstü ve mobil cihazlara özel yakınlaştırma eşikleri, ayrılmış görsel/tıklama alanları ve çakışan durak seçim listesiyle erişilebilir biçimde sunar. Aynı erişilebilirlik standardı Marmaray, Akçaray ve Gebze–Darıca Metrosu istasyonlarında da uygulanır.
- **Çalışma mantığı:**
  - `src/config/map-interaction.ts` (merkezi yapılandırma) ve `useMapInteractionProfile()` (`(pointer: coarse)` + ekran genişliği) cihaz profilini belirler:
    - **Masaüstü:** Durak görünürlük eşiği **Zoom 14**, görsel ikon **12 px**, görünmez tıklanabilir alan **24×24 px** (raylı sistem istasyonları **24×24 px**).
    - **Mobil / dokunmatik:** Durak görünürlük eşiği **Zoom 15**, görsel ikon **14 px**, görünmez dokunulabilir alan **44×44 px** (raylı sistem istasyonları **44×44 px**).
  - Seçili hat üzerindeki duraklar (`alwaysVisible`) genel zoom görünürlük eşiğinden bağımsızdır. Otobüs güzergâh çizgileri `interactive: false` olarak çizildiğinden durak tıklamalarını engellemez.
  - Harita kaydırma (`dragstart`/`dragend`) sonrası kısa bir koruma penceresi (`dragGuardMs`: 180–220 ms) uygulanarak sürükleme hareketinin yanlışlıkla durak seçimine dönüşmesi engellenir.
  - Birbirine yakın durakların etkileşim alanları çakıştığında ekran piksel mesafesi (`overlapRadiusPx`) hesaplanır; birden fazla yakın aday varsa yanlış durağın otomatik seçilmemesi için kompakt **Durak seçin** listesi açılır.
  - **Ulaşım türlerine göre istasyon sembolleri ve veri ayrımı:** Otobüs durakları ile raylı sistem istasyonları ayrı sembol ve veri türleriyle sunulur. Uzak zoomlarda (`< 13`) sade küçük işaretçiler, yakın zoomlarda (`>= 13`) hafif SVG detaylı semboller gösterilir: **Otobüs durağı** koyu yeşil kenarlıklı kare (`#064E3B`), **Marmaray** mor dairesel tren sembolü (`#7C3AED`), **Akçaray** koyu lacivert tramvay sembolü (`#1E3A8A`), **Gebze–Darıca Metrosu** pembe kenarlıklı `M` sembolü (`#BE185D`), **Aktarma istasyonları** çift halkalı `⇄` sembolü. GTFS içinde yalnızca tramvay hatlarına (`T1/T2/T3`) hizmet veren duraklar otobüs durağı katmanından (`stopsInBbox`) hariç tutularak tekrarlı gösterim engellenir. Tüm semboller güzergâh çizgileri üzerinde merkezlenir; haritanın sol alt köşesindeki yuvarlak `i` (bilgi) butonuna tıklandığında ekranın ortasında tüm işletme renklerini ve istasyon sembollerini gösteren **Harita Açıklaması** penceresi açılır.
- **Kullanılan API veya veri kaynağı:** `GET /api/stops?bbox=...` → GTFS `stops-all.json` (8.683 Kocaeli durağı, KentKart sorgusu yapmaz).
- **İlgili kod dosyaları:** `src/config/map-interaction.ts`, `src/hooks/useMapInteractionProfile.ts`, `src/hooks/useViewportStops.ts`, `src/components/map/MapCanvas.tsx`, `src/components/views/MapView.tsx`, `src/app/globals.css`.
  - **Özel kurallar ve kullanıcı tercihleri:** Tüm etkileşim eşikleri merkezi `src/config/map-interaction.ts` dosyasından yönetilir. Görsel ikon boyutu ile tıklanabilir alan birbirinden ayrılır; Kirazpınar dışındaki bölgelerde de aynı davranış geçerlidir. Haritanın sol alt köşesinde `i` bilgi butonunun yanında doğrudan durakları açıp kapatan küçük **`Duraklar`** toggle butonu bulunur; bu tercih cihaza özel olarak `localStorage` (`kz:map:stopsVisible`) içinde kalıcı saklanır ve sayfa yenilendiğinde (`F5`) kullanıcı tekrar açana kadar kapalı kalır. Haritada boş bir alana tek tıklandığında üst başlık (logo + bildirim alanı) sabit kalır; yalnızca harita üstündeki arama çubuğu ve hızlı erişim çubuğu (`Kirazpınar Otobüsleri` vb.) gizlenerek haritada yer açılır ve boş alana tekrar tıklandığında geri gelir.
- **Geliştirme durumu:** `Tamamlandı`

### 2.3. Sol Taraftan Açılan Kompakt Seçili Durak Paneli (`StopDrawer`) ve Sadeleştirilmiş Durak Başlığı
- **Açıklama:** Kullanıcı harita üzerinde bir otobüs durağına tıkladığında sol taraftan haritanın üzerine açılan kompakt durak bilgi panelidir.
- **Çalışma mantığı:** Başlangıçta kapalıdır. Durak başlığında sol tarafta otobüs simgesi içeren özgün direkli durak tabelası SVG ikonu (`BusStopSignIcon`: `#064E3B` ikon, `#E8F5EC` arka plan), ortada uzun isimlerde düzgün satıra bölünen durak adı, altında küçük ikincil metin olarak durak kodu + sade son güncelleme saati ve yenileme ikonu, sağ tarafta ise hizalı favori ve `X` kapatma butonları bulunur. Arayüz genelinde tekrarlanan `Bağlanıyor…`, `Canlı`, `Canlı veri` gibi durum metinleri kaldırılmıştır: ilk veri yüklemesinde kompakt skeleton gösterilir, sonraki rutin arka plan güncellemelerinde mevcut veriler ekranda kesintisiz korunur ve yalnızca gerçek bağlantı hatası veya güncelliğini kaybetmiş veri (`stale`) durumunda uyarı şeridi gösterilir. Mobilde ekran genişliğinin yaklaşık %68'ini (`w-[68vw] max-w-[300px]`), masaüstünde `384px` (`md:w-96`) kaplar; haritayı tamamen gizlemez ve panel açıkken harita kullanılmaya devam edilebilir.
- **Kullanılan API veya veri kaynağı:** `GET /api/stops/[stopId]/arrivals`.
- **İlgili kod dosyaları:** `src/components/map/StopDrawer.tsx`, `src/components/transit/BusStopSignIcon.tsx`, `src/components/transit/LiveStatus.tsx`, `src/components/views/MapView.tsx`, `src/components/views/FavoritesView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Canlı veri güncelleme mekanizması korunur; eski veri asla canlı gibi sunulmaz. Haritanın dışına taşma olmaz; uzun otobüs listeleri panel içinde kaydırılır. Yalnızca aktif seçili durağın canlı verisi güncellenir.
- **Geliştirme durumu:** `Tamamlandı`

### 2.4. Durak Gruplama (Leaflet MarkerCluster)
- **Açıklama:** Uzak zoom seviyelerinde yakın durakları sayısal kümeler halinde birleştirme özelliği.
- **Çalışma mantığı:** Önceki aşamada `leaflet.markercluster@1.5.3` ile eklendi; ardından harita sadeliği ve okunabilirlik tercihi doğrultusunda devre dışı bırakılıp kaldırıldı ve yerine 2.2'deki zoom eşikli doğrudan durak gösterimi getirildi.
- **Kullanılan API veya veri kaynağı:** Statik GTFS durakları.
- **İlgili kod dosyaları:** `src/components/map/MapCanvas.tsx` (kaldırıldı), `package.json`.
- **Özel kurallar ve kullanıcı tercihleri:** Kullanıcı tercihiyle uzak zoom'da küme yerine durakların gizlenmesi, `zoom >= 15` seviyesinde doğrudan gösterilmesi benimsendi.
- **Geliştirme durumu:** `Kaldırıldı`

---

## 3. Harita ve Harita Katmanları

### 3.1. Değiştirilebilir Harita Sağlayıcı Mimarisi ve Varsayılan Yol Haritası
- **Açıklama:** Harita sağlayıcısının merkezi bir yapılandırma üzerinden (`src/config/map-providers.ts` + `NEXT_PUBLIC_DEFAULT_MAP_PROVIDER`) kolayca değiştirilebilmesini ve Ekomobil/Google Maps okunabilirliğine yakın, ücretsiz, filigransız bir yol haritası görünümü sunulmasını sağlar.
- **Çalışma mantığı:**
  - **Ekomobil & KentKart araştırması:** `e-komobil.com` ve `m.kentkart.com` incelemesinde bu uygulamaların ücretli **Google Maps Platform** (`maps.googleapis.com` / Android Google Maps SDK / iOS MapKit) kullandığı doğrulandı. Proje kuralları gereği ücretli Google Maps API veya başka uygulamaya ait API anahtarları kullanılmaz. CARTO basemap'leri ise anahtarsız isteklerde filigran (`API KEY REQUIRED`) bastığı için varsayılan yapılmadı.
  - **Varsayılan sağlayıcı:** **Standart (Sade Zemin)** (`transit` → `public/maps/transit-style.json`) — arazi gölgelendirmesi (hillshade), yükselti efekti ve topografik doku olmadan düz `#F8F9FA` ana zemin, açık yeşil park/ormanlar (`#DFF3E4`), açık mavi su (`#CBE7FA`), açık gri binalar (`#EAECEF`). Sağlayıcının doğal yol detayları ve `minzoom` değerleri korunur (ara sokaklar yapay `minzoom`/`opacity` ile gizlenmez); yol hiyerarşisi OpenMapTiles sınıflarına göre renk ve belirgin çizgi kalınlığı farkıyla verilir: yalnızca **otoyollar (`motorway`, ör. E80/O-4)** kalın turuncu (`#F59E0B`), yalnızca **devlet/bölünmüş ana yollar (`trunk`, ör. E5/D-100)** ve OpenStreetMap’te `primary` etiketli **Eskihisar Feribot Yolu** (`public/maps/gebze-arterials.geojson` — 13 OSM yolu) belirgin sarı (`#FDE047`), şehir içi ana caddeler (`primary`) beyaz dolgulu nötr gri kenarlıklı (`#94A3B8`), bağlantı yolları (`secondary`/`tertiary`) daha ince beyaz dolgulu gri kenarlıklı (`#9AA6B2`), mahalle sokakları (`minor`) ve servis yolları çok daha ince beyaz dolgulu açık gri kenarlıklı (`#BAC4CE`), sokak isimleri yakınlaşıldığında net `#1F2937` + beyaz halo ile gösterilir. CSS filtresi kullanılmaz.
  - **İsteğe bağlı katmanlar:** **Yol + Arazi (Esri World Street Map)**, **Sade Topo (Esri)**, **Liberty (OpenFreeMap)**, **Arazi (OpenTopoMap)**, **Uydu (Esri World Imagery)** ve **OpenStreetMap** (raster yedek).
- **Kullanılan API veya veri kaynağı:** Esri ArcGIS Online Basemaps (`World_Street_Map`, `World_Topo_Map`, `World_Imagery`), OpenFreeMap (`public/maps/transit-style.json`, `liberty`), OpenTopoMap (`tile.opentopomap.org`), OpenStreetMap (`tile.openstreetmap.org`).
- **İlgili kod dosyaları:** `src/config/map-providers.ts`, `public/maps/transit-style.json`, `scripts/build-transit-style.mjs`, `src/components/map/MapCanvas.tsx`, `src/components/map/Map.tsx`, `public/maplibre-gl-worker.mjs`.
- **Özel kurallar ve kullanıcı tercihleri:** Google Maps API veya zorunlu ücretli harita servisi kullanılmaz. Altlık katman değiştiğinde otobüsler, duraklar, seçili güzergâh, Marmaray ve GPS konumu kaybolmaz. Kaynak atfı her zaman görünür tutulur.
- **Geliştirme durumu:** `Tamamlandı`

### 3.2. Görüntüleme Katmanları ve Kapsam Filtreleri
- **Açıklama:** Tam ekran haritada ulaşım katmanlarını ve kapsam modlarını ayrı ayrı yönetme imkânı verir.
- **Çalışma mantığı:** **Canlı otobüsler**, **Duraklar**, **Güzergâhlar**, **Akçaray**, **Marmaray**, **Gebze–Darıca Metrosu** ve **İşletmeler** katmanları ayrı düğmelerle açılıp kapatılır. Kapsam çipleriyle **Kirazpınar hatları**, **Görüntülenen bölge durakları** ve **Seçili hat** arasında geçiş yapılır; işletme türü filtresi uygulanabilir.
- **Kullanılan API veya veri kaynağı:** `/api/routes`, `/api/routes/shapes`, `/api/routes/vehicles`, `/api/stops?bbox=...`, `src/data/akcaray.json`, `src/data/marmaray.json`, `src/data/metro.json`.
- **İlgili kod dosyaları:** `src/components/views/MapView.tsx`, `src/components/views/HomeView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Başlangıç merkezi Kirazpınar'dır ancak haritanın coğrafi sınırı yoktur; kullanıcı Kocaeli genelinde serbestçe gezinebilir.
- **Geliştirme durumu:** `Tamamlandı`

---

## 4. Güzergâh Gösterimi

### 4.1. Çok Kaynaklı ve Önbellekli Güzergâh Çözümleme (Hat Detay & Harita)
- **Açıklama:** Kocaeli genelindeki tüm otobüs hatlarının (200 İzmit–Kartal dahil) her iki yöndeki güzergâhlarını, tüm duraklarını ve canlı araçlarını haritada çizer.
- **Çalışma mantığı:** `src/server/route-geometry.ts` güzergâh geometrisini 4 aşamalı öncelik sırasıyla çözer:
  1. **KentKart API (`kentkart`):** `pathList[].pointList` doğrulanmış koordinatları (düz çizgi).
  2. **Tam kapsamlı Kocaeli GTFS (`gtfs`):** Kirazpınar bölge filtresine takılmadan tüm Kocaeli için üretilen 423 hat / 415 desen / 787 `shapes.txt` geometrisi (düz çizgi).
  3. **OpenStreetMap (`osm`):** Overpass API üzerinden eşleşen `route=bus` ilişkisi (düz çizgi).
  4. **Tahmini yol rotalama (`estimated_ors` / `estimated_osrm`):** Yukarıdaki 3 kaynaktan gerçek geometri alınamazsa sıralı duraklar OpenRouteService (`ORS_API_KEY` varsa) veya genel OSRM üzerinden yol ağına oturtulur (**kesikli çizgi**).
  - OSM ve tahmini sonuçlar kaynak bilgisiyle birlikte bellek + disk önbelleğinde (`data/cache/route-geometry.json`, 24 saat TTL) saklanır; her sayfa açılışında yeniden rotalama isteği gönderilmez.
  - Çizgiler beyaz dış kenarlık (`casing`) + işletme rengiyle (`#1EA9BD` UlaşımPark mavi, `#006633` Kooperatif yeşil) çizilir. Hat detay sayfasında seçilen yöndeki tüm duraklar zoom eşiğinden bağımsız (`stopMinZoom={0}`) gösterilir; yön değiştirildiğinde güzergâh yeniden çizilir ve harita tüm güzergâhı kapsayacak şekilde otomatik konumlanır.
- **Kullanılan API veya veri kaynağı:** KentKart `v2.0/route/info`, tam kapsamlı Kocaeli GTFS (`patterns.json`, `shapes.json`, `routes-all.json`), OpenStreetMap Overpass API, OpenRouteService / OSRM (yalnızca tahmini yedek).
- **İlgili kod dosyaları:** `src/server/route-geometry.ts`, `src/server/transit.ts`, `src/server/gtfs.ts`, `scripts/build-gtfs.mjs`, `src/components/views/RouteDetailView.tsx`, `src/components/views/MapView.tsx`, `src/components/map/MapCanvas.tsx`, `src/app/api/routes/[routeCode]/route.ts`, `src/app/api/routes/shapes/route.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Tahmini güzergâhlar asla gerçek güzergâh olarak sunulmaz; kesikli çizgiyle çizilir ve durağın yolun hangi tarafında olduğu, tek yönlü yollar ve otobüslere özel şeritler nedeniyle farklılık olabileceği açıkça belirtilir. Gerçek geometri veya yol rotası yoksa duraklar düz çizgiyle birleştirilmez.
- **Geliştirme durumu:** `Tamamlandı`

---

## 5. GPS ve Navigasyon

### 5.1. Kullanıcı GPS Konumu ve Konumuma Dön
- **Açıklama:** Tarayıcı Geolocation API üzerinden kullanıcı izniyle konumu izler, haritada mavi nokta + doğruluk çemberiyle gösterir ve "Konumuma dön" butonuyla odaklar.
- **Çalışma mantığı:** Uygulama genelinde tek `LocationProvider` kullanılır; izin daha önce verildiyse otomatik izlenir, aksi halde kullanıcı butona bastığında izin istenir.
- **Kullanılan API veya veri kaynağı:** Tarayıcı `navigator.geolocation`.
- **İlgili kod dosyaları:** `src/hooks/useLocation.tsx`, `src/components/map/MapCanvas.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Konum izni reddedilirse manuel durak seçimi ve harita kullanımı engellenmez. Sayfa ilk açıldığında harita otomatik olarak GPS konumuna kaydırılmaz; her zaman Kirazpınar merkezinden başlar, kullanıcı yalnızca "Konumuma dön" butonuna bastığında kendi konumuna odaklanır.
- **Geliştirme durumu:** `Tamamlandı`

### 5.2. Yaya Yol Tarifi (OpenRouteService HeiGIT + OSM Yedeği)
- **Açıklama:** Seçili durağa veya Marmaray istasyonuna yürüyüş süresi, mesafe ve harita üzerinde kesikli mavi yaya rotası çizer; harici OpenStreetMap yol tarifi bağlantısı da sunar.
- **Çalışma mantığı:** `useWalkRoute` sunucu tarafındaki `GET /api/walk` ucunu çağırır; sunucu `ORS_API_KEY` kullanarak güncel HeiGIT OpenRouteService uç noktasına (`https://api.heigit.org/openrouteservice/v2/directions/foot-walking/geojson`) bağlanır. 15 dk ortak bellek önbelleği, eş zamanlı istek birleştirme (`dedupe`) ve **dakikalık 40 / günlük 2000** istek kotası uygulanır. Anahtar tanımlı değilse `501` döner ve harici OSM yaya yol tarifi bağlantısı sunulur.
- **Kullanılan API veya veri kaynağı:** `GET /api/walk` → HeiGIT OpenRouteService API v2 (sunucu tarafı) ve harici `openstreetmap.org/directions`.
- **İlgili kod dosyaları:** `src/server/ors.ts`, `src/app/api/walk/route.ts`, `src/hooks/useWalkRoute.ts`, `src/lib/geo.ts`, `src/components/map/StopDrawer.tsx`, `src/components/views/MapView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** API anahtarı yalnızca sunucu ortam değişkeninde (`.env.local` → `ORS_API_KEY`) saklanır; `.env.local` `.gitignore` içerisindedir ve anahtar istemciye, loglara veya dokümanlara yazılmaz. Gerçek yürüyüş rotası alınamadığında kuş uçuşu mesafe yürüyüş rotası veya yürüyüş süresi gibi gösterilmez.
- **Geliştirme durumu:** `Tamamlandı` *(HeiGIT ORS uç noktası, 40/dk ve 2000/gün kota yönetimi, 15 dk önbellek, harita çizimi ve OSM bağlantısı gerçek API isteğiyle doğrulanarak devreye alındı.)*

### 5.3. Durağa Ulaşma Modu ("Durağa git") ve Otobüse Yetişme Tahmini
- **Açıklama:** Kullanıcının haritadan, aramadan veya favorilerden seçtiği otobüs durağına yaya rotası oluşturmasını, yaklaşan otobüsleri canlı izlemesini ve her otobüse yetişme olasılığını görmesini sağlar.
- **Çalışma mantığı:**
  - Hızlı erişim çubuğundaki **Durağa git** butonu veya durak panelindeki **Durağa git** aksiyonu modu etkinleştirir. Henüz durak seçilmediyse kullanıcıyı haritadan, aramadan veya favorilerden durak seçmeye yönlendirir.
  - Durak seçildiğinde izinli GPS konumu (`useLocation`) veya GPS izni yoksa kullanıcının haritaya dokunarak belirlediği manuel başlangıç noktası (`manualOrigin`) ile durak arasında mevcut OpenRouteService entegrasyonu (`/api/walk`) üzerinden gerçek yaya rotası hesaplanır ve mavi kesikli çizgiyle (`#2563EB`) çizilir.
  - **Bağımsız yürüyüş rotası yönetimi:** Yürüyüş rotası (`walkTarget`/`goToStopMode`), seçili durak (`selectedStop`) ve seçili otobüs hattı (`routeCode`) tamamen bağımsız yönetilir. Kullanıcı durağa yürüyüş rotası oluşturduktan sonra yaklaşan otobüslerden birine veya herhangi bir otobüs hattına tıkladığında mevcut yürüyüş rotası, mesafe/süre, otobüse yetişme tahmini ve durak bilgi paneli korunur; seçilen hattın güzergâhı ayrı katmanda çizilir. Hat seçimi `X` ile kaldırıldığında yalnızca hattın güzergâh katmanı temizlenir; yürüyüş rotası yalnızca kullanıcı yürüyüşü kapattığında, hedef durağı değiştirdiğinde veya açıkça temizlediğinde kaldırılır.
  - `evaluateCatchStatus` (`src/lib/catch-estimate.ts`) gerçek yürüyüş süresini her otobüsün tahmini varış süresiyle yapılandırılabilir güvenlik payları (`APP.catchBusMargins`: `comfortableBufferMin = 2 dk`, `tightBufferMin = -1 dk`) üzerinden karşılaştırır ve üç durumdan birini gösterir: **Muhtemelen yetişilebilir**, **Yetişmek zor olabilir**, **Muhtemelen kaçırılacak**.
- **Kullanılan API veya veri kaynağı:** `GET /api/walk` (OpenRouteService), `GET /api/stops/[stopId]/arrivals` (KentKart canlı API), tarayıcı Geolocation API veya harita tıklama koordinatı.
- **İlgili kod dosyaları:** `src/lib/catch-estimate.ts`, `src/config/app.ts`, `src/components/map/StopDrawer.tsx`, `src/components/map/MapCanvas.tsx`, `src/components/views/MapView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Gerçek yürüyüş rotası alınamadığında sahte güzergâh veya sahte yürüyüş süresi üretilmez (yalnızca hata bilgisi ve OSM bağlantısı gösterilir). Tahmini varış ve yürüyüş sürelerinin değişebileceği ve kesin yetişme garantisi verilmediği panelde açıkça belirtilir.
- **Geliştirme durumu:** `Tamamlandı` *(Durağa git akışı, bağımsız yürüyüş rotası korunumu, GPS / manuel başlangıç noktası seçimi, gerçek OpenRouteService yaya rotası, canlı durak araçları ve güvenlik paylı yetişme tahmini gerçek API verisiyle doğrulandı.)*

### 5.4. Uçtan Uca Toplu Taşıma Yolculuk Planlama ("Yol tarifi")
- **Açıklama:** Başlangıç ve hedef noktaları arasında belediye otobüsleri, kooperatif otobüsleri, Marmaray, Akçaray ve yürüyüş seçeneklerini birleştiren uçtan uca toplu taşıma yolculuk planlama sistemidir.
- **Çalışma mantığı:**
  - Hızlı erişim çubuğundaki **Yol tarifi** butonu veya herhangi bir otobüs durağı (`StopDrawer`), Marmaray (`StationInfoCard`) ya da Akçaray (`RailStationCard`) kartındaki **Yol tarifi** butonu harici OSM sekmesi açmak yerine doğrudan kendi haritamız üzerinde kompakt ve mobil uyumlu `TripPlannerPanel` penceresini açar (seçili durak/istasyon otomatik hedef olarak doldurulur). Başlangıç (GPS, haritadan seçim veya statik arama), hedef (haritadan seçim veya arama), başlangıç/hedef değiştirme, `Toplu taşıma` / `Yürüyüş` modu ve `Şimdi` / `Planlanan hareket saati` seçenekleri sunulur.
  - `POST /api/trip` (`src/server/trip-planner.ts`) Kocaeli GTFS’in 787 yönlü hat deseni (8.683 durak + Akçaray) ve 43 Marmaray istasyonu üzerinde **RAPTOR** (3 tura kadar: doğrudan, 1 aktarma, 2 aktarma) algoritmasını çalıştırır; gerçek gidiş/dönüş yönü ve biniş-iniş durak sırasını (`boardPos < alightPos`) doğrular.
  - En hızlı, en az aktarmalı ve en az yürüyüş gerektiren en fazla 3 alternatif seçilir; ilk biniş bacağı için KentKart canlı varış veya 1 saat önbellekli sefer saatleri entegre edilir.
  - OpenRouteService yalnızca final seçilen alternatiflerin yürüyüş bacakları için çağrılır (aday duraklar önce coğrafi mesafeyle azaltılarak 40/dk · 2000/gün ORS kotası korunur).
  - Haritada yalnızca seçilen yolculukta kullanılacak dilimlenmiş güzergâh bölümleri kendi renk standartlarıyla (`#1EA9BD` UlaşımPark, `#006633` Kooperatif, `#7C3AED` Marmaray, `#1E3A8A` Akçaray, `#2563EB` kesikli yürüyüş) çizilir; başlangıç (`A`), biniş (`↑`), aktarma (`⇄`), iniş (`↓`) ve hedef (`B`) noktaları vurgulanır.
  - **Ücret tarifesi (`Tam / Öğrenci / Öğretmen / 60+`) ve "Başla" modu:** KentKart API ücret alanı döndürmediği için Kocaeli Büyükşehir Belediyesi / UKOME 2026 referans ücretleri merkezi `src/config/fares.ts` dosyasında tutulur (şehir içi otobüs, Akçaray, 200 hattı istisnası; Marmaray kademeli tarife olduğundan ayrıca not düşülür). Seçilen yolculukta **`Başla`** butonuyla adım adım aktif yolculuk rehberi başlatılır; harita her adımda ilgili biniş/yürüyüş noktasına odaklanır.
- **Kullanılan API veya veri kaynağı:** `POST /api/trip`, GTFS (`patterns.json`, `shapes.json`, `stops-all.json`, `routes-all.json`), `marmaray.json`, `src/config/fares.ts` (UKOME referans tarifesi), KentKart canlı varış / sefer saatleri API, OpenRouteService yaya rotası API.
- **İlgili kod dosyaları:** `src/config/fares.ts`, `src/lib/trip.ts`, `src/server/trip-planner.ts`, `src/app/api/trip/route.ts`, `src/components/map/TripPlannerPanel.tsx`, `src/components/map/QuickAccessBar.tsx`, `src/components/map/MapCanvas.tsx`, `src/components/views/MapView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Yapım aşamasındaki Gebze–Darıca Metrosu, halka kapalı personel servis hatları (`PS-P1..P10`, `PS-G1..G4`, `PS-K1..K5`, `P2+` ve adında `PERSONEL` geçen hatlar; halka açık `P1` pazar hattı hariç) ve turistik `MEHTAP` turu aktif yolculuk seçeneklerine kesinlikle dahil edilmez. Marmaray içeren yolculuklarda tarife verisi doğrulanamadığı için kesin kalkış veya toplam süre uydurulmaz, veri eksikliği açıkça belirtilir. OpenRouteService rotası alınamadığında kuş uçuşu yürüyüş süresi üretilmez. Kullanıcı koordinatları URL’de veya kalıcı depolamada saklanmaz (`POST` gövdesiyle işlenir).
- **Geliştirme durumu:** `Tamamlandı`

---

## 6. Otobüs İşletme Sınıflandırması

### 6.1. GTFS Agency Tabanlı İşletme ve Renk Eşleştirmesi
- **Açıklama:** Her otobüs hattını ve canlı aracı gerçek işletmecisine göre sınıflandırır ve renk kodlar.
- **Çalışma mantığı:** KentKart `routeCode` alanı GTFS `routes.txt` içindeki `route_id` ile (`route-index.json` üzerinden tüm Kocaeli hatları dahil), ardından `agency_id` üzerinden `agency.txt` ile eşleştirilir: `agency_id = 78` → UlaşımPark (`#1EA9BD`), `Koop.` içeren işletmeler (ör. `33`, `11`) → Kooperatif (`#006633`), doğrulanamayanlar → gri (`#6B7280`).
- **Kullanılan API veya veri kaynağı:** GTFS `agency.txt`, `routes.txt` (`src/data/gtfs/agencies.json`, `route-index.json`).
- **İlgili kod dosyaları:** `src/server/operators.ts`, `src/server/gtfs.ts`, `src/components/transit/RouteBadge.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Yalnızca KentKart `routeColor` alanına göre sınıflandırma yapılmaz. Aynı renk sistemi hem kartlarda hem harita işaretçilerinde kullanılır.
- **Geliştirme durumu:** `Tamamlandı`

---

## 7. Favoriler

### 7.1. Birleşik Özel İsimli Favoriler (Durak, Hat, Raylı Sistem)
- **Açıklama:** Hesap zorunluluğu olmadan sık kullanılan otobüs duraklarını, otobüs hatlarını ve raylı sistem istasyonlarını kişiselleştirilebilir özel isimlerle (`Ev`, `Okul`, `İş`, `480`, `Marmaray` vb.) kaydetmeyi, düzenlemeyi, yeniden sıralamayı ve kaldırmayı sağlar.
- **Çalışma mantığı:** `useFavorites()` birleşik `FavoriteShortcut` (`kz:fav:shortcuts`) veri modelini `localStorage` üzerinde saklar ve sekmeler arası senkronize eder. Her kayıtta özel adın (`customName`) altında gerçek durak kodu, hat kodu veya istasyon kimliği (`targetId`, `targetName`, `lat`/`lng`, `railNetwork`) saklanır. Eski `kz:fav:stops` / `kz:fav:routes` kayıtları ilk yüklemede otomatik aktarılır. Hem Favoriler sayfası (`/favoriler`) hem haritadaki hızlı erişim çubuğu aynı veri modelini kullanır. Favoriler sayfasında ilk 5 favori durak için canlı varışlar gösterilir ve tek dokunuşla `Durağa git` (`/?durak=...&git=1`) başlatılabilir.
- **Kullanılan API veya veri kaynağı:** `localStorage` (`kz:fav:shortcuts`), `GET /api/search` (statik hedef seçimi), `GET /api/stops/[stopId]/arrivals`, `GET /api/routes`.
- **İlgili kod dosyaları:** `src/hooks/useFavorites.ts`, `src/hooks/useStoredState.ts`, `src/components/map/ShortcutModal.tsx`, `src/app/favoriler/page.tsx`, `src/components/views/FavoritesView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** İlk sürümde üyelik/oturum zorunlu değildir. Haritada aynı anda tüm favoriler için canlı API sorgusu yapılmaz; yalnızca aktif seçili durak veya hattın canlı verisi çekilir.
- **Geliştirme durumu:** `Tamamlandı`

### 7.2. Kişiselleştirilebilir Hızlı Erişim Çubuğu ve Varsayılan "Kirazpınar Otobüsleri" Sekmesi
- **Açıklama:** Haritanın üst bölümünde yatay kaydırılabilir hızlı erişim çubuğu sunar. İlk sırada kalıcı ve varsayılan **Kirazpınar Otobüsleri** sekmesi, yanında **Durağa git**, kullanıcının özel isimli favori kısayolları, **+ (Ekle)** ve yönetim butonları yer alır.
- **Çalışma mantığı:**
  - **Kirazpınar Otobüsleri (varsayılan & kalıcı):** Yapılandırılabilir `REGIONAL_BUS_GROUPS` (`src/config/regional-groups.ts`) modelinden gelir; gelecekte başka mahalle/ilçeler için benzer sekmeler eklenebilir. Uygulama ilk açıldığında seçilidir; Kirazpınar’a hizmet veren tüm aktif otobüslerin canlı konumlarını (Kirazpınar dışında olsalar bile) işletme renkleriyle gösterir, otobüs güzergâh çizgilerini göstermez ve otomatik durak seçimi yapmaz. Başka bir sekmeden geri dönüldüğünde seçili hat, durak, istasyon ve yürüyüş rotası temizlenir; Marmaray, Akçaray ve Metro katmanlarının görünürlük ayarlarına dokunulmaz.
  - **Favori durak kısayolu:** Önceki modu temizler, haritayı durağa odaklar, `StopDrawer` açar, yaklaşan otobüsleri ve canlı araç konumlarını gösterir, otobüs güzergâhı çizmez.
  - **Favori hat kısayolu:** Önceki modu temizler, hat odaklı takip modunu (güzergâh, duraklar, canlı araçlar) açar.
  - **Favori istasyon kısayolu:** Önceki modu temizler, haritayı istasyona odaklar ve ilgili raylı sistem bilgi kartını açar.
- **Kullanılan API veya veri kaynağı:** `src/config/regional-groups.ts`, `GET /api/routes/vehicles?scope=kirazpinar`, `localStorage` (`kz:fav:shortcuts`).
- **İlgili kod dosyaları:** `src/config/regional-groups.ts`, `src/components/map/QuickAccessBar.tsx`, `src/components/map/ShortcutModal.tsx`, `src/components/views/MapView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Mobil ekran genişliğini aşarsa yatay kaydırılır. `Kirazpınar Otobüsleri` sekmesi ilk sıradadır, kalıcıdır ve otobüs güzergâh çizgisi çizmez.
- **Geliştirme durumu:** `Tamamlandı`

---

## 8. Marmaray Entegrasyonu

### 8.1. Marmaray Hat Katmanı, İstasyonlar, Sefer Bilgisi, Gebze Hızlı Erişim Kısayolu ve Otobüs Aktarma
- **Açıklama:** Marmaray (Halkalı – Gebze) hattını ayrı bir ulaşım katmanı olarak haritada gösterir; Gebze başta olmak üzere tüm 43 istasyon için ortak sefer bilgisi paneli, resmî TCDD sorgulama bağlantıları, kaldırılabilir varsayılan `Gebze Marmaray` hızlı erişim kısayolu ve yakındaki otobüs duraklarına aktarma imkânı sunar.
- **Çalışma mantığı:**
  - OpenStreetMap (ODbL) Overpass API'den indirilen gerçek demiryolu geometrisi (1 kesintisiz ray segmenti, 315 nokta) `#7C3AED` ince kesintisiz çizgi olarak, 43 gerçek istasyon ise beyaz kenarlıklı küçük mor noktalar olarak çizilir.
  - Hızlı erişim çubuğunda ilk kurulumda kaldırılabilir varsayılan **`Gebze Marmaray`** kısayolu (`useFavorites` üzerinden `rail:marmaray:gebze`) yer alır; tıklandığında harita Gebze Marmaray istasyonuna odaklanır ve `StationInfoCard` açılır.
  - Gebze, Darıca, Osmangazi, GTÜ-Fatih, Çayırova ve diğer tüm 43 Marmaray istasyonuna tıklandığında `StationInfoCard` bileşeni tıpkı otobüs sefer saatleri penceresi (`SchedulePanel`) gibi sol taraftan dar ve dikey bir pencere (`w-[74vw] max-w-[320px] md:w-[320px]`) olarak açılır; başlık, yön değiştirme, gün filtreleri ve `Sefer saatleri / Otobüsler` sekmeleri sabit kalırken tüm planlanan kalkış saatleri tek sütunlu aşağı kaydırılabilir (`overflow-y-auto`) listede gösterilir, sıradaki sefer mor (`#7C3AED`) ile vurgulanır ve otomatik görünür alana kaydırılır. İBB Açık Veri Portalı (`public-transport-gtfs-data / stop_times.csv`) gerçek istasyonlar arası geçiş süreleri (`src/data/marmaray-offsets.json`) ve TCDD güncel ilk/son sefer tarifesi (Gebze → Halkalı `06:05`–`23:20`, Cuma–Cumartesi gece `01:20`; Halkalı → Gebze `05:58`–`22:58`, gece `01:28`) kullanılır ve altında resmî TCDD doğrulama bağlantısı yer alır.
  - İstasyona 600 m içindeki en yakın 5 gerçek Kocaeli GTFS otobüs durağı (ör. Gebze Marmaray için `MARMARAY TREN İSTASYONU 1`, `MARMARAY TREN İSTASYONU`, `İSTASYON KÖPRÜSÜ`) listelenir; `Otobüsler` butonuna tıklandığında `StopDrawer` açılır, yaklaşan otobüslerin canlı konumları haritada gösterilir ancak otobüs güzergâhları otomatik çizilmez.
- **Kullanılan API veya veri kaynağı:** OpenStreetMap (ODbL) Overpass API (`relation 9987139`) → statik `src/data/marmaray.json`; İBB Açık Veri GTFS `stop_times.csv` + TCDD referans tarifesi → statik `src/data/marmaray-offsets.json`; `GET /api/marmaray/schedule`; Kocaeli GTFS `stops-all.json`; resmî TCDD Taşımacılık bağlantıları (`tcddtasimacilik.gov.tr/marmaray/tr/neredennereye`, `gunluk_tren_saatleri`).
- **İlgili kod dosyaları:** `scripts/fetch-marmaray.mjs`, `src/data/marmaray.json`, `src/data/marmaray-offsets.json`, `src/lib/schedule.ts`, `src/server/schedules.ts`, `src/app/api/marmaray/schedule/route.ts`, `src/hooks/useFavorites.ts`, `src/components/map/MapCanvas.tsx`, `src/components/map/StationInfoCard.tsx`, `src/components/views/MapView.tsx`, `src/components/transit/RouteBadge.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** İstasyonlar düz çizgiyle birleştirilmez. Gerçek zamanlı tren verisi bulunmadığı için canlı tren konumu üretilmez; gösterilen saatlerin TCDD/İBB planlanan referans tarifesi olduğu (`±2–5 dk` sapma olabileceği) açıkça belirtilir ve resmî TCDD doğrulama bağlantısı sunulur. Raylı sistem çizgi kalınlığı zoom'a göre ölçeklenir (`1,5 / 2 / 2,5 / 3 px`, ince beyaz kenarlık); istasyon noktalarının görsel çapı `7 px` (seçili `9 px`), tıklanabilir alanı `24×24 px` olarak korunur. Veri hazırlama aşamasında (`scripts/align-rail-stations.mjs`) `displayCoordinates` projeksiyon hizalaması uygulanır; yol tarifinde gerçek `lat`/`lng` kullanılır.
- **Geliştirme durumu:** `Tamamlandı` *(Harita katmanı, Gebze Marmaray hızlı erişim kısayolu, 43 istasyon için İBB GTFS + TCDD planlanan referans sefer saatleri, resmî TCDD doğrulama bağlantısı ve yakın otobüs durağı aktarması aktif.)*

### 8.2. Gebze OSB – Darıca Sahil Metro Hattı Katmanı (Yapım Aşamasında)
- **Açıklama:** Yapım aşamasındaki 15,4 km uzunluğundaki 11 istasyonlu Gebze OSB – Darıca Sahil Metro Hattı'nı (M1) gelecekteki ulaşım olanaklarını tanıtmak amacıyla haritada gösterir.
- **Çalışma mantığı:** Kesikli `#BE185D` güzergâh çizgisi (beyaz ince dış kenarlıkla) ve beyaz dolgulu, pembe kenarlıklı 11 istasyon dairesi hem ana sayfa haritasında hem tam ekran haritada varsayılan olarak açık çizilir. Sürekli görünen isim etiketi yoktur: masaüstünde fareyle istasyon üzerine gelindiğinde istasyon adı tooltip olarak açılır ve ayrılınca kapanır; mobilde dokunulduğunda veya masaüstünde tıklandığında `MetroStationCard` açılır. **TCDD Gar** istasyonunda planlanan Marmaray entegrasyonu pembe-mor özel aktarma simgesiyle (`⇄`) belirtilir. Kart içinde istasyon adı, hat adı, *Yapım aşamasında* etiketi, planlanan aktarma bağlantıları (`TCDD Gar → Marmaray`, `Adliye → Sabiha Gökçen Hattı`) ve GTFS'ten hesaplanan mevcut yakın otobüs durakları (`Varışlar` geçişiyle) gösterilir. Katman menüsünden açılıp kapatılabilir; harita açıklamasında *Gebze–Darıca Metrosu — Yapım aşamasında* ifadesi yer alır.
- **Kullanılan API veya veri kaynağı:** Resmî AYGM proje belgesi (`aygm.uab.gov.tr/media/aygm/5aedsbvr/kocaeli-gebze-sahil-darica-osb-metrosu.pdf` — 15,4 km, 11 istasyon, 80 km/saat, 330.000 yolcu/gün), OpenStreetMap (ODbL) yapım aşamasındaki M1 metro tünel geometrisi (`relation 19675921` / `way 901614218`, 176 nokta) ve istasyon koordinatları, yerel GTFS (`stops-all.json`) yakın durak eşleşmesi → statik `src/data/metro.json`.
- **İstasyon listesi (kuzey → güney):** `OSB` *(Organize Sanayi Bölgesi)*, `Mutlukent` *(Yenikent)*, `Adliye` *(planlanan Sabiha Gökçen entegrasyonu)*, `Akse Sapağı`, `Gebze Stadyum` *(Stadyum)*, `Gebze Kent Meydanı`, `Fatih Devlet Hastanesi`, `TCDD Gar` *(Gebze Gar · planlanan Marmaray entegrasyonu)*, `Farabi Devlet Hastanesi Meydanı` *(Farabi Devlet Hastanesi)*, `Darıca Cumhuriyet Meydanı`, `Darıca Sahil`.
- **İlgili kod dosyaları:** `scripts/fetch-metro.mjs`, `src/data/metro.json`, `src/components/map/MapCanvas.tsx`, `src/components/map/MetroStationCard.tsx`, `src/components/views/MapView.tsx`, `src/components/views/HomeView.tsx`, `src/components/transit/RouteBadge.tsx`, `src/app/globals.css`, `src/config/app.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Henüz çalışmayan metro için canlı araç, varış süresi, bilet fiyatı veya kesin açılış tarihi üretilmez; aktif yolculuk planlamasında kullanılabilir seçenek olarak sunulmaz. Farklı tarihli belgelerdeki ad farkları (`Mutlukent / Yenikent`, `TCDD Gar / Gebze Gar` vb.) kartta `Diğer kaynaklarda` notuyla şeffaf gösterilir.
- **Geliştirme durumu:** `Tamamlandı`

### 8.3. İzmit Akçaray Tramvay Ağı (T1, T2, T3) ve Genel Raylı Sistem Modeli
- **Açıklama:** İzmit Akçaray tramvay ağının `T1` (Otogar – Kuruçeşme), `T2` (Şehir Hastanesi – Kuruçeşme) ve `T3` (Kartepe – Kocaeli Stadyumu – Otogar – Kuruçeşme) hatlarını, ileride başka şehirlerin metro/tramvay ağlarının da eklenebileceği genel `RailNetwork` veri modeli üzerinden haritada gösterir.
- **Çalışma mantığı:** `scripts/build-akcaray.mjs` Kocaeli GTFS verilerinden (`42001 T1`, `42003 T2`, `42004 T3`) ortak kullanılan karşılıklı peronları ve ortak istasyonları **29 tekilleştirilmiş istasyona**, ortak kullanılan rayları ise **2 tekilleştirilmiş kesintisiz segmente** (T3 ana omurgası + T2 Şehir Hastanesi ayrım kolu) indirgeyerek tekrarlı çizimi önler. Kesintisiz `#1E3A8A` ray çizgisi ve beyaz kenarlıklı küçük koyu lacivert istasyon noktaları hem ana sayfa haritasında hem tam ekran haritada varsayılan olarak açık gösterilir. İstasyon isimleri sürekli açık değildir: masaüstünde fareyle üzerine gelindiğinde tooltip açılır, mobilde dokunulduğunda (ve masaüstünde tıklandığında) genel `RailStationCard` bileşeni açılır. Kartta istasyondan geçen tramvay hatları (`T1/T2/T3` hat detay bağlantılarıyla), aktarma bağlantıları (`TCDD İzmit Tren Garı`, `İzmit Şehirlerarası Otobüs Terminali`, `T1/T2/T3` ayrım istasyonu), yakındaki otobüs durakları (`Varışlar` geçişiyle) ve yol tarifi yer alır. Katman menüsünden açılıp kapatılabilir.
- **Kullanılan API veya veri kaynağı:** Resmî Kocaeli Büyükşehir Belediyesi hat sayfaları (`kocaeli.bel.tr/hatlar/T1/`, `T2/`, `T3/`), Kocaeli GTFS (`42001`, `42003`, `42004` — `shapes.txt`, `stops.txt`, `patterns.json`) → statik `src/data/akcaray.json`. **Canlı veri testi sonucu:** KentKart `v2.0/route/info` (`T1`, `T2`, `T3`) ve tramvay istasyonlarında `bus/closest` gerçek HTTP testlerinde `result.code=0` ancak `busList` boş (`0`) döndüğünden canlı tramvay konumu/varış süresi desteklenmemektedir; yalnızca doğrulanmış statik güzergâh ve istasyon bilgileri sunulur.
- **İlgili kod dosyaları:** `src/lib/rail.ts`, `scripts/build-akcaray.mjs`, `src/data/akcaray.json`, `src/components/map/RailStationCard.tsx`, `src/components/map/MapCanvas.tsx`, `src/components/views/MapView.tsx`, `src/components/views/HomeView.tsx`, `src/components/transit/RouteBadge.tsx`, `src/app/globals.css`, `src/config/app.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Ortak raylar ve istasyonlar tekrarlı çizilmez. Canlı tramvay verisi doğrulanmadığı için sahte tramvay aracı veya varış süresi üretilmez. Genel `RailNetwork` + `RailStationCard` altyapısı diğer şehirlerin tramvay/metro sistemleri için yeniden kullanılabilir. Zoom bazlı çizgi kalınlıkları (`1,5 / 2 / 2,5 / 3 px`), `7 px` görsel çap / `24×24 px` tıklama alanı ve `displayCoordinates` projeksiyon hizalaması (`scripts/align-rail-stations.mjs`) Marmaray ve Gebze–Darıca Metrosu ile ortaktır.
- **Geliştirme durumu:** `Tamamlandı`

---

## 9. Haberler

### 9.1. Haberler Sayfası, Kategori Filtreleri ve Haber Detay Sayfası
- **Açıklama:** Mahalle ve ulaşım haberlerini kendi bağımsız sayfasında (`/haberler`) listeler, kategoriye göre filtreler (`Ulaşım`, `Mahalle`, `Duyurular`, `Kampanyalar`) ve her haber için ayrı URL (`/haberler/[slug]`) sunar. *(Ana sayfadaki haber ön izleme kartı harita merkezli yeniden tasarımda kaldırılmıştır.)*
- **Çalışma mantığı:** `NewsService` arayüzü ilk sürümde yerel `src/data/news.ts` verisini okur; sponsorlu içerikler için yayın başlangıç/bitiş tarihi filtresi hazırdır. İlk haber (`kirazpinara-iki-yeni-otobus-hatti-geliyor`) ilgili `41BÇ` ve `41BD` hat detay sayfalarına bağlanır; paylaşım butonu Web Share API / pano kopyalama kullanır.
- **Kullanılan API veya veri kaynağı:** Yerel `src/data/news.ts` (`NewsService` soyutlaması).
- **İlgili kod dosyaları:** `src/app/haberler/page.tsx`, `src/app/haberler/[slug]/page.tsx`, `src/services/news.ts`, `src/data/news.ts`, `src/components/news/NewsCards.tsx`, `src/components/news/NewsCover.tsx`, `src/components/news/ShareButton.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Alt navigasyonda ayrı bir "Mahalle" sekmesi yoktur; "Haberler" bağımsız 4. sekmedir. Doğrulanmamış sefer tarihi/saati uydurulmaz.
- **Geliştirme durumu:** `Tamamlandı`

### 9.2. Haber Kapak Fotoğrafı (Gerçek UlaşımPark Filo Fotoğrafı)
- **Açıklama:** İlk haberin ana sayfa ön izlemesinde ve Haberler sayfasında gerçek UlaşımPark şehir içi otobüs fotoğrafı gösterilmesi.
- **Çalışma mantığı:** `NewsCover` bileşeni `cover` nesnesi sağlandığında fotoğrafı kaynak/lisans ve `representative: true` ise "Temsili filo fotoğrafı" ibaresiyle gösterir; `cover: null` iken sade yer tutucu gösterir.
- **Kullanılan API veya veri kaynağı:** Yerel statik dosya (`public/news/...` — bekleniyor).
- **İlgili kod dosyaları:** `src/components/news/NewsCover.tsx`, `src/data/news.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** Yapay zekâ görseli kullanılmaz. `ulasimpark.com.tr` tüm hakları saklı ibaresi taşıdığı ve Wikimedia Commons'ta açık lisanslı UlaşımPark fotoğrafı bulunmadığı için izinsiz görsel yayımlanmamıştır.
- **Geliştirme durumu:** `Kısmen tamamlandı` *(Bileşen ve lisans/atıf modeli hazır; kullanım izni doğrulanmış veya proje sahibinin sağladığı gerçek filo fotoğrafı bekleniyor.)*

---

## 10. PWA

### 10.1. Web App Manifest, Service Worker, Çevrimdışı Arayüz ve Kurulum Yönlendirmesi
- **Açıklama:** Uygulamanın Android ve iOS cihazlara ana ekran uygulaması (`standalone`) olarak eklenmesini ve çevrimdışı açılabilmesini sağlar.
- **Çalışma mantığı:** `src/app/manifest.ts` manifest dosyasını üretir; `public/icons/` içinde PNG ikonlar bulunur. `public/sw.js` yalnızca production'da kaydolur, uygulama kabuğu ve `/offline` sayfasını önbelleğe alır. `ConnectionBanner` bağlantı koptuğunda uyarı gösterir; `InstallPrompt` uygulama zaten `standalone` açılmadıysa **sayfa her açıldığında** kompakt **"Ana ekrana kısayol ekle"** çubuğunu gösterir ve isteyen kullanıcı `X` ile kapatabilir (Android'de `beforeinstallprompt` ile doğrudan kurulum, iOS/diğer tarayıcılarda kısa ekleme yönergesi).
- **Kullanılan API veya veri kaynağı:** Tarayıcı Service Worker API, Cache Storage API, `beforeinstallprompt`.
- **İlgili kod dosyaları:** `src/app/manifest.ts`, `public/sw.js`, `src/app/offline/page.tsx`, `src/components/layout/AppShell.tsx`, `src/components/layout/ConnectionBanner.tsx`, `src/components/layout/InstallPrompt.tsx`, `scripts/make-icons.mjs`, `public/icons/`.
- **Özel kurallar ve kullanıcı tercihleri:** `/api/*` canlı otobüs yanıtları ve OpenStreetMap harita karoları önbelleğe alınmaz/toplu indirilmez. Geliştirme modunda eski Service Worker kayıtları otomatik temizlenir.
- **Geliştirme durumu:** `Tamamlandı`

---

## 11. API Entegrasyonları

### 11.1. Next.js Backend Proxy ve Dahili REST Uç Noktaları
- **Açıklama:** KentKart ve OpenRouteService dış servislerini istemciden gizleyip kontrollü dahili REST uç noktaları üzerinden sunar.
- **Çalışma mantığı:** Tüm harici çağrılar yalnızca `src/server/` (`server-only`) katmanında yapılır. HTTP durum kodlarına ek olarak KentKart `result.code` alanı doğrulanır; 429, 403, zaman aşımı, ağ hatası, bozuk yanıt ve boş sonuç ayrı ayrı sınıflandırılır. Geçici ağ/zaman aşımı hatalarında en fazla 1 kısa yeniden deneme yapılır; 429/403'te yeniden deneme yapılmaz, cooldown devreye girer.
- **Kullanılan API veya veri kaynağı:** KentKart API (`region=004`), Kocaeli GTFS (`Egezenn/kk-gtfs`), OpenRouteService API v2.
- **İlgili kod dosyaları:** `src/server/kentkart.ts`, `src/server/transit.ts`, `src/server/ors.ts`, `src/app/api/stops/route.ts`, `src/app/api/stops/[stopId]/arrivals/route.ts`, `src/app/api/routes/route.ts`, `src/app/api/routes/[routeCode]/route.ts`, `src/app/api/routes/[routeCode]/vehicles/route.ts`, `src/app/api/routes/vehicles/route.ts`, `src/app/api/routes/shapes/route.ts`, `src/app/api/walk/route.ts`, `scripts/test-api.mjs`.
- **Özel kurallar ve kullanıcı tercihleri:** KentKart servisleri frontend'den doğrudan çağrılmaz. Erişim kısıtlamaları aşılmaya çalışılmaz.
- **Geliştirme durumu:** `Tamamlandı`

### 11.2. GTFS Veri İşleme Hattı
- **Açıklama:** Kocaeli GTFS arşivinden uygulama için optimize edilmiş durak, hat, işletme, desen ve geometri JSON dosyalarını üretir.
- **Çalışma mantığı:** `scripts/build-gtfs.mjs` büyük dosyaları (`stop_times.txt`, `shapes.txt`) akış (stream) ile işler; 8.683 Kocaeli durağını kompakt `stops-all.json`, Kirazpınar bölge durak/hatlarını, 59 Douglas-Peucker sadeleştirilmiş gerçek güzergâh geometrisini (`shapes.json`) ve tüm Kocaeli `route_id → agency_id` indeksini üretir.
- **Kullanılan API veya veri kaynağı:** `https://github.com/Egezenn/kk-gtfs/raw/main/data/kocaeli.zip` (üçüncü taraf GitHub deposu).
- **İlgili kod dosyaları:** `scripts/build-gtfs.mjs`, `src/server/gtfs.ts`, `src/data/gtfs/*.json`, `src/config/region.json`.
- **Özel kurallar ve kullanıcı tercihleri:** Canlı varış süreleri için GTFS tarifeleri değil KentKart canlı API kullanılır. Üçüncü taraf GTFS kaynağının güncelliği ve yeniden kullanım koşulları üretim öncesi doğrulanmalıdır.
- **Geliştirme durumu:** `Tamamlandı`

---

## 12. Önbellek ve Performans

### 12.1. Ortak Sunucu Önbelleği, Eş Zamanlı İstek Birleştirme ve Arka Plan Durdurma
- **Açıklama:** KentKart üzerindeki istek yükünü azaltır ve aynı durak/hat için tekrarlı upstream sorgularını önler.
- **Çalışma mantığı:** `src/server/cache.ts` süreç içi ortak önbellek (`KENTKART_CACHE_TTL_MS`, varsayılan 15 sn), eş zamanlı istek birleştirme (`dedupe`), son başarılı veri deposu (`lastGood`) ve 429/403 sonrası bekleme süresi (`KENTKART_COOLDOWN_MS`, varsayılan 60 sn) yönetir. İstemcide `useLivePoll` `document.hidden` iken yoklamayı durdurur; harita hareketleri yalnızca statik GTFS viewport uç noktasını debounced çağırır.
- **Kullanılan API veya veri kaynağı:** Süreç içi bellek (`globalThis` Map), tarayıcı Page Visibility API.
- **İlgili kod dosyaları:** `src/server/cache.ts`, `src/server/kentkart.ts`, `src/hooks/useLivePoll.ts`, `src/hooks/useViewportStops.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** 20 sn istemci yenileme aralığı yapılandırılabilir başlangıç değeridir, doğrulanmış KentKart limiti değildir. Çoklu sunucu ölçeğinde Redis gibi paylaşımlı önbellekle değiştirilebilecek arayüz korunmuştur.
- **Geliştirme durumu:** `Tamamlandı`

---

## 13. Tasarım ve Renk Standartları

### 13.1. Kurumsal Renk Paleti, Mobil Öncelikli Yerleşim ve Sabit Alt Navigasyon
- **Açıklama:** Sade, kurumsal, yeşil-beyaz ağırlıklı Türkçe mobil öncelikli arayüz ve responsive masaüstü/tablet düzeni sağlar.
- **Çalışma mantığı:** Tailwind CSS v4 `@theme` değişkenleriyle sabit renk sistemi uygulanır. Üst başlıkta logo, bölge seçici ve bildirim alanı; alt navigasyonda sabit sırayla **1. Ulaşım · 2. Harita · 3. Favoriler · 4. Haberler** bulunur.
- **Kullanılan API veya veri kaynağı:** Statik tasarım token'ları (`src/app/globals.css`, `src/config/app.ts`).
- **İlgili kod dosyaları:** `src/app/globals.css`, `src/app/layout.tsx`, `src/components/layout/Header.tsx`, `src/components/layout/BottomNav.tsx`, `src/components/layout/AppShell.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:**
  - Ana marka: `#064E3B` · Kooperatif: `#006633` · UlaşımPark: `#1EA9BD` · Akçaray: `#1E3A8A` · Marmaray: `#7C3AED` · Gebze–Darıca Metrosu (Yapım aşamasında): `#BE185D` (kesikli)
  - Açık yeşil: `#E8F5EC` · Sayfa arka planı: `#F8FAF9` · Kart: `#FFFFFF` · Ana metin: `#17211C`
  - Sponsorlu: `#D97706` · Hata/uyarı: `#DC2626` · Doğrulanamayan işletme: `#6B7280`
  - Gereksiz animasyon, yoğun gölge, gradyan ve dekoratif metin kullanılmaz. Arayüz dili Türkçe'dir.
- **Geliştirme durumu:** `Tamamlandı`

---

## 14. Gelecekte Geliştirilecek Özellikler

### 14.1. PostgreSQL Dinamik İçerik ve Haber Yönetim Paneli
- **Açıklama:** Yerel JSON/TS haber verisinin PostgreSQL veritabanına taşınması ve haber/duyuru yönetim panelinin geliştirilmesi.
- **Çalışma mantığı:** Mevcut `NewsService` arayüzünü uygulayan veritabanı katmanı ve yetkilendirilmiş yönetim arayüzü eklenecektir.
- **Kullanılan API veya veri kaynağı:** PostgreSQL (`DATABASE_URL`).
- **İlgili kod dosyaları:** `src/services/news.ts` (arayüz hazır), `src/lib/types.ts`.
- **Özel kurallar ve kullanıcı tercihleri:** İlk sürümde kapsam dışıdır.
- **Geliştirme durumu:** `Planlandı`

### 14.2. Yerel İşletmeler, Sponsorlu Harita Konumları ve Kampanya Yönetimi
- **Açıklama:** Haritada sponsorlu işletme işaretçileri, işletme detay kartları, işletmelere yol tarifi, kampanyalar, sponsorlu haberler ve yayın başlangıç/bitiş tarihli reklam yönetimi.
- **Çalışma mantığı:** `Business` / `Sponsorship` veri modelleri, `BusinessService` tarih aralığı filtresi, harita `İşletmeler` katmanı ve `#D97706` `Sponsorlu` rozeti mimari olarak hazırdır; ilk sürümde gerçek işletme/reklam verisi ve yönetim paneli bulunmaz.
- **Kullanılan API veya veri kaynağı:** PostgreSQL + dahili `/api/businesses` (planlanan).
- **İlgili kod dosyaları:** `src/services/business.ts`, `src/lib/types.ts`, `src/components/news/NewsCards.tsx`, `src/components/map/MapCanvas.tsx`, `src/components/views/MapView.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Sponsorlu içerikler açıkça `#D97706` rengiyle etiketlenmeli ve toplu ulaşım deneyimini engellememelidir.
- **Geliştirme durumu:** `Planlandı`

### 14.3. Gerçek Zamanlı Marmaray Tren Takibi
- **Açıklama:** Resmi ve izinli bir canlı veri kaynağı sağlandığında Marmaray istasyonları için anlık tren konumu ve tahmini varış sürelerinin gösterilmesi.
- **Çalışma mantığı:** Mevcut Marmaray statik katmanına ve `StationInfoCard` bileşenine canlı varış akışı eklenecektir.
- **Kullanılan API veya veri kaynağı:** Resmi canlı tren API'si (henüz doğrulanmış kaynak yok).
- **İlgili kod dosyaları:** `src/components/map/StationInfoCard.tsx`, `src/components/map/MapCanvas.tsx`.
- **Özel kurallar ve kullanıcı tercihleri:** Gerçek zamanlı veri kaynağı doğrulanmadıkça sahte tren konumu veya varış süresi üretilmez.
- **Geliştirme durumu:** `Planlandı`

### 14.4. Çoklu Sunucu Paylaşımlı Önbellek (Redis) ve Mobil Uygulamalar (Android / iOS)
- **Açıklama:** Yüksek trafikte çoklu backend örneği için Redis önbelleği ve bu belgedeki fonksiyonel gereksinimleri temel alan yerel Android / iOS uygulamaları.
- **Çalışma mantığı:** `src/server/cache.ts` arayüzü Redis ile değiştirilecek; mobil uygulamalar aynı dahili backend API sözleşmesini (`/api/*`) tüketecektir.
- **Kullanılan API veya veri kaynağı:** Redis, mevcut dahili `/api/*` uç noktaları.
- **İlgili kod dosyaları:** `src/server/cache.ts`, `FEATURES.md`.
- **Özel kurallar ve kullanıcı tercihleri:** Bakiye sorgulama, ödeme ve zorunlu üyelik ilk sürümde kapsam dışıdır.
- **Geliştirme durumu:** `Planlandı`
