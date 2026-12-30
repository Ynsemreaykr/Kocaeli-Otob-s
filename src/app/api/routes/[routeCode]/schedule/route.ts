import { NextResponse } from 'next/server';
import { getRouteSchedule } from '@/server/schedules';

export const dynamic = 'force-dynamic';

export async function GET(_req: Request, { params }: { params: Promise<{ routeCode: string }> }) {
  const { routeCode } = await params;
  const code = decodeURIComponent(routeCode).trim();
  if (!code || code.length > 24) {
    return NextResponse.json({ error: 'Geçersiz hat kodu' }, { status: 400 });
  }
  const schedule = await getRouteSchedule(code);
  return NextResponse.json(schedule);
}
