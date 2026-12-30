import { APP } from '@/config/app';

export type CatchStatus = 'likely' | 'tight' | 'miss';

export interface CatchEstimate {
  status: CatchStatus;
  label: string;
  /** Fark (dk): etaMinutes - walkMinutes */
  diffMinutes: number;
  walkMinutes: number;
  badgeClass: string;
}

/**
 * Gerçek yürüyüş süresi (OpenRouteService) ile otobüsün tahmini varış süresini (KentKart)
 * yapılandırılabilir güvenlik payıyla karşılaştırır. Kesin yetişme garantisi vermez.
 */
export function evaluateCatchStatus(walkDurationSeconds: number, etaMinutes: number | null): CatchEstimate | null {
  if (etaMinutes == null || !Number.isFinite(walkDurationSeconds) || walkDurationSeconds < 0) return null;
  const walkMinutes = Math.max(1, Math.round(walkDurationSeconds / 60));
  const diff = etaMinutes - walkMinutes;
  const { comfortableBufferMin, tightBufferMin } = APP.catchBusMargins;

  if (diff >= comfortableBufferMin) {
    return {
      status: 'likely',
      label: 'Muhtemelen yetişilebilir',
      diffMinutes: diff,
      walkMinutes,
      badgeClass: 'bg-mint text-brand',
    };
  }
  if (diff >= tightBufferMin) {
    return {
      status: 'tight',
      label: 'Yetişmek zor olabilir',
      diffMinutes: diff,
      walkMinutes,
      badgeClass: 'bg-amber-50 text-amber-800',
    };
  }
  return {
    status: 'miss',
    label: 'Muhtemelen kaçırılacak',
    diffMinutes: diff,
    walkMinutes,
    badgeClass: 'bg-red-50 text-danger',
  };
}
