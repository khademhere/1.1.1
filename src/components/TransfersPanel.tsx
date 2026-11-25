import { ArrowRight, Check, CheckCircle2, Copy } from 'lucide-react';
import { useState } from 'react';
import type { CurrencyCode, Transfer } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';

interface TransfersPanelProps {
  transfers: Transfer[];
  hasExpenses: boolean;
  currency: CurrencyCode;
  summaryText: string;
  onMarkPaid: (transfer: Transfer) => void;
}

export function TransfersPanel({
  transfers,
  hasExpenses,
  currency,
  summaryText,
  onMarkPaid,
}: TransfersPanelProps) {
  const [copied, setCopied] = useState(false);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts; ignore silently
    }
  };

  return (
    <section
      id="settle-up"
      aria-labelledby="settle-up-heading"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex items-start justify-between gap-4 border-b border-slate-200 p-5">
        <div>
          <h2 id="settle-up-heading" className="font-display text-lg font-semibold text-slate-900">
            Minimum Transfers
          </h2>
          <p className="mt-0.5 text-sm text-slate-500">
            {transfers.length === 0
              ? 'No payments needed right now.'
              : `${transfers.length} ${transfers.length === 1 ? 'transfer settles' : 'transfers settle'} every balance.`}
          </p>
        </div>

        <button
          type="button"
          onClick={handleCopySummary}
          disabled={!hasExpenses}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span className="text-emerald-700">Copied</span>
            </>
          ) : (
            <>
              <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Copy Summary</span>
            </>
          )}
        </button>
      </div>

      {transfers.length === 0 ? (
        <div className="flex flex-col items-center px-5 py-8 text-center">
          <CheckCircle2
            className={`h-8 w-8 ${hasExpenses ? 'text-emerald-600' : 'text-slate-300'}`}
            aria-hidden="true"
          />
          <p className="mt-2.5 text-sm font-medium text-slate-900">
            {hasExpenses ? 'Everyone is all settled up' : 'Ready to calculate transfers'}
          </p>
          <p className="mt-0.5 text-xs text-slate-500">
            {hasExpenses
              ? 'All trip balances equal zero.'
              : 'Add shared receipts to see the fewest payments needed.'}
          </p>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100" data-testid="transfers-list">
          {transfers.map((tx) => (
            <li
              key={tx.id}
              className="flex items-center justify-between gap-3 px-5 py-3.5"
            >
              <div className="flex min-w-0 items-center gap-2 text-sm">
                <span className="truncate font-semibold text-slate-900">{tx.fromName}</span>
                <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                <span className="truncate font-semibold text-slate-900">{tx.toName}</span>
              </div>

              <div className="flex items-center gap-3 shrink-0">
                <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums">
                  {formatMinorUnits(tx.amountMinor, currency)}
                </span>
                <button
                  type="button"
                  onClick={() => onMarkPaid(tx)}
                  aria-label={`Mark paid: ${tx.fromName} to ${tx.toName} ${formatMinorUnits(tx.amountMinor, currency)}`}
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Mark Paid
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
