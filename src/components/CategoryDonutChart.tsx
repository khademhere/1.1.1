import { useState } from 'react';
import { Pie, PieChart, Tooltip } from 'recharts';
import type { CategorySummary, CurrencyCode, ExpenseCategory } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';

interface CategoryDonutChartProps {
  categoryBreakdown: CategorySummary[];
  totalSpendMinor: number;
  currency: CurrencyCode;
  activeCategory: 'all' | ExpenseCategory;
  onSelectCategory: (category: 'all' | ExpenseCategory) => void;
}

const CATEGORY_HEX_COLORS: Record<ExpenseCategory, string> = {
  lodging: '#1D4ED8',
  meals: '#059669',
  transit: '#F59E0B',
  other: '#64748B',
};

const CATEGORY_DIM_COLORS: Record<ExpenseCategory, string> = {
  lodging: 'rgba(29, 78, 216, 0.25)',
  meals: 'rgba(5, 150, 105, 0.25)',
  transit: 'rgba(245, 158, 11, 0.25)',
  other: 'rgba(100, 116, 139, 0.25)',
};

const CATEGORY_SWATCH_CLASSES: Record<ExpenseCategory, string> = {
  lodging: 'bg-blue-700',
  meals: 'bg-emerald-600',
  transit: 'bg-amber-500',
  other: 'bg-slate-500',
};

interface PieDatum {
  category: ExpenseCategory;
  label: string;
  value: number;
  percent: number;
  count: number;
  fill: string;
}

export function CategoryDonutChart({
  categoryBreakdown,
  totalSpendMinor,
  currency,
  activeCategory,
  onSelectCategory,
}: CategoryDonutChartProps) {
  const [chartStyle, setChartStyle] = useState<'pie' | 'donut'>('pie');

  const chartData: PieDatum[] = categoryBreakdown
    .filter((cat) => cat.totalMinor > 0)
    .map((cat) => {
      const isDimmed =
        activeCategory !== 'all' && activeCategory !== cat.category;
      return {
        category: cat.category,
        label: cat.label,
        value: cat.totalMinor,
        percent:
          totalSpendMinor > 0
            ? Number(((cat.totalMinor / totalSpendMinor) * 100).toFixed(1))
            : 0,
        count: cat.count,
        fill: isDimmed
          ? CATEGORY_DIM_COLORS[cat.category]
          : CATEGORY_HEX_COLORS[cat.category],
      };
    });

  const activeSummary =
    activeCategory === 'all'
      ? null
      : categoryBreakdown.find((c) => c.category === activeCategory) ?? null;

  const centerLabel = activeSummary ? activeSummary.label : 'Total Spend';
  const centerValue = activeSummary
    ? `${activeSummary.percent}%`
    : formatMinorUnits(totalSpendMinor, currency);

  const isPie = chartStyle === 'pie';

  return (
    <div
      className="mt-4 border-t border-slate-100 pt-4 flex flex-col gap-5 sm:flex-row sm:items-center"
      data-testid="category-donut-section"
    >
      <div className="relative mx-auto flex h-[156px] w-[156px] shrink-0 items-center justify-center sm:mx-0 [&_.recharts-sector]:cursor-pointer">
        <PieChart width={156} height={156}>
          <Pie
            data={chartData}
            dataKey="value"
            nameKey="label"
            cx={78}
            cy={78}
            innerRadius={isPie ? 0 : 48}
            outerRadius={isPie ? 74 : 72}
            paddingAngle={isPie ? 0 : chartData.length > 1 ? 2 : 0}
            cornerRadius={isPie ? 0 : 3}
            stroke={isPie ? '#FFFFFF' : 'none'}
            strokeWidth={isPie ? 2 : 0}
            isAnimationActive={false}
            onClick={(_, index) => {
              const item = chartData[index];
              if (!item) return;
              onSelectCategory(
                activeCategory === item.category ? 'all' : item.category,
              );
            }}
          />
          <Tooltip
            wrapperStyle={{ zIndex: 20, pointerEvents: 'none' }}
            content={({ active, payload }) => {
              if (!active || !payload || payload.length === 0) return null;
              const item = payload[0]?.payload as PieDatum | undefined;
              if (!item) return null;
              return (
                <div className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs shadow-sm">
                  <p className="font-semibold text-slate-900">{item.label}</p>
                  <p className="mt-0.5 font-mono text-slate-600 tabular-nums">
                    {formatMinorUnits(item.value, currency)} · {item.percent}%
                  </p>
                </div>
              );
            }}
          />
        </PieChart>

        {!isPie && (
          <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center px-3">
            <span className="text-[11px] font-medium text-slate-500 leading-tight">
              {centerLabel}
            </span>
            <span className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums leading-tight">
              {centerValue}
            </span>
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-slate-100">
          <div className="flex items-center gap-2 text-xs">
            <span className="font-medium text-slate-700">Category Breakdown</span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="font-mono font-medium text-slate-600 tabular-nums">
              {activeSummary
                ? `${activeSummary.label} ${activeSummary.percent}%`
                : formatMinorUnits(totalSpendMinor, currency)}
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden text-xs font-medium text-slate-400 sm:inline">
              Share of Spend
            </span>
            <div
              className="inline-flex items-center rounded-md bg-slate-100 p-0.5"
              role="group"
              aria-label="Category chart type"
            >
              <button
                type="button"
                onClick={() => setChartStyle('pie')}
                aria-pressed={isPie}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isPie
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Pie
              </button>
              <button
                type="button"
                onClick={() => setChartStyle('donut')}
                aria-pressed={!isPie}
                className={`rounded px-2 py-0.5 text-[11px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  !isPie
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                Donut
              </button>
            </div>
          </div>
        </div>
        <ul className="divide-y divide-slate-100" aria-label="Spending share by category">
          {categoryBreakdown.map((cat) => {
            const isSelected = activeCategory === cat.category;
            const exactPercent =
              totalSpendMinor > 0
                ? ((cat.totalMinor / totalSpendMinor) * 100).toFixed(0)
                : '0';
            return (
              <li key={cat.category}>
                <button
                  type="button"
                  onClick={() =>
                    onSelectCategory(isSelected ? 'all' : cat.category)
                  }
                  aria-pressed={isSelected}
                  className={`flex w-full items-center justify-between gap-3 py-2 px-1.5 text-left text-xs transition-colors rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    isSelected
                      ? 'bg-slate-100 text-slate-900'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-2">
                    <span
                      className={`inline-block h-2.5 w-2.5 shrink-0 rounded-xs ${CATEGORY_SWATCH_CLASSES[cat.category]}`}
                      aria-hidden="true"
                    />
                    <span className="font-medium text-slate-800">{cat.label}</span>
                    <span className="text-slate-400 tabular-nums">
                      · {cat.count} {cat.count === 1 ? 'receipt' : 'receipts'}
                    </span>
                  </div>

                  <div className="flex items-center gap-3 shrink-0 font-mono tabular-nums">
                    <span className="text-slate-600">
                      {formatMinorUnits(cat.totalMinor, currency)}
                    </span>
                    <span className="w-9 text-right font-semibold text-slate-900">
                      {exactPercent}%
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
