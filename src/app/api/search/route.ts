import { NextResponse } from 'next/server';
import routesAll from '@/data/gtfs/routes-all.json';
import stopsAll from '@/data/gtfs/stops-all.json';
import marmarayRaw from '@/data/marmaray.json';
import metroRaw from '@/data/metro.json';
import akcarayRaw from '@/data/akcaray.json';
import { APP, COLORS } from '@/config/app';
import { operatorFromAgency } from '@/server/operators';

export const dynamic = 'force-dynamic';

type Category = 'all' | 'bus' | 'stop' | 'rail';

export interface SearchResultItem {
  id: string;
  category: 'bus' | 'stop' | 'rail';
  kind: 'bus_route' | 'bus_stop' | 'marmaray_station' | 'metro_station' | 'akcaray_station' | 'akcaray_line';
  title: string;
  subtitle: string;
  code?: string;
  color: string;
  badge?: string;
  lat?: number;
  lng?: number;
  stopId?: string;
  stationId?: string;
  routeCode?: string;
  routeCodes?: string[];
}

interface IndexedItem extends SearchResultItem {
  normCode: string;
  normTitle: string;
  normSub: string;
  asciiCode: string;
  asciiTitle: string;
  asciiSub: string;
}

const trLower = (s: string) => s.toLocaleLowerCase('tr-TR').trim();
const toAscii = (s: string) =>
  trLower(s)
    .replace(/ç/g, 'c')
    .replace(/ğ/g, 'g')
    .replace(/ı/g, 'i')
    .replace(/İ/g, 'i')
    .replace(/ö/g, 'o')
    .replace(/ş/g, 's')
    .replace(/ü/g, 'u')
    .replace(/â|î|û/g, (c) => ({ â: 'a', î: 'i', û: 'u' })[c] ?? c);

// Sunucu belleğinde tek seferlik oluşturulan statik indeks (KentKart'a sıfır istek!)
let INDEX: IndexedItem[] | null = null;

function buildIndex(): IndexedItem[] {
  if (INDEX) return INDEX;
  const items: IndexedItem[] = [];
  const push = (it: SearchResultItem) => {
    const code = it.code ?? '';
    items.push({
      ...it,
      normCode: trLower(code),
      normTitle: trLower(it.title),
      normSub: trLower(it.subtitle),
      asciiCode: toAscii(code),
      asciiTitle: toAscii(it.title),
      asciiSub: toAscii(it.subtitle),
    });
  };

  // 1) Tüm Kocaeli GTFS otobüs hatları (T1/T2/T3 hariç — onlar Akçaray altında) + duyurulan hatlar
  const seenCodes = new Set<string>();
  for (const r of routesAll as { id: string; agencyId: string; shortName: string; longName: string }[]) {
    if (/^T[123]$/.test(r.shortName)) continue;
    if (seenCodes.has(r.shortName)) continue;
    seenCodes.add(r.shortName);
    const op = operatorFromAgency(r.agencyId);
    push({
      id: `route:${r.shortName}`,
      category: 'bus',
      kind: 'bus_route',
      code: r.shortName,
      routeCode: r.shortName,
      title: `${r.shortName} — ${r.longName}`,
      subtitle: op.name,
      color: op.color,
    });
  }
  for (const a of APP.announcedRoutes) {
    if (seenCodes.has(a.code)) continue;
    seenCodes.add(a.code);
    push({
      id: `route:${a.code}`,
      category: 'bus',
      kind: 'bus_route',
      code: a.code,
      routeCode: a.code,
      title: `${a.code} Hattı`,
      subtitle: 'Kirazpınar yeni hat',
      badge: 'Duyuruldu',
      color: COLORS.unknown,
    });
  }

  // 2) Tüm Kocaeli GTFS otobüs durakları (8.683 durak)
  for (const s of stopsAll as unknown as [string, string, number, number, number, string[]][]) {
    const [id, name, lat, lng, , routeCodes] = s;
    push({
      id: `stop:${id}`,
      category: 'stop',
      kind: 'bus_stop',
      code: id,
      stopId: id,
      title: name,
      subtitle: `Durak ${id}${routeCodes.length ? ` · ${routeCodes.slice(0, 5).join(', ')}` : ''}`,
      color: COLORS.brand,
      lat,
      lng,
      routeCodes,
    });
  }

  // 3) Marmaray istasyonları
  for (const st of marmarayRaw.stations) {
    push({
      id: `marmaray:${st.id}`,
      category: 'rail',
      kind: 'marmaray_station',
      stationId: st.id,
      title: st.name,
      subtitle: 'Marmaray · Banliyö Treni',
      color: COLORS.marmaray,
      lat: st.lat,
      lng: st.lng,
    });
  }

  // 4) Akçaray hatları (T1, T2, T3) ve istasyonları
  for (const l of akcarayRaw.linesMeta) {
    push({
      id: `akcaray-line:${l.code}`,
      category: 'rail',
      kind: 'akcaray_line',
      code: l.code,
      routeCode: l.code,
      title: `${l.code} — ${l.name}`,
      subtitle: 'İzmit Akçaray Tramvay Hattı',
      color: COLORS.akcaray,
    });
  }
  for (const st of akcarayRaw.stations) {
    push({
      id: `akcaray:${st.id}`,
      category: 'rail',
      kind: 'akcaray_station',
      stationId: st.id,
      title: st.name,
      subtitle: `Akçaray · ${st.lines.join(', ')}`,
      color: COLORS.akcaray,
      lat: st.lat,
      lng: st.lng,
    });
  }

  // 5) Gebze–Darıca Metrosu istasyonları (Yapım aşamasında etiketli)
  for (const st of metroRaw.stations) {
    push({
      id: `metro:${st.id}`,
      category: 'rail',
      kind: 'metro_station',
      stationId: st.id,
      title: st.name,
      subtitle: `Gebze–Darıca Metrosu${st.altName ? ` (${st.altName})` : ''}`,
      badge: 'Yapım aşamasında',
      color: COLORS.metro,
      lat: st.lat,
      lng: st.lng,
    });
  }

  INDEX = items;
  return INDEX;
}

function scoreItem(it: IndexedItem, qTr: string, qAsc: string): number {
  if (it.normCode === qTr || it.asciiCode === qAsc) return 1000;
  if (it.normCode && (it.normCode.startsWith(qTr) || it.asciiCode.startsWith(qAsc))) return 800;
  if (it.normTitle === qTr || it.asciiTitle === qAsc) return 750;
  if (it.normTitle.startsWith(qTr) || it.asciiTitle.startsWith(qAsc)) return 600;
  if (it.normTitle.includes(qTr) || it.asciiTitle.includes(qAsc)) return 400;
  if (it.normSub.includes(qTr) || it.asciiSub.includes(qAsc)) return 250;
  return 0;
}

/** GET /api/search?q=...&category=all|bus|stop|rail&limit=25 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const q = (u.searchParams.get('q') ?? '').trim();
  const cat = (u.searchParams.get('category') ?? 'all') as Category;
  const limit = Math.min(40, Math.max(5, Number(u.searchParams.get('limit')) || 24));

  if (!q) return NextResponse.json({ results: [] });

  const qTr = trLower(q);
  const qAsc = toAscii(q);
  const index = buildIndex();

  const matched: { score: number; item: SearchResultItem }[] = [];
  for (let i = 0; i < index.length; i++) {
    const it = index[i];
    if (cat !== 'all' && it.category !== cat) continue;
    const sc = scoreItem(it, qTr, qAsc);
    if (sc > 0) {
      // Kategori önceliği: aynı skorda hatlar ve raylı sistemler duraklardan hafifçe önce gelsin
      const bonus = it.category === 'bus' ? 20 : it.category === 'rail' ? 15 : 0;
      matched.push({
        score: sc + bonus,
        item: {
          id: it.id,
          category: it.category,
          kind: it.kind,
          title: it.title,
          subtitle: it.subtitle,
          code: it.code,
          color: it.color,
          badge: it.badge,
          lat: it.lat,
          lng: it.lng,
          stopId: it.stopId,
          stationId: it.stationId,
          routeCode: it.routeCode,
          routeCodes: it.routeCodes,
        },
      });
    }
  }

  matched.sort((a, b) => b.score - a.score || a.item.title.localeCompare(b.item.title, 'tr', { numeric: true }));
  return NextResponse.json(
    { results: matched.slice(0, limit).map((m) => m.item) },
    { headers: { 'Cache-Control': 'public, max-age=300' } },
  );
}
