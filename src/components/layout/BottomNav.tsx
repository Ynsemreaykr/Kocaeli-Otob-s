'use client';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { Bus, Heart, Map, Newspaper } from 'lucide-react';

// Sıra sabittir: Ulaşım, Harita, Favoriler, Haberler
const ITEMS = [
  { href: '/', label: 'Ulaşım', icon: Bus },
  { href: '/harita', label: 'Harita', icon: Map },
  { href: '/favoriler', label: 'Favoriler', icon: Heart },
  { href: '/haberler', label: 'Haberler', icon: Newspaper },
];

export function BottomNav() {
  const path = usePathname();
  const active = (href: string) => (href === '/' ? path === '/' || path.startsWith('/hatlar') : path.startsWith(href));
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-[1000] border-t border-line bg-white pb-[env(safe-area-inset-bottom)]"
      aria-label="Ana menü"
    >
      <ul className="mx-auto grid max-w-5xl grid-cols-4">
        {ITEMS.map(({ href, label, icon: Icon }) => {
          const on = active(href);
          return (
            <li key={href}>
              <Link href={href} aria-current={on ? 'page' : undefined}
                className={`flex flex-col items-center gap-1 py-2.5 text-[11px] font-semibold ${on ? 'text-brand' : 'text-muted'}`}>
                <span className={`grid h-7 w-12 place-items-center rounded-full ${on ? 'bg-mint' : ''}`}><Icon size={20} /></span>
                {label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
