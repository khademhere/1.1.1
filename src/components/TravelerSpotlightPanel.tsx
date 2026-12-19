import { TrendingDown, TrendingUp, UserCheck } from 'lucide-react';
import type { CurrencyCode } from '../types/trip';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';
import type { TravelerSpendSummary } from '../utils/travelerStats';

interface TravelerSpotlightPanelProps {
  summary: TravelerSpendSummary;
  selectedFriendId: string;
  myFriendId?: string | null;
  onSelectFriend: (friendId: string) => void;
  currency: CurrencyCode;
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
  selectedFriendId,
  myFriendId,
  onSelectFriend,
  currency,
  embedded = false,
}: TravelerSpotlightPanelProps) {
  const activeProfile =
    summary.profiles.find((p) => p.friendId === selectedFriendId) ??
    summary.profiles[0] ??
    null;

  if (!activeProfile) {
    return null;
  }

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

        {/* Traveler Selector */}
        <div
          role="tablist"
          aria-label="Select traveler to inspect"
          className="flex items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1"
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
