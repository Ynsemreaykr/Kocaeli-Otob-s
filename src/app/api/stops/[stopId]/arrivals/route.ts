import { NextResponse } from 'next/server';
import { getStopArrivals } from '@/server/transit';

export const dynamic = 'force-dynamic';

/** GET /api/stops/:stopId/arrivals → KentKart canlı yaklaşan otobüsler (önbellekli) */
export async function GET(_req: Request, { params }: { params: Promise<{ stopId: string }> }) {
  const { stopId } = await params;
  if (!/^\d{1,8}$/.test(stopId)) return NextResponse.json({ error: 'Geçersiz durak kodu' }, { status: 400 });
  const env = await getStopArrivals(stopId);
  const status = env.status === 'error' ? (env.error?.kind === 'rate_limited' || env.error?.kind === 'cooldown' ? 503 : 502) : 200;
  return NextResponse.json(env, { status, headers: { 'Cache-Control': 'no-store' } });
}
