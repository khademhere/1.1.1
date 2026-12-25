import type { Expense, Friend, Transfer } from '../types/trip';
import {
  computeExpenseShares,
  getExpensePayerSharesMinor,
  getExpenseSign,
} from './settlement';

export interface SettlementPlanComparison {
  rawIous: Transfer[];
  simplifiedTransfers: Transfer[];
  rawCount: number;
  simplifiedCount: number;
  transfersSaved: number;
  rawVolumeMinor: number;
  simplifiedVolumeMinor: number;
  volumeSavedMinor: number;
  savingsPercent: number;
}

/**
 * Computes unsimplified pairwise net IOUs directly from individual receipts
 * (handling single-payer, multi-payer, refunds, and recorded settlements).
 *
 * Within each expense, we compute every traveler's net delta (`paid - share`)
 * and assign debtor->creditor obligations for that receipt directly, then net
 * opposite directions between the same pair of travelers without simplifying
 * across third parties.
 */
export function computeRawPairwiseIous(
  friends: Friend[],
  expenses: Expense[],
): Transfer[] {
  const friendOrderIds = friends.map((f) => f.id);
  const friendNameMap = new Map<string, string>();
  for (const f of friends) {
    friendNameMap.set(f.id, f.name);
  }

  // Directed ledger: key = `${fromId}::${toId}` -> amount `fromId` owes `toId`
  const directed = new Map<string, number>();

  const addObligation = (fromId: string, toId: string, amountMinor: number) => {
    if (fromId === toId || amountMinor <= 0) return;
    const key = `${fromId}::${toId}`;
    directed.set(key, (directed.get(key) ?? 0) + amountMinor);
  };

  for (const expense of expenses) {
    if (!Number.isFinite(expense.amountMinor) || expense.amountMinor <= 0) {
      continue;
    }

    const payerShares = getExpensePayerSharesMinor(expense);
    const payerEntries = Object.entries(payerShares);
    const payerTotal = payerEntries.reduce((acc, [, amt]) => acc + amt, 0);
    const allPayersExist = payerEntries.every(([id]) => friendNameMap.has(id));
    const shares = computeExpenseShares(expense, friendOrderIds);
    const shareTotal = Object.values(shares).reduce((acc, v) => acc + v, 0);

    if (
      !allPayersExist ||
      payerTotal !== expense.amountMinor ||
      shareTotal !== expense.amountMinor
    ) {
      continue;
    }

    // For recorded settlements, payer paid recipient directly (reduces what payer owes recipient).
    if (expense.isSettlement) {
      for (const [payerId, paidMinor] of payerEntries) {
        const shareEntries = Object.entries(shares).filter(([, s]) => s > 0);
        for (const [recipientId, shareMinor] of shareEntries) {
          const portion =
            shareEntries.length === 1
              ? paidMinor
              : Math.round((paidMinor * shareMinor) / expense.amountMinor);
          // Payer paying recipient offsets recipient -> payer credit (i.e. adds recipient owes payer)
          addObligation(recipientId, payerId, portion);
        }
      }
      continue;
    }

    const sign = getExpenseSign(expense); // +1 expense, -1 refund
    const perPersonDelta = new Map<string, number>();

    for (const [payerId, paidMinor] of payerEntries) {
      perPersonDelta.set(
        payerId,
        (perPersonDelta.get(payerId) ?? 0) + paidMinor * sign,
      );
    }

    for (const [participantId, shareMinor] of Object.entries(shares)) {
      if (!friendNameMap.has(participantId)) continue;
      perPersonDelta.set(
        participantId,
        (perPersonDelta.get(participantId) ?? 0) - shareMinor * sign,
      );
    }

    const creditors = Array.from(perPersonDelta.entries())
      .filter(([, delta]) => delta > 0)
      .map(([id, amount]) => ({ id, amount }))
      .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

    const debtors = Array.from(perPersonDelta.entries())
      .filter(([, delta]) => delta < 0)
      .map(([id, amount]) => ({ id, amount: -amount }))
      .sort((a, b) => b.amount - a.amount || a.id.localeCompare(b.id));

    // Match debtors directly against this receipt's creditors
    let ci = 0;
    for (const debtor of debtors) {
      let remaining = debtor.amount;
      while (remaining > 0 && ci < creditors.length) {
        const cred = creditors[ci];
        if (cred.amount === 0) {
          ci += 1;
          continue;
        }
        const chunk = Math.min(remaining, cred.amount);
        addObligation(debtor.id, cred.id, chunk);
        remaining -= chunk;
        cred.amount -= chunk;
        if (cred.amount === 0) {
          ci += 1;
        }
      }
    }
  }

  // Net reciprocal IOUs for each unordered pair (A, B) without simplifying across third parties
  const pairSeen = new Set<string>();
  const rawIous: Transfer[] = [];
  let idx = 0;

  for (let i = 0; i < friends.length; i += 1) {
    for (let j = i + 1; j < friends.length; j += 1) {
      const a = friends[i];
      const b = friends[j];
      const pairKey = `${a.id}::${b.id}`;
      if (pairSeen.has(pairKey)) continue;
      pairSeen.add(pairKey);

      const aOwesB = directed.get(`${a.id}::${b.id}`) ?? 0;
      const bOwesA = directed.get(`${b.id}::${a.id}`) ?? 0;
      const net = aOwesB - bOwesA;

      if (net > 0) {
        rawIous.push({
          id: `raw-${idx++}-${a.id}-${b.id}`,
          fromId: a.id,
          fromName: a.name,
          toId: b.id,
          toName: b.name,
          amountMinor: net,
        });
      } else if (net < 0) {
        rawIous.push({
          id: `raw-${idx++}-${b.id}-${a.id}`,
          fromId: b.id,
          fromName: b.name,
          toId: a.id,
          toName: a.name,
          amountMinor: -net,
        });
      }
    }
  }

  return rawIous.sort(
    (a, b) =>
      b.amountMinor - a.amountMinor ||
      a.fromName.localeCompare(b.fromName) ||
      a.toName.localeCompare(b.toName),
  );
}

export function compareSettlementPlans(
  rawIous: Transfer[],
  simplifiedTransfers: Transfer[],
): SettlementPlanComparison {
  const rawVolumeMinor = rawIous.reduce((sum, t) => sum + t.amountMinor, 0);
  const simplifiedVolumeMinor = simplifiedTransfers.reduce(
    (sum, t) => sum + t.amountMinor,
    0,
  );
  const transfersSaved = Math.max(0, rawIous.length - simplifiedTransfers.length);
  const volumeSavedMinor = Math.max(0, rawVolumeMinor - simplifiedVolumeMinor);
  const savingsPercent =
    rawIous.length > 0
      ? Math.round((transfersSaved / rawIous.length) * 100)
      : 0;

  return {
    rawIous,
    simplifiedTransfers,
    rawCount: rawIous.length,
    simplifiedCount: simplifiedTransfers.length,
    transfersSaved,
    rawVolumeMinor,
    simplifiedVolumeMinor,
    volumeSavedMinor,
    savingsPercent,
  };
}
