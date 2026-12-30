// Kirazpınar Ulaşım Service Worker
// Kurallar:
// 1. /api/ istekleri (canlı otobüs verileri) ASLA önbellekten canlı veri gibi dönülmez.
// 2. OpenStreetMap harita karoları (tile.openstreetmap.org) toplu indirilmez ve önbelleğe alınmaz.
// 3. Yalnızca uygulama kabuğu ve çevrimdışı sayfası önbelleğe alınır.

const CACHE = 'kirazpinar-shell-v1';
const SHELL = ['/', '/offline', '/favoriler', '/haberler', '/manifest.webmanifest'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL).catch(() => {})).then(() => self.skipWaiting()),
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Harici kaynakları (OSM karoları dahil) ve canlı API isteklerini doğrudan ağdan geçir
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;

  // Sayfa gezintisi: önce ağ, çevrimdışıysa önbellek veya /offline
  if (req.mode === 'navigate') {
    event.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => caches.match(req).then((r) => r || caches.match('/offline'))),
    );
    return;
  }

  // Statik varlıklar (_next/static, icons): önce önbellek, yoksa ağ
  if (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/')) {
    event.respondWith(
      caches.match(req).then((hit) =>
        hit ||
        fetch(req).then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        }),
      ),
    );
  }
});
