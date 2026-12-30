import { NextResponse } from 'next/server';
import { getMarmarayStationSchedule } from '@/server/schedules';

export const dynamic = 'force-dynamic';

export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const stationId = (searchParams.get('stationId') || 'gebze').trim().toLowerCase();
  const data = getMarmarayStationSchedule(stationId);
  if (!data) {
    return NextResponse.json({ error: 'Marmaray istasyonu bulunamadı' }, { status: 404 });
  }
  return NextResponse.json(data);
}
