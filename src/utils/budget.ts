import type { CurrencyCode } from '../types/trip';
import { formatMinorUnits } from './currency';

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

export const BUDGET_WARNING_PERCENT = 80;
export const BUDGET_EXCEEDED_PERCENT = 100;

export function sanitizeBudgetLimitMinor(limitMinor?: number | null): number | undefined {
  if (typeof limitMinor !== 'number' || !Number.isFinite(limitMinor)) {
    return undefined;
  }
  const rounded = Math.round(limitMinor);
  return rounded > 0 ? rounded : undefined;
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
