import type { Friend, PersonBalance } from '../types/trip';
import type { CashPoolSummary } from './cashPool';

export interface CashPoolAdjustmentDetail {
  friendId: string;
  poolEquityMinor: number;
  custodianOffsetMinor: number; // -balanceRemainingMinor for custodian, 0 for others
  netAdjustmentMinor: number; // Added directly to PersonBalance.netMinor
}

export interface CashPoolReconciliationResult {
  adjustedBalances: PersonBalance[];
  adjustmentsByFriendId: Record<string, CashPoolAdjustmentDetail>;
  custodianFriendId: string;
  custodianName: string;
  envelopeBalanceMinor: number;
}

/**
 * Selects the default traveler holding the shared cash envelope:
 * prefers the highest depositor, falling back to the first traveler.
 */
export function pickDefaultCashPoolCustodian(
  poolSummary: CashPoolSummary,
  friends: Friend[],
): string {
  if (friends.length === 0) return '';
  const sorted = [...poolSummary.friendBreakdown].sort((a, b) => {
    if (b.depositedMinor !== a.depositedMinor) return b.depositedMinor - a.depositedMinor;
    return b.netEquityMinor - a.netEquityMinor;
  });
  if (sorted.length > 0 && sorted[0].depositedMinor > 0) {
    return sorted[0].friendId;
  }
  return friends[0].id;
}

/**
 * Folds shared cash pool equity into per-person balances while strictly preserving
 * the zero-sum settlement invariant.
 *
 * When cash remains unspent in the physical envelope (envelopeBalanceMinor > 0),
 * the designated custodian is treated as already holding that cash, so their
 * owed-back adjustment is reduced by envelopeBalanceMinor.
 * When the pool is overdrawn (envelopeBalanceMinor < 0), the custodian covered the
 * deficit out of pocket and receives +abs(envelopeBalanceMinor) credit.
 */
export function foldCashPoolIntoBalances(
  balances: PersonBalance[],
  poolSummary: CashPoolSummary,
  custodianFriendId?: string,
): CashPoolReconciliationResult {
  const validIds = new Set(balances.map((b) => b.friendId));
  const fallbackId =
    poolSummary.friendBreakdown.find((f) => validIds.has(f.friendId) && f.depositedMinor > 0)
      ?.friendId ??
    balances[0]?.friendId ??
    '';
  const resolvedCustodianId =
    custodianFriendId && validIds.has(custodianFriendId)
      ? custodianFriendId
      : fallbackId;

  const equityById = new Map(
    poolSummary.friendBreakdown.map((row) => [row.friendId, row.netEquityMinor]),
  );

  const envelopeBalanceMinor = poolSummary.balanceRemainingMinor;
  const adjustmentsByFriendId: Record<string, CashPoolAdjustmentDetail> = {};

  const adjustedBalances = balances.map((bal) => {
    const poolEquityMinor = equityById.get(bal.friendId) ?? 0;
    const custodianOffsetMinor =
      bal.friendId === resolvedCustodianId ? -envelopeBalanceMinor : 0;
    const netAdjustmentMinor = poolEquityMinor + custodianOffsetMinor;

    adjustmentsByFriendId[bal.friendId] = {
      friendId: bal.friendId,
      poolEquityMinor,
      custodianOffsetMinor,
      netAdjustmentMinor,
    };

    return {
      ...bal,
      netMinor: bal.netMinor + netAdjustmentMinor,
    };
  });

  const custodianName =
    balances.find((b) => b.friendId === resolvedCustodianId)?.name ?? 'Custodian';

  return {
    adjustedBalances,
    adjustmentsByFriendId,
    custodianFriendId: resolvedCustodianId,
    custodianName,
    envelopeBalanceMinor,
  };
}
