import Link from 'next/link';
import { WifiOff } from 'lucide-react';

export default function OfflinePage() {
  return (
    <div className="mx-auto max-w-md py-12 text-center">
      <div className="card space-y-3 p-6">
        <span className="mx-auto grid size-12 place-items-center rounded-2xl bg-red-50 text-danger">
          <WifiOff size={24} />
        </span>
        <h1 className="text-lg font-bold">Çevrimdışısınız</h1>
        <p className="text-sm text-muted">
          İnternet bağlantısı olmadan canlı otobüs konumları ve tahmini varış süreleri gösterilemez. Eski veriler güncelmiş gibi sunulmaz.
        </p>
        <Link href="/" className="inline-block rounded-xl bg-brand px-4 py-2 text-sm font-semibold text-white">
          Tekrar dene
        </Link>
      </div>
    </div>
  );
}
