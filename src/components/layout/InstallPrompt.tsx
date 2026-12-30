'use client';
import { useEffect, useState } from 'react';
import { Download, Share, X } from 'lucide-react';
import { useStoredState } from '@/hooks/useStoredState';

interface BIPEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

/** Android: beforeinstallprompt. iOS Safari: "Paylaş → Ana Ekrana Ekle" yönlendirmesi. */
export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [dismissed, setDismissed, ready] = useStoredState('kz:install:dismissed', false);

  useEffect(() => {
    const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as any).standalone;
    if (standalone) return;
    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua) && /safari/i.test(ua) && !/crios|fxios/i.test(ua)) setIos(true);
    const h = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); };
    window.addEventListener('beforeinstallprompt', h);
    return () => window.removeEventListener('beforeinstallprompt', h);
  }, []);

  if (!ready || dismissed || (!evt && !ios)) return null;
  return (
    <div className="fixed inset-x-3 bottom-[calc(84px+env(safe-area-inset-bottom))] z-[1001] mx-auto max-w-md">
      <div className="card flex items-start gap-3 p-3 shadow-sm">
        <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-mint text-brand">{ios ? <Share size={18} /> : <Download size={18} />}</span>
        <div className="flex-1 text-sm">
          <p className="font-semibold">Ana ekrana ekleyin</p>
          {ios ? (
            <p className="text-muted">Safari’de <b>Paylaş</b> düğmesine, ardından <b>Ana Ekrana Ekle</b>’ye dokunun.</p>
          ) : (
            <button className="mt-1 rounded-lg bg-brand px-3 py-1.5 font-semibold text-white"
              onClick={async () => { await evt!.prompt(); setEvt(null); setDismissed(true); }}>Uygulamayı yükle</button>
          )}
        </div>
        <button aria-label="Kapat" className="text-muted" onClick={() => setDismissed(true)}><X size={18} /></button>
      </div>
    </div>
  );
}
