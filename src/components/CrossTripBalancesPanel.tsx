import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Lock,
  MessageSquareText,
  UserCheck,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { TripLibraryState } from '../types/trip';
import {
  buildCrossTripReminderMessage,
  collectAvailableIdentityNames,
  computeCrossTripBalances,
  type CrossTripCounterpartySummary,
} from '../utils/crossTripBalances';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';

interface CrossTripBalancesPanelProps {
  library: TripLibraryState;
  currentUserUid?: string | null;
  onOpenTrip: (tripId: string) => void;
}

const IDENTITY_STORAGE_KEY = 'wayfare-split:cross-trip-identity-v1';

export function CrossTripBalancesPanel({
  library,
  currentUserUid = null,
  onOpenTrip,
}: CrossTripBalancesPanelProps) {
  const identityOptions = useMemo(
    () => collectAvailableIdentityNames(library),
    [library],
  );

  const [selectedName, setSelectedName] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem(IDENTITY_STORAGE_KEY);
      if (saved && saved.trim()) return saved.trim();
    } catch {
      // Ignore storage access errors
    }
    return '';
  });
  const [includeLocked, setIncludeLocked] = useState(true);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  useEffect(() => {
    if (selectedName) return;
    if (identityOptions.length > 0) {
      setSelectedName(identityOptions[0].name);
    }
  }, [identityOptions, selectedName]);

  const handleSelectIdentity = (name: string) => {
    setSelectedName(name);
    try {
      window.localStorage.setItem(IDENTITY_STORAGE_KEY, name);
    } catch {
      // Ignore storage access errors
    }
  };

  const result = useMemo(
    () =>
      computeCrossTripBalances(library, {
        currentUserUid,
        fallbackIdentityName: selectedName || null,
        includeLocked,
      }),
    [library, currentUserUid, selectedName, includeLocked],
  );

  const handleCopyReminder = async (cp: CrossTripCounterpartySummary) => {
    const message = buildCrossTripReminderMessage(cp, selectedName || null);
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Clipboard may be restricted in headless contexts; show confirmation feedback
    }
    setCopiedKey(cp.key);
    window.setTimeout(() => {
      setCopiedKey((curr) => (curr === cp.key ? null : curr));
    }, 2200);
  };

  return (
    <div className="space-y-4" data-testid="cross-trip-balances-panel">
      {/* Controls row */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50/70 px-4 py-3">
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <UserCheck className="h-4 w-4 text-blue-700" aria-hidden="true" />
          <label htmlFor="cross-trip-identity-select" className="font-medium text-slate-700">
            Viewing as
          </label>
          <select
            id="cross-trip-identity-select"
            data-testid="cross-trip-identity-select"
            value={selectedName}
            onChange={(e) => handleSelectIdentity(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {identityOptions.length === 0 ? (
              <option value="">No travelers found</option>
            ) : (
              identityOptions.map((opt) => (
                <option key={opt.key} value={opt.name}>
                  {opt.name} ({opt.tripCount}{' '}
                  {opt.tripCount === 1 ? 'trip' : 'trips'})
                </option>
              ))
            )}
          </select>
        </div>

        <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-slate-600">
          <input
            type="checkbox"
            checked={includeLocked}
            onChange={(e) => setIncludeLocked(e.target.checked)}
            className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
          />
          <span>Include locked trips</span>
        </label>
      </div>

      {/* Per-currency summary cards */}
      {result.totalsByCurrency.length > 0 ? (
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {result.totalsByCurrency.map((bucket) => {
            const isPositive = bucket.netMinor > 0;
            const isNegative = bucket.netMinor < 0;
            return (
              <div
                key={bucket.currency}
                data-testid={`cross-trip-total-${bucket.currency}`}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-semibold text-slate-500">
                    {bucket.currency} Net Position
                  </span>
                  <span className="text-[11px] text-slate-400 tabular-nums">
                    {bucket.unsettledTripCount}{' '}
                    {bucket.unsettledTripCount === 1 ? 'trip' : 'trips'}
                  </span>
                </div>
                <p
                  className={`mt-1 font-mono text-xl font-semibold tabular-nums ${
                    isPositive
                      ? 'text-emerald-700'
                      : isNegative
                        ? 'text-red-700'
                        : 'text-slate-900'
                  }`}
                >
                  {formatSignedMinorUnits(bucket.netMinor, bucket.currency)}
                </p>
                <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-slate-100 pt-2 text-xs tabular-nums">
                  <span className="text-slate-600">
                    Owed to you:{' '}
                    <span className="font-mono font-semibold text-emerald-700">
                      {formatMinorUnits(bucket.owedToMeMinor, bucket.currency)}
                    </span>
                  </span>
                  <span className="text-slate-600">
                    You owe:{' '}
                    <span className="font-mono font-semibold text-red-700">
                      {formatMinorUnits(bucket.iOweMinor, bucket.currency)}
                    </span>
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white px-5 py-8 text-center">
          <CheckCircle2 className="h-8 w-8 text-emerald-600" aria-hidden="true" />
          <p className="mt-2 text-sm font-semibold text-slate-900">
            All matched trips are settled up
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {result.matchedTripCount === 0
              ? 'Select a traveler name above to inspect balances across your saved trips.'
              : `No open transfers remain for ${selectedName || 'you'} across ${result.matchedTripCount} ${result.matchedTripCount === 1 ? 'trip' : 'trips'}.`}
          </p>
        </div>
      )}

      {/* Per-counterparty expandable breakdown */}
      {result.counterparties.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-4 py-3">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Balances by Person ({result.counterparties.length})
            </h3>
            <p className="text-xs text-slate-500">
              Click any person to inspect individual trips or copy a consolidated reminder.
            </p>
          </div>
          <ul
            className="divide-y divide-slate-100"
            data-testid="cross-trip-counterparties"
          >
            {result.counterparties.map((cp) => {
              const isExpanded = expandedKey === cp.key;
              const isCopied = copiedKey === cp.key;
              return (
                <li key={cp.key} data-testid={`cross-trip-person-${cp.key}`}>
                  <div className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedKey((curr) => (curr === cp.key ? null : cp.key))
                      }
                      aria-expanded={isExpanded}
                      className="flex min-w-0 flex-1 items-center gap-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      {isExpanded ? (
                        <ChevronDown className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      ) : (
                        <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
                      )}
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {cp.name}
                        </p>
                        <p className="text-xs text-slate-500 tabular-nums">
                          {cp.tripCount} {cp.tripCount === 1 ? 'trip' : 'trips'} ·{' '}
                          {cp.items.length}{' '}
                          {cp.items.length === 1 ? 'transfer' : 'transfers'}
                        </p>
                      </div>
                    </button>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <div className="flex flex-col items-end gap-0.5 text-right font-mono text-xs font-semibold tabular-nums">
                        {cp.byCurrency.map((cur) => (
                          <span
                            key={cur.currency}
                            className={
                              cur.netMinor > 0
                                ? 'text-emerald-700'
                                : cur.netMinor < 0
                                  ? 'text-red-700'
                                  : 'text-slate-500'
                            }
                          >
                            {cur.netMinor > 0
                              ? `Owes you ${formatMinorUnits(cur.netMinor, cur.currency)}`
                              : cur.netMinor < 0
                                ? `You owe ${formatMinorUnits(Math.abs(cur.netMinor), cur.currency)}`
                                : `Settled (${cur.currency})`}
                          </span>
                        ))}
                      </div>

                      <button
                        type="button"
                        onClick={() => void handleCopyReminder(cp)}
                        data-testid={`cross-trip-remind-${cp.key}`}
                        className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isCopied
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        {isCopied ? (
                          <>
                            <Check className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <MessageSquareText className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remind</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <ul className="divide-y divide-slate-100 border-t border-slate-100 bg-slate-50/70 px-4 py-1">
                      {cp.items.map((item, idx) => (
                        <li
                          key={`${item.tripId}-${idx}`}
                          className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="flex items-center gap-1.5 font-medium text-slate-800">
                              <span className="truncate">{item.tripName}</span>
                              {item.isLocked && (
                                <Lock
                                  className="h-3 w-3 shrink-0 text-slate-400"
                                  aria-label="Locked trip"
                                />
                              )}
                            </p>
                            <p
                              className={`mt-0.5 ${
                                item.direction === 'owed_to_me'
                                  ? 'text-emerald-700'
                                  : 'text-red-700'
                              }`}
                            >
                              {item.direction === 'owed_to_me'
                                ? `${cp.name} owes you `
                                : `You owe ${cp.name} `}
                              <span className="font-mono font-semibold tabular-nums">
                                {formatMinorUnits(item.amountMinor, item.currency)}
                              </span>
                            </p>
                          </div>

                          <button
                            type="button"
                            onClick={() => onOpenTrip(item.tripId)}
                            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-blue-700 hover:border-blue-200 hover:bg-blue-50 whitespace-nowrap"
                          >
                            <span>Open Trip</span>
                            <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {result.unclaimedTrips.length > 0 && (
        <p className="text-xs text-slate-500">
          {result.unclaimedTrips.length}{' '}
          {result.unclaimedTrips.length === 1 ? 'trip does' : 'trips do'} not include{' '}
          <span className="font-medium text-slate-700">
            {selectedName || 'this traveler'}
          </span>{' '}
          and {result.unclaimedTrips.length === 1 ? 'is' : 'are'} excluded from these totals:{' '}
          {result.unclaimedTrips.map((t) => t.tripName).join(', ')}.
        </p>
      )}
    </div>
  );
}
