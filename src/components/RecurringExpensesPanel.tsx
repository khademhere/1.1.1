import {
  Pause,
  Pencil,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useMemo } from 'react';
import type { CurrencyCode, Friend, RecurringExpense } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  computeTripDurationDays,
  FREQUENCY_LABELS,
  FREQUENCY_SHORT_LABELS,
  formatTripDateRange,
  previewRecurringSchedule,
} from '../utils/recurring';
import { CATEGORY_LABELS } from '../utils/settlement';

interface RecurringExpensesPanelProps {
  recurringExpenses: RecurringExpense[];
  friends: Friend[];
  currency: CurrencyCode;
  tripStartDate: string;
  tripEndDate: string;
  onOpenAddRecurring: () => void;
  onEditRecurring: (rule: RecurringExpense) => void;
  onToggleRecurring: (ruleId: string) => void;
  onDeleteRecurring: (ruleId: string) => void;
  onRestoreSkipped: (ruleId: string) => void;
  embedded?: boolean;
}

export function RecurringExpensesPanel({
  recurringExpenses,
  friends,
  currency,
  tripStartDate,
  tripEndDate,
  onOpenAddRecurring,
  onEditRecurring,
  onToggleRecurring,
  onDeleteRecurring,
  onRestoreSkipped,
  embedded = false,
}: RecurringExpensesPanelProps) {
  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const durationDays = computeTripDurationDays(tripStartDate, tripEndDate);
  const rangeLabel = formatTripDateRange(tripStartDate, tripEndDate);

  const ruleRows = useMemo(
    () =>
      recurringExpenses.map((rule) => {
        const preview = rule.active
          ? previewRecurringSchedule(
              rule.frequency,
              rule.amountMinor,
              tripStartDate,
              tripEndDate,
              rule.startDate,
              rule.excludedDates,
            )
          : { dates: [], count: 0, totalMinor: 0, effectiveStart: tripStartDate };

        const skippedCount = rule.excludedDates?.length ?? 0;
        return { rule, preview, skippedCount };
      }),
    [recurringExpenses, tripStartDate, tripEndDate],
  );

  const totals = useMemo(() => {
    let totalMinor = 0;
    let totalOccurrences = 0;
    for (const row of ruleRows) {
      totalMinor += row.preview.totalMinor;
      totalOccurrences += row.preview.count;
    }
    return { totalMinor, totalOccurrences };
  }, [ruleRows]);

  const formatParticipants = (ids: string[]): string => {
    if (ids.length === friends.length && friends.length > 0) {
      return `All ${ids.length} friends`;
    }
    const names = ids
      .map((id) => friendMap.get(id))
      .filter((name): name is string => Boolean(name));
    if (names.length <= 2) return names.join(', ');
    return `${names.slice(0, 2).join(', ')} +${names.length - 2}`;
  };

  return (
    <section
      id="recurring"
      aria-label={embedded ? 'Recurring Expenses' : undefined}
      aria-labelledby={embedded ? undefined : 'recurring-heading'}
      className={
        embedded
          ? 'scroll-mt-20'
          : 'scroll-mt-20 rounded-xl border border-slate-200 bg-white'
      }
      data-testid="recurring-expenses-panel"
    >
      <div
        className={`flex items-center justify-between gap-3 border-b border-slate-200 ${
          embedded ? 'px-4 py-3' : 'items-start p-5'
        }`}
      >
        <div className="min-w-0">
          {!embedded && (
            <h2
              id="recurring-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Recurring Expenses
            </h2>
          )}
          <p className={`${embedded ? '' : 'mt-0.5 '}text-xs text-slate-500 tabular-nums`}>
            Auto-synced across {durationDays}{' '}
            {durationDays === 1 ? 'day' : 'days'} ({rangeLabel})
          </p>
        </div>
        <button
          type="button"
          onClick={onOpenAddRecurring}
          disabled={friends.length === 0}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          <span>Add Recurring</span>
        </button>
      </div>

      {ruleRows.length === 0 ? (
        <div className="px-5 py-7 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <Repeat className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No recurring costs set
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add weekly or monthly costs like rental fees, transit passes, or
            subscriptions to auto-add them based on your trip dates.
          </p>
        </div>
      ) : (
        <>
          <ul className="divide-y divide-slate-100" data-testid="recurring-list">
            {ruleRows.map(({ rule, preview, skippedCount }) => {
              const payerName = friendMap.get(rule.paidById) ?? 'Unknown';
              const shortFreq = FREQUENCY_SHORT_LABELS[rule.frequency];
              const freqLabel = FREQUENCY_LABELS[rule.frequency];
              return (
                <li
                  key={rule.id}
                  className="flex flex-col gap-2.5 px-5 py-3.5 transition-colors hover:bg-slate-50/70"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p
                        className={`truncate text-sm font-medium ${
                          rule.active ? 'text-slate-900' : 'text-slate-500 line-through'
                        }`}
                      >
                        {rule.description}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                        <span
                          className={
                            rule.active
                              ? 'font-medium text-blue-700'
                              : 'font-medium text-amber-700'
                          }
                        >
                          {rule.active ? freqLabel : `Paused · ${freqLabel}`}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{CATEGORY_LABELS[rule.category]}</span>
                        <span aria-hidden="true">·</span>
                        <span>Paid by {payerName}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatParticipants(rule.participantIds)}</span>
                      </div>
                    </div>

                    <div className="shrink-0 text-right font-mono tabular-nums">
                      <p
                        className={`text-sm font-semibold ${
                          rule.active ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {formatMinorUnits(rule.amountMinor, currency)}/{shortFreq}
                      </p>
                      <p className="text-xs text-slate-500">
                        {rule.active
                          ? `${preview.count}× = ${formatMinorUnits(preview.totalMinor, currency)}`
                          : 'Off'}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2 text-slate-500">
                      {skippedCount > 0 && (
                        <>
                          <span className="tabular-nums">
                            {skippedCount} skipped
                          </span>
                          <button
                            type="button"
                            onClick={() => onRestoreSkipped(rule.id)}
                            aria-label={`Restore skipped occurrences for '${rule.description}'`}
                            className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                          >
                            <RotateCcw className="h-3 w-3" aria-hidden="true" />
                            <span>Restore</span>
                          </button>
                        </>
                      )}
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onToggleRecurring(rule.id)}
                        aria-label={
                          rule.active
                            ? `Pause '${rule.description}'`
                            : `Resume '${rule.description}'`
                        }
                        className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        {rule.active ? (
                          <>
                            <Pause className="h-3 w-3" aria-hidden="true" />
                            <span>Pause</span>
                          </>
                        ) : (
                          <>
                            <Play className="h-3 w-3 text-emerald-700" aria-hidden="true" />
                            <span className="text-emerald-700">Resume</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onEditRecurring(rule)}
                        aria-label={`Edit recurring '${rule.description}'`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteRecurring(rule.id)}
                        aria-label={`Delete recurring '${rule.description}'`}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex items-center justify-between border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-xs text-slate-600 rounded-b-xl">
            <span className="tabular-nums">
              {totals.totalOccurrences} auto-added{' '}
              {totals.totalOccurrences === 1 ? 'charge' : 'charges'}
            </span>
            <span className="font-mono font-semibold text-slate-900 tabular-nums">
              {formatMinorUnits(totals.totalMinor, currency)} total
            </span>
          </div>
        </>
      )}
    </section>
  );
}
