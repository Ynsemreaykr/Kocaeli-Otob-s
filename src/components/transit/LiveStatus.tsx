'use client';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import type { LiveEnvelope } from '@/lib/types';

export const fmtTime = (iso: string | null) =>
  iso ? new Date(iso).toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }) : '—';
const fmtDateTime = (iso: string) =>
  new Date(iso).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/**
 * Sadeleştirilmiş güncelleme saati ve hata/eski veri göstergesi.
 * - "Bağlanıyor...", "Canlı veri" gibi tekrarlanan durum metinleri gösterilmez.
 * - İlk yüklemede küçük bir skeleton gösterilir; sonraki rutin güncellemelerde mevcut saat ekranda kalır.
 * - Yalnızca gerçek bağlantı hatası veya güncelliğini kaybetmiş veri durumunda uyarı gösterilir.
 */
export function LiveStatus({
  env,
  loading,
  clientError,
  onRefresh,
}: {
  env: LiveEnvelope<unknown> | null;
  loading: boolean;
  clientError: string | null;
  onRefresh: () => void;
}) {
  const live = env?.status === 'live' && !clientError;
  const stale = env?.status === 'stale' || (env?.status === 'live' && !!clientError);
  const hasError = !live && !stale && (!env ? !loading : true);

  return (
    <div className="flex items-center gap-1.5 text-[11px]">
      {stale ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 font-semibold text-amber-800">
          <span className="size-1.5 rounded-full bg-amber-500" />
          Güncel değil
        </span>
      ) : hasError ? (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 font-semibold text-danger">
          <span className="size-1.5 rounded-full bg-danger" />
          Veri alınamadı
        </span>
      ) : null}

      {!env && loading ? (
        <span className="inline-block h-3 w-12 animate-pulse rounded bg-mint" aria-label="Yükleniyor" />
      ) : env?.lastSuccessAt ? (
        <span className="tabular-nums text-muted">{fmtTime(env.lastSuccessAt)}</span>
      ) : null}

      <button
        type="button"
        onClick={onRefresh}
        className="ml-auto grid size-6 place-items-center rounded-full text-brand hover:bg-mint"
        aria-label="Yenile"
        title="Verileri yenile"
      >
        <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
      </button>
    </div>
  );
}

export function LiveErrorNote({ env, clientError }: { env: LiveEnvelope<unknown> | null; clientError: string | null }) {
  if (!env && !clientError) return null;
  const msg = clientError ?? (env?.error && env.error.kind !== 'empty' ? env.error.message : null);
  if (!msg) return null;
  return (
    <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-danger">
      <AlertTriangle size={16} className="mt-0.5 shrink-0" />
      <span>
        {msg}
        {env?.lastSuccessAt && env.status !== 'live' && (
          <>
            {' '}
            Gösterilen veriler <b>{fmtDateTime(env.lastSuccessAt)}</b> tarihlidir ve güncel değildir.
          </>
        )}
      </span>
    </div>
  );
}
