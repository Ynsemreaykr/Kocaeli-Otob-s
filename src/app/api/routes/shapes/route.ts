import { NextResponse } from 'next/server';
import { getRoutesShapes, KIRAZPINAR_PRIMARY_ROUTES } from '@/server/transit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/routes/shapes?scope=kirazpinar
 * GET /api/routes/shapes?codes=480,410,431
 * Doğrulanmış GTFS güzergâh geometrileri (statik, KentKart sorgusu yapmaz).
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const codesParam = u.searchParams.get('codes');
  const codes = codesParam
    ? codesParam.split(',').map((s) => s.trim()).filter(Boolean)
    : KIRAZPINAR_PRIMARY_ROUTES;
  return NextResponse.json({ shapes: getRoutesShapes(codes) }, { headers: { 'Cache-Control': 'public, max-age=3600' } });
}
