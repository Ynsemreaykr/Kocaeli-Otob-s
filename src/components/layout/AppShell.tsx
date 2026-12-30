'use client';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import { LocationProvider } from '@/hooks/useLocation';
import { Header } from './Header';
import { BottomNav } from './BottomNav';
import { ConnectionBanner } from './ConnectionBanner';
import { InstallPrompt } from './InstallPrompt';

export function AppShell({ children }: { children: React.ReactNode }) {
  const path = usePathname();
  const fullBleed = path === '/' || path === '/harita' || path.startsWith('/hatlar/');
  const [headerHidden, setHeaderHidden] = useState(false);

  // Sayfa değiştiğinde üst başlığı her zaman görünür yap
  useEffect(() => {
    setHeaderHidden(false);
  }, [path]);

  // Harita boş alan tıklamasıyla üst başlığı gizle / göster
  useEffect(() => {
    const onToggle = (e: Event) => {
      const hidden = Boolean((e as CustomEvent<{ hidden?: boolean }>).detail?.hidden);
      setHeaderHidden(hidden);
    };
    window.addEventListener('kz-chrome-toggle', onToggle);
    return () => window.removeEventListener('kz-chrome-toggle', onToggle);
  }, []);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;
    if (process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
    } else {
      // Geliştirme ortamında eski production Service Worker ve önbelleklerinin yeni dev dosyalarını gölgelemesini önle
      navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => r.unregister())).catch(() => {});
      if ('caches' in window) {
        caches.keys().then((keys) => keys.filter((k) => k.startsWith('kirazpinar-')).forEach((k) => caches.delete(k))).catch(() => {});
      }
    }
  }, []);

  return (
    <LocationProvider>
      <div className="mx-auto flex min-h-dvh w-full max-w-5xl flex-col md:border-x md:border-line">
        {!headerHidden && <Header />}
        <ConnectionBanner />
        <main className={fullBleed ? 'relative flex-1' : 'flex-1 px-4 pt-3 pb-nav md:px-6'}>{children}</main>
        <InstallPrompt />
        <BottomNav />
      </div>
    </LocationProvider>
  );
}
