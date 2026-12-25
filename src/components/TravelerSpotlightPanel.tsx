import {
  CalendarDays,
  FileText,
  Target,
  TrendingDown,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import type { CurrencyCode, Friend } from '../types/trip';
import {
  formatMinorUnits,
  formatMinorUnitsInput,
  formatSignedMinorUnits,
  getCurrencyConfig,
  parseAmountToMinorUnits,
} from '../utils/currency';
import { computeNightsBetween, formatStayRangeLabel } from '../utils/stayProration';
import { computeTravelerBudgetStatus } from '../utils/travelerBudget';
import type { TravelerSpendSummary } from '../utils/travelerStats';

interface TravelerSpotlightPanelProps {
  summary: TravelerSpendSummary;
  friends?: Friend[];
  selectedFriendId: string;
  myFriendId?: string | null;
  tripStartDate?: string;
  tripEndDate?: string;
  onSelectFriend: (friendId: string) => void;
  onUpdateFriendBudgetCap?: (friendId: string, budgetCapMinor: number | undefined) => void;
  onUpdateFriendStayDates?: (
    friendId: string,
    dates: { arrivalDate?: string; departureDate?: string },
  ) => void;
  onOpenStatement?: (friendId: string) => void;
  currency: CurrencyCode;
  isLocked?: boolean;
  embedded?: boolean;
}

const CATEGORY_BAR_COLOR: Record<string, string> = {
  lodging: 'bg-blue-600',
  meals: 'bg-emerald-600',
  transit: 'bg-amber-500',
  other: 'bg-slate-500',
};

export function TravelerSpotlightPanel({
  summary,
  friends = [],
  selectedFriendId,
  myFriendId,
  tripStartDate = '',
  tripEndDate = '',
  onSelectFriend,
  onUpdateFriendBudgetCap,
  onUpdateFriendStayDates,
  onOpenStatement,
  currency,
  isLocked = false,
  embedded = false,
}: TravelerSpotlightPanelProps) {
  const activeProfile =
    summary.profiles.find((p) => p.friendId === selectedFriendId) ??
    summary.profiles[0] ??
    null;

  const [editingCap, setEditingCap] = useState(false);
  const [capInput, setCapInput] = useState('');
  const [capError, setCapError] = useState<string | null>(null);

  const [editingStay, setEditingStay] = useState(false);
  const [arrivalInput, setArrivalInput] = useState('');
  const [departureInput, setDepartureInput] = useState('');
  const [stayError, setStayError] = useState<string | null>(null);

  const activeFriendRecord = activeProfile
    ? friends.find((f) => f.id === activeProfile.friendId)
    : undefined;

  useEffect(() => {
    setEditingCap(false);
    setCapError(null);
    setCapInput(
      activeFriendRecord?.budgetCapMinor
        ? formatMinorUnitsInput(activeFriendRecord.budgetCapMinor, currency)
        : '',
    );
    setEditingStay(false);
    setStayError(null);
    setArrivalInput(activeFriendRecord?.arrivalDate ?? tripStartDate);
    setDepartureInput(activeFriendRecord?.departureDate ?? tripEndDate);
  }, [
    activeProfile?.friendId,
    activeFriendRecord?.budgetCapMinor,
    activeFriendRecord?.arrivalDate,
    activeFriendRecord?.departureDate,
    tripStartDate,
    tripEndDate,
    currency,
  ]);

  if (!activeProfile) {
    return null;
  }

  const stayLabel =
    activeFriendRecord && tripStartDate && tripEndDate
      ? formatStayRangeLabel(activeFriendRecord, tripStartDate, tripEndDate)
      : null;
  const fullTripNights =
    tripStartDate && tripEndDate ? computeNightsBetween(tripStartDate, tripEndDate) : 0;

  const handleSaveStay = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateFriendStayDates) return;
    const arr = arrivalInput.trim();
    const dep = departureInput.trim();
    if (!arr && !dep) {
      onUpdateFriendStayDates(activeProfile.friendId, {});
      setEditingStay(false);
      setStayError(null);
      return;
    }
    if (!arr || !dep) {
      setStayError('Pick both arrival and departure dates.');
      return;
    }
    if (dep < arr) {
      setStayError('Departure date must be on or after arrival.');
      return;
    }
    onUpdateFriendStayDates(activeProfile.friendId, {
      arrivalDate: arr,
      departureDate: dep,
    });
    setEditingStay(false);
    setStayError(null);
  };

  const budgetStatus = computeTravelerBudgetStatus(
    activeProfile.shareTripMinor,
    activeFriendRecord?.budgetCapMinor,
  );
  const currencyConfig = getCurrencyConfig(currency);

  const handleSaveCap = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onUpdateFriendBudgetCap) return;
    const trimmed = capInput.trim();
    if (!trimmed) {
      onUpdateFriendBudgetCap(activeProfile.friendId, undefined);
      setEditingCap(false);
      setCapError(null);
      return;
    }
    const parsed = parseAmountToMinorUnits(trimmed, currency);
    if (!parsed) {
      setCapError('Enter a positive budget amount.');
      return;
    }
    onUpdateFriendBudgetCap(activeProfile.friendId, parsed);
    setEditingCap(false);
    setCapError(null);
  };

  const isPositiveNet = activeProfile.netMinor > 0;
  const isNegativeNet = activeProfile.netMinor < 0;
  const netTone = isPositiveNet
    ? 'text-emerald-700'
    : isNegativeNet
      ? 'text-red-700'
      : 'text-slate-600';
  const netLabel = isPositiveNet
    ? 'Gets back'
    : isNegativeNet
      ? 'Owes group'
      : 'Settled';

  return (
    <section
      id="traveler-spotlight"
      aria-label={embedded ? 'Traveler Spend Spotlight' : undefined}
      aria-labelledby={embedded ? undefined : 'traveler-spotlight-heading'}
      data-testid="traveler-spotlight-panel"
      className={embedded ? '' : 'rounded-xl border border-slate-200 bg-white'}
    >
      <div
        className={`border-b border-slate-200 space-y-3 ${
          embedded ? 'px-4 py-3.5' : 'p-5'
        }`}
      >
        {!embedded && (
          <div className="flex items-start justify-between gap-3">
            <div>
              <h2
                id="traveler-spotlight-heading"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Traveler Spend Spotlight
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Personal cost, out-of-pocket spend, and category mix per person.
              </p>
            </div>
            <UserCheck className="h-4 w-4 text-blue-700 shrink-0 mt-1" aria-hidden="true" />
          </div>
        )}

        {/* Traveler Selector + Statement Action */}
        <div className="flex items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Select traveler to inspect"
            className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
          >
            {summary.profiles.map((profile) => {
              const active = profile.friendId === activeProfile.friendId;
              return (
                <button
                  key={profile.friendId}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`spotlight-tab-${profile.friendId}`}
                  onClick={() => onSelectFriend(profile.friendId)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {profile.name}
                  {profile.friendId === myFriendId ? ' (You)' : ''}
                </button>
              );
            })}
          </div>

          {onOpenStatement && (
            <button
              type="button"
              data-testid="spotlight-statement-button"
              onClick={() => onOpenStatement(activeProfile.friendId)}
              title={`Open shareable statement card for ${activeProfile.name}`}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <FileText className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Statement</span>
            </button>
          )}
        </div>
      </div>

      {/* Key Metrics */}
      <div className="grid grid-cols-2 gap-px border-b border-slate-200 bg-slate-200">
        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Personal Trip Cost</p>
          <p
            data-testid="spotlight-personal-cost"
            className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums"
          >
            {formatMinorUnits(activeProfile.shareTripMinor, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {activeProfile.vsGroupAvgPercent === null ? (
              'No shared spend yet'
            ) : activeProfile.vsGroupAvgPercent === 0 ? (
              'Matches group avg'
            ) : (
              <span
                className={`inline-flex items-center gap-1 font-medium ${
                  activeProfile.vsGroupAvgPercent > 0
                    ? 'text-amber-700'
                    : 'text-emerald-700'
                }`}
              >
                {activeProfile.vsGroupAvgPercent > 0 ? (
                  <TrendingUp className="h-3 w-3 shrink-0" aria-hidden="true" />
                ) : (
                  <TrendingDown className="h-3 w-3 shrink-0" aria-hidden="true" />
                )}
                <span>
                  {activeProfile.vsGroupAvgPercent > 0
                    ? `+${activeProfile.vsGroupAvgPercent}%`
                    : `${activeProfile.vsGroupAvgPercent}%`}{' '}
                  vs avg
                </span>
              </span>
            )}
          </p>
        </div>

        <div className="bg-white p-4">
          <p className="text-xs font-medium text-slate-500">Paid Out of Pocket</p>
          <p
            data-testid="spotlight-paid-total"
            className="mt-1 font-mono text-lg font-semibold text-slate-900 tabular-nums"
          >
            {formatMinorUnits(activeProfile.paidTripMinor, currency)}
          </p>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {activeProfile.paidCount} paid · {activeProfile.involvedCount} shared
          </p>
        </div>
      </div>

      {/* Personal Budget Cap */}
      {(onUpdateFriendBudgetCap || budgetStatus.hasCap) && (
        <div
          data-testid="spotlight-budget-cap-section"
          className={`border-b border-slate-200 bg-slate-50/50 space-y-2 ${
            embedded ? 'px-4 py-3' : 'px-5 py-3.5'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <Target className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Personal Budget Cap</span>
              {budgetStatus.hasCap && (
                <span
                  className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                    budgetStatus.level === 'over'
                      ? 'bg-rose-100 text-rose-800'
                      : budgetStatus.level === 'warning'
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {budgetStatus.level === 'over'
                    ? 'Over Cap'
                    : budgetStatus.level === 'warning'
                      ? 'Near Cap'
                      : 'On Track'}
                </span>
              )}
            </span>

            {onUpdateFriendBudgetCap && !isLocked && !editingCap && (
              <button
                type="button"
                data-testid="spotlight-edit-cap-button"
                onClick={() => {
                  setCapInput(
                    activeFriendRecord?.budgetCapMinor
                      ? formatMinorUnitsInput(activeFriendRecord.budgetCapMinor, currency)
                      : '',
                  );
                  setCapError(null);
                  setEditingCap(true);
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                {budgetStatus.hasCap ? 'Edit cap' : 'Set cap'}
              </button>
            )}
          </div>

          {editingCap ? (
            <form onSubmit={handleSaveCap} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <div className="relative flex-1">
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-400">
                    {currencyConfig.symbol}
                  </span>
                  <input
                    type="text"
                    inputMode="decimal"
                    data-testid="spotlight-cap-input"
                    aria-label={`Personal budget cap for ${activeProfile.name}`}
                    value={capInput}
                    onChange={(e) => {
                      setCapInput(e.target.value);
                      if (capError) setCapError(null);
                    }}
                    placeholder={currencyConfig.decimals === 0 ? '50000' : '500.00'}
                    autoFocus
                    className="w-full rounded-md border border-slate-200 bg-white py-1 pl-7 pr-2 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
                <button
                  type="submit"
                  data-testid="spotlight-save-cap-button"
                  className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  Save
                </button>
                {budgetStatus.hasCap && (
                  <button
                    type="button"
                    data-testid="spotlight-clear-cap-button"
                    onClick={() => {
                      onUpdateFriendBudgetCap?.(activeProfile.friendId, undefined);
                      setEditingCap(false);
                      setCapError(null);
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Clear
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingCap(false);
                    setCapError(null);
                  }}
                  className="rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
              {capError && (
                <p role="alert" className="text-[11px] font-medium text-rose-700">
                  {capError}
                </p>
              )}
            </form>
          ) : budgetStatus.hasCap && budgetStatus.capMinor !== null ? (
            <div className="space-y-1">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                <div
                  className={`h-full transition-all duration-200 ${
                    budgetStatus.level === 'over'
                      ? 'bg-rose-600'
                      : budgetStatus.level === 'warning'
                        ? 'bg-amber-500'
                        : 'bg-emerald-600'
                  }`}
                  style={{ width: `${budgetStatus.barPercent}%` }}
                />
              </div>
              <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
                <span className="font-mono text-slate-600">
                  {formatMinorUnits(budgetStatus.spentMinor, currency)} of{' '}
                  <strong className="text-slate-900">
                    {formatMinorUnits(budgetStatus.capMinor, currency)}
                  </strong>{' '}
                  ({budgetStatus.percentUsed}%)
                </span>
                <span
                  className={`font-mono font-semibold ${
                    budgetStatus.level === 'over'
                      ? 'text-rose-700'
                      : budgetStatus.level === 'warning'
                        ? 'text-amber-700'
                        : 'text-emerald-700'
                  }`}
                >
                  {budgetStatus.level === 'over'
                    ? `${formatMinorUnits(budgetStatus.overByMinor, currency)} over`
                    : `${formatMinorUnits(budgetStatus.remainingMinor ?? 0, currency)} left`}
                </span>
              </div>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">
              No personal spending cap set for {activeProfile.name}.
            </p>
          )}
        </div>
      )}

      {/* Stay Dates for Prorated Lodging */}
      {(onUpdateFriendStayDates || stayLabel) && (
        <div
          data-testid="spotlight-stay-dates-section"
          className={`border-b border-slate-200 bg-slate-50/30 space-y-2 ${
            embedded ? 'px-4 py-2.5' : 'px-5 py-3'
          }`}
        >
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-semibold text-slate-800">
              <CalendarDays className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Stay Dates</span>
            </span>
            {onUpdateFriendStayDates && !isLocked && !editingStay && (
              <button
                type="button"
                data-testid="spotlight-edit-stay-button"
                onClick={() => {
                  setArrivalInput(activeFriendRecord?.arrivalDate ?? tripStartDate);
                  setDepartureInput(activeFriendRecord?.departureDate ?? tripEndDate);
                  setStayError(null);
                  setEditingStay(true);
                }}
                className="text-[11px] font-medium text-blue-700 hover:underline whitespace-nowrap"
              >
                {stayLabel ? 'Edit dates' : 'Set dates'}
              </button>
            )}
          </div>

          {editingStay ? (
            <form onSubmit={handleSaveStay} className="space-y-1.5">
              <div className="grid grid-cols-2 gap-1.5">
                <label className="space-y-0.5 text-[10.5px] text-slate-500">
                  <span>Arrival</span>
                  <input
                    type="date"
                    data-testid="spotlight-arrival-input"
                    value={arrivalInput}
                    onChange={(e) => {
                      setArrivalInput(e.target.value);
                      if (stayError) setStayError(null);
                    }}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </label>
                <label className="space-y-0.5 text-[10.5px] text-slate-500">
                  <span>Departure</span>
                  <input
                    type="date"
                    data-testid="spotlight-departure-input"
                    value={departureInput}
                    onChange={(e) => {
                      setDepartureInput(e.target.value);
                      if (stayError) setStayError(null);
                    }}
                    className="w-full rounded-md border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </label>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="submit"
                  data-testid="spotlight-save-stay-button"
                  className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
                >
                  Save dates
                </button>
                {stayLabel && (
                  <button
                    type="button"
                    data-testid="spotlight-clear-stay-button"
                    onClick={() => {
                      onUpdateFriendStayDates?.(activeProfile.friendId, {});
                      setEditingStay(false);
                      setStayError(null);
                    }}
                    className="rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-600 hover:bg-slate-100 whitespace-nowrap"
                  >
                    Full trip
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setEditingStay(false);
                    setStayError(null);
                  }}
                  className="rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800"
                >
                  Cancel
                </button>
              </div>
              {stayError && (
                <p role="alert" className="text-[11px] font-medium text-rose-700">
                  {stayError}
                </p>
              )}
            </form>
          ) : (
            <p className="text-[11px] text-slate-600 tabular-nums" data-testid="spotlight-stay-summary">
              {stayLabel ? (
                <span className="font-medium text-slate-800">{stayLabel}</span>
              ) : (
                `Full trip${fullTripNights > 0 ? ` (${fullTripNights} ${fullTripNights === 1 ? 'night' : 'nights'})` : ''} — used to prorate lodging splits.`
              )}
            </p>
          )}
        </div>
      )}

      {/* Category Stats */}
      <div className={embedded ? 'p-4 space-y-3' : 'p-5 space-y-3'}>
        <div className="flex items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-800">
            {activeProfile.name}
            {activeProfile.friendId === myFriendId ? ' (You)' : ''}’s Category Breakdown
          </span>
          <span className={`font-mono font-semibold tabular-nums ${netTone}`}>
            {netLabel}: {formatSignedMinorUnits(activeProfile.netMinor, currency)}
          </span>
        </div>

        {activeProfile.shareTripMinor === 0 ? (
          <p className="py-3 text-xs text-slate-500">
            {activeProfile.name} has no shared receipt expenses yet.
          </p>
        ) : (
          <div className="space-y-2.5" data-testid="spotlight-category-list">
            {activeProfile.categoryStats.map((cat) => (
              <div key={cat.category} className="space-y-1">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-medium text-slate-700">
                    {cat.label}
                    {activeProfile.topCategory?.category === cat.category && (
                      <span className="ml-1.5 text-[11px] font-semibold text-blue-700">
                        · Top spend
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-slate-700 tabular-nums">
                    <span className="font-semibold text-slate-900">
                      {formatMinorUnits(cat.shareMinor, currency)}
                    </span>{' '}
                    <span className="text-slate-400">({cat.percentOfPersonalSpend}%)</span>
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className={`h-full transition-all duration-200 ${
                      CATEGORY_BAR_COLOR[cat.category] ?? 'bg-blue-600'
                    }`}
                    style={{
                      width: `${Math.min(100, Math.max(cat.shareMinor > 0 ? 4 : 0, cat.percentOfPersonalSpend))}%`,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}

        {activeProfile.largestExpense && (
          <div className="border-t border-slate-100 pt-3 flex items-center justify-between gap-2 text-xs text-slate-500">
            <span className="truncate">
              Biggest share:{' '}
              <span className="font-medium text-slate-800">
                {activeProfile.largestExpense.description}
              </span>
            </span>
            <span className="font-mono font-medium text-slate-700 tabular-nums shrink-0">
              {formatMinorUnits(activeProfile.largestExpense.personalShareMinor, currency)}
            </span>
          </div>
        )}
      </div>
    </section>
  );
}
