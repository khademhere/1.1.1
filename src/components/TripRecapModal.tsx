import {
  Check,
  CheckCircle2,
  Copy,
  Download,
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
  buildTripRecapText,
  computeTripRecap,
  type TripRecapData,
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

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

function renderRecapCanvasBlob(recap: TripRecapData): Promise<Blob | null> {
  const width = 1080;
  const travelerSectionHeight = Math.max(1, recap.travelerRows.length) * 44 + 60;
  const categorySectionHeight =
    recap.categoryRows.length > 0 ? recap.categoryRows.length * 46 + 60 : 0;
  const transferSectionHeight =
    recap.transfers.length > 0 ? recap.transfers.length * 38 + 60 : 72;
  const height =
    430 + categorySectionHeight + travelerSectionHeight + transferSectionHeight + 72;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  // Outer card background
  ctx.fillStyle = '#f8fafc';
  ctx.fillRect(0, 0, width, height);

  // Main surface card
  drawRoundRect(ctx, 40, 40, width - 80, height - 80, 28);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = '#e2e8f0';
  ctx.stroke();

  // Blue top accent bar
  ctx.save();
  drawRoundRect(ctx, 40, 40, width - 80, 210, 28);
  ctx.clip();
  const grad = ctx.createLinearGradient(40, 40, width - 40, 250);
  grad.addColorStop(0, '#0f172a');
  grad.addColorStop(1, '#1d4ed8');
  ctx.fillStyle = grad;
  ctx.fillRect(40, 40, width - 80, 210);
  ctx.restore();

  // Header typography
  ctx.fillStyle = '#93c5fd';
  ctx.font = '600 18px system-ui, -apple-system, sans-serif';
  ctx.fillText('WAYFARE SPLIT · TRIP WRAP-UP', 88, 96);

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 40px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, recap.tripName, width - 176), 88, 152);

  ctx.fillStyle = '#cbd5e1';
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  const metaLine = `${recap.dateRange} · ${recap.travelerCount} ${recap.travelerCount === 1 ? 'traveler' : 'travelers'} · ${recap.receiptCount} ${recap.receiptCount === 1 ? 'receipt' : 'receipts'}`;
  ctx.fillText(metaLine, 88, 194);

  // KPI strip
  let y = 286;
  const kpiW = (width - 176 - 32) / 3;
  const kpis = [
    {
      label: 'TOTAL SPEND',
      value: formatMinorUnits(recap.totalSpendMinor, recap.currency),
    },
    {
      label: 'AVG / PERSON',
      value: formatMinorUnits(recap.avgPerPersonMinor, recap.currency),
    },
    {
      label: 'AVG / DAY',
      value: formatMinorUnits(recap.avgPerDayMinor, recap.currency),
    },
  ];
  kpis.forEach((kpi, idx) => {
    const x = 88 + idx * (kpiW + 16);
    drawRoundRect(ctx, x, y, kpiW, 102, 16);
    ctx.fillStyle = '#f8fafc';
    ctx.fill();
    ctx.strokeStyle = '#e2e8f0';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#64748b';
    ctx.font = '600 14px system-ui, -apple-system, sans-serif';
    ctx.fillText(kpi.label, x + 22, y + 34);

    ctx.fillStyle = '#0f172a';
    ctx.font = '700 30px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(truncateText(ctx, kpi.value, kpiW - 44), x + 22, y + 76);
  });

  y += 140;

  // Categories
  if (recap.categoryRows.length > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('SPENDING BY CATEGORY', 88, y);
    y += 26;

    for (const row of recap.categoryRows) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(row.label, 88, y + 22);

      const amtText = `${formatMinorUnits(row.totalMinor, recap.currency)} (${row.percent}%)`;
      ctx.fillStyle = '#334155';
      ctx.font = '600 18px ui-monospace, SFMono-Regular, monospace';
      const amtW = ctx.measureText(amtText).width;
      ctx.fillText(amtText, width - 88 - amtW, y + 22);

      const barX = 220;
      const barW = width - 88 - barX - 210;
      drawRoundRect(ctx, barX, y + 10, barW, 12, 6);
      ctx.fillStyle = '#e2e8f0';
      ctx.fill();

      const fillW = Math.max(8, Math.round((row.percent / 100) * barW));
      drawRoundRect(ctx, barX, y + 10, fillW, 12, 6);
      ctx.fillStyle = CATEGORY_BAR_COLORS[row.category];
      ctx.fill();
      y += 46;
    }
    y += 26;
  }

  // Traveler net balances
  ctx.fillStyle = '#475569';
  ctx.font = '600 16px system-ui, -apple-system, sans-serif';
  ctx.fillText('NET BALANCES', 88, y);
  y += 22;

  for (const row of recap.travelerRows) {
    ctx.strokeStyle = '#f1f5f9';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, y + 36);
    ctx.lineTo(width - 88, y + 36);
    ctx.stroke();

    ctx.fillStyle = '#0f172a';
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, row.name, 420), 88, y + 24);

    const netText =
      row.netMinor === 0
        ? 'Settled'
        : formatSignedMinorUnits(row.netMinor, recap.currency);
    ctx.fillStyle =
      row.netMinor > 0 ? '#047857' : row.netMinor < 0 ? '#b91c1c' : '#64748b';
    ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
    const nw = ctx.measureText(netText).width;
    ctx.fillText(netText, width - 88 - nw, y + 24);
    y += 44;
  }

  y += 34;

  // Transfers / Settlement status
  if (recap.transfers.length > 0) {
    ctx.fillStyle = '#475569';
    ctx.font = '600 16px system-ui, -apple-system, sans-serif';
    ctx.fillText('TRANSFERS TO SETTLE UP', 88, y);
    y += 24;
    for (const tx of recap.transfers) {
      ctx.fillStyle = '#0f172a';
      ctx.font = '500 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(`${tx.fromName}  →  ${tx.toName}`, 88, y + 20);
      const val = formatMinorUnits(tx.amountMinor, recap.currency);
      ctx.font = '700 19px ui-monospace, SFMono-Regular, monospace';
      const vw = ctx.measureText(val).width;
      ctx.fillText(val, width - 88 - vw, y + 20);
      y += 38;
    }
  } else {
    drawRoundRect(ctx, 88, y - 6, width - 176, 54, 14);
    ctx.fillStyle = recap.isAllSettled ? '#ecfdf5' : '#f1f5f9';
    ctx.fill();
    ctx.fillStyle = recap.isAllSettled ? '#065f46' : '#475569';
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      recap.isAllSettled
        ? 'All settled up — zero transfers remaining.'
        : 'Add shared receipts to generate your settlement summary.',
      112,
      y + 27,
    );
  }

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

export function TripRecapModal({ isOpen, trip, onClose }: TripRecapModalProps) {
  const [copied, setCopied] = useState(false);
  const [busyPng, setBusyPng] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const recap = useMemo(() => computeTripRecap(trip), [trip]);
  const summaryText = useMemo(() => buildTripRecapText(recap), [recap]);

  useEffect(() => {
    if (!isOpen) return;
    setCopied(false);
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
      const blob = await renderRecapCanvasBlob(recap);
      if (!blob) throw new Error('Canvas unavailable');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${slug}-wrap-up.png`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      setNotice('Saved wrap-up card image.');
    } catch {
      setNotice('Could not generate card image in this browser.');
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
      const blob = await renderRecapCanvasBlob(recap);
      const file = blob
        ? new File([blob], `${slug}-wrap-up.png`, { type: 'image/png' })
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
          <div className="rounded-xl bg-gradient-to-br from-slate-900 via-slate-800 to-blue-800 p-5 text-white">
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
