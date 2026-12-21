import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  MessageSquareText,
  QrCode,
} from 'lucide-react';
import { useState } from 'react';
import type { CurrencyCode, Friend, Transfer } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  buildPaymentReminderMessage,
  formatCompactHandlesSummary,
  hasAnyPaymentHandle,
} from '../utils/paymentLinks';

interface TransfersPanelProps {
  transfers: Transfer[];
  friends?: Friend[];
  tripName?: string;
  hasExpenses: boolean;
  currency: CurrencyCode;
  summaryText: string;
  isLocked?: boolean;
  onMarkPaid: (transfer: Transfer) => void;
  onOpenPayQr?: (transfer: Transfer) => void;
}

export function TransfersPanel({
  transfers,
  friends = [],
  tripName,
  hasExpenses,
  currency,
  summaryText,
  isLocked = false,
  onMarkPaid,
  onOpenPayQr,
}: TransfersPanelProps) {
  const [copied, setCopied] = useState(false);
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null);

  const handleCopySummary = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard may be unavailable in restricted contexts; ignore silently
    }
  };

  const handleCopyReminder = async (tx: Transfer, recipient?: Friend) => {
    const message = buildPaymentReminderMessage({
      fromName: tx.fromName,
      toName: tx.toName,
      amountMinor: tx.amountMinor,
      currency,
      tripName,
      recipient,
      formatAmount: formatMinorUnits,
    });
    try {
      await navigator.clipboard.writeText(message);
    } catch {
      // Clipboard may be restricted in headless contexts; still show feedback state
    }
    setCopiedReminderId(tx.id);
    setTimeout(() => {
      setCopiedReminderId((curr) => (curr === tx.id ? null : curr));
    }, 2200);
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
          {transfers.map((tx) => {
            const recipient = friends.find((f) => f.id === tx.toId);
            const hasHandles = hasAnyPaymentHandle(recipient);
            const handleHint = hasHandles ? formatCompactHandlesSummary(recipient) : '';
            const reminderCopied = copiedReminderId === tx.id;
            return (
              <li
                key={tx.id}
                className="flex flex-wrap items-center justify-between gap-2.5 px-5 py-3.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex min-w-0 items-center gap-2 text-sm">
                    <span className="truncate font-semibold text-slate-900">{tx.fromName}</span>
                    <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
                    <span className="truncate font-semibold text-slate-900">{tx.toName}</span>
                  </div>
                  {handleHint && (
                    <p className="mt-0.5 truncate font-mono text-[11px] text-slate-400">
                      {handleHint}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <span className="font-mono text-sm font-semibold text-blue-700 tabular-nums mr-1">
                    {formatMinorUnits(tx.amountMinor, currency)}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleCopyReminder(tx, recipient)}
                    data-testid={`copy-reminder-${tx.fromId}-${tx.toId}`}
                    aria-label={`Copy payment reminder for ${tx.fromName} to pay ${tx.toName} ${formatMinorUnits(tx.amountMinor, currency)}`}
                    title="Copy friendly payment reminder message"
                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      reminderCopied
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    {reminderCopied ? (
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
                  {onOpenPayQr && hasHandles && (
                    <button
                      type="button"
                      onClick={() => onOpenPayQr(tx)}
                      data-testid={`pay-qr-${tx.toId}`}
                      aria-label={`Pay ${tx.toName} ${formatMinorUnits(tx.amountMinor, currency)} with link or QR`}
                      className="inline-flex items-center gap-1 rounded-lg border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-xs font-medium text-blue-700 transition-colors hover:bg-blue-100 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Pay / QR</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onMarkPaid(tx)}
                    disabled={isLocked}
                    aria-label={`Mark paid: ${tx.fromName} to ${tx.toName} ${formatMinorUnits(tx.amountMinor, currency)}`}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Mark Paid
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
