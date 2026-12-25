export type TravelerBudgetLevel = 'none' | 'ok' | 'warning' | 'over';

export interface TravelerBudgetStatus {
  hasCap: boolean;
  capMinor: number | null;
  spentMinor: number;
  remainingMinor: number | null;
  overByMinor: number;
  percentUsed: number; // 0..N integer percentage
  barPercent: number; // clamped 0..100 for progress bars
  level: TravelerBudgetLevel;
}

const MAX_CAP_MINOR = 1_000_000_000;

export function sanitizeTravelerBudgetCapMinor(
  value: unknown,
): number | undefined {
  if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;
  const rounded = Math.round(value);
  if (rounded <= 0 || rounded > MAX_CAP_MINOR) return undefined;
  return rounded;
}

export function computeTravelerBudgetStatus(
  shareTripMinor: number,
  budgetCapMinor?: number | null,
): TravelerBudgetStatus {
  const safeSpent = Math.max(0, Math.round(shareTripMinor));
  const cap = sanitizeTravelerBudgetCapMinor(budgetCapMinor);

  if (!cap) {
    return {
      hasCap: false,
      capMinor: null,
      spentMinor: safeSpent,
      remainingMinor: null,
      overByMinor: 0,
      percentUsed: 0,
      barPercent: 0,
      level: 'none',
    };
  }

  const percentUsed = Math.round((safeSpent / cap) * 100);
  const remainingMinor = cap - safeSpent;
  const overByMinor = Math.max(0, safeSpent - cap);
  const level: TravelerBudgetLevel =
    safeSpent > cap ? 'over' : percentUsed >= 80 ? 'warning' : 'ok';

  return {
    hasCap: true,
    capMinor: cap,
    spentMinor: safeSpent,
    remainingMinor,
    overByMinor,
    percentUsed,
    barPercent: Math.min(100, Math.max(safeSpent > 0 ? 3 : 0, percentUsed)),
    level,
  };
}
