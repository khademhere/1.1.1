import { AlertCircle, Check, Loader2, Pencil, Sparkles, X } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import type { CurrencyCode, Expense, Friend } from '../types/trip';
import { formatMinorUnits, getCurrencyConfig } from '../utils/currency';
import {
  buildExpenseFromQuickParse,
  formatQuickParseSplitSummary,
  MAX_QUICK_EXPENSE_LENGTH,
  type ParsedQuickExpense,
} from '../utils/quickExpense';
import { CATEGORY_LABELS, formatExpensePayersLabel } from '../utils/settlement';

interface QuickExpenseBarProps {
  friends: Friend[];
  myFriendId?: string | null;
  currency: CurrencyCode;
  todayIso: string;
  onQuickAdd: (expenseData: Omit<Expense, 'id'>) => void;
  onReviewDraft: (draft: ParsedQuickExpense) => void;
}

export function QuickExpenseBar({
  friends,
  myFriendId,
  currency,
  todayIso,
  onQuickAdd,
  onReviewDraft,
}: QuickExpenseBarProps) {
  const [text, setText] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [parsed, setParsed] = useState<ParsedQuickExpense | null>(null);

  const friendMap = useMemo(
    () => new Map(friends.map((f) => [f.id, f.name])),
    [friends],
  );

  const examplePrompts = useMemo(() => {
    const symbol = getCurrencyConfig(currency).symbol;
    const f1 = friends[0]?.name.split(/\s+/)[0] ?? 'Maya';
    const f2 = friends[1]?.name.split(/\s+/)[0] ?? 'Sam';
    const sampleWhole = currency === 'JPY' ? '4800' : '48';
    const sampleSplit = currency === 'JPY' ? '12000' : '120';
    return [
      `${f1} paid ${symbol}${sampleWhole} ramen for everyone`,
      `${f1} and ${f2} split ${symbol}${sampleSplit} ferry 60/40`,
    ];
  }, [friends, currency]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const trimmed = text.trim();
    if (!trimmed) {
      setError('Type a short expense note first, like "Maya paid $48 ramen for everyone".');
      return;
    }
    if (friends.length === 0) {
      setError('Add at least one traveler before parsing an expense.');
      return;
    }

    setLoading(true);
    setError(null);
    setParsed(null);

    try {
      const response = await fetch('/api/parse-expense', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: trimmed,
          friends: friends.map((f) => ({ id: f.id, name: f.name })),
          tripCurrency: currency,
          todayIso,
        }),
      });

      const payload = (await response.json().catch(() => null)) as
        | { expense?: ParsedQuickExpense; error?: string }
        | null;

      if (!response.ok || !payload?.expense) {
        setError(
          payload?.error ??
            `Could not parse that expense right now (HTTP ${response.status}).`,
        );
        return;
      }

      setParsed(payload.expense);
    } catch {
      setError('Network error while reaching the expense parser. Check your connection and try again.');
    } finally {
      setLoading(false);
    }
  };

  const handleConfirmAdd = () => {
    if (!parsed || parsed.currency !== currency) return;
    onQuickAdd(buildExpenseFromQuickParse(parsed));
    setParsed(null);
    setText('');
    setError(null);
  };

  const handleReview = () => {
    if (!parsed) return;
    onReviewDraft(parsed);
    setParsed(null);
    setText('');
    setError(null);
  };

  const isForeign = parsed !== null && parsed.currency !== currency;

  return (
    <section
      aria-label="Quick expense entry"
      data-testid="quick-expense-bar"
      className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="flex flex-col gap-2 sm:flex-row sm:items-center"
      >
        <div className="relative min-w-0 flex-1">
          <Sparkles
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-blue-700"
            aria-hidden="true"
          />
          <input
            type="text"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              if (error) setError(null);
            }}
            maxLength={MAX_QUICK_EXPENSE_LENGTH}
            disabled={loading || friends.length === 0}
            placeholder={`Describe an expense (e.g. "${examplePrompts[0]}")`}
            aria-label="Natural-language expense description"
            data-testid="quick-expense-input"
            className="w-full rounded-lg border border-slate-200 bg-slate-50/70 py-2 pl-9 pr-9 text-sm text-slate-900 placeholder:text-slate-400 transition-colors focus:border-blue-600 focus:bg-white focus:outline-none focus:ring-2 focus:ring-blue-600/20 disabled:opacity-60"
          />
          {text && !loading && (
            <button
              type="button"
              onClick={() => {
                setText('');
                setError(null);
                setParsed(null);
              }}
              aria-label="Clear quick expense note"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:bg-slate-200/70 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
        </div>

        <button
          type="submit"
          disabled={loading || friends.length === 0 || !text.trim()}
          data-testid="quick-expense-submit"
          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
        >
          {loading ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Parsing…</span>
            </>
          ) : (
            <span>Parse Expense</span>
          )}
        </button>
      </form>

      {!parsed && !error && friends.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
          <span className="shrink-0">Try:</span>
          {examplePrompts.map((prompt) => (
            <button
              key={prompt}
              type="button"
              onClick={() => {
                setText(prompt);
                setError(null);
              }}
              data-testid="quick-expense-example"
              className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-left text-xs text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-100 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {prompt}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div
          role="alert"
          data-testid="quick-expense-error"
          className="mt-3 flex items-start justify-between gap-2.5 rounded-lg border border-red-200 bg-red-50/70 px-3 py-2 text-xs text-red-800"
        >
          <div className="flex items-start gap-2 min-w-0">
            <AlertCircle
              className="mt-0.5 h-3.5 w-3.5 shrink-0 text-red-600"
              aria-hidden="true"
            />
            <span className="leading-relaxed">{error}</span>
          </div>
          <button
            type="button"
            onClick={() => setError(null)}
            aria-label="Dismiss error"
            className="shrink-0 rounded p-0.5 text-red-500 hover:bg-red-100 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      )}

      {parsed && (
        <div
          data-testid="quick-expense-preview"
          className="mt-3 rounded-lg border border-blue-200 bg-blue-50/40 p-3"
        >
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                <p className="text-sm font-semibold text-slate-900">
                  {parsed.description}
                </p>
                <span className="font-mono text-sm font-semibold text-blue-800 tabular-nums">
                  {formatMinorUnits(parsed.amountMinor, parsed.currency)}
                  {isForeign ? ` ${parsed.currency}` : ''}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-600">
                <span className="font-medium text-slate-700">
                  {CATEGORY_LABELS[parsed.category]}
                </span>
                <span aria-hidden="true">·</span>
                <span className="tabular-nums">{parsed.date}</span>
                <span aria-hidden="true">·</span>
                <span>
                  Paid by{' '}
                  <strong className="font-medium text-slate-800">
                    {formatExpensePayersLabel(
                      {
                        paidById: parsed.paidById,
                        paidBySharesMinor: parsed.paidBySharesMinor,
                        amountMinor: parsed.amountMinor,
                      },
                      friendMap,
                      myFriendId,
                      parsed.currency,
                    )}
                  </strong>
                </span>
              </div>

              <p className="text-xs text-slate-600">
                {formatQuickParseSplitSummary(parsed, friends)}
                {parsed.tags && parsed.tags.length > 0 && (
                  <span className="ml-2 text-slate-500">
                    {parsed.tags.map((t) => `#${t}`).join(' ')}
                  </span>
                )}
              </p>

              {isForeign && (
                <p className="text-xs font-medium text-amber-800">
                  Detected {parsed.currency} on a {currency} trip — review in the editor to apply a live exchange rate before saving.
                </p>
              )}
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2">
              {!isForeign && (
                <button
                  type="button"
                  onClick={handleConfirmAdd}
                  data-testid="quick-expense-add"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Receipt</span>
                </button>
              )}

              <button
                type="button"
                onClick={handleReview}
                data-testid="quick-expense-review"
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isForeign
                    ? 'bg-blue-700 text-white hover:bg-blue-800'
                    : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <Pencil className="h-3 w-3" aria-hidden="true" />
                <span>Review &amp; Edit</span>
              </button>

              <button
                type="button"
                onClick={() => setParsed(null)}
                aria-label="Dismiss parsed expense preview"
                className="inline-flex h-7 w-7 items-center justify-center rounded-lg border border-transparent text-slate-500 transition-colors hover:border-slate-200 hover:bg-white hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
