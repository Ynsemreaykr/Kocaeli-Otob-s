'use client';
import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

export function ConnectionBanner() {
  const [online, setOnline] = useState(true);
  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  if (online) return null;
  return (
    <div role="status" className="flex items-center gap-2 bg-danger px-4 py-2 text-sm font-medium text-white">
      <WifiOff size={16} /> Çevrimdışısınız. Canlı otobüs verileri gösterilemiyor.
    </div>
  );
}
