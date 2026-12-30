import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { getRouteDetail } from '@/server/transit';
import { RouteDetailView } from '@/components/views/RouteDetailView';

export const dynamic = 'force-dynamic';

type Props = { params: Promise<{ routeCode: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const code = decodeURIComponent((await params).routeCode);
  return { title: `${code} Hattı` };
}

export default async function Page({ params }: Props) {
  const code = decodeURIComponent((await params).routeCode);
  const detail = await getRouteDetail(code);
  if (!detail) notFound();
  return <RouteDetailView detail={detail} />;
}
