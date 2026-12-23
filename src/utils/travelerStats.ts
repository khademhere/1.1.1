import type {
  Expense,
  ExpenseCategory,
  Friend,
  PersonBalance,
} from '../types/trip';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  computeExpenseShares,
  getExpensePayerSharesMinor,
  getExpenseSign,
} from './settlement';

export interface TravelerCategoryStat {
  category: ExpenseCategory;
  label: string;
  shareMinor: number;
  paidMinor: number;
  percentOfPersonalSpend: number;
  receiptCount: number;
}

export interface TravelerSpendProfile {
  friendId: string;
  name: string;
  paidTripMinor: number;
  shareTripMinor: number;
  netMinor: number;
  paidCount: number;
  involvedCount: number;
  vsGroupAvgMinor: number;
  vsGroupAvgPercent: number | null;
  topCategory: TravelerCategoryStat | null;
  largestExpense: {
    id: string;
    description: string;
    personalShareMinor: number;
    date: string;
  } | null;
  categoryStats: TravelerCategoryStat[];
}

export interface TravelerSpendSummary {
  groupAvgShareMinor: number;
  profiles: TravelerSpendProfile[];
}

export function computeTravelerSpendStats(
  friends: Friend[],
  expenses: Expense[],
  balances: PersonBalance[],
): TravelerSpendSummary {
  const friendOrderIds = friends.map((f) => f.id);
  const balanceMap = new Map(balances.map((b) => [b.friendId, b]));
  const tripExpenses = expenses.filter((e) => !e.isSettlement);

  const totalGroupShareMinor = balances.reduce(
    (sum, b) => sum + b.shareTripMinor,
    0,
  );
  const groupAvgShareMinor =
    friends.length > 0 ? Math.round(totalGroupShareMinor / friends.length) : 0;

  // Precompute exact per-expense shares once
  const sharesByExpense = tripExpenses.map((exp) => ({
    expense: exp,
    shares: computeExpenseShares(exp, friendOrderIds),
  }));

  const profiles: TravelerSpendProfile[] = friends.map((friend) => {
    const balance = balanceMap.get(friend.id);
    const paidTripMinor = balance?.paidTripMinor ?? 0;
    const shareTripMinor = balance?.shareTripMinor ?? 0;
    const netMinor = balance?.netMinor ?? 0;

    let paidCount = 0;
    let involvedCount = 0;
    let largestExpense: TravelerSpendProfile['largestExpense'] = null;

    const categoryAccum = new Map<
      ExpenseCategory,
      { shareMinor: number; paidMinor: number; receiptCount: number }
    >();
    for (const cat of CATEGORY_ORDER) {
      categoryAccum.set(cat, { shareMinor: 0, paidMinor: 0, receiptCount: 0 });
    }

    for (const { expense, shares } of sharesByExpense) {
      const sign = getExpenseSign(expense);
      const personalShare = shares[friend.id] ?? 0;
      const payerShares = getExpensePayerSharesMinor(expense);
      const paidByFriendMinor = payerShares[friend.id] ?? 0;
      const isPayer = paidByFriendMinor > 0;
      const isParticipant = personalShare > 0 || expense.participantIds.includes(friend.id);

      const catEntry = categoryAccum.get(expense.category)!;

      if (isPayer) {
        if (!expense.isRefund) paidCount += 1;
        catEntry.paidMinor += paidByFriendMinor * sign;
      }

      if (isParticipant) {
        involvedCount += 1;
        catEntry.shareMinor += personalShare * sign;
        if (personalShare > 0 || isPayer) {
          catEntry.receiptCount += 1;
        }
      } else if (isPayer) {
        catEntry.receiptCount += 1;
      }

      if (
        !expense.isRefund &&
        personalShare > 0 &&
        (!largestExpense || personalShare > largestExpense.personalShareMinor)
      ) {
        largestExpense = {
          id: expense.id,
          description: expense.description,
          personalShareMinor: personalShare,
          date: expense.date,
        };
      }
    }

    const categoryStats: TravelerCategoryStat[] = CATEGORY_ORDER.map((category) => {
      const raw = categoryAccum.get(category)!;
      return {
        category,
        label: CATEGORY_LABELS[category],
        shareMinor: raw.shareMinor,
        paidMinor: raw.paidMinor,
        percentOfPersonalSpend:
          shareTripMinor > 0
            ? Math.round((raw.shareMinor / shareTripMinor) * 100)
            : 0,
        receiptCount: raw.receiptCount,
      };
    });

    const nonZeroCategories = categoryStats
      .filter((c) => c.shareMinor > 0)
      .sort((a, b) => b.shareMinor - a.shareMinor);
    const topCategory = nonZeroCategories[0] ?? null;

    const vsGroupAvgMinor = shareTripMinor - groupAvgShareMinor;
    const vsGroupAvgPercent =
      groupAvgShareMinor > 0
        ? Math.round((vsGroupAvgMinor / groupAvgShareMinor) * 100)
        : null;

    return {
      friendId: friend.id,
      name: friend.name,
      paidTripMinor,
      shareTripMinor,
      netMinor,
      paidCount,
      involvedCount,
      vsGroupAvgMinor,
      vsGroupAvgPercent,
      topCategory,
      largestExpense,
      categoryStats,
    };
  });

  return {
    groupAvgShareMinor,
    profiles,
  };
}
