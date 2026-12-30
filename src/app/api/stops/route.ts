import { NextResponse } from 'next/server';
import { listStops, listStopsInBbox } from '@/server/transit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/stops?lat=..&lng=..             → Kirazpınar bölge durakları
 * GET /api/stops?bbox=s,w,n,e&limit=10000  → Kocaeli genelindeki tüm GTFS durakları (dinamik viewport, kesilmeden)
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const bbox = u.searchParams.get('bbox');
  if (bbox) {
    const parts = bbox.split(',').map(Number);
    if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) {
      return NextResponse.json({ error: 'Geçersiz bbox parametresi' }, { status: 400 });
    }
    const [south, west, north, east] = parts;
    const limit = Math.min(12000, Math.max(50, Number(u.searchParams.get('limit')) || 10000));
    const res = listStopsInBbox(south, west, north, east, limit);
    return NextResponse.json(res, { headers: { 'Cache-Control': 'public, max-age=3600' } });
  }

  const lat = Number(u.searchParams.get('lat'));
  const lng = Number(u.searchParams.get('lng'));
  const near = u.searchParams.has('lat') && Number.isFinite(lat) && Number.isFinite(lng) ? { lat, lng } : undefined;
  return NextResponse.json({ stops: listStops(near) }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
