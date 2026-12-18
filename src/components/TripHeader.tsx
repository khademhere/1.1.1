import {
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Check,
  Cloud,
  Layers,
  Minus,
  Pencil,
  Target,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CurrencyCode, Friend, TripLibraryEntry } from '../types/trip';
import {
  computeBudgetStatus,
  formatBudgetPercent,
  getBudgetAlertCopy,
} from '../utils/budget';
import {
  CURRENCIES,
  formatMinorUnits,
  formatMinorUnitsInput,
  formatSignedMinorUnits,
  parseAmountToMinorUnits,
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
  budgetLimitMinor?: number;
  friendCount: number;
  receiptCount: number;
  totalSpendMinor: number;
  spendingTrend: SpendingTrend;
  transferCount: number;
  trips: TripLibraryEntry[];
  activeTripId: string;
  friends: Friend[];
  myFriendId?: string | null;
  currentUserUid?: string | null;
  memberProfiles?: Record<string, string>;
  isCloudSynced: boolean;
  isSignedIn: boolean;
  onSwitchTrip: (tripId: string) => void;
  onOpenTripManager: () => void;
  onOpenCloudSync: () => void;
  onClaimFriend: (friendId: string) => { ok: boolean; error?: string };
  onUpdateTripName: (name: string) => void;
  onUpdateTripDates: (startDate: string, endDate: string) => void;
  onUpdateBudgetLimit: (limitMinor?: number) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onOpenConverter: () => void;
}

export function TripHeader({
  tripName,
  currency,
  startDate,
  endDate,
  budgetLimitMinor,
  friendCount,
  receiptCount,
  totalSpendMinor,
  spendingTrend,
  transferCount,
  trips,
  activeTripId,
  friends,
  myFriendId,
  currentUserUid,
  memberProfiles,
  isCloudSynced,
  isSignedIn,
  onSwitchTrip,
  onOpenTripManager,
  onOpenCloudSync,
  onClaimFriend,
  onUpdateTripName,
  onUpdateTripDates,
  onUpdateBudgetLimit,
  onChangeCurrency,
  onOpenConverter,
}: TripHeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(tripName);

  const [isEditingDates, setIsEditingDates] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [dateError, setDateError] = useState<string | null>(null);

  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [draftBudget, setDraftBudget] = useState(
    budgetLimitMinor ? formatMinorUnitsInput(budgetLimitMinor, currency) : '',
  );
  const [budgetError, setBudgetError] = useState<string | null>(null);

  useEffect(() => {
    setDraftTitle(tripName);
    setIsEditingTitle(false);
    setIsEditingDates(false);
    setIsEditingBudget(false);
  }, [activeTripId, tripName]);

  useEffect(() => {
    setDraftStart(startDate);
    setDraftEnd(endDate);
    setDateError(null);
  }, [startDate, endDate]);

  useEffect(() => {
    setDraftBudget(
      budgetLimitMinor ? formatMinorUnitsInput(budgetLimitMinor, currency) : '',
    );
    setBudgetError(null);
  }, [budgetLimitMinor, currency]);

  const avgPerPersonMinor = friendCount > 0 ? Math.round(totalSpendMinor / friendCount) : 0;
  const durationDays = computeTripDurationDays(startDate, endDate);
  const formattedRange = formatTripDateRange(startDate, endDate);
  const budgetStatus = computeBudgetStatus(totalSpendMinor, budgetLimitMinor);
  const budgetAlert = getBudgetAlertCopy(budgetStatus, currency);

  const handleOpenBudgetEditor = () => {
    setDraftBudget(
      budgetLimitMinor ? formatMinorUnitsInput(budgetLimitMinor, currency) : '',
    );
    setBudgetError(null);
    setIsEditingBudget(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftBudget.trim();
    if (!trimmed) {
      onUpdateBudgetLimit(undefined);
      setBudgetError(null);
      setIsEditingBudget(false);
      return;
    }
    const parsedMinor = parseAmountToMinorUnits(trimmed, currency);
    if (parsedMinor === null) {
      setBudgetError('Enter a positive spending limit (e.g. 2400).');
      return;
    }
    onUpdateBudgetLimit(parsedMinor);
    setBudgetError(null);
    setIsEditingBudget(false);
  };

  const handleClearBudget = () => {
    onUpdateBudgetLimit(undefined);
    setDraftBudget('');
    setBudgetError(null);
    setIsEditingBudget(false);
  };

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
            {friends.length > 0 && (
              <>
                <span aria-hidden="true">·</span>
                <label
                  htmlFor="header-claim-profile"
                  className="inline-flex items-center gap-1 text-slate-600"
                >
                  <UserCheck className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>You:</span>
                  <select
                    id="header-claim-profile"
                    data-testid="header-claim-profile"
                    value={myFriendId ?? ''}
                    onChange={(e) => {
                      onClaimFriend(e.target.value);
                    }}
                    aria-label="Claim your traveler profile"
                    className="rounded border border-transparent bg-transparent py-0 pr-1 text-xs font-semibold text-blue-700 hover:border-slate-200 hover:bg-white focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Claim profile...</option>
                    {friends.map((f) => {
                      const claimedByOther = Object.entries(memberProfiles ?? {}).some(
                        ([uid, fId]) => fId === f.id && uid !== currentUserUid,
                      );
                      return (
                        <option key={f.id} value={f.id} disabled={claimedByOther}>
                          {f.name}
                          {claimedByOther ? ' (Taken)' : ''}
                        </option>
                      );
                    })}
                  </select>
                </label>
              </>
            )}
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
          {trips.length > 1 && (
            <div className="flex items-center gap-2">
              <label htmlFor="trip-switcher-select" className="sr-only">
                Switch active trip
              </label>
              <select
                id="trip-switcher-select"
                data-testid="trip-switcher-select"
                value={activeTripId}
                onChange={(e) => onSwitchTrip(e.target.value)}
                className="max-w-[13rem] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {trips.map((entry) => (
                  <option key={entry.id} value={entry.id}>
                    {entry.trip.tripName}
                  </option>
                ))}
              </select>
            </div>
          )}

          <button
            type="button"
            onClick={onOpenTripManager}
            data-testid="open-trip-manager"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Layers className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
            <span className="tabular-nums">
              Trips ({trips.length})
            </span>
          </button>

          <button
            type="button"
            onClick={onOpenCloudSync}
            data-testid="open-cloud-sync"
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              isCloudSynced
                ? 'border-blue-200 bg-blue-50/70 text-blue-800 hover:bg-blue-100/70'
                : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
            }`}
          >
            <Cloud
              className={`h-3.5 w-3.5 ${isCloudSynced ? 'text-blue-700' : isSignedIn ? 'text-emerald-700' : 'text-blue-700'}`}
              aria-hidden="true"
            />
            <span>{isCloudSynced ? 'Share Link' : 'Cloud Sync'}</span>
          </button>

          <div className="flex items-center gap-2">
            <label htmlFor="currency-select" className="sr-only">
              Trip currency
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

      {/* Group Budget Threshold Bar & Alerts */}
      <div
        data-testid="budget-tracker"
        className="mt-3 overflow-hidden rounded-xl border border-slate-200 bg-white"
      >
        <div className="px-4 py-3 sm:px-5">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-800">
                <Target
                  className={`h-3.5 w-3.5 shrink-0 ${
                    budgetStatus.level === 'exceeded'
                      ? 'text-red-600'
                      : budgetStatus.level === 'warning'
                        ? 'text-amber-600'
                        : 'text-blue-700'
                  }`}
                  aria-hidden="true"
                />
                <span>Group Budget Limit</span>
              </span>

              {budgetStatus.hasLimit ? (
                <span className="font-mono text-xs text-slate-600 tabular-nums">
                  {formatMinorUnits(budgetStatus.spentMinor, currency)} of{' '}
                  <span className="font-semibold text-slate-900">
                    {formatMinorUnits(budgetStatus.limitMinor, currency)}
                  </span>{' '}
                  ({formatBudgetPercent(budgetStatus.percentUsed)})
                </span>
              ) : (
                <span className="text-xs text-slate-500">
                  No spending cap set — optional alerts trigger at 80% and 100%.
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              {budgetStatus.hasLimit && !isEditingBudget && (
                <span
                  data-testid="budget-remaining-label"
                  className={`font-mono text-xs font-medium tabular-nums ${
                    budgetStatus.level === 'exceeded'
                      ? 'text-red-700'
                      : budgetStatus.level === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {budgetStatus.overageMinor > 0
                    ? `${formatMinorUnits(budgetStatus.overageMinor, currency)} over limit`
                    : `${formatMinorUnits(budgetStatus.remainingMinor, currency)} left`}
                </span>
              )}

              {!isEditingBudget && (
                <button
                  type="button"
                  onClick={handleOpenBudgetEditor}
                  data-testid="edit-budget-button"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Pencil className="h-3 w-3 text-slate-400" aria-hidden="true" />
                  <span>{budgetStatus.hasLimit ? 'Edit Budget' : 'Set Budget'}</span>
                </button>
              )}
            </div>
          </div>

          {isEditingBudget && (
            <form
              onSubmit={handleSaveBudget}
              data-testid="budget-editor-form"
              className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-2.5"
            >
              <label
                htmlFor="trip-budget-input"
                className="text-xs font-medium text-slate-600"
              >
                Spending cap ({CURRENCIES[currency].symbol})
              </label>
              <input
                id="trip-budget-input"
                data-testid="budget-limit-input"
                type="text"
                inputMode="decimal"
                value={draftBudget}
                onChange={(e) => {
                  setDraftBudget(e.target.value);
                  if (budgetError) setBudgetError(null);
                }}
                placeholder={CURRENCIES[currency].decimals === 0 ? '250000' : '2400.00'}
                autoFocus
                className="w-36 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
              <button
                type="submit"
                data-testid="save-budget-button"
                className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Check className="h-3 w-3" aria-hidden="true" />
                <span>Save Budget</span>
              </button>
              {budgetStatus.hasLimit && (
                <button
                  type="button"
                  onClick={handleClearBudget}
                  data-testid="remove-budget-button"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Remove Limit
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setIsEditingBudget(false);
                  setBudgetError(null);
                }}
                className="rounded-lg px-2 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              {budgetError && (
                <span role="alert" className="text-xs font-medium text-red-700">
                  {budgetError}
                </span>
              )}
            </form>
          )}

          {budgetStatus.hasLimit && (
            <div className="mt-2.5">
              <div
                role="progressbar"
                aria-label="Trip budget used"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={Math.min(100, Math.round(budgetStatus.percentUsed))}
                className="relative h-2 w-full overflow-hidden rounded-full bg-slate-100"
              >
                <div
                  data-testid="budget-progress-fill"
                  className={`h-full transition-all duration-300 ${
                    budgetStatus.level === 'exceeded'
                      ? 'bg-red-600'
                      : budgetStatus.level === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-blue-600'
                  }`}
                  style={{ width: `${budgetStatus.barPercent}%` }}
                />
                {/* 80% threshold marker */}
                <span
                  aria-hidden="true"
                  title="80% alert threshold"
                  className="absolute inset-y-0 left-[80%] w-0.5 bg-slate-400/70"
                />
              </div>
              <div className="mt-1 flex items-center justify-between text-[11px] text-slate-400 font-mono tabular-nums">
                <span>0%</span>
                <span>
                  80% alert ({formatMinorUnits(budgetStatus.warningThresholdMinor, currency)})
                </span>
                <span>100% ({formatMinorUnits(budgetStatus.limitMinor, currency)})</span>
              </div>
            </div>
          )}
        </div>

        {budgetAlert && (
          <div
            role={budgetAlert.level === 'exceeded' ? 'alert' : 'status'}
            data-testid="budget-alert-banner"
            data-alert-level={budgetAlert.level}
            className={`flex items-start gap-2.5 border-t px-4 py-2.5 text-xs sm:px-5 ${
              budgetAlert.level === 'exceeded'
                ? 'border-red-200 bg-red-50/80 text-red-900'
                : 'border-amber-200 bg-amber-50/80 text-amber-900'
            }`}
          >
            {budgetAlert.level === 'exceeded' ? (
              <AlertOctagon
                className="mt-0.5 h-4 w-4 shrink-0 text-red-600"
                aria-hidden="true"
              />
            ) : (
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-600"
                aria-hidden="true"
              />
            )}
            <p className="leading-relaxed">
              <span className="font-semibold">{budgetAlert.title}</span>
              <span className="mx-1.5" aria-hidden="true">
                ·
              </span>
              <span className="tabular-nums">{budgetAlert.detail}</span>
            </p>
          </div>
        )}
      </div>
    </section>
  );
}
