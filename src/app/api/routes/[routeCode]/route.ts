import { NextResponse } from 'next/server';
import { getRouteDetail } from '@/server/transit';

export const dynamic = 'force-dynamic';

/** GET /api/routes/:routeCode → hat detayı (duraklar, GTFS geometri, durum) */
export async function GET(_req: Request, { params }: { params: Promise<{ routeCode: string }> }) {
  const code = decodeURIComponent((await params).routeCode);
  const detail = await getRouteDetail(code);
  if (!detail) return NextResponse.json({ error: 'Hat bulunamadı' }, { status: 404 });
  return NextResponse.json(detail, { headers: { 'Cache-Control': 'no-store' } });
}
