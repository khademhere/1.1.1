import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Banknote,
  Lock,
  Plus,
  RotateCcw,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState, type FormEvent } from 'react';
import type {
  CashPoolEntry,
  CashPoolEntryType,
  CurrencyCode,
  Friend,
} from '../types/trip';
import {
  MAX_CASH_POOL_DESCRIPTION_LENGTH,
  MAX_CASH_POOL_ENTRIES,
  MAX_CASH_POOL_NOTE_LENGTH,
  computeCashPoolSummary,
  sortCashPoolEntriesDesc,
} from '../utils/cashPool';
import {
  formatMinorUnits,
  formatSignedMinorUnits,
  getCurrencyConfig,
  parseAmountToMinorUnits,
} from '../utils/currency';

interface CashPoolModalProps {
  isOpen: boolean;
  onClose: () => void;
  entries: CashPoolEntry[];
  friends: Friend[];
  currency: CurrencyCode;
  defaultDate: string;
  isLocked?: boolean;
  onAddEntry: (entry: Omit<CashPoolEntry, 'id' | 'createdAt'>) => void;
  onDeleteEntry: (entryId: string) => void;
}

const ENTRY_TYPE_META: Record<
  CashPoolEntryType,
  {
    label: string;
    shortLabel: string;
    descriptionPlaceholder: string;
    submitLabel: string;
    badgeClass: string;
  }
> = {
  deposit: {
    label: 'Cash Deposit',
    shortLabel: 'Deposit',
    descriptionPlaceholder: 'e.g. ATM cash drop at station',
    submitLabel: 'Add Deposit',
    badgeClass:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800',
  },
  drawdown: {
    label: 'Cash Spend',
    shortLabel: 'Spend',
    descriptionPlaceholder: 'e.g. Ferry tickets & snacks',
    submitLabel: 'Record Spend',
    badgeClass:
      'bg-amber-50 text-amber-800 border-amber-200 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800',
  },
  refund: {
    label: 'Return Cash',
    shortLabel: 'Refund',
    descriptionPlaceholder: 'e.g. Leftover pool cash returned',
    submitLabel: 'Record Refund',
    badgeClass:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-300 dark:border-blue-800',
  },
};

export function CashPoolModal({
  isOpen,
  onClose,
  entries,
  friends,
  currency,
  defaultDate,
  isLocked = false,
  onAddEntry,
  onDeleteEntry,
}: CashPoolModalProps) {
  const [entryType, setEntryType] = useState<CashPoolEntryType>('deposit');
  const [amountInput, setAmountInput] = useState('');
  const [description, setDescription] = useState('');
  const [date, setDate] = useState(defaultDate);
  const [friendId, setFriendId] = useState<string>(friends[0]?.id ?? '');
  const [participantIds, setParticipantIds] = useState<string[]>(() =>
    friends.map((f) => f.id),
  );
  const [note, setNote] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setDate(defaultDate);
    setFriendId((prev) =>
      friends.some((f) => f.id === prev) ? prev : friends[0]?.id ?? '',
    );
    setParticipantIds((prev) => {
      const valid = prev.filter((id) => friends.some((f) => f.id === id));
      return valid.length > 0 ? valid : friends.map((f) => f.id);
    });
    setError(null);
  }, [isOpen, defaultDate, friends]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  const summary = useMemo(
    () => computeCashPoolSummary(entries, friends),
    [entries, friends],
  );
  const sortedEntries = useMemo(
    () => sortCashPoolEntriesDesc(entries),
    [entries],
  );
  const friendNameById = useMemo(
    () => new Map(friends.map((f) => [f.id, f.name])),
    [friends],
  );

  if (!isOpen) return null;

  const currencyCfg = getCurrencyConfig(currency);
  const activeMeta = ENTRY_TYPE_META[entryType];
  const atEntryLimit = entries.length >= MAX_CASH_POOL_ENTRIES;

  const toggleParticipant = (id: string) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((p) => p !== id) : [...prev, id],
    );
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (isLocked) return;

    if (atEntryLimit) {
      setError(`Cash pool limit reached (${MAX_CASH_POOL_ENTRIES} entries max).`);
      return;
    }

    const amountMinor = parseAmountToMinorUnits(amountInput, currency);
    if (!amountMinor) {
      setError(`Enter a valid amount greater than ${formatMinorUnits(0, currency)}.`);
      return;
    }

    const cleanDesc =
      description.trim().slice(0, MAX_CASH_POOL_DESCRIPTION_LENGTH) ||
      (entryType === 'deposit'
        ? `${friendNameById.get(friendId) ?? 'Traveler'} deposit`
        : entryType === 'refund'
          ? `Returned to ${friendNameById.get(friendId) ?? 'Traveler'}`
          : 'Shared cash expense');

    if (entryType === 'drawdown') {
      if (participantIds.length === 0) {
        setError('Select at least one traveler splitting this cash spend.');
        return;
      }
      onAddEntry({
        type: 'drawdown',
        amountMinor,
        date: date || defaultDate,
        description: cleanDesc,
        participantIds,
        note: note.trim().slice(0, MAX_CASH_POOL_NOTE_LENGTH) || undefined,
      });
    } else {
      if (!friendId) {
        setError('Choose a traveler for this entry.');
        return;
      }
      onAddEntry({
        type: entryType,
        amountMinor,
        date: date || defaultDate,
        description: cleanDesc,
        friendId,
        note: note.trim().slice(0, MAX_CASH_POOL_NOTE_LENGTH) || undefined,
      });
    }

    setAmountInput('');
    setDescription('');
    setNote('');
    setError(null);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cash-pool-modal-title"
      data-testid="cash-pool-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
              <Banknote className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="cash-pool-modal-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Shared Cash Pool (Kitty)
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Track pooled cash deposits, shared cash drawdowns, and leftover refunds.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close cash pool"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 space-y-5 overflow-y-auto px-5 py-4">
          {/* KPI strip */}
          <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 sm:grid-cols-4 dark:border-slate-700 dark:bg-slate-700">
            <div className="bg-slate-50 px-3.5 py-3 dark:bg-slate-800/80">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Pool Balance
              </p>
              <p
                data-testid="cash-pool-balance"
                className={`mt-0.5 font-mono text-lg font-semibold tabular-nums ${
                  summary.isOverdrawn
                    ? 'text-amber-700 dark:text-amber-300'
                    : summary.balanceRemainingMinor > 0
                      ? 'text-emerald-700 dark:text-emerald-300'
                      : 'text-slate-900 dark:text-slate-100'
                }`}
              >
                {formatMinorUnits(summary.balanceRemainingMinor, currency)}
              </p>
            </div>
            <div className="bg-white px-3.5 py-3 dark:bg-slate-900">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Total Deposits
              </p>
              <p
                data-testid="cash-pool-deposits"
                className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100"
              >
                {formatMinorUnits(summary.totalDepositsMinor, currency)}
              </p>
            </div>
            <div className="bg-white px-3.5 py-3 dark:bg-slate-900">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Cash Spent
              </p>
              <p
                data-testid="cash-pool-drawdowns"
                className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100"
              >
                {formatMinorUnits(summary.totalDrawdownsMinor, currency)}
              </p>
            </div>
            <div className="bg-white px-3.5 py-3 dark:bg-slate-900">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Refunded
              </p>
              <p
                data-testid="cash-pool-refunds"
                className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100"
              >
                {formatMinorUnits(summary.totalRefundsMinor, currency)}
              </p>
            </div>
          </div>

          {summary.isOverdrawn && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-800 dark:border-amber-800 dark:bg-amber-950/60 dark:text-amber-200"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p>
                Pool is overdrawn by{' '}
                <span className="font-mono font-semibold tabular-nums">
                  {formatMinorUnits(Math.abs(summary.balanceRemainingMinor), currency)}
                </span>
                . Add a deposit to cover the extra cash spent.
              </p>
            </div>
          )}

          {/* Add Entry Form */}
          {isLocked ? (
            <div className="flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300">
              <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>This trip is locked. Cash pool entries are read-only.</span>
            </div>
          ) : (
            <form
              onSubmit={handleSubmit}
              className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-700 dark:bg-slate-800/50"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div
                  role="group"
                  aria-label="Cash pool entry type"
                  className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 dark:border-slate-700 dark:bg-slate-900"
                >
                  {(['deposit', 'drawdown', 'refund'] as CashPoolEntryType[]).map(
                    (type) => (
                      <button
                        key={type}
                        type="button"
                        onClick={() => {
                          setEntryType(type);
                          setError(null);
                        }}
                        data-testid={`cash-pool-type-${type}`}
                        aria-pressed={entryType === type}
                        className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          entryType === type
                            ? 'bg-blue-700 text-white shadow-xs'
                            : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                        }`}
                      >
                        {ENTRY_TYPE_META[type].label}
                      </button>
                    ),
                  )}
                </div>
                <span className="text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
                  {entries.length}/{MAX_CASH_POOL_ENTRIES} entries
                </span>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label
                    htmlFor="pool-amount"
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Amount ({currencyCfg.symbol})
                  </label>
                  <input
                    id="pool-amount"
                    data-testid="cash-pool-amount-input"
                    type="text"
                    inputMode="decimal"
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    placeholder={currencyCfg.decimals === 0 ? '5000' : '100.00'}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                <div>
                  <label
                    htmlFor="pool-date"
                    className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                  >
                    Date
                  </label>
                  <input
                    id="pool-date"
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                  />
                </div>

                {entryType !== 'drawdown' ? (
                  <div>
                    <label
                      htmlFor="pool-friend"
                      className="block text-[11px] font-medium text-slate-600 dark:text-slate-300"
                    >
                      {entryType === 'deposit' ? 'Contributed by' : 'Returned to'}
                    </label>
                    <select
                      id="pool-friend"
                      data-testid="cash-pool-friend-select"
                      value={friendId}
                      onChange={(e) => setFriendId(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {friends.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </div>
                ) : (
                  <div className="flex items-end">
                    <span className="flex items-center gap-1.5 text-xs text-slate-500 pb-2 dark:text-slate-400">
                      <Users className="h-3.5 w-3.5" aria-hidden="true" />
                      Split evenly among selected ({participantIds.length})
                    </span>
                  </div>
                )}
              </div>

              {entryType === 'drawdown' && (
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-slate-300">
                      Split between
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setParticipantIds(
                          participantIds.length === friends.length
                            ? []
                            : friends.map((f) => f.id),
                        )
                      }
                      className="text-[11px] font-medium text-blue-700 hover:underline dark:text-blue-400"
                    >
                      {participantIds.length === friends.length
                        ? 'Clear all'
                        : 'Select all'}
                    </button>
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                    {friends.map((f) => {
                      const active = participantIds.includes(f.id);
                      return (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => toggleParticipant(f.id)}
                          aria-pressed={active}
                          className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-800 dark:border-blue-500 dark:bg-blue-950/60 dark:text-blue-200'
                              : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-400 dark:hover:bg-slate-800'
                          }`}
                        >
                          {f.name}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_auto]">
                <input
                  type="text"
                  data-testid="cash-pool-desc-input"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  maxLength={MAX_CASH_POOL_DESCRIPTION_LENGTH}
                  placeholder={activeMeta.descriptionPlaceholder}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                />
                <button
                  type="submit"
                  data-testid="cash-pool-submit"
                  disabled={atEntryLimit}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{activeMeta.submitLabel}</span>
                </button>
              </div>

              {error && (
                <p
                  role="alert"
                  className="text-xs font-medium text-red-600 dark:text-red-400"
                >
                  {error}
                </p>
              )}
            </form>
          )}

          {/* Per-traveler equity breakdown */}
          {friends.length > 0 && (
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                Traveler Pool Equity
              </h3>
              <div className="mt-2 overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-700">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-[11px] font-medium text-slate-500 dark:bg-slate-800/80 dark:text-slate-400">
                    <tr>
                      <th className="px-3 py-2">Traveler</th>
                      <th className="px-3 py-2 text-right">Deposited</th>
                      <th className="px-3 py-2 text-right">Share Spent</th>
                      <th className="px-3 py-2 text-right">Refunded</th>
                      <th className="px-3 py-2 text-right">Net in Pool</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 bg-white dark:divide-slate-800 dark:bg-slate-900">
                    {summary.friendBreakdown.map((row) => (
                      <tr key={row.friendId}>
                        <td className="px-3 py-2 font-medium text-slate-900 dark:text-slate-100">
                          {row.name}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatMinorUnits(row.depositedMinor, currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatMinorUnits(row.drawdownShareMinor, currency)}
                        </td>
                        <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {formatMinorUnits(row.refundedMinor, currency)}
                        </td>
                        <td
                          className={`px-3 py-2 text-right font-mono font-semibold tabular-nums whitespace-nowrap ${
                            row.netEquityMinor > 0
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : row.netEquityMinor < 0
                                ? 'text-amber-700 dark:text-amber-300'
                                : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {formatSignedMinorUnits(row.netEquityMinor, currency)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400">
                Positive equity means remaining share in the kitty; negative means more cash was spent on their behalf than deposited.
              </p>
            </div>
          )}

          {/* Entry History */}
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Pool Activity ({sortedEntries.length})
            </h3>
            {sortedEntries.length === 0 ? (
              <div className="mt-2 rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center dark:border-slate-700">
                <Banknote
                  className="mx-auto h-7 w-7 text-slate-300 dark:text-slate-600"
                  aria-hidden="true"
                />
                <p className="mt-2 text-sm font-medium text-slate-700 dark:text-slate-300">
                  No cash pool entries yet
                </p>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Log deposits when everyone puts cash into the shared envelope.
                </p>
              </div>
            ) : (
              <ul className="mt-2 divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-200 bg-white dark:divide-slate-800 dark:border-slate-700 dark:bg-slate-900">
                {sortedEntries.map((entry) => {
                  const meta = ENTRY_TYPE_META[entry.type];
                  const Icon =
                    entry.type === 'deposit'
                      ? ArrowDownLeft
                      : entry.type === 'refund'
                        ? RotateCcw
                        : ArrowUpRight;
                  const participantLabel =
                    entry.type === 'drawdown'
                      ? (entry.participantIds ?? [])
                          .map((id) => friendNameById.get(id) ?? id)
                          .join(', ') || 'All travelers'
                      : entry.friendId
                        ? friendNameById.get(entry.friendId) ?? 'Traveler'
                        : 'Traveler';

                  return (
                    <li
                      key={entry.id}
                      data-testid="cash-pool-entry-row"
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${meta.badgeClass}`}
                          >
                            <Icon className="h-3 w-3" aria-hidden="true" />
                            {meta.shortLabel}
                          </span>
                          <span className="truncate text-sm font-medium text-slate-900 dark:text-slate-100">
                            {entry.description}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[11px] text-slate-500 dark:text-slate-400">
                          {entry.date} ·{' '}
                          {entry.type === 'drawdown'
                            ? `Split: ${participantLabel}`
                            : entry.type === 'deposit'
                              ? `From ${participantLabel}`
                              : `To ${participantLabel}`}
                        </p>
                      </div>

                      <div className="flex shrink-0 items-center gap-2">
                        <span
                          className={`font-mono text-sm font-semibold tabular-nums whitespace-nowrap ${
                            entry.type === 'deposit'
                              ? 'text-emerald-700 dark:text-emerald-300'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {entry.type === 'deposit' ? '+' : '-'}
                          {formatMinorUnits(entry.amountMinor, currency)}
                        </span>
                        {!isLocked && (
                          <button
                            type="button"
                            onClick={() => onDeleteEntry(entry.id)}
                            aria-label={`Delete ${entry.description}`}
                            className="rounded-md p-1 text-slate-400 transition-colors hover:bg-red-50 hover:text-red-600 dark:hover:bg-red-950/50 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
