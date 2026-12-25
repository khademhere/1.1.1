import {
  ArrowRight,
  Banknote,
  Check,
  CheckCircle2,
  Copy,
  GitCompareArrows,
  MessageSquareText,
  Network,
  QrCode,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { CurrencyCode, Friend, Transfer } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  buildPaymentReminderMessage,
  formatCompactHandlesSummary,
  hasAnyPaymentHandle,
} from '../utils/paymentLinks';
import { compareSettlementPlans } from '../utils/rawIous';
import { SettlementFlowGraph } from './SettlementFlowGraph';

interface TransfersPanelProps {
  transfers: Transfer[];
  rawIous?: Transfer[];
  friends?: Friend[];
  tripName?: string;
  hasExpenses: boolean;
  currency: CurrencyCode;
  summaryText: string;
  isLocked?: boolean;
  onMarkPaid: (transfer: Transfer) => void;
  onOpenPayQr?: (transfer: Transfer) => void;
  cashPoolEntryCount?: number;
  cashPoolBalanceMinor?: number;
  includeCashPool?: boolean;
  onToggleIncludeCashPool?: (next: boolean) => void;
  cashPoolCustodianId?: string;
  onChangeCashPoolCustodian?: (friendId: string) => void;
}

export function TransfersPanel({
  transfers,
  rawIous = [],
  friends = [],
  tripName,
  hasExpenses,
  currency,
  summaryText,
  isLocked = false,
  onMarkPaid,
  onOpenPayQr,
  cashPoolEntryCount = 0,
  cashPoolBalanceMinor = 0,
  includeCashPool = false,
  onToggleIncludeCashPool,
  cashPoolCustodianId,
  onChangeCashPoolCustodian,
}: TransfersPanelProps) {
  const [copied, setCopied] = useState(false);
  const [copiedReminderId, setCopiedReminderId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<'minimum' | 'flow' | 'compare'>('minimum');

  const comparison = useMemo(
    () => compareSettlementPlans(rawIous, transfers),
    [rawIous, transfers],
  );
  const canCompare = hasExpenses && (rawIous.length > 0 || transfers.length > 0);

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
      <div className="border-b border-slate-200 p-5 space-y-3">
        <div className="flex items-start justify-between gap-4">
          <div className="min-w-0">
            <h2 id="settle-up-heading" className="font-display text-lg font-semibold text-slate-900">
              Minimum Transfers
            </h2>
            <p className="mt-0.5 text-sm text-slate-500">
              {transfers.length === 0
                ? 'No payments needed right now.'
                : `${transfers.length} ${transfers.length === 1 ? 'transfer settles' : 'transfers settle'} every balance.`}
              {comparison.transfersSaved > 0 && (
                <span
                  data-testid="transfers-saved-hint"
                  className="ml-1.5 inline-flex items-center rounded bg-emerald-50 px-1.5 py-0.5 text-[11px] font-semibold text-emerald-700"
                >
                  Saves {comparison.transfersSaved}
                </span>
              )}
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

        {canCompare && (
          <div
            role="tablist"
            aria-label="Settlement view mode"
            className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'minimum'}
              data-testid="transfers-tab-minimum"
              onClick={() => setViewMode('minimum')}
              className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'minimum'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Minimum ({transfers.length})
            </button>
            {transfers.length > 0 && (
              <button
                type="button"
                role="tab"
                aria-selected={viewMode === 'flow'}
                data-testid="transfers-tab-flow"
                onClick={() => setViewMode('flow')}
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  viewMode === 'flow'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <Network className="h-3 w-3" aria-hidden="true" />
                <span>Flow</span>
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={viewMode === 'compare'}
              data-testid="transfers-tab-compare"
              onClick={() => setViewMode('compare')}
              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                viewMode === 'compare'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <GitCompareArrows className="h-3 w-3" aria-hidden="true" />
              <span>Compare IOUs ({rawIous.length})</span>
            </button>
          </div>
        )}
      </div>

      {cashPoolEntryCount > 0 && onToggleIncludeCashPool && (
        <div
          data-testid="cash-pool-reconcile-bar"
          className={`flex flex-col gap-2 border-b border-slate-200 px-5 py-3 text-xs ${
            includeCashPool ? 'bg-emerald-50/70 dark:bg-emerald-950/30' : 'bg-slate-50/70 dark:bg-slate-800/40'
          }`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 font-medium text-slate-800 dark:text-slate-100">
              <input
                type="checkbox"
                data-testid="toggle-reconcile-cash-pool"
                checked={includeCashPool}
                onChange={(e) => onToggleIncludeCashPool(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
              />
              <Banknote className="h-3.5 w-3.5 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
              <span>Include cash pool in settlements</span>
            </label>
            <span className="font-mono text-[11px] font-semibold tabular-nums text-slate-600 dark:text-slate-300">
              Kitty: {formatMinorUnits(cashPoolBalanceMinor, currency)}
            </span>
          </div>

          {includeCashPool && cashPoolBalanceMinor !== 0 && friends.length > 0 && onChangeCashPoolCustodian && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-600 dark:text-slate-300">
              <span>
                {cashPoolBalanceMinor > 0
                  ? 'Who holds the leftover cash?'
                  : 'Who covered the overrun?'}
              </span>
              <select
                data-testid="cash-pool-custodian-select"
                aria-label="Cash pool custodian"
                value={cashPoolCustodianId ?? friends[0].id}
                onChange={(e) => onChangeCashPoolCustodian(e.target.value)}
                className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-800 focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {friends.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </div>
      )}

      {viewMode === 'flow' && transfers.length > 0 && (
        <SettlementFlowGraph
          transfers={transfers}
          currency={currency}
          isLocked={isLocked}
          onMarkPaid={onMarkPaid}
          copiedReminderId={copiedReminderId}
          onCopyReminder={(tx) => {
            const recipient = friends.find((f) => f.id === tx.toId);
            void handleCopyReminder(tx, recipient);
          }}
        />
      )}

      {viewMode === 'compare' && canCompare && (
        <div
          data-testid="raw-ious-comparison"
          className="border-b border-slate-200 bg-slate-50/70 px-5 py-3.5 space-y-3"
        >
          <div className="grid grid-cols-2 gap-2">
            <div className="rounded-lg border border-slate-200 bg-white p-2.5">
              <p className="text-[10.5px] font-medium uppercase tracking-wide text-slate-400">
                Raw Pairwise IOUs
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-700 tabular-nums">
                {comparison.rawCount} {comparison.rawCount === 1 ? 'transfer' : 'transfers'}
              </p>
              <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                {formatMinorUnits(comparison.rawVolumeMinor, currency)} moved
              </p>
            </div>

            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-2.5">
              <p className="text-[10.5px] font-medium uppercase tracking-wide text-emerald-700">
                Minimum Transfers
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-emerald-900 tabular-nums">
                {comparison.simplifiedCount}{' '}
                {comparison.simplifiedCount === 1 ? 'transfer' : 'transfers'}
              </p>
              <p className="font-mono text-[11px] text-emerald-700 tabular-nums">
                {formatMinorUnits(comparison.simplifiedVolumeMinor, currency)} moved
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px]">
              <span className="font-medium text-slate-700">
                {comparison.transfersSaved > 0
                  ? `Simplified plan removes ${comparison.transfersSaved} ${comparison.transfersSaved === 1 ? 'payment' : 'payments'} (${comparison.savingsPercent}% fewer)`
                  : 'Direct IOUs are already minimal for this group'}
              </span>
              {comparison.volumeSavedMinor > 0 && (
                <span className="font-mono font-semibold text-emerald-700 tabular-nums whitespace-nowrap">
                  −{formatMinorUnits(comparison.volumeSavedMinor, currency)} volume
                </span>
              )}
            </div>
            {comparison.rawCount > 0 && (
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-200">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((comparison.simplifiedCount / comparison.rawCount) * 100))}%`,
                  }}
                />
              </div>
            )}
          </div>

          {rawIous.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold text-slate-600">
                Without simplification (receipt-by-receipt):
              </p>
              <ul
                data-testid="raw-ious-list"
                className="divide-y divide-slate-200/70 rounded-lg border border-slate-200 bg-white"
              >
                {rawIous.map((tx) => (
                  <li
                    key={tx.id}
                    className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                  >
                    <div className="flex min-w-0 items-center gap-1.5 text-slate-600">
                      <span className="truncate font-medium text-slate-800">{tx.fromName}</span>
                      <ArrowRight className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                      <span className="truncate font-medium text-slate-800">{tx.toName}</span>
                    </div>
                    <span className="font-mono font-medium text-slate-600 tabular-nums shrink-0">
                      {formatMinorUnits(tx.amountMinor, currency)}
                    </span>
                  </li>
                ))}
              </ul>
              <p className="text-[11px] font-semibold text-slate-700 pt-1">
                Simplified Minimum Transfers (actionable):
              </p>
            </div>
          )}
        </div>
      )}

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
