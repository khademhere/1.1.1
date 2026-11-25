import { X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  SplitMode,
} from '../types/trip';
import {
  formatMinorUnits,
  formatMinorUnitsInput,
  getCurrencyConfig,
  parseAmountToMinorUnits,
  parseNonNegativeMinorUnits,
} from '../utils/currency';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../utils/settlement';

interface ExpenseModalProps {
  isOpen: boolean;
  editingExpense: Expense | null;
  friends: Friend[];
  currency: CurrencyCode;
  onClose: () => void;
  onSave: (expenseData: Omit<Expense, 'id'>, existingId?: string) => void;
}

export function ExpenseModal({
  isOpen,
  editingExpense,
  friends,
  currency,
  onClose,
  onSave,
}: ExpenseModalProps) {
  const currencyConfig = getCurrencyConfig(currency);

  const [description, setDescription] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [category, setCategory] = useState<ExpenseCategory>('meals');
  const [paidById, setPaidById] = useState('');
  const [date, setDate] = useState('');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;

    if (editingExpense) {
      setDescription(editingExpense.description);
      setAmountInput(formatMinorUnitsInput(editingExpense.amountMinor, currency));
      setCategory(editingExpense.category);
      setPaidById(editingExpense.paidById);
      setDate(editingExpense.date);
      setParticipantIds(editingExpense.participantIds);
      setSplitMode(editingExpense.splitMode);

      const initialCustom: Record<string, string> = {};
      for (const f of friends) {
        const val = editingExpense.customSharesMinor?.[f.id];
        initialCustom[f.id] = val !== undefined ? formatMinorUnitsInput(val, currency) : '0.00';
      }
      setCustomInputs(initialCustom);
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setDescription('');
      setAmountInput('');
      setCategory('meals');
      setPaidById(friends[0]?.id ?? '');
      setDate(today);
      setParticipantIds(friends.map((f) => f.id));
      setSplitMode('equal');
      const blankCustom: Record<string, string> = {};
      for (const f of friends) {
        blankCustom[f.id] = currencyConfig.decimals === 0 ? '0' : '0.00';
      }
      setCustomInputs(blankCustom);
    }
    setError(null);
  }, [isOpen, editingExpense, friends, currency, currencyConfig.decimals]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const parsedTotalMinor = useMemo(
    () => parseAmountToMinorUnits(amountInput, currency),
    [amountInput, currency],
  );

  const perPersonPreview = useMemo(() => {
    if (!parsedTotalMinor || participantIds.length === 0) return null;
    return Math.round(parsedTotalMinor / participantIds.length);
  }, [parsedTotalMinor, participantIds.length]);

  const customSumMinor = useMemo(() => {
    let sum = 0;
    for (const id of participantIds) {
      const parsed = parseNonNegativeMinorUnits(customInputs[id] ?? '', currency);
      if (parsed === null) return null;
      sum += parsed;
    }
    return sum;
  }, [participantIds, customInputs, currency]);

  if (!isOpen) return null;

  const toggleParticipant = (id: string) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Please enter a receipt description.');
      return;
    }
    const amountMinor = parseAmountToMinorUnits(amountInput, currency);
    if (!amountMinor) {
      setError('Please enter an amount greater than 0.');
      return;
    }
    if (!paidById || !friends.some((f) => f.id === paidById)) {
      setError('Please select who paid for this receipt.');
      return;
    }
    if (participantIds.length === 0) {
      setError('Select at least one participant to split this expense.');
      return;
    }

    let customSharesMinor: Record<string, number> | undefined;
    if (splitMode === 'custom') {
      customSharesMinor = {};
      let runningSum = 0;
      for (const id of participantIds) {
        const share = parseNonNegativeMinorUnits(customInputs[id] ?? '', currency);
        if (share === null) {
          setError('Please enter valid numbers for all custom shares.');
          return;
        }
        customSharesMinor[id] = share;
        runningSum += share;
      }
      if (runningSum !== amountMinor) {
        setError(
          `Custom shares sum to ${formatMinorUnits(runningSum, currency)}, which must equal ${formatMinorUnits(amountMinor, currency)}.`,
        );
        return;
      }
    }

    onSave(
      {
        description: trimmedDesc,
        amountMinor,
        category,
        paidById,
        participantIds,
        splitMode,
        customSharesMinor,
        date: date || new Date().toISOString().slice(0, 10),
      },
      editingExpense?.id,
    );
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="expense-modal-title"
        className="w-full max-w-lg rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <h2 id="expense-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {editingExpense ? 'Edit Receipt' : 'Add Shared Receipt'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Description */}
          <div>
            <label htmlFor="expense-description" className="block text-xs font-medium text-slate-700">
              Receipt description
            </label>
            <input
              id="expense-description"
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError(null);
              }}
              placeholder="e.g. Shinkansen tickets, Mountain Airbnb, Ramen dinner"
              maxLength={80}
              autoFocus
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {/* Amount & Date */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="expense-amount" className="block text-xs font-medium text-slate-700">
                Total amount ({currency})
              </label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
                  {currencyConfig.symbol}
                </span>
                <input
                  id="expense-amount"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={currencyConfig.decimals === 0 ? '4500' : '45.00'}
                  className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div>
              <label htmlFor="expense-date" className="block text-xs font-medium text-slate-700">
                Date
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Category & Paid By */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <span className="block text-xs font-medium text-slate-700">Category</span>
              <div
                className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
                role="group"
                aria-label="Expense category"
              >
                {CATEGORY_ORDER.map((cat) => {
                  const active = category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      aria-pressed={active}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="expense-payer" className="block text-xs font-medium text-slate-700">
                Paid by
              </label>
              <select
                id="expense-payer"
                value={paidById}
                onChange={(e) => setPaidById(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Participants & Split Mode */}
          <div className="border-t border-slate-200 pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-700">
                  Who participated? ({participantIds.length}/{friends.length})
                </span>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    onClick={() => setParticipantIds(friends.map((f) => f.id))}
                    className="font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    Select all
                  </button>
                  <span className="text-slate-300" aria-hidden="true">
                    /
                  </span>
                  <button
                    type="button"
                    onClick={() => setParticipantIds([])}
                    className="font-medium text-slate-600 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    None
                  </button>
                </div>
              </div>

              <div className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  aria-pressed={splitMode === 'equal'}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    splitMode === 'equal'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('custom')}
                  aria-pressed={splitMode === 'custom'}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                    splitMode === 'custom'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Custom
                </button>
              </div>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2 sm:grid-cols-2 max-h-48 overflow-y-auto pr-1">
              {friends.map((friend) => {
                const checked = participantIds.includes(friend.id);
                return (
                  <div
                    key={friend.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                      checked
                        ? 'border-blue-200 bg-blue-50/40'
                        : 'border-slate-200 bg-white'
                    }`}
                  >
                    <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipant(friend.id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                      />
                      <span className="truncate text-sm font-medium text-slate-800">
                        {friend.name}
                      </span>
                    </label>

                    {splitMode === 'custom' && checked ? (
                      <input
                        type="text"
                        inputMode="decimal"
                        aria-label={`Custom share for ${friend.name}`}
                        value={customInputs[friend.id] ?? ''}
                        onChange={(e) => {
                          setCustomInputs((prev) => ({
                            ...prev,
                            [friend.id]: e.target.value,
                          }));
                          if (error) setError(null);
                        }}
                        className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                      />
                    ) : (
                      <span className="font-mono text-xs text-slate-500 tabular-nums">
                        {checked && perPersonPreview !== null
                          ? formatMinorUnits(perPersonPreview, currency)
                          : '—'}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>

            {splitMode === 'custom' && parsedTotalMinor !== null && customSumMinor !== null && (
              <p className="mt-2 text-xs text-slate-600 tabular-nums">
                Custom sum:{' '}
                <span
                  className={`font-mono font-semibold ${
                    customSumMinor === parsedTotalMinor ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {formatMinorUnits(customSumMinor, currency)}
                </span>{' '}
                of {formatMinorUnits(parsedTotalMinor, currency)}
              </p>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              {editingExpense ? 'Save Changes' : 'Add Receipt'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
