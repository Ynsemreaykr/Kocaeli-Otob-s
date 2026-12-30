import 'server-only';
import type { Operator } from '@/lib/types';
import { COLORS } from '@/config/app';
import { agencyName, agencyOfRouteId } from './gtfs';

/**
 * İşletme sınıflandırması: KentKart routeCode → GTFS routes.route_id → agency_id → agency.txt.
 * routeColor alanı tek başına KULLANILMAZ (Kocaeli genelinde istisnalar var).
 */
const ULASIMPARK_AGENCY_IDS = new Set(['78']);

export function operatorFromAgency(agencyId: string | null): Operator {
  if (!agencyId) return { kind: 'unknown', agencyId: null, name: 'İşletme doğrulanamadı', color: COLORS.unknown };
  const name = agencyName(agencyId);
  if (ULASIMPARK_AGENCY_IDS.has(agencyId)) return { kind: 'ulasimpark', agencyId, name: 'UlaşımPark', color: COLORS.ulasimpark };
  if (name && /koop/i.test(name)) return { kind: 'kooperatif', agencyId, name, color: COLORS.kooperatif };
  return { kind: 'unknown', agencyId, name: name ?? 'İşletme doğrulanamadı', color: COLORS.unknown };
}

export function operatorForRouteId(routeId: string | null | undefined): Operator {
  return operatorFromAgency(routeId ? agencyOfRouteId(routeId) : null);
}
