import type {
  Expense,
  RecurrenceFrequency,
  RecurringExpense,
} from '../types/trip';

export const MAX_RECURRING_OCCURRENCES = 120;

export const FREQUENCY_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'Weekly',
  monthly: 'Monthly',
};

export const FREQUENCY_SHORT_LABELS: Record<RecurrenceFrequency, string> = {
  weekly: 'wk',
  monthly: 'mo',
};

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parseIsoDateUtc(isoDate: string): Date | null {
  if (!ISO_DATE_RE.test(isoDate)) return null;
  const [y, m, d] = isoDate.split('-').map(Number);
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  ) {
    return null;
  }
  return date;
}

function formatUtcDateIso(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, '0');
  const d = String(date.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidTripDate(isoDate: string | undefined): isoDate is string {
  return typeof isoDate === 'string' && parseIsoDateUtc(isoDate) !== null;
}

/**
 * Adds a whole number of calendar days to a YYYY-MM-DD string using UTC math.
 */
export function addDaysIso(isoDate: string, days: number): string {
  const base = parseIsoDateUtc(isoDate);
  if (!base) return isoDate;
  base.setUTCDate(base.getUTCDate() + days);
  return formatUtcDateIso(base);
}

/**
 * Adds a whole number of calendar months to a YYYY-MM-DD string, clamping
 * end-of-month days (e.g. Jan 31 + 1 month -> Feb 28/29).
 */
export function addMonthsIso(isoDate: string, months: number): string {
  const base = parseIsoDateUtc(isoDate);
  if (!base) return isoDate;

  const year = base.getUTCFullYear();
  const month = base.getUTCMonth();
  const day = base.getUTCDate();

  const targetMonthIndex = month + months;
  const targetYear = year + Math.floor(targetMonthIndex / 12);
  const normalizedMonth = ((targetMonthIndex % 12) + 12) % 12;

  const lastDayOfTargetMonth = new Date(
    Date.UTC(targetYear, normalizedMonth + 1, 0),
  ).getUTCDate();

  const clampedDay = Math.min(day, lastDayOfTargetMonth);
  return formatUtcDateIso(new Date(Date.UTC(targetYear, normalizedMonth, clampedDay)));
}

/**
 * Computes inclusive trip duration in calendar days.
 * Returns 0 if either date is invalid or endDate precedes startDate.
 */
export function computeTripDurationDays(startDate: string, endDate: string): number {
  const start = parseIsoDateUtc(startDate);
  const end = parseIsoDateUtc(endDate);
  if (!start || !end) return 0;
  const diffMs = end.getTime() - start.getTime();
  if (diffMs < 0) return 0;
  return Math.round(diffMs / 86_400_000) + 1;
}

/**
 * Generates inclusive YYYY-MM-DD occurrence dates for a weekly or monthly schedule.
 * Weekly fires on day 0, +7, +14... while <= rangeEnd.
 * Monthly fires on month 0, +1, +2... while <= rangeEnd.
 */
export function generateOccurrenceDates(
  frequency: RecurrenceFrequency,
  rangeStart: string,
  rangeEnd: string,
  excludedDates?: string[],
): string[] {
  const start = parseIsoDateUtc(rangeStart);
  const end = parseIsoDateUtc(rangeEnd);
  if (!start || !end || rangeStart > rangeEnd) return [];

  const excludedSet = new Set(excludedDates ?? []);
  const dates: string[] = [];

  for (let step = 0; step < MAX_RECURRING_OCCURRENCES; step += 1) {
    const candidate =
      frequency === 'weekly'
        ? addDaysIso(rangeStart, step * 7)
        : addMonthsIso(rangeStart, step);

    if (candidate > rangeEnd) {
      break;
    }
    if (!excludedSet.has(candidate)) {
      dates.push(candidate);
    }
  }

  return dates;
}

/**
 * Resolves the effective first billing date for a recurring expense within a trip window.
 */
export function resolveEffectiveRecurringStart(
  tripStartDate: string,
  ruleStartDate?: string,
): string {
  if (isValidTripDate(ruleStartDate) && ruleStartDate > tripStartDate) {
    return ruleStartDate;
  }
  return tripStartDate;
}

export interface RecurringPreview {
  dates: string[];
  count: number;
  totalMinor: number;
  effectiveStart: string;
}

export function previewRecurringSchedule(
  frequency: RecurrenceFrequency,
  amountMinor: number,
  tripStartDate: string,
  tripEndDate: string,
  ruleStartDate?: string,
  excludedDates?: string[],
): RecurringPreview {
  const effectiveStart = resolveEffectiveRecurringStart(tripStartDate, ruleStartDate);
  const dates = generateOccurrenceDates(
    frequency,
    effectiveStart,
    tripEndDate,
    excludedDates,
  );
  return {
    dates,
    count: dates.length,
    totalMinor: dates.length * Math.max(0, amountMinor),
    effectiveStart,
  };
}

/**
 * Reconciles the expense list against active recurring expense rules for the trip's
 * current date range. Manual expenses and settlements are always preserved verbatim.
 */
export function syncRecurringExpenses(
  expenses: Expense[],
  recurringExpenses: RecurringExpense[],
  tripStartDate: string,
  tripEndDate: string,
): Expense[] {
  const existingCommentsById = new Map<string, Expense['comments']>();
  for (const exp of expenses) {
    if (exp.recurringId && exp.comments && exp.comments.length > 0) {
      existingCommentsById.set(exp.id, exp.comments);
    }
  }

  const manualExpenses = expenses.filter((exp) => !exp.recurringId);
  if (
    !isValidTripDate(tripStartDate) ||
    !isValidTripDate(tripEndDate) ||
    tripStartDate > tripEndDate
  ) {
    return manualExpenses;
  }

  const generated: Expense[] = [];

  for (const rule of recurringExpenses) {
    if (!rule.active || rule.amountMinor <= 0 || rule.participantIds.length === 0) {
      continue;
    }

    const effectiveStart = resolveEffectiveRecurringStart(
      tripStartDate,
      rule.startDate,
    );
    const dates = generateOccurrenceDates(
      rule.frequency,
      effectiveStart,
      tripEndDate,
      rule.excludedDates,
    );

    const totalCount = dates.length;
    dates.forEach((date, idx) => {
      const occurrenceNumber = idx + 1;
      const occId = `rec-occ-${rule.id}-${date}`;
      const preservedComments = existingCommentsById.get(occId);
      generated.push({
        id: occId,
        description: rule.description,
        amountMinor: rule.amountMinor,
        category: rule.category,
        paidById: rule.paidById,
        participantIds: [...rule.participantIds],
        splitMode: rule.splitMode,
        customSharesMinor: rule.customSharesMinor
          ? { ...rule.customSharesMinor }
          : undefined,
        splitWeights: rule.splitWeights ? { ...rule.splitWeights } : undefined,
        splitPercentages: rule.splitPercentages
          ? { ...rule.splitPercentages }
          : undefined,
        date,
        originalCurrency: rule.originalCurrency,
        originalAmountMinor: rule.originalAmountMinor,
        exchangeRate: rule.exchangeRate,
        recurringId: rule.id,
        recurringFrequency: rule.frequency,
        recurringOccurrence: occurrenceNumber,
        recurringTotal: totalCount,
        tags: rule.tags && rule.tags.length > 0 ? [...rule.tags] : undefined,
        comments: preservedComments ? [...preservedComments] : undefined,
        photoDataUrl: rule.photoDataUrl,
      });
    });
  }

  return [...manualExpenses, ...generated];
}

/**
 * Derives sensible trip start/end dates for legacy saved trips without explicit dates.
 */
export function deriveDefaultTripDates(
  expenses: Expense[],
  fallbackStartDate?: string,
): { startDate: string; endDate: string } {
  const tripDates = expenses
    .filter((e) => !e.isSettlement && isValidTripDate(e.date))
    .map((e) => e.date)
    .sort();

  if (tripDates.length > 0) {
    const start = tripDates[0];
    const latest = tripDates[tripDates.length - 1];
    const minEnd = addDaysIso(start, 6);
    return {
      startDate: start,
      endDate: latest >= minEnd ? latest : latest,
    };
  }

  const today =
    fallbackStartDate && isValidTripDate(fallbackStartDate)
      ? fallbackStartDate
      : new Date().toISOString().slice(0, 10);
  return {
    startDate: today,
    endDate: addDaysIso(today, 13),
  };
}

const MONTH_SHORT = [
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
];

export function formatShortIsoDate(isoDate: string, includeYear = false): string {
  const parsed = parseIsoDateUtc(isoDate);
  if (!parsed) return isoDate;
  const mon = MONTH_SHORT[parsed.getUTCMonth()];
  const day = parsed.getUTCDate();
  return includeYear ? `${mon} ${day}, ${parsed.getUTCFullYear()}` : `${mon} ${day}`;
}

export function formatTripDateRange(startDate: string, endDate: string): string {
  const start = parseIsoDateUtc(startDate);
  const end = parseIsoDateUtc(endDate);
  if (!start || !end) return 'Set trip dates';

  const sameYear = start.getUTCFullYear() === end.getUTCFullYear();
  if (sameYear) {
    return `${formatShortIsoDate(startDate, false)} – ${formatShortIsoDate(endDate, true)}`;
  }
  return `${formatShortIsoDate(startDate, true)} – ${formatShortIsoDate(endDate, true)}`;
}
