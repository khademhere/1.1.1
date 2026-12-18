import type {
  CategorySummary,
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
 * Computes live per-person balances across all trip expenses and recorded settlements.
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
    const payer = map.get(expense.paidById);
    const shares = computeExpenseShares(expense, friendOrderIds);
    const shareTotal = Object.values(shares).reduce((acc, v) => acc + v, 0);

    // Guard against orphaned expenses whose payer or all participants are missing
    if (!payer || shareTotal !== expense.amountMinor) {
      continue;
    }

    if (expense.isSettlement) {
      payer.settledOutMinor += expense.amountMinor;
      payer.netMinor += expense.amountMinor;

      for (const [participantId, shareMinor] of Object.entries(shares)) {
        const participant = map.get(participantId);
        if (participant) {
          participant.settledInMinor += shareMinor;
          participant.netMinor -= shareMinor;
        }
      }
    } else {
      payer.paidTripMinor += expense.amountMinor;
      payer.netMinor += expense.amountMinor;

      const involvedSet = new Set<string>([expense.paidById]);
      for (const [participantId, shareMinor] of Object.entries(shares)) {
        const participant = map.get(participantId);
        if (participant) {
          participant.shareTripMinor += shareMinor;
          participant.netMinor -= shareMinor;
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
    .reduce((sum, e) => sum + e.amountMinor, 0);
}

export function computeCategoryBreakdown(expenses: Expense[]): CategorySummary[] {
  const tripExpenses = expenses.filter((e) => !e.isSettlement);
  const total = tripExpenses.reduce((sum, e) => sum + e.amountMinor, 0);

  return CATEGORY_ORDER.map((category) => {
    const items = tripExpenses.filter((e) => e.category === category);
    const catTotal = items.reduce((sum, e) => sum + e.amountMinor, 0);
    return {
      category,
      label: CATEGORY_LABELS[category],
      totalMinor: catTotal,
      count: items.length,
      percent: total > 0 ? Math.round((catTotal / total) * 100) : 0,
    };
  });
}

export function buildSettlementSummaryText(
  trip: TripState,
  balances: PersonBalance[],
  transfers: Transfer[],
): string {
  const tripExpenses = trip.expenses.filter((e) => !e.isSettlement);
  const totalMinor = computeTripSpendMinor(trip.expenses);

  const lines: string[] = [
    `${trip.tripName} — Expense Settlement Summary`,
    `Total Trip Spend: ${formatMinorUnits(totalMinor, trip.currency)} (${tripExpenses.length} receipts)`,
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

    const payerName = (friendMap.get(exp.paidById) ?? '').toLowerCase();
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

    return (
      exp.description.toLowerCase().includes(query) ||
      payerName.includes(query) ||
      catLabel.includes(query) ||
      recurrenceText.includes(query) ||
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
  const currentTotalMinor = tripExpenses.reduce((sum, e) => sum + e.amountMinor, 0);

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
      .reduce((sum, e) => sum + e.amountMinor, 0);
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

