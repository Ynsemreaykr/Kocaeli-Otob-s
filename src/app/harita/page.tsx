import type { Metadata } from 'next';
import { Suspense } from 'react';
import { MapView } from '@/components/views/MapView';

export const metadata: Metadata = { title: 'Harita' };

export default function Page() {
  return (
    <Suspense fallback={<div className="grid h-[calc(100dvh-65px-68px)] place-items-center bg-mint text-sm text-muted">Harita yükleniyor…</div>}>
      <MapView />
    </Suspense>
  );
}
