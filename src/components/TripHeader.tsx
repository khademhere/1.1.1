import {
  ArrowLeftRight,
  Calendar,
  Check,
  Minus,
  Pencil,
  RotateCcw,
  Trash2,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CurrencyCode } from '../types/trip';
import {
  CURRENCIES,
  formatMinorUnits,
  formatSignedMinorUnits,
} from '../utils/currency';
import {
  computeTripDurationDays,
  formatTripDateRange,
  isValidTripDate,
} from '../utils/recurring';
import type { SpendingTrend } from '../utils/settlement';

interface TripHeaderProps {
  tripName: string;
  currency: CurrencyCode;
  startDate: string;
  endDate: string;
  friendCount: number;
  receiptCount: number;
  totalSpendMinor: number;
  spendingTrend: SpendingTrend;
  transferCount: number;
  onUpdateTripName: (name: string) => void;
  onUpdateTripDates: (startDate: string, endDate: string) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onOpenConverter: () => void;
  onResetDemo: () => void;
  onStartBlank: () => void;
}

export function TripHeader({
  tripName,
  currency,
  startDate,
  endDate,
  friendCount,
  receiptCount,
  totalSpendMinor,
  spendingTrend,
  transferCount,
  onUpdateTripName,
  onUpdateTripDates,
  onChangeCurrency,
  onOpenConverter,
  onResetDemo,
  onStartBlank,
}: TripHeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(tripName);

  const [isEditingDates, setIsEditingDates] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [dateError, setDateError] = useState<string | null>(null);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDateError(null);
  }, [startDate, endDate]);

  const avgPerPersonMinor = friendCount > 0 ? Math.round(totalSpendMinor / friendCount) : 0;
  const durationDays = computeTripDurationDays(startDate, endDate);
  const formattedRange = formatTripDateRange(startDate, endDate);

  const handleSaveTitle = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftTitle.trim();
    if (trimmed) {
      onUpdateTripName(trimmed);
    } else {
      setDraftTitle(tripName);
    }
    setIsEditingTitle(false);
  };

  const handleDateDraftChange = (nextStart: string, nextEnd: string) => {
    setDraftStart(nextStart);
    setDraftEnd(nextEnd);
    if (!isValidTripDate(nextStart) || !isValidTripDate(nextEnd)) {
      setDateError('Enter valid start and end dates.');
      return;
    }
    if (nextEnd < nextStart) {
      setDateError('End date must be on or after the start date.');
      return;
    }
    setDateError(null);
    onUpdateTripDates(nextStart, nextEnd);
  };

  return (
    <section id="overview" className="scroll-mt-20">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-slate-500">
            <span>
              Group Trip Ledger · {friendCount}{' '}
              {friendCount === 1 ? 'traveler' : 'travelers'}
            </span>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => {
                setDraftStart(startDate);
                setDraftEnd(endDate);
                setDateError(null);
                setIsEditingDates((prev) => !prev);
              }}
              aria-expanded={isEditingDates}
              aria-label="Edit trip dates"
              data-testid="trip-dates-button"
              className="inline-flex items-center gap-1 rounded text-slate-600 transition-colors hover:text-blue-700 hover:underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 tabular-nums"
            >
              <Calendar className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
              <span>
                {formattedRange} ({durationDays}{' '}
                {durationDays === 1 ? 'day' : 'days'})
              </span>
            </button>
          </div>

          {isEditingTitle ? (
            <form onSubmit={handleSaveTitle} className="mt-1 flex items-center gap-2">
              <label htmlFor="trip-name-input" className="sr-only">
                Trip name
              </label>
              <input
                id="trip-name-input"
                type="text"
                value={draftTitle}
                onChange={(e) => setDraftTitle(e.target.value)}
                onBlur={handleSaveTitle}
                autoFocus
                maxLength={64}
                className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 bg-white border border-blue-600 rounded-lg px-2.5 py-1 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                aria-label="Save trip name"
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Check className="h-4 w-4" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <div className="mt-1 flex items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                {tripName}
              </h1>
              <button
                type="button"
                onClick={() => {
                  setDraftTitle(tripName);
                  setIsEditingTitle(true);
                }}
                aria-label="Rename trip"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {isEditingDates && (
            <div
              data-testid="trip-dates-editor"
              className="mt-2.5 flex flex-wrap items-center gap-2.5 text-xs"
            >
              <label htmlFor="trip-start-date" className="font-medium text-slate-600">
                Trip start
              </label>
              <input
                id="trip-start-date"
                type="date"
                value={draftStart}
                onChange={(e) => handleDateDraftChange(e.target.value, draftEnd)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <label htmlFor="trip-end-date" className="font-medium text-slate-600">
                to
              </label>
              <input
                id="trip-end-date"
                type="date"
                value={draftEnd}
                onChange={(e) => handleDateDraftChange(draftStart, e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-mono text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="button"
                onClick={() => setIsEditingDates(false)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Done
              </button>
              {dateError && (
                <span role="alert" className="font-medium text-red-700">
                  {dateError}
                </span>
              )}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-2">
            <label htmlFor="currency-select" className="text-xs font-medium text-slate-600">
              Currency
            </label>
            <select
              id="currency-select"
              value={currency}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              {Object.values(CURRENCIES).map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={onOpenConverter}
            data-testid="open-currency-converter"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <ArrowLeftRight className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span>FX Converter</span>
          </button>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onResetDemo}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Load Sample Trip</span>
            </button>

            <button
              type="button"
              onClick={onStartBlank}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Trash2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Clear Receipts</span>
            </button>
          </div>
        </div>
      </div>

      {/* 4-column summary KPI strip — single elevation with crisp hairline grid dividers */}
      <div className="mt-5 grid grid-cols-2 lg:grid-cols-4 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200">
        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Total Trip Spend</p>
          <p
            data-testid="total-trip-spend"
            className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {formatMinorUnits(totalSpendMinor, currency)}
          </p>
          <div
            data-testid="spending-trend"
            className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs"
          >
            {spendingTrend.direction === 'up' ? (
              <span className="inline-flex items-center gap-1 font-mono font-medium text-amber-700 tabular-nums">
                <TrendingUp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatSignedMinorUnits(spendingTrend.deltaMinor, currency)}
                  {spendingTrend.percentChange !== null
                    ? ` (+${spendingTrend.percentChange}%)`
                    : ''}
                </span>
              </span>
            ) : spendingTrend.direction === 'down' ? (
              <span className="inline-flex items-center gap-1 font-mono font-medium text-emerald-700 tabular-nums">
                <TrendingDown className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>
                  {formatSignedMinorUnits(spendingTrend.deltaMinor, currency)}
                  {spendingTrend.percentChange !== null
                    ? ` (${spendingTrend.percentChange}%)`
                    : ''}
                </span>
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 font-mono font-medium text-slate-500 tabular-nums">
                <Minus className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{formatMinorUnits(0, currency)}</span>
              </span>
            )}
            <span className="text-slate-500">{spendingTrend.comparisonLabel}</span>
          </div>
        </div>

        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Average Per Person</p>
          <p
            data-testid="avg-per-person"
            className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {formatMinorUnits(avgPerPersonMinor, currency)}
          </p>
        </div>

        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Receipts Logged</p>
          <p
            data-testid="receipt-count"
            className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {receiptCount}
          </p>
        </div>

        <div className="bg-white p-4 sm:px-5">
          <p className="text-xs font-medium text-slate-500">Transfers to Settle</p>
          <p
            data-testid="transfer-count"
            className="mt-1 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"
          >
            {transferCount}
          </p>
        </div>
      </div>
    </section>
  );
}
