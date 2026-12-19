import {
  ArrowRight,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useState } from 'react';
import type { CurrencyCode, Friend, Transfer } from '../types/trip';
import { formatMinorUnits, formatMinorUnitsInput } from '../utils/currency';
import {
  buildPaymentLinksForTransfer,
  type BuiltPaymentLink,
} from '../utils/paymentLinks';

interface PaymentQrModalProps {
  transfer: Transfer | null;
  recipient?: Friend | null;
  tripName: string;
  currency: CurrencyCode;
  onClose: () => void;
  onMarkPaid: (transfer: Transfer, preferredMethod?: string) => void;
}

export function PaymentQrModal({
  transfer,
  recipient,
  tripName,
  currency,
  onClose,
  onMarkPaid,
}: PaymentQrModalProps) {
  const links = useMemo<BuiltPaymentLink[]>(() => {
    if (!transfer) return [];
    return buildPaymentLinksForTransfer({
      recipient: recipient ?? { name: transfer.toName },
      amountMinor: transfer.amountMinor,
      currency,
      note: `${tripName} settlement`,
    });
  }, [transfer, recipient, currency, tripName]);

  const [selectedProvider, setSelectedProvider] = useState<string>('');
  const [qrDataUrl, setQrDataUrl] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  const activeLink = useMemo(() => {
    if (links.length === 0) return null;
    return links.find((l) => l.provider === selectedProvider) ?? links[0];
  }, [links, selectedProvider]);

  useEffect(() => {
    if (!transfer) return;
    setSelectedProvider(links[0]?.provider ?? '');
    setCopiedKey(null);
  }, [transfer, links]);

  useEffect(() => {
    if (!activeLink) {
      setQrDataUrl(null);
      return;
    }

    let cancelled = false;
    QRCode.toDataURL(activeLink.qrPayload, {
      width: 220,
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0f172a',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl(null);
      });

    return () => {
      cancelled = true;
    };
  }, [activeLink]);

  useEffect(() => {
    if (!transfer) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [transfer, onClose]);

  if (!transfer) return null;

  const amountFormatted = formatMinorUnits(transfer.amountMinor, currency);
  const amountPlain = formatMinorUnitsInput(transfer.amountMinor, currency);

  const copyValue = async (key: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((curr) => (curr === key ? null : curr));
      }, 1800);
    } catch {
      // Clipboard may be blocked in restricted contexts
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="payment-qr-modal-title"
        data-testid="payment-qr-modal"
        className="w-full max-w-md max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="payment-qr-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Pay {transfer.toName}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Scan the QR code or use a one-tap link, then mark the transfer paid.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close payment QR modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {/* Transfer Summary */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-slate-900">
                {transfer.fromName}
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate font-semibold text-slate-900">
                {transfer.toName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => void copyValue('amount', amountPlain)}
              title="Copy exact amount"
              className="inline-flex items-center gap-1 rounded font-mono text-base font-semibold text-blue-700 tabular-nums hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <span>{amountFormatted}</span>
              {copiedKey === 'amount' ? (
                <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              ) : (
                <Copy className="h-3 w-3 text-slate-400" aria-hidden="true" />
              )}
            </button>
          </div>

          {!activeLink ? (
            <div className="rounded-lg border border-slate-200 bg-slate-50 p-4 text-center text-sm text-slate-600">
              No saved payment handles for {transfer.toName} yet. Add Venmo, PayPal, Cash App, Zelle, or UPI handles under Per-Person Balances.
            </div>
          ) : (
            <>
              {/* Provider Switcher */}
              {links.length > 1 && (
                <div
                  role="tablist"
                  aria-label="Choose payment method"
                  className="flex flex-wrap gap-1 rounded-lg bg-slate-100 p-1"
                >
                  {links.map((link) => {
                    const active = link.provider === activeLink.provider;
                    return (
                      <button
                        key={link.provider}
                        type="button"
                        role="tab"
                        aria-selected={active}
                        onClick={() => setSelectedProvider(link.provider)}
                        className={`flex-1 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          active
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {link.label}
                      </button>
                    );
                  })}
                </div>
              )}

              {/* QR Display */}
              <div className="flex flex-col items-center rounded-xl border border-slate-200 bg-white p-5 text-center">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`${activeLink.label} QR code to pay ${transfer.toName} ${amountFormatted}`}
                    data-testid="payment-qr-image"
                    className="h-[200px] w-[200px] rounded-lg border border-slate-100 bg-white"
                  />
                ) : (
                  <div className="flex h-[200px] w-[200px] items-center justify-center rounded-lg border border-dashed border-slate-200 text-xs text-slate-400">
                    Generating QR code...
                  </div>
                )}

                <p className="mt-3 text-sm font-semibold text-slate-900">
                  {activeLink.label}
                </p>
                <p
                  data-testid="payment-qr-handle"
                  className="mt-0.5 font-mono text-xs text-slate-600 break-all"
                >
                  {activeLink.displayHandle}
                </p>
                <p className="mt-1 text-[11px] text-slate-400">
                  {activeLink.provider === 'upi'
                    ? 'Scan with any UPI app to pre-fill amount and recipient.'
                    : activeLink.provider === 'zelle'
                      ? 'Scan or copy handle to send via your bank Zelle app.'
                      : `Scan with phone camera to open ${activeLink.label} pre-filled with ${amountFormatted}.`}
                </p>
              </div>

              {/* Action Buttons */}
              <div className="flex flex-wrap items-center gap-2">
                {activeLink.url && (
                  <a
                    href={activeLink.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    data-testid="payment-qr-open-link"
                    className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open {activeLink.label}</span>
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => void copyValue('handle', activeLink.handle)}
                  data-testid="payment-qr-copy-handle"
                  className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  {copiedKey === 'handle' ? (
                    <>
                      <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                      <span className="text-emerald-700">Copied handle</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                      <span>Copy Handle</span>
                    </>
                  )}
                </button>

                {activeLink.url && (
                  <button
                    type="button"
                    onClick={() => void copyValue('link', activeLink.url!)}
                    className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    {copiedKey === 'link' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span className="text-emerald-700">Copied</span>
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </>
          )}

          <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Close
            </button>
            <button
              type="button"
              onClick={() => onMarkPaid(transfer, activeLink?.settlementMethod)}
              data-testid="payment-qr-mark-paid"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Mark as Paid</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
