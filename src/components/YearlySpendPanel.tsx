import { ArrowUpRight, BarChart3, Lock, RotateCcw } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CurrencyCode,
  ExpenseCategory,
  TripLibraryState,
} from '../types/trip';
import { CURRENCIES, formatMinorUnits } from '../utils/currency';
import {
  collectAvailableSpendYears,
  computeYearlySpendSummary,
} from '../utils/yearlySpend';

interface YearlySpendPanelProps {
  library: TripLibraryState;
  defaultCurrency: CurrencyCode;
  onOpenTrip: (tripId: string) => void;
}

const CATEGORY_BAR_COLORS: Record<ExpenseCategory, string> = {
  lodging: '#2563eb',
  meals: '#059669',
  transit: '#d97706',
  other: '#64748b',
};

export function YearlySpendPanel({
  library,
  defaultCurrency,
  onOpenTrip,
}: YearlySpendPanelProps) {
  const [includeLocked, setIncludeLocked] = useState(true);
  const [targetCurrency, setTargetCurrency] = useState<CurrencyCode>(defaultCurrency);

  const availableYears = useMemo(
    () => collectAvailableSpendYears(library, { includeLocked }),
    [library, includeLocked],
  );

  const [selectedYear, setSelectedYear] = useState<number>(
    () => availableYears[0] ?? new Date().getFullYear(),
  );
  const [selectedMonthIndex, setSelectedMonthIndex] = useState<number | null>(null);

  useEffect(() => {
    if (!availableYears.includes(selectedYear)) {
      setSelectedYear(availableYears[0] ?? new Date().getFullYear());
      setSelectedMonthIndex(null);
    }
  }, [availableYears, selectedYear]);

  const summary = useMemo(
    () =>
      computeYearlySpendSummary(library, {
        year: selectedYear,
        targetCurrency,
        includeLocked,
      }),
    [library, selectedYear, targetCurrency, includeLocked],
  );

  const maxAbsMonthMinor = useMemo(() => {
    let max = 0;
    for (const m of summary.months) {
      if (Math.abs(m.totalMinor) > max) max = Math.abs(m.totalMinor);
    }
    return max;
  }, [summary.months]);

  const activeMonth =
    selectedMonthIndex !== null
      ? summary.months[selectedMonthIndex]
      : summary.topMonth;

  return (
    <div className="space-y-4" data-testid="yearly-spend-panel">
      {/* Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <BarChart3 className="h-4 w-4 text-blue-700" aria-hidden="true" />
          <label htmlFor="yearly-spend-year" className="font-medium text-slate-700">
            Year
          </label>
          <select
            id="yearly-spend-year"
            data-testid="yearly-spend-year-select"
            value={selectedYear}
            onChange={(e) => {
              setSelectedYear(Number(e.target.value));
              setSelectedMonthIndex(null);
            }}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs font-semibold text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {availableYears.map((year) => (
              <option key={year} value={year}>
                {year}
              </option>
            ))}
          </select>

          <label
            htmlFor="yearly-spend-currency"
            className="ml-1 font-medium text-slate-700"
          >
            Display in
          </label>
          <select
            id="yearly-spend-currency"
            data-testid="yearly-spend-currency-select"
            value={targetCurrency}
            onChange={(e) => setTargetCurrency(e.target.value as CurrencyCode)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {Object.values(CURRENCIES).map((c) => (
              <option key={c.code} value={c.code}>
                {c.code}
              </option>
            ))}
          </select>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={includeLocked}
            onChange={(e) => setIncludeLocked(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          <span>Include locked trips</span>
        </label>
      </div>

      {/* Headline KPIs */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            {summary.year} Total
          </p>
          <p
            data-testid="yearly-spend-total"
            className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums"
          >
            {formatMinorUnits(summary.totalSpendMinor, summary.targetCurrency)}
          </p>
          {summary.refundTotalMinor > 0 && (
            <p className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 tabular-nums">
              <RotateCcw className="h-3 w-3" aria-hidden="true" />
              <span>
                -{formatMinorUnits(summary.refundTotalMinor, summary.targetCurrency)}{' '}
                refunded
              </span>
            </p>
          )}
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Avg / Active Mo
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {formatMinorUnits(summary.avgActiveMonthMinor, summary.targetCurrency)}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {summary.activeMonthCount} active{' '}
            {summary.activeMonthCount === 1 ? 'month' : 'months'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Trips &amp; Receipts
          </p>
          <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums">
            {summary.tripCount}
          </p>
          <p className="mt-0.5 text-[11px] text-slate-500 tabular-nums">
            {summary.receiptCount}{' '}
            {summary.receiptCount === 1 ? 'receipt' : 'receipts'}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-white p-3.5">
          <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
            Peak Month
          </p>
          <p className="mt-1 font-display text-lg font-bold text-slate-900">
            {summary.topMonth ? summary.topMonth.shortLabel : '—'}
          </p>
          <p className="mt-0.5 font-mono text-[11px] text-slate-500 tabular-nums">
            {summary.topMonth
              ? formatMinorUnits(summary.topMonth.totalMinor, summary.targetCurrency)
              : 'No spend'}
          </p>
        </div>
      </div>

      {/* Monthly Bar Chart */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Monthly Spend ({summary.year})
            </h3>
            <p className="text-xs text-slate-500">
              Select a month bar to inspect trips and refund credits.
            </p>
          </div>
          {summary.usedFxConversion && (
            <span className="text-[11px] text-slate-500">
              Converted to {summary.targetCurrency} using reference FX rates
            </span>
          )}
        </div>

        <div
          role="img"
          aria-label={`Monthly trip spend bar chart for ${summary.year}`}
          data-testid="yearly-monthly-chart"
          className="grid grid-cols-12 items-end gap-1.5 pt-4 sm:gap-2"
        >
          {summary.months.map((m) => {
            const isSelected = activeMonth?.monthIndex === m.monthIndex;
            const isNegative = m.totalMinor < 0;
            const heightPct =
              maxAbsMonthMinor > 0 && m.totalMinor !== 0
                ? Math.max(8, Math.round((Math.abs(m.totalMinor) / maxAbsMonthMinor) * 100))
                : 0;

            return (
              <button
                key={m.monthIndex}
                type="button"
                data-testid={`yearly-month-bar-${m.shortLabel.toLowerCase()}`}
                onClick={() => setSelectedMonthIndex(m.monthIndex)}
                aria-label={`${m.label}: ${formatMinorUnits(m.totalMinor, summary.targetCurrency)} across ${m.tripCount} ${m.tripCount === 1 ? 'trip' : 'trips'}`}
                aria-pressed={isSelected}
                className="group flex flex-col items-center gap-1.5 rounded-md py-1 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <div className="flex h-32 w-full items-end justify-center rounded-md bg-slate-50 px-0.5 sm:px-1">
                  {m.receiptCount > 0 ? (
                    <div
                      className={`w-full rounded-t-sm transition-all ${
                        isNegative
                          ? 'bg-emerald-500'
                          : isSelected
                            ? 'bg-blue-700'
                            : 'bg-blue-500/75 group-hover:bg-blue-600'
                      }`}
                      style={{ height: `${Math.max(isNegative ? 10 : 6, heightPct)}%` }}
                    />
                  ) : (
                    <div className="h-0.5 w-full rounded bg-slate-200" />
                  )}
                </div>
                <span
                  className={`text-[10px] font-medium tabular-nums sm:text-[11px] ${
                    isSelected
                      ? 'font-semibold text-blue-700'
                      : m.receiptCount > 0
                        ? 'text-slate-700'
                        : 'text-slate-400'
                  }`}
                >
                  {m.shortLabel}
                </span>
              </button>
            );
          })}
        </div>

        {/* Selected month detail strip */}
        {activeMonth && activeMonth.receiptCount > 0 ? (
          <div
            data-testid="yearly-month-detail"
            className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs"
          >
            <div className="min-w-0">
              <span className="font-semibold text-slate-900">
                {activeMonth.label} {summary.year}
              </span>
              <span className="mx-1.5 text-slate-300">·</span>
              <span className="text-slate-600 tabular-nums">
                {activeMonth.receiptCount}{' '}
                {activeMonth.receiptCount === 1 ? 'receipt' : 'receipts'} across{' '}
                {activeMonth.tripNames.join(', ')}
              </span>
            </div>
            <div className="flex items-center gap-2 font-mono font-semibold tabular-nums">
              {activeMonth.refundMinor > 0 && (
                <span className="text-[11px] text-emerald-700">
                  (-{formatMinorUnits(activeMonth.refundMinor, summary.targetCurrency)}{' '}
                  refund)
                </span>
              )}
              <span className="text-slate-900">
                {activeMonth.totalMinor < 0
                  ? `-${formatMinorUnits(Math.abs(activeMonth.totalMinor), summary.targetCurrency)}`
                  : formatMinorUnits(activeMonth.totalMinor, summary.targetCurrency)}
              </span>
            </div>
          </div>
        ) : (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs text-slate-500">
            No receipts logged in {summary.year}
            {!includeLocked ? ' (excluding locked trips)' : ''}.
          </div>
        )}
      </div>

      {/* Category & Trip breakdown */}
      {summary.receiptCount > 0 && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              By Category
            </h3>
            <div className="space-y-2.5">
              {summary.categoryBreakdown.map((row) => (
                <div key={row.category} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800">{row.label}</span>
                    <span className="font-mono text-slate-600 tabular-nums">
                      {formatMinorUnits(row.totalMinor, summary.targetCurrency)} (
                      {row.percent}%)
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width: `${Math.max(row.totalMinor > 0 ? 3 : 0, row.percent)}%`,
                        backgroundColor: CATEGORY_BAR_COLORS[row.category],
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Trips in {summary.year}
            </h3>
            <ul className="divide-y divide-slate-100">
              {summary.tripContributions.map((t) => (
                <li
                  key={t.tripId}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <p className="flex items-center gap-1 truncate font-medium text-slate-900">
                      <span className="truncate">{t.tripName}</span>
                      {t.isLocked && (
                        <Lock
                          className="h-3 w-3 shrink-0 text-slate-400"
                          aria-label="Locked trip"
                        />
                      )}
                    </p>
                    <p className="text-[11px] text-slate-500 tabular-nums">
                      {t.receiptCount} {t.receiptCount === 1 ? 'receipt' : 'receipts'}
                      {t.originalCurrency !== summary.targetCurrency
                        ? ` · ${formatMinorUnits(t.originalSpendMinor, t.originalCurrency)}`
                        : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span className="font-mono font-semibold text-slate-900 tabular-nums">
                      {formatMinorUnits(t.convertedSpendMinor, summary.targetCurrency)}
                    </span>
                    <button
                      type="button"
                      onClick={() => onOpenTrip(t.tripId)}
                      aria-label={`Open '${t.tripName}'`}
                      className="inline-flex h-6 w-6 items-center justify-center rounded border border-slate-200 bg-white text-blue-700 hover:bg-blue-50"
                    >
                      <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}
    </div>
  );
}
