/**
 * Gerçek API uç noktaları doğrulama scripti.
 * Kullanım: Sunucu çalışırken `npm run test:api` (varsayılan http://127.0.0.1:3000)
 */
const BASE = process.env.TEST_BASE_URL || 'http://127.0.0.1:3000';

async function check(name, path, validate) {
  const t0 = Date.now();
  const res = await fetch(`${BASE}${path}`);
  const ms = Date.now() - t0;
  const ct = res.headers.get('content-type') || '';
  const body = ct.includes('json') ? await res.json() : await res.text();
  const detail = validate(res.status, body);
  console.log(`[OK] ${name} (${res.status}, ${ms}ms) -> ${detail}`);
}

try {
  await check('Bölge durakları', '/api/stops', (s, b) => {
    if (s !== 200 || !Array.isArray(b.stops) || b.stops.length === 0) throw new Error('Durak listesi boş');
    return `${b.stops.length} durak`;
  });

  await check('Kocaeli viewport durakları (Gebze+Kirazpınar bbox)', '/api/stops?bbox=40.79,29.40,40.84,29.50&limit=900', (s, b) => {
    if (s !== 200 || !Array.isArray(b.stops) || b.stops.length < 100) throw new Error('Viewport durakları yetersiz');
    return `${b.stops.length} / toplam ${b.totalInView} durak`;
  });

  await check('Hatlar', '/api/routes', (s, b) => {
    if (s !== 200 || !Array.isArray(b.routes) || b.routes.length === 0) throw new Error('Hat listesi boş');
    const kp = b.routes.filter((r) => r.servesKirazpinar).length;
    return `${b.routes.length} hat (${kp} Kirazpınar hattı)`;
  });

  await check('Kirazpınar hatları GTFS güzergâhları', '/api/routes/shapes?scope=kirazpinar', (s, b) => {
    if (s !== 200 || !Array.isArray(b.shapes) || b.shapes.length === 0) throw new Error('GTFS güzergâhları boş');
    return `${b.shapes.length} yön geometrisi`;
  });

  await check('Kirazpınar hatları tüm canlı araçlar (bölge dışı dahil)', '/api/routes/vehicles?scope=kirazpinar', (s, b) => {
    if (s !== 200 || !Array.isArray(b.data)) throw new Error(`Beklenmeyen yanıt: ${s}`);
    const routes = [...new Set(b.data.map((v) => v.displayRouteCode))].join(', ');
    return `status=${b.status}, ${b.data.length} araç [${routes}]`;
  });

  for (const stopId of ['60512', '60863', '60803']) {
    await check(`Durak ${stopId} canlı varışlar`, `/api/stops/${stopId}/arrivals`, (s, b) => {
      if (s !== 200 || !b.data) throw new Error(`Beklenmeyen yanıt: ${s} ${JSON.stringify(b.error)}`);
      const sample = b.data.arrivals.slice(0, 3).map((a) => `${a.displayRouteCode}(${a.etaMinutes}dk,${a.operator.kind})`).join(', ');
      return `status=${b.status}, stop=${b.data.stop.name}, ${b.data.arrivals.length} araç${sample ? ` [${sample}]` : ''}`;
    });
  }

  await check('Hat 480 her iki yön güzergâh doğrulaması', '/api/routes/480', (s, b) => {
    if (s !== 200 || b.directions?.length < 2) throw new Error('480 iki yön alınamadı');
    const summary = b.directions.map((d) => `yön ${d.direction}:${d.stops.length} durak/${d.geometry?.length ?? 0} nokta`).join(' | ');
    if (b.directions.some((d) => !d.geometry || d.geometry.length < 10)) throw new Error('480 yön geometrisi eksik');
    return `${b.operator.name}(${b.operator.color}) · ${summary}`;
  });

  await check('Hat 480 canlı araçlar', '/api/routes/480/vehicles', (s, b) => {
    if (s !== 200 || !Array.isArray(b.data)) throw new Error('480 araçları alınamadı');
    return `status=${b.status}, ${b.data.length} araç`;
  });

  await check('Yeni hat 41BÇ detayı', '/api/routes/' + encodeURIComponent('41BÇ'), (s, b) => {
    if (s !== 200) throw new Error(`41BÇ alınamadı: ${s}`);
    return `liveStatus=${b.liveStatus}, ${b.directions.length} yön, durak=${b.directions[0]?.stops?.length ?? 0}`;
  });

  await check('Yürüyüş rotası (ORS yapılandırma kontrolü)', '/api/walk?from=40.825,29.476&to=40.8261,29.4773', (s, b) => {
    if (s === 501 && b.error?.kind === 'not_configured') return 'ORS_API_KEY tanımlı değil (beklenen 501)';
    if (s === 200 && b.route?.durationSeconds) return `${Math.round(b.route.durationSeconds / 60)} dk, ${Math.round(b.route.distanceMeters)} m`;
    throw new Error(`Beklenmeyen walk yanıtı: ${s} ${JSON.stringify(b)}`);
  });

  for (const page of ['/', '/harita', '/favoriler', '/haberler', '/haberler/kirazpinara-iki-yeni-otobus-hatti-geliyor', '/hatlar/480', '/offline', '/manifest.webmanifest']) {
    await check(`Sayfa ${page}`, page, (s) => {
      if (s !== 200) throw new Error(`HTTP ${s}`);
      return 'HTTP 200';
    });
  }

  console.log('\nTüm API ve sayfa testleri geçti.');
} catch (e) {
  console.error('\n[HATA]', e.message);
  process.exit(1);
}
