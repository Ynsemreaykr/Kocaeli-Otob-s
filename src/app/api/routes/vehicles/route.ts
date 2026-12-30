import { NextResponse } from 'next/server';
import { getMultiRouteVehicles, KIRAZPINAR_PRIMARY_ROUTES } from '@/server/transit';

export const dynamic = 'force-dynamic';

/**
 * GET /api/routes/vehicles?scope=kirazpinar
 * GET /api/routes/vehicles?codes=480,410,431
 * Takip edilen hatların tüm güzergâh boyunca (bölge dışı dahil) canlı araçlarını döndürür.
 */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const codesParam = u.searchParams.get('codes');
  const codes = codesParam
    ? codesParam.split(',').map((s) => s.trim()).filter(Boolean)
    : KIRAZPINAR_PRIMARY_ROUTES;
  const env = await getMultiRouteVehicles(codes);
  return NextResponse.json(env, { status: env.status === 'error' ? 502 : 200, headers: { 'Cache-Control': 'no-store' } });
}
