import { CreditCard, UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type {
  CurrencyCode,
  Friend,
  FriendPaymentHandles,
  PaymentHandleProvider,
  PersonBalance,
} from '../types/trip';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';
import {
  PAYMENT_HANDLE_PROVIDERS,
  PAYMENT_PROVIDER_META,
  formatCompactHandlesSummary,
  normalizeFriendPaymentHandles,
} from '../utils/paymentLinks';
import { computeTravelerBudgetStatus } from '../utils/travelerBudget';

interface BalancesPanelProps {
  balances: PersonBalance[];
  friends?: Friend[];
  currency: CurrencyCode;
  selectedFriendId?: string;
  myFriendId?: string | null;
  currentUserUid?: string | null;
  memberProfiles?: Record<string, string>;
  onSelectFriend?: (friendId: string) => void;
  onClaimFriend?: (friendId: string) => { ok: boolean; error?: string };
  onUpdateFriendHandles?: (
    friendId: string,
    handles: FriendPaymentHandles | undefined,
  ) => void;
  onAddFriend: (name: string) => { ok: boolean; error?: string };
  onRemoveFriend: (friendId: string) => void;
  isLocked?: boolean;
}

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return name.slice(0, 2).toUpperCase();
}

export function BalancesPanel({
  balances,
  friends = [],
  currency,
  selectedFriendId,
  myFriendId,
  currentUserUid,
  memberProfiles,
  onSelectFriend,
  onClaimFriend,
  onUpdateFriendHandles,
  onAddFriend,
  onRemoveFriend,
  isLocked = false,
}: BalancesPanelProps) {
  const [newFriendName, setNewFriendName] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);
  const [editingHandlesFriendId, setEditingHandlesFriendId] = useState<string | null>(null);
  const [handlesDraft, setHandlesDraft] = useState<Partial<Record<PaymentHandleProvider, string>>>({});
  const [handlesError, setHandlesError] = useState<string | null>(null);

  const openHandlesEditor = (friendId: string) => {
    if (editingHandlesFriendId === friendId) {
      setEditingHandlesFriendId(null);
      setHandlesError(null);
      return;
    }
    const existing = friends.find((f) => f.id === friendId)?.paymentHandles ?? {};
    setHandlesDraft({
      venmo: existing.venmo ?? '',
      paypal: existing.paypal ?? '',
      cashapp: existing.cashapp ?? '',
      zelle: existing.zelle ?? '',
      upi: existing.upi ?? '',
    });
    setHandlesError(null);
    setEditingHandlesFriendId(friendId);
  };

  const handleSaveHandles = (friendId: string) => {
    if (!onUpdateFriendHandles) return;
    // Validate that any non-empty field passes sanitization
    for (const provider of PAYMENT_HANDLE_PROVIDERS) {
      const raw = (handlesDraft[provider] ?? '').trim();
      if (!raw) continue;
      const single = normalizeFriendPaymentHandles({ [provider]: raw });
      if (!single) {
        setHandlesError(
          `Enter a valid ${PAYMENT_PROVIDER_META[provider].label} handle (${PAYMENT_PROVIDER_META[provider].placeholder}).`,
        );
        return;
      }
    }
    const normalized = normalizeFriendPaymentHandles(handlesDraft);
    onUpdateFriendHandles(friendId, normalized);
    setEditingHandlesFriendId(null);
    setHandlesError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = onAddFriend(newFriendName);
    if (res.ok) {
      setNewFriendName('');
      setFriendError(null);
    } else {
      setFriendError(res.error ?? 'Could not add friend.');
    }
  };

  return (
    <section
      id="balances"
      aria-labelledby="balances-heading"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white"
    >
      <div className="border-b border-slate-200 p-5">
        <h2 id="balances-heading" className="font-display text-lg font-semibold text-slate-900">
          Per-Person Balances
        </h2>
        <p className="mt-0.5 text-sm text-slate-500">
          Live net position and saved payment handles for each traveler.
        </p>
      </div>

      {balances.length === 0 ? (
        <div className="px-5 py-8 text-center text-sm text-slate-500">
          Add at least one traveler below to begin tracking expenses.
        </div>
      ) : (
        <>
          {claimError && (
            <p role="alert" className="border-b border-red-100 bg-red-50/70 px-5 py-2 text-xs font-medium text-red-700">
              {claimError}
            </p>
          )}
          <ul className="divide-y divide-slate-100" data-testid="balances-list">
            {balances.map((person) => {
              const friendRecord = friends.find((f) => f.id === person.friendId);
              const handlesSummary = formatCompactHandlesSummary(friendRecord);
              const isEditingHandles = editingHandlesFriendId === person.friendId;
              const isPositive = person.netMinor > 0;
              const isNegative = person.netMinor < 0;
              const isSelected = selectedFriendId === person.friendId;
              const isMe = myFriendId === person.friendId;
              const claimedByOther = Object.entries(memberProfiles ?? {}).some(
                ([uid, fId]) => fId === person.friendId && uid !== currentUserUid,
              );
              const statusText = isPositive
                ? 'Gets back'
                : isNegative
                  ? 'Owes'
                  : 'Settled';
              const balanceColor = isPositive
                ? 'text-emerald-700'
                : isNegative
                  ? 'text-red-700'
                  : 'text-slate-600';

              const canRemove =
                person.involvedExpenseCount === 0 &&
                person.settledInMinor === 0 &&
                person.settledOutMinor === 0 &&
                balances.length > 1;

              return (
                <li
                  key={person.friendId}
                  className={`transition-colors ${isSelected ? 'bg-blue-50/40' : ''}`}
                >
                  <div className="flex items-center justify-between gap-3 px-5 py-3.5">
                    <div className="flex min-w-0 flex-1 items-center gap-3">
                      <button
                        type="button"
                        onClick={() => onSelectFriend?.(person.friendId)}
                        aria-pressed={isSelected}
                        className="flex min-w-0 flex-1 items-center gap-3 text-left rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <div
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border font-display text-xs font-semibold transition-colors ${
                            isSelected
                              ? 'border-blue-600 bg-blue-700 text-white'
                              : 'border-slate-200 bg-slate-100 text-slate-700'
                          }`}
                          aria-hidden="true"
                        >
                          {getInitials(person.name)}
                        </div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-slate-900">
                            {person.name}
                            {isMe && (
                              <span className="ml-1.5 text-xs font-semibold text-blue-700">
                                (You)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-slate-500 tabular-nums">
                            Paid {formatMinorUnits(person.paidTripMinor, currency)} · Share{' '}
                            {formatMinorUnits(person.shareTripMinor, currency)}
                          </p>
                          {(() => {
                            const budget = computeTravelerBudgetStatus(
                              person.shareTripMinor,
                              friendRecord?.budgetCapMinor,
                            );
                            if (!budget.hasCap || budget.capMinor === null) return null;
                            const barClass =
                              budget.level === 'over'
                                ? 'bg-rose-600'
                                : budget.level === 'warning'
                                  ? 'bg-amber-500'
                                  : 'bg-emerald-600';
                            const textClass =
                              budget.level === 'over'
                                ? 'text-rose-700'
                                : budget.level === 'warning'
                                  ? 'text-amber-700'
                                  : 'text-emerald-700';
                            return (
                              <div
                                data-testid={`balance-budget-cap-${person.friendId}`}
                                className="mt-1 space-y-0.5 max-w-[200px]"
                              >
                                <div className="h-1 w-full overflow-hidden rounded-full bg-slate-100">
                                  <div
                                    className={`h-full transition-all duration-200 ${barClass}`}
                                    style={{ width: `${budget.barPercent}%` }}
                                  />
                                </div>
                                <p className={`text-[10.5px] font-medium tabular-nums ${textClass}`}>
                                  Cap {formatMinorUnits(budget.capMinor, currency)} ·{' '}
                                  {budget.level === 'over'
                                    ? `${formatMinorUnits(budget.overByMinor, currency)} over`
                                    : `${budget.percentUsed}% used`}
                                </p>
                              </div>
                            );
                          })()}
                          {handlesSummary && (
                            <p className="truncate text-[11px] font-mono text-slate-400">
                              {handlesSummary}
                            </p>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {onUpdateFriendHandles && (
                          <button
                            type="button"
                            onClick={() => openHandlesEditor(person.friendId)}
                            aria-expanded={isEditingHandles}
                            aria-label={`Payment handles for ${person.name}`}
                            data-testid={`edit-handles-${person.friendId}`}
                            title={handlesSummary ? 'Edit payment handles' : 'Add payment handles'}
                            className={`inline-flex h-7 items-center gap-1 rounded-md px-2 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              isEditingHandles
                                ? 'bg-slate-200 text-slate-900'
                                : handlesSummary
                                  ? 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                                  : 'text-slate-400 hover:bg-slate-100 hover:text-slate-700'
                            }`}
                          >
                            <CreditCard className="h-3.5 w-3.5" aria-hidden="true" />
                            <span className="hidden sm:inline">
                              {handlesSummary ? 'Handles' : 'Pay info'}
                            </span>
                          </button>
                        )}

                        {onClaimFriend && !claimedByOther && (
                          <button
                            type="button"
                            onClick={() => {
                              const res = onClaimFriend(isMe ? '' : person.friendId);
                              setClaimError(res.ok ? null : (res.error ?? 'Could not update profile.'));
                            }}
                            data-testid={`claim-friend-${person.friendId}`}
                            className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                              isMe
                                ? 'text-slate-500 hover:bg-slate-100 hover:text-slate-800'
                                : 'text-blue-700 hover:bg-blue-50'
                            }`}
                          >
                            {isMe ? 'Unclaim' : 'This is me'}
                          </button>
                        )}

                        {claimedByOther && (
                          <span className="text-[11px] font-medium text-slate-400 whitespace-nowrap shrink-0">
                            Claimed
                          </span>
                        )}

                        {canRemove && (
                          <button
                            type="button"
                            onClick={() => onRemoveFriend(person.friendId)}
                            aria-label={`Remove ${person.name}`}
                            className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <X className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <p className={`font-mono text-sm font-semibold tabular-nums ${balanceColor}`}>
                        {formatSignedMinorUnits(person.netMinor, currency)}
                      </p>
                      <p className={`text-xs font-medium ${balanceColor}`}>{statusText}</p>
                    </div>
                  </div>

                  {isEditingHandles && onUpdateFriendHandles && (
                    <div
                      data-testid={`handles-editor-${person.friendId}`}
                      className="border-t border-slate-100 bg-slate-50/80 px-5 py-3 space-y-2.5"
                    >
                      <p className="text-xs font-semibold text-slate-700">
                        Saved payment handles for {person.name}
                      </p>
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        {PAYMENT_HANDLE_PROVIDERS.map((provider) => {
                          const meta = PAYMENT_PROVIDER_META[provider];
                          return (
                            <div key={provider}>
                              <label
                                htmlFor={`handle-${person.friendId}-${provider}`}
                                className="block text-[11px] font-medium text-slate-600"
                              >
                                {meta.label}
                              </label>
                              <input
                                id={`handle-${person.friendId}-${provider}`}
                                data-testid={`handle-input-${person.friendId}-${provider}`}
                                type="text"
                                value={handlesDraft[provider] ?? ''}
                                onChange={(e) => {
                                  const value = e.target.value;
                                  setHandlesDraft((prev) => ({
                                    ...prev,
                                    [provider]: value,
                                  }));
                                  if (handlesError) setHandlesError(null);
                                }}
                                placeholder={meta.placeholder}
                                maxLength={80}
                                className="mt-0.5 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                              />
                            </div>
                          );
                        })}
                      </div>

                      {handlesError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {handlesError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHandlesFriendId(null);
                            setHandlesError(null);
                          }}
                          className="rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          onClick={() => handleSaveHandles(person.friendId)}
                          data-testid={`save-handles-${person.friendId}`}
                          className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          Save Handles
                        </button>
                      </div>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </>
      )}

      {/* Add Traveler Inline Form */}
      <form onSubmit={handleSubmit} className="border-t border-slate-200 bg-slate-50/60 p-4 rounded-b-xl">
        <label htmlFor="add-friend-input" className="block text-xs font-medium text-slate-700">
          Add traveler to trip
        </label>
        <div className="mt-1.5 flex items-center gap-2">
          <input
            id="add-friend-input"
            type="text"
            value={newFriendName}
            disabled={isLocked}
            onChange={(e) => {
              setNewFriendName(e.target.value);
              if (friendError) setFriendError(null);
            }}
            placeholder={isLocked ? 'Unlock trip to add travelers' : "Friend's name (e.g. Elena)"}
            maxLength={32}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 disabled:cursor-not-allowed disabled:bg-slate-100 disabled:opacity-60 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            disabled={isLocked}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <UserPlus className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
            <span>Add Friend</span>
          </button>
        </div>
        {friendError && (
          <p role="alert" className="mt-1.5 text-xs font-medium text-red-700">
            {friendError}
          </p>
        )}
      </form>
    </section>
  );
}
