'use client';
import { useEffect, useState } from 'react';
import { PlusSquare, Share, X } from 'lucide-react';

interface BIPEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: string }>;
}

/**
 * "Ana ekrana kısayol ekle" çubuğu.
 * - Uygulama zaten ana ekrandan (standalone) açılmadıysa sayfa her açıldığında görünür.
 * - İsteyen kullanıcı X (çarpı) butonuyla o oturum için kapatabilir.
 * - Destekleyen tarayıcılarda (Android Chrome/Edge vb.) doğrudan kurulum penceresini açar;
 *   iOS Safari veya diğer tarayıcılarda kısa ekleme yönergesi gösterir.
 */
export function InstallPrompt() {
  const [evt, setEvt] = useState<BIPEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [standalone, setStandalone] = useState(true);
  const [dismissed, setDismissed] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    const isStandalone =
      window.matchMedia('(display-mode: standalone)').matches || Boolean((navigator as any).standalone);
    setStandalone(isStandalone);
    if (isStandalone) return;

    const ua = navigator.userAgent;
    if (/iphone|ipad|ipod/i.test(ua)) setIos(true);

    const onBip = (e: Event) => {
      e.preventDefault();
      setEvt(e as BIPEvent);
    };
    window.addEventListener('beforeinstallprompt', onBip);
    return () => window.removeEventListener('beforeinstallprompt', onBip);
  }, []);

  if (standalone || dismissed) return null;

  const handleInstallClick = async () => {
    if (evt) {
      await evt.prompt();
      const choice = await evt.userChoice;
      setEvt(null);
      if (choice.outcome === 'accepted') setDismissed(true);
      return;
    }
    setShowGuide((v) => !v);
  };

  return (
    <div className="pointer-events-none fixed inset-x-3 bottom-[calc(76px+env(safe-area-inset-bottom))] z-[1001] mx-auto flex max-w-md justify-center">
      <div className="pointer-events-auto card w-full max-w-sm overflow-hidden border-brand/20 bg-white/95 shadow-md backdrop-blur-xs">
        <div className="flex items-center gap-2 px-3 py-2">
          <button
            type="button"
            onClick={handleInstallClick}
            className="flex min-w-0 flex-1 items-center gap-2 text-left"
          >
            <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-mint text-brand">
              {ios ? <Share size={16} /> : <PlusSquare size={16} />}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-xs font-bold text-ink">Ana ekrana kısayol ekle</span>
              <span className="block truncate text-[11px] text-muted">
                {evt ? 'Tek dokunuşla uygulama gibi kullanın' : 'Hızlı erişim için ana ekrana sabitleyin'}
              </span>
            </span>
          </button>
          <button
            type="button"
            onClick={handleInstallClick}
            className="shrink-0 rounded-full bg-brand px-3 py-1.5 text-[11px] font-semibold text-white hover:opacity-95"
          >
            Ekle
          </button>
          <button
            type="button"
            aria-label="Kapat"
            onClick={() => setDismissed(true)}
            className="grid size-7 shrink-0 place-items-center rounded-full text-muted hover:bg-page hover:text-ink"
          >
            <X size={16} />
          </button>
        </div>

        {showGuide && !evt && (
          <div className="border-t border-line bg-page px-3 py-2 text-[11px] leading-snug text-muted">
            {ios ? (
              <span>
                Safari alt çubuğundaki <b>Paylaş</b> simgesine dokunun, ardından <b>Ana Ekrana Ekle</b> seçeneğini seçin.
              </span>
            ) : (
              <span>
                Tarayıcı menüsünü (<b>⋮</b>) açın ve <b>Ana ekrana ekle</b> veya <b>Uygulamayı yükle</b> seçeneğine dokunun.
              </span>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
