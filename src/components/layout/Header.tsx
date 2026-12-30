'use client';
import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { Bell, Bus, ChevronDown, MapPin } from 'lucide-react';
import { REGIONS } from '@/config/app';
import { useStoredState } from '@/hooks/useStoredState';

/** Bildirim alanı: ilk sürümde yerel sistem bildirimleri (push yok). */
const NOTICES = [
  { id: 'n-41b', text: '41BÇ ve 41BD hatları duyuruldu.', href: '/haberler/kirazpinara-iki-yeni-otobus-hatti-geliyor' },
];

export function Header() {
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useStoredState<string[]>('kz:notices:seen', []);
  const unread = NOTICES.filter((n) => !seen.includes(n.id)).length;
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('click', close);
    return () => document.removeEventListener('click', close);
  }, []);

  return (
    <header className="sticky top-0 z-[1000] flex items-center gap-2 border-b border-line bg-white px-4 py-3 md:px-6">
      <Link href="/" className="flex items-center gap-2" aria-label="Kirazpınar Ulaşım ana sayfa">
        <span className="grid size-9 place-items-center rounded-xl bg-brand text-white"><Bus size={20} /></span>
        <span className="leading-tight">
          <span className="block text-[15px] font-bold text-brand">Kirazpınar</span>
          <span className="block text-[11px] font-medium tracking-wide text-muted">ULAŞIM</span>
        </span>
      </Link>

      <label className="ml-auto flex items-center gap-1 rounded-full bg-mint px-3 py-1.5 text-sm font-medium text-brand">
        <MapPin size={14} aria-hidden />
        <span className="sr-only">Bölge seçimi</span>
        <select className="appearance-none bg-transparent pr-4 outline-none" defaultValue={REGIONS[0].name} aria-label="Bölge">
          {REGIONS.map((r) => <option key={r.name}>{r.name}</option>)}
        </select>
        <ChevronDown size={14} className="-ml-4 pointer-events-none" aria-hidden />
      </label>

      <div className="relative" ref={ref}>
        <button
          className="relative grid size-10 place-items-center rounded-full text-ink hover:bg-mint"
          aria-label={`Bildirimler${unread ? ` (${unread} yeni)` : ''}`}
          onClick={() => { setOpen((o) => !o); setSeen(NOTICES.map((n) => n.id)); }}
        >
          <Bell size={20} />
          {unread > 0 && <span className="absolute right-2 top-2 size-2 rounded-full bg-danger" />}
        </button>
        {open && (
          <div className="card absolute right-0 top-12 w-72 p-2 shadow-sm">
            <p className="px-2 py-1 text-xs font-semibold text-muted">Bildirimler</p>
            {NOTICES.map((n) => (
              <Link key={n.id} href={n.href} onClick={() => setOpen(false)} className="block rounded-lg px-2 py-2 text-sm hover:bg-mint">{n.text}</Link>
            ))}
          </div>
        )}
      </div>
    </header>
  );
}
