import { RotateCcw } from 'lucide-react';
import type { CurrencyCode } from '../types/trip';
import type { SafeToSpendGaugeData } from '../utils/budget';
import { formatMinorUnits } from '../utils/currency';

interface SafeToSpendGaugeProps {
  gauge: SafeToSpendGaugeData;
  currency: CurrencyCode;
  friendCount: number;
}

const LEVEL_STYLES = {
  ample: {
    arc: '#059669',
    text: 'text-emerald-700 dark:text-emerald-300',
    badge:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200',
  },
  steady: {
    arc: '#2563eb',
    text: 'text-blue-700 dark:text-blue-300',
    badge:
      'border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-800 dark:bg-blue-950/50 dark:text-blue-200',
  },
  tight: {
    arc: '#d97706',
    text: 'text-amber-700 dark:text-amber-300',
    badge:
      'border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-800 dark:bg-amber-950/50 dark:text-amber-200',
  },
  exhausted: {
    arc: '#dc2626',
    text: 'text-red-700 dark:text-red-300',
    badge:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-950/50 dark:text-red-200',
  },
  ended: {
    arc: '#475569',
    text: 'text-slate-700 dark:text-slate-200',
    badge:
      'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200',
  },
  'no-limit': {
    arc: '#94a3b8',
    text: 'text-slate-600 dark:text-slate-300',
    badge:
      'border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
  },
} as const;

/**
 * Compact semicircle gauge visualizing safe remaining daily spending allowance
 * for the whole group and per traveler, adjusting dynamically for refunds.
 */
export function SafeToSpendGauge({
  gauge,
  currency,
  friendCount,
}: SafeToSpendGaugeProps) {
  if (!gauge.hasLimit) return null;

  const palette = LEVEL_STYLES[gauge.level];
  const radius = 34;
  const cx = 44;
  const cy = 40;
  const circumference = Math.PI * radius; // semicircle length
  const filledLength = (Math.max(0, Math.min(100, gauge.gaugePercent)) / 100) * circumference;

  // Target tick sits at ~67% along the semicircle (1.0x original daily target)
  const targetAngle = Math.PI * (1 - 1 / 1.5);
  const tickInnerX = cx + (radius - 5) * Math.cos(targetAngle);
  const tickInnerY = cy - (radius - 5) * Math.sin(targetAngle);
  const tickOuterX = cx + (radius + 5) * Math.cos(targetAngle);
  const tickOuterY = cy - (radius + 5) * Math.sin(targetAngle);

  const primaryAmount =
    gauge.phase === 'ended'
      ? formatMinorUnits(Math.abs(gauge.remainingMinor), currency)
      : formatMinorUnits(gauge.groupSafePerDayMinor, currency);

  const primaryUnit =
    gauge.phase === 'ended'
      ? gauge.remainingMinor >= 0
        ? 'final buffer'
        : 'over cap'
      : gauge.isFinalDay
        ? 'left today'
        : '/ day group';

  const daysCopy =
    gauge.phase === 'ended'
      ? `${gauge.totalDays}d completed`
      : gauge.phase === 'upcoming'
        ? `${gauge.totalDays}d planned`
        : gauge.isFinalDay
          ? 'final day'
          : `${gauge.remainingDays} ${gauge.remainingDays === 1 ? 'day' : 'days'} left`;

  return (
    <div
      data-testid="safe-to-spend-gauge"
      className="mt-3 flex flex-col gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 sm:flex-row sm:items-center sm:justify-between dark:border-slate-700 dark:bg-slate-800/50"
    >
      <div className="flex items-center gap-3.5 min-w-0">
        <div className="relative h-[46px] w-[88px] shrink-0" aria-hidden="true">
          <svg viewBox="0 0 88 46" className="h-full w-full overflow-visible">
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke="currentColor"
              className="text-slate-200 dark:text-slate-700"
              strokeWidth="7"
              strokeLinecap="round"
            />
            <path
              d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
              fill="none"
              stroke={palette.arc}
              strokeWidth="7"
              strokeLinecap="round"
              strokeDasharray={`${filledLength} ${circumference}`}
            />
            {gauge.phase !== 'ended' && (
              <line
                x1={tickInnerX}
                y1={tickInnerY}
                x2={tickOuterX}
                y2={tickOuterY}
                stroke="currentColor"
                className="text-slate-500 dark:text-slate-300"
                strokeWidth="1.75"
                strokeLinecap="round"
              />
            )}
          </svg>
          <span
            className={`absolute inset-x-0 bottom-0 text-center font-mono text-[10px] font-semibold tabular-nums ${palette.text}`}
          >
            {gauge.phase === 'ended'
              ? gauge.remainingMinor >= 0
                ? 'Saved'
                : 'Over'
              : `${Math.round(gauge.ratioVsTarget * 100)}%`}
          </span>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Safe-to-Spend Gauge
            </span>
            <span
              data-testid="safe-to-spend-status"
              className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-semibold ${palette.badge}`}
            >
              {gauge.statusLabel}
            </span>
          </div>
          <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
            <span
              data-testid="safe-to-spend-group-amount"
              className="font-mono text-base font-bold text-slate-900 tabular-nums dark:text-slate-100"
            >
              {primaryAmount}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              {primaryUnit}
            </span>
            {gauge.phase !== 'ended' && friendCount > 1 && (
              <span className="font-mono text-xs font-medium text-slate-600 tabular-nums dark:text-slate-300">
                · {formatMinorUnits(gauge.perPersonSafePerDayMinor, currency)} / person
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
        {gauge.refundOffsetMinor > 0 && (
          <span
            data-testid="safe-to-spend-refund-boost"
            className="inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>+{formatMinorUnits(gauge.refundOffsetMinor, currency)} from refunds</span>
          </span>
        )}
        <span>
          Target{' '}
          <span className="font-mono font-medium text-slate-700 dark:text-slate-200">
            {formatMinorUnits(gauge.targetPerDayMinor, currency)}/d
          </span>
        </span>
        <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
          ·
        </span>
        <span>{daysCopy}</span>
      </div>
    </div>
  );
}
