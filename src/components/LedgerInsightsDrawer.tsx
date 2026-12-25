import { ChevronDown, Repeat, UserCheck } from 'lucide-react';
import { useState } from 'react';
import type { CurrencyCode, Friend, RecurringExpense } from '../types/trip';
import type { TravelerSpendSummary } from '../utils/travelerStats';
import { RecurringExpensesPanel } from './RecurringExpensesPanel';
import { TravelerSpotlightPanel } from './TravelerSpotlightPanel';

type DrawerTab = 'spotlight' | 'recurring';

interface LedgerInsightsDrawerProps {
  summary: TravelerSpendSummary;
  selectedFriendId: string;
  myFriendId?: string | null;
  onSelectFriend: (friendId: string) => void;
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
  onUpdateFriendBudgetCap?: (friendId: string, budgetCapMinor: number | undefined) => void;
  onUpdateFriendStayDates?: (
    friendId: string,
    dates: { arrivalDate?: string; departureDate?: string },
  ) => void;
  onOpenStatement?: (friendId: string) => void;
  isLocked?: boolean;
}

export function LedgerInsightsDrawer({
  summary,
  selectedFriendId,
  myFriendId,
  onSelectFriend,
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
  onUpdateFriendBudgetCap,
  onUpdateFriendStayDates,
  onOpenStatement,
  isLocked = false,
}: LedgerInsightsDrawerProps) {
  const [activeTab, setActiveTab] = useState<DrawerTab>('spotlight');
  const [expanded, setExpanded] = useState(true);

  const hasSpotlight = summary.profiles.length > 0;
  const effectiveTab: DrawerTab = hasSpotlight ? activeTab : 'recurring';

  return (
    <section
      id="insights-drawer"
      aria-label="Spotlight and recurring rules"
      data-testid="insights-recurring-drawer"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white overflow-hidden"
    >
      <div
        className={`flex items-center justify-between gap-2 px-3.5 py-2.5 ${
          expanded ? 'border-b border-slate-200 bg-slate-50/50' : 'bg-white'
        }`}
      >
        <div
          role="tablist"
          aria-label="Ledger tools"
          className="inline-flex min-w-0 items-center gap-1 rounded-lg bg-slate-100 p-1"
        >
          {hasSpotlight && (
            <button
              type="button"
              role="tab"
              aria-selected={effectiveTab === 'spotlight'}
              data-testid="drawer-tab-spotlight"
              onClick={() => {
                setActiveTab('spotlight');
                setExpanded(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                effectiveTab === 'spotlight'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <UserCheck className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
              <span>Spotlight</span>
            </button>
          )}

          <button
            type="button"
            role="tab"
            aria-selected={effectiveTab === 'recurring'}
            data-testid="drawer-tab-recurring"
            onClick={() => {
              setActiveTab('recurring');
              setExpanded(true);
            }}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
              effectiveTab === 'recurring'
                ? 'bg-white text-slate-900 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Repeat className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
            <span>
              Recurring
              {recurringExpenses.length > 0 && (
                <span className="ml-1 font-mono text-[11px] text-slate-500 tabular-nums">
                  ({recurringExpenses.length})
                </span>
              )}
            </span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse drawer' : 'Expand drawer'}
          data-testid="drawer-toggle"
          className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-500 transition-colors hover:bg-slate-200/70 hover:text-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-150 ${
              expanded ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </button>
      </div>

      {expanded && (
        <div role="tabpanel">
          {effectiveTab === 'spotlight' ? (
            <TravelerSpotlightPanel
              summary={summary}
              friends={friends}
              selectedFriendId={selectedFriendId}
              myFriendId={myFriendId}
              tripStartDate={tripStartDate}
              tripEndDate={tripEndDate}
              onSelectFriend={onSelectFriend}
              onUpdateFriendBudgetCap={onUpdateFriendBudgetCap}
              onUpdateFriendStayDates={onUpdateFriendStayDates}
              onOpenStatement={onOpenStatement}
              currency={currency}
              isLocked={isLocked}
              embedded
            />
          ) : (
            <RecurringExpensesPanel
              recurringExpenses={recurringExpenses}
              friends={friends}
              currency={currency}
              tripStartDate={tripStartDate}
              tripEndDate={tripEndDate}
              onOpenAddRecurring={onOpenAddRecurring}
              onEditRecurring={onEditRecurring}
              onToggleRecurring={onToggleRecurring}
              onDeleteRecurring={onDeleteRecurring}
              onRestoreSkipped={onRestoreSkipped}
              embedded
            />
          )}
        </div>
      )}
    </section>
  );
}
