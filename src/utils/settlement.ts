import type {
  CategorySummary,
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  PersonBalance,
  Transfer,
  TripState,
} from '../types/trip';
import { formatMinorUnits } from './currency';
import { computeItemizedSplit } from './itemizedSplit';
import {
  computePercentageShares,
  computeWeightedShares,
} from './weightedSplit';

export const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  lodging: 'Lodging',
  meals: 'Meals',
  transit: 'Transit',
  other: 'Other',
};

export const CATEGORY_ORDER: ExpenseCategory[] = ['lodging', 'meals', 'transit', 'other'];

/**
 * Returns -1 for refund/credit/deposit-return entries and +1 for regular expenses.
 */
export function getExpenseSign(expense: Pick<Expense, 'isRefund'>): 1 | -1 {
  return expense.isRefund ? -1 : 1;
}

/**
 * Returns the signed minor-unit impact on trip spend (negative for refunds).
 */
export function getSignedExpenseAmountMinor(
  expense: Pick<Expense, 'amountMinor' | 'isRefund'>,
): number {
  return expense.isRefund ? -expense.amountMinor : expense.amountMinor;
}

/**
 * Computes exact minor-unit shares for a single expense.
 * Guarantees that the sum of returned shares equals expense.amountMinor.
 */
export function computeExpenseShares(
  expense: Expense,
  friendOrderIds: string[],
): Record<string, number> {
  const shares: Record<string, number> = {};
  const orderedParticipants = friendOrderIds.filter((id) =>
    expense.participantIds.includes(id),
  );
  // Include any participantIds not in friendOrderIds just in case
  for (const id of expense.participantIds) {
    if (!orderedParticipants.includes(id)) {
      orderedParticipants.push(id);
    }
  }

  if (orderedParticipants.length === 0) {
    return shares;
  }

  if (
    (expense.splitMode === 'custom' ||
      expense.splitMode === 'itemized' ||
      expense.splitMode === 'weighted' ||
      expense.splitMode === 'percentage') &&
    expense.customSharesMinor
  ) {
    let customSum = 0;
    for (const id of orderedParticipants) {
      const val = Math.max(0, Math.round(expense.customSharesMinor[id] ?? 0));
      shares[id] = val;
      customSum += val;
    }
    if (customSum === expense.amountMinor) {
      return shares;
    }
  }

  if (expense.splitMode === 'weighted' && expense.splitWeights) {
    const weighted = computeWeightedShares(
      expense.amountMinor,
      orderedParticipants,
      expense.splitWeights,
      friendOrderIds,
    );
    if (weighted) {
      return weighted;
    }
  }

  if (expense.splitMode === 'percentage' && expense.splitPercentages) {
    const pctShares = computePercentageShares(
      expense.amountMinor,
      orderedParticipants,
      expense.splitPercentages,
      friendOrderIds,
    );
    if (pctShares) {
      return pctShares;
    }
  }

  if (expense.splitMode === 'itemized' && expense.lineItems && expense.lineItems.length > 0) {
    const itemized = computeItemizedSplit({
      lineItems: expense.lineItems,
      taxMinor: expense.taxMinor,
      tipMinor: expense.tipMinor,
      friendOrderIds,
      receiptCurrency: expense.originalCurrency,
      exchangeRate: expense.exchangeRate,
    });
    const itemizedSum = Object.values(itemized.perPersonBaseSharesMinor).reduce(
      (acc, v) => acc + v,
      0,
    );
    if (itemizedSum === expense.amountMinor && itemizedSum > 0) {
      return itemized.perPersonBaseSharesMinor;
    }
  }

  const count = orderedParticipants.length;
  const baseShare = Math.floor(expense.amountMinor / count);
  const remainder = expense.amountMinor % count;

  orderedParticipants.forEach((id, index) => {
    shares[id] = baseShare + (index < remainder ? 1 : 0);
  });

  return shares;
}

/**
 * Resolves the exact positive minor-unit amounts paid per traveler for an expense.
 * Falls back cleanly to single-payer `{ [expense.paidById]: expense.amountMinor }`
 * when `paidBySharesMinor` is absent or does not sum to `amountMinor`.
 */
export function getExpensePayerSharesMinor(
  expense: Pick<Expense, 'paidById' | 'paidBySharesMinor' | 'amountMinor'>,
): Record<string, number> {
  if (
    expense.paidBySharesMinor &&
    typeof expense.paidBySharesMinor === 'object' &&
    !Array.isArray(expense.paidBySharesMinor)
  ) {
    const cleaned: Record<string, number> = {};
    let sum = 0;
    for (const [id, rawVal] of Object.entries(expense.paidBySharesMinor)) {
      if (typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
      const val = Math.round(rawVal);
      if (val > 0) {
        cleaned[id] = val;
        sum += val;
      }
    }
    if (sum === expense.amountMinor && Object.keys(cleaned).length > 0) {
      return cleaned;
    }
  }

  return { [expense.paidById]: expense.amountMinor };
}

export function isMultiPayerExpense(
  expense: Pick<Expense, 'paidById' | 'paidBySharesMinor' | 'amountMinor'>,
): boolean {
  return Object.keys(getExpensePayerSharesMinor(expense)).length >= 2;
}

export function getPrimaryPayerId(
  payerShares: Record<string, number>,
  fallbackId: string,
): string {
  let bestId = fallbackId;
  let bestAmount = -1;
  for (const [id, amount] of Object.entries(payerShares)) {
    if (amount > bestAmount) {
      bestAmount = amount;
      bestId = id;
    }
  }
  return bestId;
}

/**
 * Normalizes a multi-payer share map for persistence.
 * Returns undefined if there are fewer than 2 positive payers or if sum mismatches expectedTotalMinor.
 */
export function normalizePaidBySharesMinor(
  rawShares: Record<string, number> | undefined,
  expectedTotalMinor: number,
): Record<string, number> | undefined {
  if (!rawShares || expectedTotalMinor <= 0) return undefined;
  const cleaned: Record<string, number> = {};
  let sum = 0;
  for (const [id, rawVal] of Object.entries(rawShares)) {
    if (!id || typeof rawVal !== 'number' || !Number.isFinite(rawVal)) continue;
    const val = Math.round(rawVal);
    if (val > 0) {
      cleaned[id] = val;
      sum += val;
    }
  }
  if (sum !== expectedTotalMinor || Object.keys(cleaned).length < 2) {
    return undefined;
  }
  return cleaned;
}

export function distributeEvenPayerShares(
  amountMinor: number,
  payerIds: string[],
): Record<string, number> {
  const result: Record<string, number> = {};
  if (payerIds.length === 0 || amountMinor <= 0) return result;
  const base = Math.floor(amountMinor / payerIds.length);
  const remainder = amountMinor % payerIds.length;
  payerIds.forEach((id, idx) => {
    result[id] = base + (idx < remainder ? 1 : 0);
  });
  return result;
}

export function formatExpensePayersLabel(
  expense: Pick<Expense, 'paidById' | 'paidBySharesMinor' | 'amountMinor'>,
  friendMap: Map<string, string>,
  myFriendId?: string | null,
  currency?: CurrencyCode,
): string {
  const payerShares = getExpensePayerSharesMinor(expense);
  const entries = Object.entries(payerShares).sort((a, b) => b[1] - a[1]);

  if (entries.length <= 1) {
    const id = entries[0]?.[0] ?? expense.paidById;
    const name = friendMap.get(id) ?? 'Unknown';
    return `${name}${id === myFriendId ? ' (You)' : ''}`;
  }

  if (entries.length === 2) {
    return entries
      .map(([id, amt]) => {
        const name = friendMap.get(id) ?? 'Unknown';
        const suffix = id === myFriendId ? ' (You)' : '';
        return currency
          ? `${name}${suffix} (${formatMinorUnits(amt, currency)})`
          : `${name}${suffix}`;
      })
      .join(' & ');
  }

  const [leadId] = entries[0];
  const leadName = friendMap.get(leadId) ?? 'Unknown';
  const suffix = leadId === myFriendId ? ' (You)' : '';
  return `${leadName}${suffix} +${entries.length - 1} others`;
}

/**
 * Computes live per-person balances across all trip expenses and recorded settlements.
 * Supports both single-payer and multi-payer (`paidBySharesMinor`) expenses.
 * Net balance = (Trip Paid + Settlements Paid) - (Trip Fair Share + Settlements Received).
 * Sum of netMinor across all friends is always exactly 0.
 */
export function computePersonBalances(
  friends: Friend[],
  expenses: Expense[],
): PersonBalance[] {
  const friendOrderIds = friends.map((f) => f.id);
  const map = new Map<string, PersonBalance>();

  for (const friend of friends) {
    map.set(friend.id, {
      friendId: friend.id,
      name: friend.name,
      paidTripMinor: 0,
      shareTripMinor: 0,
      settledOutMinor: 0,
      settledInMinor: 0,
      netMinor: 0,
      involvedExpenseCount: 0,
    });
  }

  for (const expense of expenses) {
    const payerShares = getExpensePayerSharesMinor(expense);
    const payerEntries = Object.entries(payerShares);
    const payerTotal = payerEntries.reduce((acc, [, amt]) => acc + amt, 0);
    const allPayersExist = payerEntries.every(([id]) => map.has(id));
    const shares = computeExpenseShares(expense, friendOrderIds);
    const shareTotal = Object.values(shares).reduce((acc, v) => acc + v, 0);

    // Guard against orphaned expenses whose payers or participants are missing/unbalanced
    if (
      !allPayersExist ||
      payerTotal !== expense.amountMinor ||
      shareTotal !== expense.amountMinor
    ) {
      continue;
    }

    if (expense.isSettlement) {
      for (const [payerId, paidMinor] of payerEntries) {
        const payer = map.get(payerId)!;
        payer.settledOutMinor += paidMinor;
        payer.netMinor += paidMinor;
      }

      for (const [participantId, shareMinor] of Object.entries(shares)) {
        const participant = map.get(participantId);
        if (participant) {
          participant.settledInMinor += shareMinor;
          participant.netMinor -= shareMinor;
        }
      }
    } else {
      const sign = getExpenseSign(expense);
      const involvedSet = new Set<string>();
      for (const [payerId, paidMinor] of payerEntries) {
        const payer = map.get(payerId)!;
        const delta = paidMinor * sign;
        payer.paidTripMinor += delta;
        payer.netMinor += delta;
        involvedSet.add(payerId);
      }

      for (const [participantId, shareMinor] of Object.entries(shares)) {
        const participant = map.get(participantId);
        if (participant) {
          const delta = shareMinor * sign;
          participant.shareTripMinor += delta;
          participant.netMinor -= delta;
          involvedSet.add(participantId);
        }
      }

      for (const id of involvedSet) {
        const person = map.get(id);
        if (person) {
          person.involvedExpenseCount += 1;
        }
      }
    }
  }

  return friends.map((f) => map.get(f.id)!);
}

/**
 * Computes the minimum set of peer-to-peer transfers required to settle all non-zero balances.
 * Uses an exact-match pass first (canceling equal debtor/creditor pairs in 1 transfer)
 * followed by largest-debtor-to-largest-creditor greedy matching.
 */
export function computeMinimumTransfers(balances: PersonBalance[]): Transfer[] {
  const creditors = balances
    .filter((b) => b.netMinor > 0)
    .map((b) => ({ id: b.friendId, name: b.name, amount: b.netMinor }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

  const debtors = balances
    .filter((b) => b.netMinor < 0)
    .map((b) => ({ id: b.friendId, name: b.name, amount: -b.netMinor }))
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

  const transfers: Transfer[] = [];
  let transferIndex = 0;

  // Pass 1: Exact matches reduce transfer count when subsets cancel directly
  for (const debtor of debtors) {
    if (debtor.amount === 0) continue;
    const exactCreditor = creditors.find((c) => c.amount === debtor.amount);
    if (exactCreditor) {
      transfers.push({
        id: `tx-${transferIndex++}-${debtor.id}-${exactCreditor.id}`,
        fromId: debtor.id,
        fromName: debtor.name,
        toId: exactCreditor.id,
        toName: exactCreditor.name,
        amountMinor: debtor.amount,
      });
      debtor.amount = 0;
      exactCreditor.amount = 0;
    }
  }

  // Pass 2: Greedy largest-to-largest settlement for remaining balances
  let activeDebtors = debtors
    .filter((d) => d.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  let activeCreditors = creditors
    .filter((c) => c.amount > 0)
    .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));

  while (activeDebtors.length > 0 && activeCreditors.length > 0) {
    const debtor = activeDebtors[0];
    const creditor = activeCreditors[0];
    const settleAmount = Math.min(debtor.amount, creditor.amount);

    transfers.push({
      id: `tx-${transferIndex++}-${debtor.id}-${creditor.id}`,
      fromId: debtor.id,
      fromName: debtor.name,
      toId: creditor.id,
      toName: creditor.name,
      amountMinor: settleAmount,
    });

    debtor.amount -= settleAmount;
    creditor.amount -= settleAmount;

    activeDebtors = activeDebtors
      .filter((d) => d.amount > 0)
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
    activeCreditors = activeCreditors
      .filter((c) => c.amount > 0)
      .sort((a, b) => b.amount - a.amount || a.name.localeCompare(b.name));
  }

  return transfers;
}

export function computeTripSpendMinor(expenses: Expense[]): number {
  return expenses
    .filter((e) => !e.isSettlement)
    .reduce((sum, e) => sum + getSignedExpenseAmountMinor(e), 0);
}

export function computeTripRefundTotalMinor(expenses: Expense[]): number {
  return expenses
    .filter((e) => !e.isSettlement && Boolean(e.isRefund))
    .reduce((sum, e) => sum + Math.max(0, Math.round(e.amountMinor)), 0);
}

export function computeCategoryBreakdown(expenses: Expense[]): CategorySummary[] {
  const tripExpenses = expenses.filter((e) => !e.isSettlement);
  const total = tripExpenses.reduce((sum, e) => sum + getSignedExpenseAmountMinor(e), 0);

  return CATEGORY_ORDER.map((category) => {
    const items = tripExpenses.filter((e) => e.category === category);
    const catTotal = items.reduce((sum, e) => sum + getSignedExpenseAmountMinor(e), 0);
    return {
      category,
      label: CATEGORY_LABELS[category],
      totalMinor: catTotal,
      count: items.length,
      percent: total > 0 && catTotal > 0 ? Math.round((catTotal / total) * 100) : 0,
    };
  });
}

export function buildSettlementSummaryText(
  trip: TripState,
  balances: PersonBalance[],
  transfers: Transfer[],
): string {
  const tripExpenses = trip.expenses.filter((e) => !e.isSettlement);
  const refundCount = tripExpenses.filter((e) => Boolean(e.isRefund)).length;
  const totalMinor = computeTripSpendMinor(trip.expenses);

  const lines: string[] = [
    `${trip.tripName} — Expense Settlement Summary`,
    `Total Trip Spend: ${formatMinorUnits(totalMinor, trip.currency)} (${tripExpenses.length} entries${refundCount > 0 ? `, incl. ${refundCount} ${refundCount === 1 ? 'refund' : 'refunds'}` : ''})`,
    '',
    'Per-Person Balances:',
    ...balances.map((b) => {
      const status =
        b.netMinor > 0
          ? `gets back ${formatMinorUnits(b.netMinor, trip.currency)}`
          : b.netMinor < 0
            ? `owes ${formatMinorUnits(-b.netMinor, trip.currency)}`
            : 'settled';
      return `- ${b.name}: paid ${formatMinorUnits(b.paidTripMinor, trip.currency)}, share ${formatMinorUnits(b.shareTripMinor, trip.currency)} (${status})`;
    }),
    '',
    transfers.length > 0
      ? `Minimum Transfers to Settle (${transfers.length}):`
      : 'All balances are settled!',
    ...transfers.map(
      (t, i) => `${i + 1}. ${t.fromName} -> ${t.toName}: ${formatMinorUnits(t.amountMinor, trip.currency)}`,
    ),
  ];

  return lines.join('\n');
}

export function filterTripExpenses(
  tripExpenses: Expense[],
  friends: Friend[],
  categoryFilter: 'all' | ExpenseCategory,
  searchQuery: string,
  tagFilter: string | null = null,
): Expense[] {
  const friendMap = new Map<string, string>();
  for (const f of friends) {
    friendMap.set(f.id, f.name);
  }

  const normalizedTagFilter = tagFilter
    ? tagFilter.trim().replace(/^#+/, '').toLowerCase()
    : null;
  const query = searchQuery.trim().toLowerCase();
  const normalizedTagQuery = query.replace(/^#+/, '');
  return tripExpenses.filter((exp) => {
    if (exp.isSettlement) return false;
    if (categoryFilter !== 'all' && exp.category !== categoryFilter) {
      return false;
    }
    if (normalizedTagFilter) {
      const hasTag = (exp.tags ?? []).some(
        (tag) => tag.trim().replace(/^#+/, '').toLowerCase() === normalizedTagFilter,
      );
      if (!hasTag) return false;
    }
    if (!query) return true;

    const payerMatch = Object.keys(getExpensePayerSharesMinor(exp)).some((id) =>
      (friendMap.get(id) ?? '').toLowerCase().includes(query),
    );
    const catLabel = CATEGORY_LABELS[exp.category].toLowerCase();
    const participantMatch = exp.participantIds.some((id) =>
      (friendMap.get(id) ?? '').toLowerCase().includes(query),
    );
    const tagMatch = (exp.tags ?? []).some((tag) => {
      const lower = tag.toLowerCase();
      return (
        lower.includes(query) ||
        (normalizedTagQuery.length > 0 &&
          (lower.includes(normalizedTagQuery) || `#${lower}`.includes(query)))
      );
    });
    const commentMatch = (exp.comments ?? []).some(
      (cmt) =>
        cmt.body.toLowerCase().includes(query) ||
        (friendMap.get(cmt.authorId) ?? cmt.authorName ?? '')
          .toLowerCase()
          .includes(query),
    );

    const recurrenceText = exp.recurringFrequency
      ? `recurring ${exp.recurringFrequency}`
      : '';
    const locationText = exp.location
      ? [
          exp.location.label,
          exp.location.city,
          exp.location.country,
          exp.location.countryCode,
          exp.location.address,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
      : '';

    return (
      exp.description.toLowerCase().includes(query) ||
      payerMatch ||
      catLabel.includes(query) ||
      recurrenceText.includes(query) ||
      locationText.includes(query) ||
      participantMatch ||
      tagMatch ||
      commentMatch
    );
  });
}

export interface SpendingTrend {
  deltaMinor: number;
  previousTotalMinor: number;
  percentChange: number | null;
  direction: 'up' | 'down' | 'flat';
  comparisonLabel: string;
}

export interface DailySpendBaseline {
  date: string; // YYYY-MM-DD
  totalMinor: number;
}

/**
 * Computes how much total trip spend has increased or decreased compared to the previous day.
 * Uses a persisted prior-day baseline when available (capturing both increases and decreases),
 * and falls back to comparing the latest active expense day against cumulative spend prior to it.
 */
export function computeSpendingTrend(
  expenses: Expense[],
  todayDateStr: string,
  previousBaseline?: DailySpendBaseline | null,
): SpendingTrend {
  const tripExpenses = expenses.filter((e) => !e.isSettlement);
  const currentTotalMinor = tripExpenses.reduce(
    (sum, e) => sum + getSignedExpenseAmountMinor(e),
    0,
  );

  let previousTotalMinor = 0;
  let comparisonLabel = 'since previous day';

  if (previousBaseline && previousBaseline.date < todayDateStr) {
    previousTotalMinor = previousBaseline.totalMinor;
    comparisonLabel = 'since previous day';
  } else if (tripExpenses.length === 0) {
    return {
      deltaMinor: 0,
      previousTotalMinor: 0,
      percentChange: null,
      direction: 'flat',
      comparisonLabel: 'since previous day',
    };
  } else {
    const latestDate = tripExpenses.reduce(
      (max, e) => (e.date > max ? e.date : max),
      tripExpenses[0].date,
    );
    previousTotalMinor = tripExpenses
      .filter((e) => e.date < latestDate)
      .reduce((sum, e) => sum + getSignedExpenseAmountMinor(e), 0);
    comparisonLabel = latestDate === todayDateStr ? 'since previous day' : 'vs prior day';
  }

  const deltaMinor = currentTotalMinor - previousTotalMinor;
  const direction: SpendingTrend['direction'] =
    deltaMinor > 0 ? 'up' : deltaMinor < 0 ? 'down' : 'flat';
  const percentChange =
    previousTotalMinor > 0
      ? Number(((deltaMinor / previousTotalMinor) * 100).toFixed(1))
      : null;

  return {
    deltaMinor,
    previousTotalMinor,
    percentChange,
    direction,
    comparisonLabel,
  };
}

