import type { CurrencyCode, Expense } from '../types/trip';
import { getCurrencyConfig } from './currency';
import {
  addDaysIso,
  computeTripDurationDays,
  formatShortIsoDate,
  isValidTripDate,
} from './recurring';
import { getSignedExpenseAmountMinor } from './settlement';

export const MAX_CONTINUOUS_DAILY_BARS = 62;

export interface DailySpendPoint {
  date: string; // YYYY-MM-DD
  shortLabel: string; // e.g. "Nov 14"
  totalMinor: number;
  receiptCount: number;
}

export interface DailySpendSeries {
  points: DailySpendPoint[];
  totalMinor: number;
  maxDayMinor: number;
  peakDay: DailySpendPoint | null;
  activeDayCount: number;
  avgPerTripDayMinor: number;
  avgPerActiveDayMinor: number;
  isSparse: boolean; // True when range exceeds MAX_CONTINUOUS_DAILY_BARS
}

/**
 * Aggregates non-settlement trip expenses into a daily spending series.
 * Includes zero-spend days when the date window is <= 62 days so consumption
 * gaps and spikes across the trip timeline are visually clear.
 */
export function computeDailySpendingSeries(
  expenses: Expense[],
  tripStartDate?: string,
  tripEndDate?: string,
): DailySpendSeries {
  const tripExpenses = expenses.filter(
    (e) => !e.isSettlement && isValidTripDate(e.date),
  );

  const byDate = new Map<string, { totalMinor: number; receiptCount: number }>();
  let totalMinor = 0;

  for (const exp of tripExpenses) {
    const signedAmount = getSignedExpenseAmountMinor(exp);
    const existing = byDate.get(exp.date);
    if (existing) {
      existing.totalMinor += signedAmount;
      existing.receiptCount += 1;
    } else {
      byDate.set(exp.date, { totalMinor: signedAmount, receiptCount: 1 });
    }
    totalMinor += signedAmount;
  }

  const activeDates = Array.from(byDate.keys()).sort();

  if (activeDates.length === 0) {
    return {
      points: [],
      totalMinor: 0,
      maxDayMinor: 0,
      peakDay: null,
      activeDayCount: 0,
      avgPerTripDayMinor: 0,
      avgPerActiveDayMinor: 0,
      isSparse: false,
    };
  }

  let spanStart = activeDates[0];
  let spanEnd = activeDates[activeDates.length - 1];

  if (isValidTripDate(tripStartDate) && tripStartDate < spanStart) {
    spanStart = tripStartDate;
  }
  if (isValidTripDate(tripEndDate) && tripEndDate > spanEnd) {
    spanEnd = tripEndDate;
  }

  const spanDays = computeTripDurationDays(spanStart, spanEnd);
  const isSparse = spanDays === 0 || spanDays > MAX_CONTINUOUS_DAILY_BARS;

  const datesToRender: string[] = [];
  if (isSparse) {
    datesToRender.push(...activeDates);
  } else {
    for (let i = 0; i < spanDays; i += 1) {
      datesToRender.push(addDaysIso(spanStart, i));
    }
  }

  const points: DailySpendPoint[] = datesToRender.map((date) => {
    const bucket = byDate.get(date);
    return {
      date,
      shortLabel: formatShortIsoDate(date, false),
      totalMinor: bucket?.totalMinor ?? 0,
      receiptCount: bucket?.receiptCount ?? 0,
    };
  });

  let maxDayMinor = 0;
  let peakDay: DailySpendPoint | null = null;
  for (const pt of points) {
    if (pt.totalMinor > maxDayMinor) {
      maxDayMinor = pt.totalMinor;
      peakDay = pt;
    }
  }

  const activeDayCount = activeDates.length;
  const avgPerTripDayMinor =
    points.length > 0 ? Math.round(totalMinor / points.length) : 0;
  const avgPerActiveDayMinor =
    activeDayCount > 0 ? Math.round(totalMinor / activeDayCount) : 0;

  return {
    points,
    totalMinor,
    maxDayMinor,
    peakDay,
    activeDayCount,
    avgPerTripDayMinor,
    avgPerActiveDayMinor,
    isSparse,
  };
}

/**
 * Formats compact Y-axis ticks for the daily spending bar chart (e.g. $0, $500, $1.2k, ¥15k).
 */
export function formatCompactCurrencyTick(
  amountMinor: number,
  currency: CurrencyCode,
): string {
  const { symbol, decimals } = getCurrencyConfig(currency);
  const major = decimals === 0 ? amountMinor : amountMinor / 100;

  if (major === 0) return `${symbol}0`;
  if (major >= 1_000_000) {
    const val = major / 1_000_000;
    return `${symbol}${Number(val.toFixed(1))}M`;
  }
  if (major >= 1_000) {
    const val = major / 1_000;
    return `${symbol}${val % 1 === 0 ? val.toFixed(0) : Number(val.toFixed(1))}k`;
  }
  if (major < 10 && decimals > 0 && major % 1 !== 0) {
    return `${symbol}${major.toFixed(1)}`;
  }
  return `${symbol}${Math.round(major)}`;
}
