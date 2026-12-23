import type {
  CategorySummary,
  CurrencyCode,
  PersonBalance,
  Transfer,
  TripState,
} from '../types/trip';
import { computeBudgetStatus, formatBudgetPercent } from './budget';
import { formatMinorUnits, formatSignedMinorUnits } from './currency';
import { computeTripDurationDays, formatTripDateRange } from './recurring';
import {
  computeCategoryBreakdown,
  computeMinimumTransfers,
  computePersonBalances,
  computeTripSpendMinor,
  formatExpensePayersLabel,
} from './settlement';

export interface TripRecapBiggestExpense {
  description: string;
  amountMinor: number;
  payerName: string;
  date: string;
}

export interface TripRecapTopPayer {
  name: string;
  paidMinor: number;
  sharePercent: number;
}

export interface TripRecapBudgetSummary {
  limitMinor: number;
  usedPercent: number;
  isExceeded: boolean;
  deltaMinor: number; // positive = under budget remaining, negative = over budget
}

export interface TripRecapData {
  tripName: string;
  dateRange: string;
  durationDays: number;
  currency: CurrencyCode;
  totalSpendMinor: number;
  avgPerPersonMinor: number;
  avgPerDayMinor: number;
  receiptCount: number;
  refundCount: number;
  refundTotalMinor: number;
  travelerCount: number;
  settlementCount: number;
  remainingTransferCount: number;
  isAllSettled: boolean;
  topCategory: CategorySummary | null;
  categoryRows: CategorySummary[];
  biggestExpense: TripRecapBiggestExpense | null;
  topPayer: TripRecapTopPayer | null;
  budgetSummary: TripRecapBudgetSummary | null;
  travelerRows: PersonBalance[];
  transfers: Transfer[];
}

export function computeTripRecap(trip: TripState): TripRecapData {
  const manualOrRecurring = trip.expenses.filter((e) => !e.isSettlement);
  const settlements = trip.expenses.filter((e) => e.isSettlement);
  const totalSpendMinor = computeTripSpendMinor(trip.expenses);
  const travelerCount = trip.friends.length;
  const avgPerPersonMinor =
    travelerCount > 0 ? Math.round(totalSpendMinor / travelerCount) : 0;

  const startDate = trip.startDate ?? '';
  const endDate = trip.endDate ?? '';
  const durationDays =
    startDate && endDate ? Math.max(1, computeTripDurationDays(startDate, endDate)) : 1;
  const dateRange =
    startDate && endDate ? formatTripDateRange(startDate, endDate) : 'Flexible dates';
  const avgPerDayMinor = Math.round(totalSpendMinor / durationDays);

  const categoryBreakdown = computeCategoryBreakdown(trip.expenses);
  const categoryRows = categoryBreakdown
    .filter((c) => c.totalMinor > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);
  const topCategory = categoryRows[0] ?? null;

  const friendMap = new Map(trip.friends.map((f) => [f.id, f.name]));
  let biggestExpense: TripRecapBiggestExpense | null = null;
  let refundCount = 0;
  let refundTotalMinor = 0;
  for (const exp of manualOrRecurring) {
    if (exp.isRefund) {
      refundCount += 1;
      refundTotalMinor += exp.amountMinor;
      continue;
    }
    if (!biggestExpense || exp.amountMinor > biggestExpense.amountMinor) {
      biggestExpense = {
        description: exp.description,
        amountMinor: exp.amountMinor,
        payerName: formatExpensePayersLabel(exp, friendMap, null, trip.currency),
        date: exp.date,
      };
    }
  }

  const balances = computePersonBalances(trip.friends, trip.expenses);
  const transfers = computeMinimumTransfers(balances);
  const travelerRows = [...balances].sort((a, b) => b.netMinor - a.netMinor);

  const sortedByPaid = [...balances].sort(
    (a, b) => b.paidTripMinor - a.paidTripMinor,
  );
  const topPayerBal = sortedByPaid[0];
  const topPayer: TripRecapTopPayer | null =
    topPayerBal && topPayerBal.paidTripMinor > 0
      ? {
          name: topPayerBal.name,
          paidMinor: topPayerBal.paidTripMinor,
          sharePercent:
            totalSpendMinor > 0
              ? Math.round((topPayerBal.paidTripMinor / totalSpendMinor) * 100)
              : 0,
        }
      : null;

  const budgetStatus = computeBudgetStatus(totalSpendMinor, trip.budgetLimitMinor);
  const budgetSummary: TripRecapBudgetSummary | null =
    budgetStatus.hasLimit && budgetStatus.limitMinor
      ? {
          limitMinor: budgetStatus.limitMinor,
          usedPercent: budgetStatus.percentUsed,
          isExceeded: budgetStatus.level === 'exceeded',
          deltaMinor: budgetStatus.limitMinor - totalSpendMinor,
        }
      : null;

  return {
    tripName: trip.tripName,
    dateRange,
    durationDays,
    currency: trip.currency,
    totalSpendMinor,
    avgPerPersonMinor,
    avgPerDayMinor,
    receiptCount: manualOrRecurring.length,
    refundCount,
    refundTotalMinor,
    travelerCount,
    settlementCount: settlements.length,
    remainingTransferCount: transfers.length,
    isAllSettled: transfers.length === 0 && manualOrRecurring.length > 0,
    topCategory,
    categoryRows,
    biggestExpense,
    topPayer,
    budgetSummary,
    travelerRows,
    transfers,
  };
}

export function buildTripRecapText(recap: TripRecapData): string {
  const lines: string[] = [];
  lines.push(`${recap.tripName} — Trip Wrap-Up`);
  lines.push(
    `${recap.dateRange} · ${recap.travelerCount} ${recap.travelerCount === 1 ? 'traveler' : 'travelers'} · ${recap.receiptCount} ${recap.receiptCount === 1 ? 'receipt' : 'receipts'}`,
  );
  lines.push('');
  lines.push(
    `Total spend: ${formatMinorUnits(recap.totalSpendMinor, recap.currency)} (${formatMinorUnits(recap.avgPerPersonMinor, recap.currency)}/person · ${formatMinorUnits(recap.avgPerDayMinor, recap.currency)}/day)${recap.refundTotalMinor > 0 ? ` · includes ${formatMinorUnits(recap.refundTotalMinor, recap.currency)} in refunds` : ''}`,
  );

  if (recap.budgetSummary) {
    const absDelta = formatMinorUnits(
      Math.abs(recap.budgetSummary.deltaMinor),
      recap.currency,
    );
    const budgetState = recap.budgetSummary.isExceeded
      ? `${absDelta} over cap`
      : `${absDelta} under cap`;
    lines.push(
      `Budget: ${formatBudgetPercent(recap.budgetSummary.usedPercent)} of ${formatMinorUnits(recap.budgetSummary.limitMinor, recap.currency)} (${budgetState})`,
    );
  }

  if (recap.topCategory) {
    lines.push(
      `Top category: ${recap.topCategory.label} — ${formatMinorUnits(recap.topCategory.totalMinor, recap.currency)} (${recap.topCategory.percent}%)`,
    );
  }

  if (recap.biggestExpense) {
    lines.push(
      `Biggest receipt: ${recap.biggestExpense.description} — ${formatMinorUnits(recap.biggestExpense.amountMinor, recap.currency)} (paid by ${recap.biggestExpense.payerName})`,
    );
  }

  if (recap.topPayer) {
    lines.push(
      `Top payer: ${recap.topPayer.name} — ${formatMinorUnits(recap.topPayer.paidMinor, recap.currency)} (${recap.topPayer.sharePercent}%)`,
    );
  }

  if (recap.travelerRows.length > 0) {
    lines.push('');
    lines.push('Net Balances:');
    for (const row of recap.travelerRows) {
      const label =
        row.netMinor === 0
          ? 'Settled'
          : formatSignedMinorUnits(row.netMinor, recap.currency);
      lines.push(`- ${row.name}: ${label}`);
    }
  }

  if (recap.transfers.length > 0) {
    lines.push('');
    lines.push('To Settle Up:');
    for (const tx of recap.transfers) {
      lines.push(
        `- ${tx.fromName} → ${tx.toName}: ${formatMinorUnits(tx.amountMinor, recap.currency)}`,
      );
    }
  } else if (recap.isAllSettled) {
    lines.push('');
    lines.push('Status: Everyone is completely settled up.');
  }

  return lines.join('\n');
}
