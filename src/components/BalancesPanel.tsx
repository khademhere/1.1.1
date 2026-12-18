import { UserPlus, X } from 'lucide-react';
import { useState } from 'react';
import type { CurrencyCode, PersonBalance } from '../types/trip';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';

interface BalancesPanelProps {
  balances: PersonBalance[];
  currency: CurrencyCode;
  selectedFriendId?: string;
  myFriendId?: string | null;
  currentUserUid?: string | null;
  memberProfiles?: Record<string, string>;
  onSelectFriend?: (friendId: string) => void;
  onClaimFriend?: (friendId: string) => { ok: boolean; error?: string };
  onAddFriend: (name: string) => { ok: boolean; error?: string };
  onRemoveFriend: (friendId: string) => void;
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
  currency,
  selectedFriendId,
  myFriendId,
  currentUserUid,
  memberProfiles,
  onSelectFriend,
  onClaimFriend,
  onAddFriend,
  onRemoveFriend,
}: BalancesPanelProps) {
  const [newFriendName, setNewFriendName] = useState('');
  const [friendError, setFriendError] = useState<string | null>(null);
  const [claimError, setClaimError] = useState<string | null>(null);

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
          Live net position for each traveler — select anyone to inspect their breakdown.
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
                  className={`flex items-center justify-between gap-3 px-5 py-3.5 transition-colors ${
                    isSelected ? 'bg-blue-50/40' : ''
                  }`}
                >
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
                      </div>
                    </button>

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

                  <div className="text-right shrink-0">
                    <p className={`font-mono text-sm font-semibold tabular-nums ${balanceColor}`}>
                      {formatSignedMinorUnits(person.netMinor, currency)}
                    </p>
                    <p className={`text-xs font-medium ${balanceColor}`}>{statusText}</p>
                  </div>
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
            onChange={(e) => {
              setNewFriendName(e.target.value);
              if (friendError) setFriendError(null);
            }}
            placeholder="Friend's name (e.g. Elena)"
            maxLength={32}
            className="min-w-0 flex-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
          <button
            type="submit"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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
