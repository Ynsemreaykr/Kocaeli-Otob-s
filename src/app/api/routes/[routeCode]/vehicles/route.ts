import { NextResponse } from 'next/server';
import { getRouteVehicles } from '@/server/transit';

export const dynamic = 'force-dynamic';

/** GET /api/routes/:routeCode/vehicles?direction=0|1 → canlı araç konumları */
export async function GET(req: Request, { params }: { params: Promise<{ routeCode: string }> }) {
  const code = decodeURIComponent((await params).routeCode);
  const d = new URL(req.url).searchParams.get('direction');
  const dirs = d === '0' || d === '1' ? [d] : ['0', '1'];
  const env = await getRouteVehicles(code, dirs);
  return NextResponse.json(env, { status: env.status === 'error' ? 502 : 200, headers: { 'Cache-Control': 'no-store' } });
}
