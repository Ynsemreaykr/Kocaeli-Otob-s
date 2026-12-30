import type { Metadata, Viewport } from 'next';
import './globals.css';
import { AppShell } from '@/components/layout/AppShell';

export const metadata: Metadata = {
  title: { default: 'Kirazpınar Ulaşım', template: '%s · Kirazpınar Ulaşım' },
  description: 'Gebze Kirazpınar için canlı otobüs varış süreleri, durak haritası ve mahalle haberleri.',
  applicationName: 'Kirazpınar Ulaşım',
  appleWebApp: { capable: true, title: 'Kirazpınar', statusBarStyle: 'default' },
  icons: { icon: '/icons/icon-192.png', apple: '/icons/apple-touch-icon.png' },
};

export const viewport: Viewport = {
  themeColor: '#064E3B',
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="tr">
      <body className="min-h-dvh antialiased">
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
