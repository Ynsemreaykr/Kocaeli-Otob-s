import { NextResponse } from 'next/server';
import { getWalkRoute, WalkRouteError } from '@/server/ors';

export const dynamic = 'force-dynamic';

const parse = (s: string | null) => {
  const [lat, lng] = (s ?? '').split(',').map(Number);
  return Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 ? { lat, lng } : null;
};

/** GET /api/walk?from=lat,lng&to=lat,lng → OpenRouteService yaya rotası */
export async function GET(req: Request) {
  const u = new URL(req.url);
  const from = parse(u.searchParams.get('from'));
  const to = parse(u.searchParams.get('to'));
  if (!from || !to) return NextResponse.json({ error: { kind: 'bad_request', message: 'Geçersiz koordinat' } }, { status: 400 });
  try {
    return NextResponse.json({ route: await getWalkRoute(from, to) });
  } catch (e) {
    const err = e instanceof WalkRouteError ? e : new WalkRouteError('upstream', 'Rota alınamadı.');
    const status =
      err.kind === 'not_configured'
        ? 501
        : err.kind === 'rate_limited'
          ? 429
          : err.kind === 'no_route'
            ? 404
            : 502;
    return NextResponse.json({ error: { kind: err.kind, message: err.message } }, { status });
  }
}
