import { NextResponse } from 'next/server';
import type { TripPlanRequest } from '@/lib/trip';
import { planTrip } from '@/server/trip-planner';

export const dynamic = 'force-dynamic';

function validLatLng(p: any): p is { lat: number; lng: number; label?: string; stopId?: string } {
  return (
    p &&
    typeof p.lat === 'number' &&
    typeof p.lng === 'number' &&
    Number.isFinite(p.lat) &&
    Number.isFinite(p.lng) &&
    Math.abs(p.lat) <= 90 &&
    Math.abs(p.lng) <= 180
  );
}

/**
 * POST /api/trip
 * Kullanıcı koordinatları URL'de veya kalıcı depolamada saklanmadan yalnızca istek gövdesiyle alınır.
 */
export async function POST(req: Request) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Geçersiz JSON isteği' }, { status: 400 });
  }

  if (!validLatLng(body?.from) || !validLatLng(body?.to)) {
    return NextResponse.json({ error: 'Geçerli başlangıç ve hedef koordinatı gereklidir.' }, { status: 400 });
  }

  const mode = body.mode === 'walk' ? 'walk' : 'transit';
  const departureTime =
    typeof body.departureTime === 'string' && /^\d{2}:\d{2}$/.test(body.departureTime.trim())
      ? body.departureTime.trim()
      : null;

  const planReq: TripPlanRequest = {
    from: { lat: body.from.lat, lng: body.from.lng, label: String(body.from.label || 'Başlangıç'), stopId: body.from.stopId },
    to: { lat: body.to.lat, lng: body.to.lng, label: String(body.to.label || 'Hedef'), stopId: body.to.stopId },
    mode,
    departureTime,
  };

  try {
    const result = await planTrip(planReq);
    return NextResponse.json(result);
  } catch (e: any) {
    console.error('[api/trip] planTrip error:', e?.message);
    return NextResponse.json({ error: 'Yolculuk planı hesaplanırken bir hata oluştu.' }, { status: 500 });
  }
}
