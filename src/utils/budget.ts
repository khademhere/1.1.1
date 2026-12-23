import type {
  CategorySummary,
  CurrencyCode,
  ExpenseCategory,
} from '../types/trip.ts';
import { formatMinorUnits } from './currency.ts';
import { computeTripDurationDays, isValidTripDate } from './recurring.ts';

export type BudgetAlertLevel = 'none' | 'healthy' | 'warning' | 'exceeded';

export interface BudgetStatus {
  hasLimit: boolean;
  limitMinor: number;
  spentMinor: number;
  remainingMinor: number;
  overageMinor: number;
  percentUsed: number;
  barPercent: number;
  level: BudgetAlertLevel;
  warningThresholdMinor: number;
}

export interface BudgetAlertCopy {
  level: 'warning' | 'exceeded';
  title: string;
  detail: string;
}

export interface CategoryBudgetStatus extends BudgetStatus {
  category: ExpenseCategory;
  label: string;
}

export type BudgetPacePhase = 'upcoming' | 'active' | 'ended';
export type BudgetPaceHealth = 'no-limit' | 'upcoming' | 'on-track' | 'ahead' | 'over';

export interface BudgetPaceSummary {
  phase: BudgetPacePhase;
  health: BudgetPaceHealth;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number;
  dailyAvgMinor: number;
  targetDailyMinor: number;
  projectedTotalMinor: number;
  projectedDeltaMinor: number;
  remainingDailyAllowanceMinor: number;
  headline: string;
  detail: string;
}

export const BUDGET_WARNING_PERCENT = 80;
export const BUDGET_EXCEEDED_PERCENT = 100;

const VALID_BUDGET_CATEGORIES: readonly ExpenseCategory[] = [
  'lodging',
  'meals',
  'transit',
  'other',
] as const;

const DEFAULT_CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  lodging: 'Lodging',
  meals: 'Meals',
  transit: 'Transit',
  other: 'Other',
};

export function sanitizeBudgetLimitMinor(limitMinor?: number | null): number | undefined {
  if (typeof limitMinor !== 'number' || !Number.isFinite(limitMinor)) {
    return undefined;
  }
  const rounded = Math.round(limitMinor);
  return rounded > 0 && rounded <= 1_000_000_000 ? rounded : undefined;
}

export function sanitizeCategoryBudgets(
  raw: unknown,
): Partial<Record<ExpenseCategory, number>> | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return undefined;
  }
  const record = raw as Record<string, unknown>;
  const cleaned: Partial<Record<ExpenseCategory, number>> = {};
  let count = 0;

  for (const cat of VALID_BUDGET_CATEGORIES) {
    const val = record[cat];
    if (typeof val === 'number') {
      const sanitized = sanitizeBudgetLimitMinor(val);
      if (sanitized !== undefined) {
        cleaned[cat] = sanitized;
        count += 1;
      }
    }
  }

  return count > 0 ? cleaned : undefined;
}

export function computeBudgetStatus(
  spentMinor: number,
  limitMinor?: number | null,
): BudgetStatus {
  const safeSpent = Math.max(0, Math.round(spentMinor));
  const cleanLimit = sanitizeBudgetLimitMinor(limitMinor);

  if (!cleanLimit) {
    return {
      hasLimit: false,
      limitMinor: 0,
      spentMinor: safeSpent,
      remainingMinor: 0,
      overageMinor: 0,
      percentUsed: 0,
      barPercent: 0,
      level: 'none',
      warningThresholdMinor: 0,
    };
  }

  const rawPercent = (safeSpent / cleanLimit) * 100;
  const percentUsed = Math.round(rawPercent * 10) / 10;
  const barPercent = Math.min(100, Math.max(0, percentUsed));
  const remainingMinor = cleanLimit - safeSpent;
  const overageMinor = Math.max(0, safeSpent - cleanLimit);
  const warningThresholdMinor = Math.round(cleanLimit * 0.8);

  let level: BudgetAlertLevel = 'healthy';
  if (safeSpent >= cleanLimit) {
    level = 'exceeded';
  } else if (safeSpent * 5 >= cleanLimit * 4) {
    level = 'warning';
  }

  return {
    hasLimit: true,
    limitMinor: cleanLimit,
    spentMinor: safeSpent,
    remainingMinor,
    overageMinor,
    percentUsed,
    barPercent,
    level,
    warningThresholdMinor,
  };
}

export function computeCategoryBudgetStatuses(
  categoryBreakdown: CategorySummary[],
  categoryBudgets?: Partial<Record<ExpenseCategory, number>>,
): CategoryBudgetStatus[] {
  const spentMap = new Map<ExpenseCategory, { totalMinor: number; label: string }>();
  for (const row of categoryBreakdown) {
    spentMap.set(row.category, {
      totalMinor: row.totalMinor,
      label: row.label,
    });
  }

  return VALID_BUDGET_CATEGORIES.map((category) => {
    const entry = spentMap.get(category);
    const limitMinor = categoryBudgets?.[category];
    const status = computeBudgetStatus(entry?.totalMinor ?? 0, limitMinor);
    return {
      category,
      label: entry?.label ?? DEFAULT_CATEGORY_LABELS[category],
      ...status,
    };
  });
}

export function formatBudgetPercent(percentUsed: number): string {
  const rounded = Math.round(percentUsed * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded}%` : `${rounded.toFixed(1)}%`;
}

export function getBudgetAlertCopy(
  status: BudgetStatus,
  currency: CurrencyCode,
): BudgetAlertCopy | null {
  if (!status.hasLimit) return null;

  const pctLabel = formatBudgetPercent(status.percentUsed);
  const limitLabel = formatMinorUnits(status.limitMinor, currency);

  if (status.level === 'warning') {
    const remainingLabel = formatMinorUnits(status.remainingMinor, currency);
    return {
      level: 'warning',
      title: `80% budget threshold reached (${pctLabel} used)`,
      detail: `${remainingLabel} remaining before hitting the ${limitLabel} group spending cap.`,
    };
  }

  if (status.level === 'exceeded') {
    if (status.overageMinor === 0) {
      return {
        level: 'exceeded',
        title: `100% budget limit reached (${pctLabel} used)`,
        detail: `Total group spend has reached the ${limitLabel} budget cap.`,
      };
    }
    const overageLabel = formatMinorUnits(status.overageMinor, currency);
    return {
      level: 'exceeded',
      title: `100% budget limit exceeded (${pctLabel} used)`,
      detail: `${overageLabel} over the ${limitLabel} group spending limit.`,
    };
  }

  return null;
}

export function computeBudgetPace(input: {
  spentMinor: number;
  limitMinor?: number | null;
  startDate: string;
  endDate: string;
  todayIso: string;
  currency: CurrencyCode;
}): BudgetPaceSummary {
  const safeSpent = Math.max(0, Math.round(input.spentMinor));
  const cleanLimit = sanitizeBudgetLimitMinor(input.limitMinor);
  const totalDays = Math.max(1, computeTripDurationDays(input.startDate, input.endDate));
  const safeToday = isValidTripDate(input.todayIso) ? input.todayIso : input.startDate;

  let phase: BudgetPacePhase = 'active';
  let elapsedDays = 1;

  if (isValidTripDate(input.startDate) && safeToday < input.startDate) {
    phase = 'upcoming';
    elapsedDays = 0;
  } else if (isValidTripDate(input.endDate) && safeToday > input.endDate) {
    phase = 'ended';
    elapsedDays = totalDays;
  } else if (isValidTripDate(input.startDate)) {
    phase = 'active';
    elapsedDays = Math.min(
      totalDays,
      Math.max(1, computeTripDurationDays(input.startDate, safeToday)),
    );
  }

  const remainingDays = Math.max(0, totalDays - elapsedDays);
  const dailyAvgMinor =
    elapsedDays > 0 ? Math.round(safeSpent / elapsedDays) : 0;
  const targetDailyMinor = cleanLimit ? Math.round(cleanLimit / totalDays) : 0;
  const projectedTotalMinor =
    phase === 'ended'
      ? safeSpent
      : phase === 'upcoming'
        ? safeSpent
        : dailyAvgMinor * totalDays;

  if (!cleanLimit) {
    const headline =
      phase === 'upcoming'
        ? `Starts soon (${totalDays} ${totalDays === 1 ? 'day' : 'days'})`
        : `${formatMinorUnits(dailyAvgMinor, input.currency)}/day avg`;
    const detail =
      phase === 'ended'
        ? `Final pace across ${totalDays} ${totalDays === 1 ? 'day' : 'days'}.`
        : phase === 'active'
          ? `Day ${elapsedDays} of ${totalDays} · set a limit to see burn-rate alerts.`
          : 'Set a budget limit to track daily allowance.';
    return {
      phase,
      health: 'no-limit',
      totalDays,
      elapsedDays,
      remainingDays,
      dailyAvgMinor,
      targetDailyMinor: 0,
      projectedTotalMinor,
      projectedDeltaMinor: 0,
      remainingDailyAllowanceMinor: 0,
      headline,
      detail,
    };
  }

  const projectedDeltaMinor = projectedTotalMinor - cleanLimit;
  const remainingMinor = cleanLimit - safeSpent;
  const remainingDailyAllowanceMinor =
    remainingDays > 0 ? Math.round(Math.max(0, remainingMinor) / remainingDays) : 0;

  if (phase === 'upcoming') {
    return {
      phase,
      health: 'upcoming',
      totalDays,
      elapsedDays,
      remainingDays,
      dailyAvgMinor,
      targetDailyMinor,
      projectedTotalMinor,
      projectedDeltaMinor,
      remainingDailyAllowanceMinor: Math.round(Math.max(0, remainingMinor) / totalDays),
      headline: `Target ${formatMinorUnits(targetDailyMinor, input.currency)}/day`,
      detail: `${totalDays} ${totalDays === 1 ? 'day' : 'days'} planned · ${formatMinorUnits(safeSpent, input.currency)} pre-booked.`,
    };
  }

  if (phase === 'ended') {
    const over = safeSpent > cleanLimit;
    const diffMinor = Math.abs(cleanLimit - safeSpent);
    return {
      phase,
      health: over ? 'over' : 'on-track',
      totalDays,
      elapsedDays,
      remainingDays: 0,
      dailyAvgMinor,
      targetDailyMinor,
      projectedTotalMinor: safeSpent,
      projectedDeltaMinor: safeSpent - cleanLimit,
      remainingDailyAllowanceMinor: 0,
      headline: `${formatMinorUnits(dailyAvgMinor, input.currency)}/day avg vs ${formatMinorUnits(targetDailyMinor, input.currency)} target`,
      detail: over
        ? `Finished ${formatMinorUnits(diffMinor, input.currency)} over cap across ${totalDays} days.`
        : diffMinor === 0
          ? `Finished right on budget across ${totalDays} days.`
          : `Finished ${formatMinorUnits(diffMinor, input.currency)} under cap across ${totalDays} days.`,
    };
  }

  // Active trip burn-rate projection
  let health: BudgetPaceHealth = 'on-track';
  if (safeSpent > cleanLimit) {
    health = 'over';
  } else if (projectedTotalMinor > cleanLimit) {
    health = 'ahead';
  }

  const paceDiff = Math.abs(projectedDeltaMinor);
  const headline = `Projected ${formatMinorUnits(projectedTotalMinor, input.currency)} (${formatMinorUnits(dailyAvgMinor, input.currency)}/day)`;
  const detail =
    health === 'over'
      ? `Over budget by ${formatMinorUnits(safeSpent - cleanLimit, input.currency)} · Day ${elapsedDays}/${totalDays}.`
      : health === 'ahead'
        ? `Trending ${formatMinorUnits(paceDiff, input.currency)} over cap · ${remainingDays > 0 ? `${formatMinorUnits(remainingDailyAllowanceMinor, input.currency)}/day safe left` : 'final day'}.`
        : remainingDays > 0
          ? `On track (${formatMinorUnits(paceDiff, input.currency)} buffer) · ${formatMinorUnits(remainingDailyAllowanceMinor, input.currency)}/day left for ${remainingDays}d.`
          : `On track on final day (${formatMinorUnits(Math.max(0, remainingMinor), input.currency)} left).`;

  return {
    phase,
    health,
    totalDays,
    elapsedDays,
    remainingDays,
    dailyAvgMinor,
    targetDailyMinor,
    projectedTotalMinor,
    projectedDeltaMinor,
    remainingDailyAllowanceMinor,
    headline,
    detail,
  };
}

export type SafeToSpendGaugeLevel =
  | 'no-limit'
  | 'ended'
  | 'ample'
  | 'steady'
  | 'tight'
  | 'exhausted';

export interface SafeToSpendGaugeData {
  hasLimit: boolean;
  phase: BudgetPacePhase;
  level: SafeToSpendGaugeLevel;
  statusLabel: string;
  totalDays: number;
  elapsedDays: number;
  remainingDays: number; // Days left including today if active on final day
  isFinalDay: boolean;
  limitMinor: number;
  netSpentMinor: number;
  remainingMinor: number;
  refundOffsetMinor: number;
  targetPerDayMinor: number;
  groupSafePerDayMinor: number;
  perPersonSafePerDayMinor: number;
  ratioVsTarget: number; // 1.0 = exact original daily target
  gaugePercent: number; // 0..100 mapped cleanly (50 = original target, 100 = 1.5x+ target)
}

/**
 * Computes a safe-to-spend daily allowance gauge reading that adjusts dynamically
 * when refunds/credits reduce net trip spend or when trip days elapse.
 */
export function computeSafeToSpendGauge(input: {
  spentMinor: number;
  limitMinor?: number | null;
  refundTotalMinor?: number;
  friendCount: number;
  startDate: string;
  endDate: string;
  todayIso: string;
}): SafeToSpendGaugeData {
  const cleanLimit = sanitizeBudgetLimitMinor(input.limitMinor);
  const netSpentMinor = Math.round(input.spentMinor);
  const safeSpent = Math.max(0, netSpentMinor);
  const refundOffsetMinor = Math.max(0, Math.round(input.refundTotalMinor ?? 0));
  const safeFriends = Math.max(1, Math.round(input.friendCount));
  const totalDays = Math.max(1, computeTripDurationDays(input.startDate, input.endDate));
  const safeToday = isValidTripDate(input.todayIso) ? input.todayIso : input.startDate;

  let phase: BudgetPacePhase = 'active';
  let elapsedDays = 1;

  if (isValidTripDate(input.startDate) && safeToday < input.startDate) {
    phase = 'upcoming';
    elapsedDays = 0;
  } else if (isValidTripDate(input.endDate) && safeToday > input.endDate) {
    phase = 'ended';
    elapsedDays = totalDays;
  } else if (isValidTripDate(input.startDate)) {
    phase = 'active';
    elapsedDays = Math.min(
      totalDays,
      Math.max(1, computeTripDurationDays(input.startDate, safeToday)),
    );
  }

  const rawRemainingDays = Math.max(0, totalDays - elapsedDays);
  const isFinalDay = phase === 'active' && rawRemainingDays === 0;
  const effectiveRemainingDays =
    phase === 'upcoming' ? totalDays : phase === 'ended' ? 0 : Math.max(1, rawRemainingDays);

  if (!cleanLimit) {
    return {
      hasLimit: false,
      phase,
      level: 'no-limit',
      statusLabel: 'No cap',
      totalDays,
      elapsedDays,
      remainingDays: effectiveRemainingDays,
      isFinalDay,
      limitMinor: 0,
      netSpentMinor,
      remainingMinor: 0,
      refundOffsetMinor,
      targetPerDayMinor: 0,
      groupSafePerDayMinor: 0,
      perPersonSafePerDayMinor: 0,
      ratioVsTarget: 0,
      gaugePercent: 0,
    };
  }

  const targetPerDayMinor = Math.round(cleanLimit / totalDays);
  const remainingMinor = cleanLimit - safeSpent;

  if (phase === 'ended') {
    const over = safeSpent > cleanLimit;
    return {
      hasLimit: true,
      phase,
      level: 'ended',
      statusLabel: over ? 'Over Cap' : 'Under Cap',
      totalDays,
      elapsedDays,
      remainingDays: 0,
      isFinalDay: false,
      limitMinor: cleanLimit,
      netSpentMinor,
      remainingMinor,
      refundOffsetMinor,
      targetPerDayMinor,
      groupSafePerDayMinor: 0,
      perPersonSafePerDayMinor: 0,
      ratioVsTarget: targetPerDayMinor > 0 ? Math.max(0, remainingMinor / cleanLimit) : 0,
      gaugePercent: over ? 0 : Math.min(100, Math.round((Math.max(0, remainingMinor) / cleanLimit) * 100)),
    };
  }

  const groupSafePerDayMinor =
    remainingMinor <= 0 ? 0 : Math.round(remainingMinor / effectiveRemainingDays);
  const perPersonSafePerDayMinor = Math.round(groupSafePerDayMinor / safeFriends);
  const ratioVsTarget =
    targetPerDayMinor > 0
      ? Math.round((groupSafePerDayMinor / targetPerDayMinor) * 100) / 100
      : 0;

  let level: SafeToSpendGaugeLevel = 'steady';
  let statusLabel = 'On Pace';
  if (remainingMinor <= 0) {
    level = 'exhausted';
    statusLabel = 'Over Cap';
  } else if (ratioVsTarget >= 1.1) {
    level = 'ample';
    statusLabel = 'Comfortable';
  } else if (ratioVsTarget >= 0.75) {
    level = 'steady';
    statusLabel = 'On Pace';
  } else {
    level = 'tight';
    statusLabel = 'Tight';
  }

  // Map 0 -> 0%, 1.0x target -> 67%, 1.5x+ target -> 100%
  const gaugePercent =
    remainingMinor <= 0
      ? 0
      : Math.max(4, Math.min(100, Math.round((ratioVsTarget / 1.5) * 100)));

  return {
    hasLimit: true,
    phase,
    level,
    statusLabel,
    totalDays,
    elapsedDays,
    remainingDays: effectiveRemainingDays,
    isFinalDay,
    limitMinor: cleanLimit,
    netSpentMinor,
    remainingMinor,
    refundOffsetMinor,
    targetPerDayMinor,
    groupSafePerDayMinor,
    perPersonSafePerDayMinor,
    ratioVsTarget,
    gaugePercent,
  };
}

