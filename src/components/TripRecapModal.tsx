import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  Image as ImageIcon,
  Printer,
  Share2,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ExpenseCategory, TripState } from '../types/trip';
import { formatBudgetPercent } from '../utils/budget';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';
import {
  RECAP_CARD_THEMES,
  renderRecapCardBlob,
  type RecapCardTheme,
} from '../utils/recapCardPng';
import {
  buildTripRecapText,
  computeTripRecap,
} from '../utils/tripRecap';

interface TripRecapModalProps {
  isOpen: boolean;
  trip: TripState;
  onClose: () => void;
}

const CATEGORY_BAR_COLORS: Record<ExpenseCategory, string> = {
  lodging: '#1d4ed8',
  meals: '#047857',
  transit: '#d97706',
  other: '#64748b',
};

export function TripRecapModal({ isOpen, trip, onClose }: TripRecapModalProps) {
  const [copied, setCopied] = useState(false);
  const [copiedImg, setCopiedImg] = useState(false);
  const [cardTheme, setCardTheme] = useState<RecapCardTheme>('classic');
  const [busyPng, setBusyPng] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const recap = useMemo(() => computeTripRecap(trip), [trip]);
  const summaryText = useMemo(() => buildTripRecapText(recap), [recap]);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
    setCopiedImg(false);
    setNotice(null);
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const slug =
    trip.tripName
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'trip';

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(summaryText);
      setCopied(true);
      setNotice('Wrap-up summary copied to clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setNotice('Could not copy automatically. Select text to copy.');
    }
  };

  const handleDownloadPng = async () => {
    setBusyPng(true);
    setNotice(null);
    try {
      const blob = await renderRecapCardBlob(recap, cardTheme);
      if (!blob) throw new Error('Canvas unavailable');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-wrap-up-${cardTheme}.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Saved shareable PNG recap card.');
    } catch {
      setNotice('Could not generate card image in this browser.');
    } finally {
      setBusyPng(false);
    }
  };

  const handleCopyImage = async () => {
    setBusyPng(true);
    setNotice(null);
    try {
      const blob = await renderRecapCardBlob(recap, cardTheme);
      if (!blob) throw new Error('Canvas unavailable');
      if (
        typeof navigator !== 'undefined' &&
        navigator.clipboard &&
        typeof navigator.clipboard.write === 'function' &&
        typeof ClipboardItem !== 'undefined'
      ) {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedImg(true);
        setNotice('PNG recap card copied — paste right into your group chat.');
        setTimeout(() => setCopiedImg(false), 2200);
      } else {
        await handleDownloadPng();
      }
    } catch {
      setNotice('Image copy unavailable here — use Save PNG instead.');
    } finally {
      setBusyPng(false);
    }
  };

  const handleShare = async () => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      await handleCopyText();
      return;
    }
    setBusyPng(true);
    setNotice(null);
    try {
      const blob = await renderRecapCardBlob(recap, cardTheme);
      const file = blob
        ? new File([blob], `${slug}-wrap-up-${cardTheme}.png`, { type: 'image/png' })
        : null;
      if (
        file &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          title: `${recap.tripName} — Trip Wrap-Up`,
          text: summaryText,
          files: [file],
        });
      } else {
        await navigator.share({
          title: `${recap.tripName} — Trip Wrap-Up`,
          text: summaryText,
        });
      }
    } catch (err) {
      if ((err as { name?: string })?.name !== 'AbortError') {
        await handleCopyText();
      }
    } finally {
      setBusyPng(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4 backdrop-blur-[1px] print:static print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-recap-title"
        data-testid="trip-recap-modal"
        className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl print:max-h-none print:border-0 print:shadow-none"
      >
        {/* Modal controls header */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 px-5 py-3.5 print:hidden">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Sparkles className="h-4 w-4 text-blue-700" aria-hidden="true" />
            <span id="trip-recap-title">Trip Wrap-Up Recap</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => void handleCopyText()}
              data-testid="recap-copy-text"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Copy Text</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleCopyImage()}
              disabled={busyPng}
              data-testid="recap-copy-image"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {copiedImg ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Copied PNG</span>
                </>
              ) : (
                <>
                  <ImageIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Copy Image</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => void handleDownloadPng()}
              disabled={busyPng}
              data-testid="recap-download-png"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Save PNG</span>
            </button>
            <button
              type="button"
              onClick={() => void handleShare()}
              disabled={busyPng}
              data-testid="recap-share-button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Share2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Share</span>
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              aria-label="Print recap card"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50 hover:text-slate-900"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close trip wrap-up recap"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* PNG card theme picker */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-2 print:hidden">
          <span className="text-[11px] font-medium text-slate-600">
            Share card style
          </span>
          <div
            role="group"
            aria-label="Recap PNG card style"
            className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-[11px]"
          >
            {(Object.keys(RECAP_CARD_THEMES) as RecapCardTheme[]).map((id) => {
              const t = RECAP_CARD_THEMES[id];
              const active = cardTheme === id;
              return (
                <button
                  key={id}
                  type="button"
                  data-testid={`recap-theme-${id}`}
                  aria-pressed={active}
                  onClick={() => setCardTheme(id)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {notice && (
          <div
            role="status"
            className="border-b border-emerald-200 bg-emerald-50 px-5 py-2 text-xs font-medium text-emerald-800 print:hidden"
          >
            {notice}
          </div>
        )}

        {/* Editorial Wrap-Up Card */}
        <div className="p-5 sm:p-6 space-y-5" data-testid="trip-recap-card">
          <div
            className={`rounded-xl p-5 text-white transition-colors ${
              cardTheme === 'midnight'
                ? 'bg-gradient-to-br from-indigo-950 via-slate-900 to-teal-800'
                : cardTheme === 'paper'
                  ? 'bg-gradient-to-br from-stone-900 via-stone-800 to-stone-700'
                  : 'bg-gradient-to-br from-slate-900 via-slate-800 to-blue-800'
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-blue-200">
              Wayfare Split · Trip Wrap-Up
            </p>
            <h2 className="mt-1.5 font-display text-2xl font-bold tracking-tight">
              {recap.tripName}
            </h2>
            <p className="mt-1 text-xs text-slate-200 tabular-nums">
              {recap.dateRange} · {recap.travelerCount}{' '}
              {recap.travelerCount === 1 ? 'traveler' : 'travelers'} ·{' '}
              {recap.receiptCount} {recap.receiptCount === 1 ? 'receipt' : 'receipts'}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3 border-t border-white/15 pt-4">
              <div>
                <p className="text-[11px] uppercase tracking-wider text-blue-200">
                  Total Spend
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold tabular-nums">
                  {formatMinorUnits(recap.totalSpendMinor, recap.currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-blue-200">
                  Avg / Person
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold tabular-nums">
                  {formatMinorUnits(recap.avgPerPersonMinor, recap.currency)}
                </p>
              </div>
              <div>
                <p className="text-[11px] uppercase tracking-wider text-blue-200">
                  Avg / Day
                </p>
                <p className="mt-0.5 font-mono text-lg sm:text-xl font-bold tabular-nums">
                  {formatMinorUnits(recap.avgPerDayMinor, recap.currency)}
                </p>
              </div>
            </div>
          </div>

          {recap.budgetSummary && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs">
              <span className="font-medium text-slate-700">
                Budget cap:{' '}
                <strong className="font-mono text-slate-900 tabular-nums">
                  {formatBudgetPercent(recap.budgetSummary.usedPercent)}
                </strong>{' '}
                of{' '}
                <span className="font-mono tabular-nums">
                  {formatMinorUnits(recap.budgetSummary.limitMinor, recap.currency)}
                </span>
              </span>
              <span
                className={`font-semibold tabular-nums ${
                  recap.budgetSummary.isExceeded
                    ? 'text-red-700'
                    : 'text-emerald-700'
                }`}
              >
                {formatMinorUnits(
                  Math.abs(recap.budgetSummary.deltaMinor),
                  recap.currency,
                )}{' '}
                {recap.budgetSummary.isExceeded ? 'over cap' : 'under cap'}
              </span>
            </div>
          )}

          {recap.refundTotalMinor > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-2 text-xs font-medium text-emerald-800 tabular-nums">
              <span>
                Includes{' '}
                <strong className="font-mono">
                  {formatMinorUnits(recap.refundTotalMinor, recap.currency)}
                </strong>{' '}
                in refunds ({recap.refundCount}{' '}
                {recap.refundCount === 1 ? 'credit' : 'credits'})
              </span>
            </div>
          )}

          {/* Highlights */}
          {(recap.topCategory || recap.biggestExpense || recap.topPayer) && (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              {recap.topCategory && (
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Top Category
                  </p>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900">
                    {recap.topCategory.label}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                    {formatMinorUnits(recap.topCategory.totalMinor, recap.currency)} ·{' '}
                    {recap.topCategory.percent}%
                  </p>
                </div>
              )}
              {recap.topPayer && (
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Top Payer
                  </p>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900 truncate">
                    {recap.topPayer.name}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                    {formatMinorUnits(recap.topPayer.paidMinor, recap.currency)} ·{' '}
                    {recap.topPayer.sharePercent}%
                  </p>
                </div>
              )}
              {recap.biggestExpense && (
                <div className="rounded-lg border border-slate-200 p-3.5">
                  <p className="text-[11px] font-medium uppercase tracking-wider text-slate-500">
                    Biggest Receipt
                  </p>
                  <p className="mt-1 font-display text-sm font-semibold text-slate-900 truncate">
                    {recap.biggestExpense.description}
                  </p>
                  <p className="mt-0.5 font-mono text-xs text-slate-600 tabular-nums">
                    {formatMinorUnits(
                      recap.biggestExpense.amountMinor,
                      recap.currency,
                    )}{' '}
                    · {recap.biggestExpense.payerName}
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Category Breakdown */}
          {recap.categoryRows.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Spending Breakdown
              </h3>
              <div className="space-y-2 rounded-lg border border-slate-200 p-3.5">
                {recap.categoryRows.map((row) => (
                  <div key={row.category} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-slate-800">{row.label}</span>
                      <span className="font-mono text-slate-600 tabular-nums">
                        {formatMinorUnits(row.totalMinor, recap.currency)} ({row.percent}
                        %)
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.max(2, row.percent)}%`,
                          backgroundColor: CATEGORY_BAR_COLORS[row.category],
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Balances & Transfers */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Net Balances
              </h3>
              <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                {recap.travelerRows.map((row) => (
                  <li
                    key={row.friendId}
                    className="flex items-center justify-between px-3.5 py-2 text-xs"
                  >
                    <span className="font-medium text-slate-900 truncate">
                      {row.name}
                    </span>
                    <span
                      className={`font-mono font-semibold tabular-nums ${
                        row.netMinor > 0
                          ? 'text-emerald-700'
                          : row.netMinor < 0
                            ? 'text-red-700'
                            : 'text-slate-500'
                      }`}
                    >
                      {row.netMinor === 0
                        ? 'Settled'
                        : formatSignedMinorUnits(row.netMinor, recap.currency)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Settlement Status
              </h3>
              {recap.transfers.length > 0 ? (
                <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
                  {recap.transfers.map((tx) => (
                    <li
                      key={tx.id}
                      className="flex items-center justify-between gap-2 px-3.5 py-2 text-xs"
                    >
                      <span className="text-slate-700 truncate">
                        <strong className="font-medium text-slate-900">
                          {tx.fromName}
                        </strong>{' '}
                        →{' '}
                        <strong className="font-medium text-slate-900">
                          {tx.toName}
                        </strong>
                      </span>
                      <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                        {formatMinorUnits(tx.amountMinor, recap.currency)}
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <div
                  className={`mt-2 flex items-center gap-2 rounded-lg border px-3.5 py-3 text-xs font-medium ${
                    recap.isAllSettled
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : 'border-slate-200 bg-slate-50 text-slate-600'
                  }`}
                >
                  <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>
                    {recap.isAllSettled
                      ? 'Everyone is completely settled up.'
                      : 'No pending transfers yet.'}
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
