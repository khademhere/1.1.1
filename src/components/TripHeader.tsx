import {
  Activity,
  AlertOctagon,
  AlertTriangle,
  ArrowLeftRight,
  Calendar,
  Check,
  ChevronDown,
  Cloud,
  Gauge,
  Layers,
  Lock,
  Minus,
  Pencil,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  Unlock,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CategorySummary,
  CurrencyCode,
  ExpenseCategory,
  Friend,
  TripLibraryEntry,
} from '../types/trip';
import {
  computeBudgetPace,
  computeBudgetStatus,
  computeCategoryBudgetStatuses,
  computeSafeToSpendGauge,
  formatBudgetPercent,
  getBudgetAlertCopy,
} from '../utils/budget';
import { SafeToSpendGauge } from './SafeToSpendGauge';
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
import { CATEGORY_LABELS, CATEGORY_ORDER, type SpendingTrend } from '../utils/settlement';
import type { FxVolatilityReport } from '../utils/fxVolatility';

interface TripHeaderProps {
  tripName: string;
  currency: CurrencyCode;
  startDate: string;
  endDate: string;
  budgetLimitMinor?: number;
  categoryBudgets?: Partial<Record<ExpenseCategory, number>>;
  categoryBreakdown: CategorySummary[];
  todayIso: string;
  friendCount: number;
  receiptCount: number;
  totalSpendMinor: number;
  refundTotalMinor?: number;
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
  onUpdateBudgetLimit: (
    limitMinor?: number,
    categoryBudgets?: Partial<Record<ExpenseCategory, number>>,
  ) => void;
  onChangeCurrency: (currency: CurrencyCode) => void;
  onOpenConverter: () => void;
  onOpenVolatility?: () => void;
  fxVolatilityReport?: FxVolatilityReport | null;
  onOpenRecap?: () => void;
  isLocked?: boolean;
  lockedAt?: string;
  lockedByName?: string;
  canUnlockTrip?: boolean;
  onLockTrip?: () => void;
  onOpenPreLockAudit?: () => void;
  onUnlockTrip?: () => void;
}

export function TripHeader({
  tripName,
  currency,
  startDate,
  endDate,
  budgetLimitMinor,
  categoryBudgets,
  categoryBreakdown,
  todayIso,
  friendCount,
  receiptCount,
  totalSpendMinor,
  refundTotalMinor = 0,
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
  onOpenVolatility,
  fxVolatilityReport,
  onOpenRecap,
  isLocked = false,
  lockedAt,
  lockedByName,
  canUnlockTrip = true,
  onLockTrip,
  onOpenPreLockAudit,
  onUnlockTrip,
}: TripHeaderProps) {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(tripName);
  const [showLockConfirm, setShowLockConfirm] = useState(false);

  const [isEditingDates, setIsEditingDates] = useState(false);
  const [draftStart, setDraftStart] = useState(startDate);
  const [draftEnd, setDraftEnd] = useState(endDate);
  const [dateError, setDateError] = useState<string | null>(null);

  const [isEditingBudget, setIsEditingBudget] = useState(false);
  const [showCategoryBudgets, setShowCategoryBudgets] = useState(false);
  const [draftBudget, setDraftBudget] = useState(
    budgetLimitMinor ? formatMinorUnitsInput(budgetLimitMinor, currency) : '',
  );
  const [draftCategoryBudgets, setDraftCategoryBudgets] = useState<
    Record<ExpenseCategory, string>
  >({
    lodging: '',
    meals: '',
    transit: '',
    other: '',
  });
  const [budgetError, setBudgetError] = useState<string | null>(null);

  const buildCategoryDrafts = (
    source?: Partial<Record<ExpenseCategory, number>>,
  ): Record<ExpenseCategory, string> => ({
    lodging: source?.lodging ? formatMinorUnitsInput(source.lodging, currency) : '',
    meals: source?.meals ? formatMinorUnitsInput(source.meals, currency) : '',
    transit: source?.transit ? formatMinorUnitsInput(source.transit, currency) : '',
    other: source?.other ? formatMinorUnitsInput(source.other, currency) : '',
  });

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
    setDraftCategoryBudgets(buildCategoryDrafts(categoryBudgets));
    setBudgetError(null);
  }, [budgetLimitMinor, categoryBudgets, currency]);

  const avgPerPersonMinor = friendCount > 0 ? Math.round(totalSpendMinor / friendCount) : 0;
  const durationDays = computeTripDurationDays(startDate, endDate);
  const formattedRange = formatTripDateRange(startDate, endDate);
  const budgetStatus = computeBudgetStatus(totalSpendMinor, budgetLimitMinor);
  const budgetAlert = getBudgetAlertCopy(budgetStatus, currency);

  const budgetPace = useMemo(
    () =>
      computeBudgetPace({
        spentMinor: totalSpendMinor,
        limitMinor: budgetLimitMinor,
        startDate,
        endDate,
        todayIso,
        currency,
      }),
    [totalSpendMinor, budgetLimitMinor, startDate, endDate, todayIso, currency],
  );

  const safeToSpendGauge = useMemo(
    () =>
      computeSafeToSpendGauge({
        spentMinor: totalSpendMinor,
        limitMinor: budgetLimitMinor,
        refundTotalMinor,
        friendCount,
        startDate,
        endDate,
        todayIso,
      }),
    [
      totalSpendMinor,
      budgetLimitMinor,
      refundTotalMinor,
      friendCount,
      startDate,
      endDate,
      todayIso,
    ],
  );

  const categoryBudgetStatuses = useMemo(
    () => computeCategoryBudgetStatuses(categoryBreakdown, categoryBudgets),
    [categoryBreakdown, categoryBudgets],
  );

  const activeCategoryBudgetCount = categoryBudgetStatuses.filter((c) => c.hasLimit).length;
  const categoryAlertCount = categoryBudgetStatuses.filter(
    (c) => c.level === 'warning' || c.level === 'exceeded',
  ).length;

  const handleOpenBudgetEditor = () => {
    setDraftBudget(
      budgetLimitMinor ? formatMinorUnitsInput(budgetLimitMinor, currency) : '',
    );
    setDraftCategoryBudgets(buildCategoryDrafts(categoryBudgets));
    setBudgetError(null);
    setIsEditingBudget(true);
  };

  const handleSaveBudget = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = draftBudget.trim();
    let parsedTotal: number | undefined;
    if (trimmed) {
      const minor = parseAmountToMinorUnits(trimmed, currency);
      if (minor === null) {
        setBudgetError('Enter a positive group spending limit (e.g. 2400).');
        return;
      }
      parsedTotal = minor;
    }

    const nextCategoryBudgets: Partial<Record<ExpenseCategory, number>> = {};
    let hasAnyCategory = false;
    for (const cat of CATEGORY_ORDER) {
      const catRaw = draftCategoryBudgets[cat]?.trim() ?? '';
      if (!catRaw) continue;
      const catMinor = parseAmountToMinorUnits(catRaw, currency);
      if (catMinor === null) {
        setBudgetError(`Enter a valid positive limit for ${CATEGORY_LABELS[cat]}.`);
        return;
      }
      nextCategoryBudgets[cat] = catMinor;
      hasAnyCategory = true;
    }

    onUpdateBudgetLimit(parsedTotal, hasAnyCategory ? nextCategoryBudgets : undefined);
    setBudgetError(null);
    setIsEditingBudget(false);
  };

  const handleClearBudget = () => {
    onUpdateBudgetLimit(undefined, undefined);
    setDraftBudget('');
    setDraftCategoryBudgets({ lodging: '', meals: '', transit: '', other: '' });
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
                if (isLocked) return;
                setDraftStart(startDate);
                setDraftEnd(endDate);
                setDateError(null);
                setIsEditingDates((prev) => !prev);
              }}
              disabled={isLocked}
              aria-expanded={isEditingDates}
              aria-label="Edit trip dates"
              data-testid="trip-dates-button"
              className="inline-flex items-center gap-1 rounded text-slate-600 transition-colors hover:text-blue-700 hover:underline underline-offset-2 disabled:cursor-default disabled:hover:text-slate-600 disabled:hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 tabular-nums"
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
            <div className="mt-1 flex flex-wrap items-center gap-2.5">
              <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 text-balance">
                {tripName}
              </h1>
              {!isLocked && (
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
              )}
              {isLocked && (
                <span
                  data-testid="trip-locked-badge"
                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700 shrink-0"
                >
                  <Lock className="h-3 w-3" aria-hidden="true" />
                  <span>Locked</span>
                </span>
              )}
              {onOpenVolatility && fxVolatilityReport && (
                <button
                  type="button"
                  onClick={onOpenVolatility}
                  data-testid="fx-volatility-badge"
                  data-severity={fxVolatilityReport.severity}
                  title={fxVolatilityReport.headline}
                  aria-label={`${fxVolatilityReport.headline}. Open FX volatility breakdown`}
                  className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    fxVolatilityReport.severity === 'high'
                      ? 'border-rose-200 bg-rose-50 text-rose-800 hover:bg-rose-100'
                      : fxVolatilityReport.severity === 'moderate'
                        ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                        : 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                  }`}
                >
                  {fxVolatilityReport.severity === 'high' ? (
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : fxVolatilityReport.direction === 'up' ? (
                    <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : fxVolatilityReport.direction === 'down' ? (
                    <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                  ) : (
                    <Activity className="h-3 w-3 shrink-0" aria-hidden="true" />
                  )}
                  <span>{fxVolatilityReport.badgeLabel}</span>
                </button>
              )}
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
              disabled={isLocked}
              onChange={(e) => onChangeCurrency(e.target.value as CurrencyCode)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:border-slate-300 disabled:cursor-not-allowed disabled:opacity-60 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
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

          {onOpenRecap && (
            <button
              type="button"
              onClick={onOpenRecap}
              data-testid="open-trip-recap"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Sparkles className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Recap</span>
            </button>
          )}

          {isLocked
            ? onUnlockTrip && (
                <button
                  type="button"
                  onClick={onUnlockTrip}
                  disabled={!canUnlockTrip}
                  data-testid="unlock-trip-button"
                  title={
                    canUnlockTrip
                      ? 'Unlock trip to resume editing'
                      : 'Only the trip owner can unlock this cloud trip'
                  }
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-slate-900 px-3 py-1.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Unlock className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Unlock</span>
                </button>
              )
            : onLockTrip && (
                <button
                  type="button"
                  onClick={() => {
                    if (onOpenPreLockAudit) {
                      onOpenPreLockAudit();
                    } else if (transferCount === 0) {
                      onLockTrip();
                    } else {
                      setShowLockConfirm((prev) => !prev);
                    }
                  }}
                  data-testid="lock-trip-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Lock className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Lock Trip</span>
                </button>
              )}
        </div>
      </div>

      {/* Inline Lock Banner or Confirmation */}
      {isLocked && (
        <div
          role="status"
          data-testid="trip-locked-banner"
          className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-300 bg-slate-100/90 px-4 py-2.5 text-xs text-slate-800"
        >
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-slate-600 shrink-0" aria-hidden="true" />
            <span>
              <strong className="font-semibold">Trip locked (read-only).</strong>{' '}
              {lockedByName ? `Locked by ${lockedByName}` : 'Locked after wrap-up'}
              {lockedAt
                ? ` on ${new Date(lockedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`
                : ''}
              . You can still view the map, itinerary, recap, and export CSV/PDF.
            </span>
          </div>
          {!canUnlockTrip && (
            <span className="text-[11px] font-medium text-slate-500">
              Owner only to unlock
            </span>
          )}
        </div>
      )}

      {!isLocked && showLockConfirm && (
        <div
          role="region"
          aria-label="Confirm trip lock"
          data-testid="lock-trip-confirm"
          className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
            <p>
              <strong className="font-semibold">
                {transferCount} unsettled {transferCount === 1 ? 'transfer' : 'transfers'} remaining.
              </strong>{' '}
              Locking makes expenses, settlements, itinerary, packing, and polls read-only for everyone.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowLockConfirm(false)}
              className="rounded-lg border border-amber-200 bg-white px-2.5 py-1.5 font-medium text-amber-900 hover:bg-amber-100/60"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-lock-trip-button"
              onClick={() => {
                setShowLockConfirm(false);
                onLockTrip?.();
              }}
              className="inline-flex items-center gap-1 rounded-lg bg-slate-900 px-3 py-1.5 font-medium text-white hover:bg-slate-800"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Lock Anyway</span>
            </button>
          </div>
        </div>
      )}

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
                <>
                  <button
                    type="button"
                    onClick={() => setShowCategoryBudgets((prev) => !prev)}
                    aria-expanded={showCategoryBudgets}
                    data-testid="category-budgets-toggle"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      categoryAlertCount > 0
                        ? 'border-amber-200 bg-amber-50/70 text-amber-800 hover:bg-amber-100/70'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <span className="tabular-nums">
                      Categories{activeCategoryBudgetCount > 0 ? ` (${activeCategoryBudgetCount})` : ''}
                    </span>
                    <ChevronDown
                      className={`h-3 w-3 transition-transform duration-150 ${
                        showCategoryBudgets ? 'rotate-180' : ''
                      }`}
                      aria-hidden="true"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={handleOpenBudgetEditor}
                    disabled={isLocked}
                    data-testid="edit-budget-button"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Pencil className="h-3 w-3 text-slate-400" aria-hidden="true" />
                    <span>{budgetStatus.hasLimit ? 'Edit Budget' : 'Set Budget'}</span>
                  </button>
                </>
              )}
            </div>
          </div>

          {isEditingBudget && (
            <form
              onSubmit={handleSaveBudget}
              data-testid="budget-editor-form"
              className="mt-2.5 space-y-3 border-t border-slate-100 pt-2.5"
            >
              <div className="flex flex-wrap items-center gap-2">
                <label
                  htmlFor="trip-budget-input"
                  className="text-xs font-medium text-slate-600"
                >
                  Group cap ({CURRENCIES[currency].symbol})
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
                {(budgetStatus.hasLimit || activeCategoryBudgetCount > 0) && (
                  <button
                    type="button"
                    onClick={handleClearBudget}
                    data-testid="remove-budget-button"
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Clear All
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
              </div>

              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {CATEGORY_ORDER.map((cat) => (
                  <label key={cat} className="space-y-1">
                    <span className="block text-[11px] font-medium text-slate-500">
                      {CATEGORY_LABELS[cat]} cap ({CURRENCIES[currency].symbol})
                    </span>
                    <input
                      type="text"
                      inputMode="decimal"
                      data-testid={`category-budget-input-${cat}`}
                      value={draftCategoryBudgets[cat]}
                      onChange={(e) => {
                        const value = e.target.value;
                        setDraftCategoryBudgets((prev) => ({
                          ...prev,
                          [cat]: value,
                        }));
                        if (budgetError) setBudgetError(null);
                      }}
                      placeholder="Optional"
                      className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </label>
                ))}
              </div>

              {budgetError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {budgetError}
                </p>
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

          {/* Daily Burn-Rate Pace Row */}
          <div
            data-testid="budget-pace-summary"
            className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600"
          >
            <Gauge
              className={`h-3.5 w-3.5 shrink-0 ${
                budgetPace.health === 'over'
                  ? 'text-red-600'
                  : budgetPace.health === 'ahead'
                    ? 'text-amber-600'
                    : budgetPace.health === 'on-track'
                      ? 'text-emerald-600'
                      : 'text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span
              className={`font-mono font-medium tabular-nums ${
                budgetPace.health === 'over'
                  ? 'text-red-700'
                  : budgetPace.health === 'ahead'
                    ? 'text-amber-700'
                    : budgetPace.health === 'on-track'
                      ? 'text-emerald-700'
                      : 'text-slate-700'
              }`}
            >
              {budgetPace.headline}
            </span>
            <span aria-hidden="true" className="text-slate-300">
              ·
            </span>
            <span className="text-slate-500 tabular-nums">{budgetPace.detail}</span>
          </div>

          <SafeToSpendGauge
            gauge={safeToSpendGauge}
            currency={currency}
            friendCount={friendCount}
          />

          {/* Expandable Per-Category Budget Breakdown */}
          {showCategoryBudgets && (
            <div
              data-testid="category-budgets-panel"
              className="mt-3 grid grid-cols-1 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-2 lg:grid-cols-4"
            >
              {categoryBudgetStatuses.map((cat) => (
                <div
                  key={cat.category}
                  data-testid={`category-budget-card-${cat.category}`}
                  className="bg-white p-3 space-y-1.5"
                >
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-slate-800">{cat.label}</span>
                    <span
                      className={`font-mono font-medium tabular-nums ${
                        cat.level === 'exceeded'
                          ? 'text-red-700'
                          : cat.level === 'warning'
                            ? 'text-amber-700'
                            : cat.hasLimit
                              ? 'text-emerald-700'
                              : 'text-slate-400'
                      }`}
                    >
                      {cat.hasLimit ? formatBudgetPercent(cat.percentUsed) : 'No cap'}
                    </span>
                  </div>
                  <p className="font-mono text-xs text-slate-600 tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {formatMinorUnits(cat.spentMinor, currency)}
                    </span>
                    {cat.hasLimit && (
                      <span className="text-slate-400">
                        {' '}
                        / {formatMinorUnits(cat.limitMinor, currency)}
                      </span>
                    )}
                  </p>
                  {cat.hasLimit && (
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className={`h-full transition-all duration-200 ${
                          cat.level === 'exceeded'
                            ? 'bg-red-600'
                            : cat.level === 'warning'
                              ? 'bg-amber-500'
                              : 'bg-blue-600'
                        }`}
                        style={{ width: `${cat.barPercent}%` }}
                      />
                    </div>
                  )}
                </div>
              ))}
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
