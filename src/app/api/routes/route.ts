import { NextResponse } from 'next/server';
import { listRoutes } from '@/server/transit';
import { gtfsMeta } from '@/server/gtfs';

export const dynamic = 'force-dynamic';

/** GET /api/routes → bölge hatları (GTFS) + duyurulan hatlar */
export async function GET() {
  return NextResponse.json(
    { routes: listRoutes(), gtfs: { source: gtfsMeta.source, feedFileDate: gtfsMeta.feedFileDate, calendar: gtfsMeta.calendar } },
    { headers: { 'Cache-Control': 'public, max-age=3600' } },
  );
}
