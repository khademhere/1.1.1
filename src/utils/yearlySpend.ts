import type {
  CurrencyCode,
  ExpenseCategory,
  TripLibraryState,
} from '../types/trip';
import { getCurrencyConfig } from './currency';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  getSignedExpenseAmountMinor,
} from './settlement';

export const DEFAULT_RATES_PER_USD: Record<CurrencyCode, number> = {
  USD: 1,
  EUR: 0.92,
  GBP: 0.79,
  JPY: 152,
  CAD: 1.38,
  AUD: 1.52,
};

const MONTH_LABELS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_SHORT_LABELS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export interface YearlyMonthBucket {
  monthIndex: number; // 0..11
  label: string;
  shortLabel: string;
  totalMinor: number; // signed net spend converted to targetCurrency
  refundMinor: number; // positive total of refunds converted to targetCurrency
  receiptCount: number;
  tripCount: number;
  tripNames: string[];
}

export interface YearlyCategoryRow {
  category: ExpenseCategory;
  label: string;
  totalMinor: number;
  percent: number;
  receiptCount: number;
}

export interface YearlyTripContribution {
  tripId: string;
  tripName: string;
  originalCurrency: CurrencyCode;
  originalSpendMinor: number;
  convertedSpendMinor: number;
  receiptCount: number;
  isLocked: boolean;
}

export interface YearlySpendSummary {
  year: number;
  availableYears: number[];
  targetCurrency: CurrencyCode;
  totalSpendMinor: number;
  grossSpendMinor: number;
  refundTotalMinor: number;
  avgMonthlyMinor: number;
  avgActiveMonthMinor: number;
  activeMonthCount: number;
  tripCount: number;
  receiptCount: number;
  topMonth: YearlyMonthBucket | null;
  months: YearlyMonthBucket[];
  categoryBreakdown: YearlyCategoryRow[];
  tripContributions: YearlyTripContribution[];
  usedFxConversion: boolean;
}

export function convertMinorBetweenCurrencies(
  amountMinor: number,
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  ratesPerUsd: Record<CurrencyCode, number> = DEFAULT_RATES_PER_USD,
): number {
  if (fromCurrency === toCurrency || amountMinor === 0) return amountMinor;
  const fromRate = ratesPerUsd[fromCurrency] || 1;
  const toRate = ratesPerUsd[toCurrency] || 1;
  const fromDec = getCurrencyConfig(fromCurrency).decimals;
  const toDec = getCurrencyConfig(toCurrency).decimals;
  const fromMajor = amountMinor / (fromDec === 0 ? 1 : 100);
  const usdMajor = fromMajor / fromRate;
  const toMajor = usdMajor * toRate;
  return Math.round(toMajor * (toDec === 0 ? 1 : 100));
}

function parseIsoYearMonth(dateStr: string): { year: number; monthIndex: number } | null {
  const match = /^(\d{4})-(\d{2})-\d{2}/.exec(dateStr.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const monthIndex = Number(match[2]) - 1;
  if (!Number.isInteger(year) || monthIndex < 0 || monthIndex > 11) return null;
  return { year, monthIndex };
}

export function collectAvailableSpendYears(
  library: TripLibraryState,
  options?: { includeLocked?: boolean; fallbackYear?: number },
): number[] {
  const includeLocked = options?.includeLocked ?? true;
  const years = new Set<number>();
  for (const entry of library.trips) {
    if (!includeLocked && entry.trip.isLocked) continue;
    for (const exp of entry.trip.expenses) {
      if (exp.isSettlement) continue;
      const ym = parseIsoYearMonth(exp.date);
      if (ym) years.add(ym.year);
    }
  }
  if (years.size === 0) {
    years.add(options?.fallbackYear ?? new Date().getFullYear());
  }
  return Array.from(years).sort((a, b) => b - a);
}

export function computeYearlySpendSummary(
  library: TripLibraryState,
  options: {
    year: number;
    targetCurrency: CurrencyCode;
    includeLocked?: boolean;
    ratesPerUsd?: Record<CurrencyCode, number>;
  },
): YearlySpendSummary {
  const includeLocked = options.includeLocked ?? true;
  const rates = options.ratesPerUsd ?? DEFAULT_RATES_PER_USD;
  const availableYears = collectAvailableSpendYears(library, {
    includeLocked,
    fallbackYear: options.year,
  });

  const months: YearlyMonthBucket[] = MONTH_LABELS.map((label, idx) => ({
    monthIndex: idx,
    label,
    shortLabel: MONTH_SHORT_LABELS[idx],
    totalMinor: 0,
    refundMinor: 0,
    receiptCount: 0,
    tripCount: 0,
    tripNames: [],
  }));
  const monthTripSets: Set<string>[] = Array.from({ length: 12 }, () => new Set());
  const monthTripNames: Map<string, string>[] = Array.from(
    { length: 12 },
    () => new Map(),
  );

  const catTotals: Record<ExpenseCategory, number> = {
    lodging: 0,
    meals: 0,
    transit: 0,
    other: 0,
  };
  const catCounts: Record<ExpenseCategory, number> = {
    lodging: 0,
    meals: 0,
    transit: 0,
    other: 0,
  };

  let totalSpendMinor = 0;
  let grossSpendMinor = 0;
  let refundTotalMinor = 0;
  let receiptCount = 0;
  let usedFxConversion = false;

  const tripContributions: YearlyTripContribution[] = [];

  for (const entry of library.trips) {
    if (!includeLocked && entry.trip.isLocked) continue;

    let tripOriginalMinor = 0;
    let tripConvertedMinor = 0;
    let tripReceipts = 0;

    for (const exp of entry.trip.expenses) {
      if (exp.isSettlement) continue;
      const ym = parseIsoYearMonth(exp.date);
      if (!ym || ym.year !== options.year) continue;

      if (entry.trip.currency !== options.targetCurrency) {
        usedFxConversion = true;
      }

      const signedOrig = getSignedExpenseAmountMinor(exp);
      const signedConverted = convertMinorBetweenCurrencies(
        signedOrig,
        entry.trip.currency,
        options.targetCurrency,
        rates,
      );

      tripOriginalMinor += signedOrig;
      tripConvertedMinor += signedConverted;
      tripReceipts += 1;
      receiptCount += 1;
      totalSpendMinor += signedConverted;

      if (exp.isRefund) {
        const refundConverted = Math.abs(signedConverted);
        refundTotalMinor += refundConverted;
        months[ym.monthIndex].refundMinor += refundConverted;
      } else {
        grossSpendMinor += signedConverted;
      }

      months[ym.monthIndex].totalMinor += signedConverted;
      months[ym.monthIndex].receiptCount += 1;
      monthTripSets[ym.monthIndex].add(entry.id);
      monthTripNames[ym.monthIndex].set(entry.id, entry.trip.tripName);

      catTotals[exp.category] += signedConverted;
      catCounts[exp.category] += 1;
    }

    if (tripReceipts > 0) {
      tripContributions.push({
        tripId: entry.id,
        tripName: entry.trip.tripName,
        originalCurrency: entry.trip.currency,
        originalSpendMinor: tripOriginalMinor,
        convertedSpendMinor: tripConvertedMinor,
        receiptCount: tripReceipts,
        isLocked: Boolean(entry.trip.isLocked),
      });
    }
  }

  for (let i = 0; i < 12; i += 1) {
    months[i].tripCount = monthTripSets[i].size;
    months[i].tripNames = Array.from(monthTripNames[i].values());
  }

  const activeMonths = months.filter((m) => m.receiptCount > 0);
  const activeMonthCount = activeMonths.length;
  const topMonth =
    activeMonths.length > 0
      ? [...activeMonths].sort((a, b) => b.totalMinor - a.totalMinor)[0]
      : null;

  const positiveCatSum = CATEGORY_ORDER.reduce(
    (sum, cat) => sum + Math.max(0, catTotals[cat]),
    0,
  );
  const categoryBreakdown: YearlyCategoryRow[] = CATEGORY_ORDER.map((category) => {
    const total = catTotals[category];
    const percent =
      positiveCatSum > 0
        ? Math.round((Math.max(0, total) / positiveCatSum) * 100)
        : 0;
    return {
      category,
      label: CATEGORY_LABELS[category],
      totalMinor: total,
      percent,
      receiptCount: catCounts[category],
    };
  })
    .filter((row) => row.receiptCount > 0)
    .sort((a, b) => b.totalMinor - a.totalMinor);

  tripContributions.sort((a, b) => b.convertedSpendMinor - a.convertedSpendMinor);

  return {
    year: options.year,
    availableYears,
    targetCurrency: options.targetCurrency,
    totalSpendMinor,
    grossSpendMinor,
    refundTotalMinor,
    avgMonthlyMinor: Math.round(totalSpendMinor / 12),
    avgActiveMonthMinor:
      activeMonthCount > 0 ? Math.round(totalSpendMinor / activeMonthCount) : 0,
    activeMonthCount,
    tripCount: tripContributions.length,
    receiptCount,
    topMonth,
    months,
    categoryBreakdown,
    tripContributions,
    usedFxConversion,
  };
}
