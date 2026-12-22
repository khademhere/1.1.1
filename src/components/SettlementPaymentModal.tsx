import {
  ArrowRight,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  FileText,
  Loader2,
  QrCode,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { CurrencyCode, FriendPaymentHandles, Transfer } from '../types/trip';
import {
  formatMinorUnits,
  formatMinorUnitsInput,
  parseAmountToMinorUnits,
} from '../utils/currency';
import {
  computePartialSettlementPreview,
  computePresetAmounts,
} from '../utils/partialSettlement';
import { buildPaymentLinksForTransfer } from '../utils/paymentLinks';
import {
  MAX_EXPENSE_PHOTO_EDGE,
  estimateDataUrlBytes,
  formatPhotoSizeLabel,
  getPhotoDimensionsFromScale,
  isValidExpensePhotoDataUrl,
} from '../utils/expensePhoto';
import {
  PAYMENT_METHODS,
  buildProofDownloadFilename,
  generateSettlementReferenceId,
  renderSettlementReceiptDataUrl,
} from '../utils/settlementProof';

export interface SettlementConfirmPayload {
  date: string;
  paidAmountMinor: number;
  method: string;
  referenceId: string;
  note?: string;
  photoDataUrl?: string;
}

export interface SettlementModalTarget {
  mode: 'create' | 'edit-proof';
  expenseId?: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountMinor: number;
  initialDate: string;
  initialMethod?: string;
  initialReferenceId?: string;
  initialNote?: string;
  initialPhotoDataUrl?: string;
}

interface SettlementPaymentModalProps {
  target: SettlementModalTarget | null;
  tripName: string;
  currency: CurrencyCode;
  recipientHandles?: FriendPaymentHandles;
  onOpenPayQr?: () => void;
  onClose: () => void;
  onConfirm: (target: SettlementModalTarget, payload: SettlementConfirmPayload) => void;
}

function encodeUploadedImageToJpeg(
  source: HTMLVideoElement | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
): string {
  const { width, height } = getPhotoDimensionsFromScale(
    naturalWidth,
    naturalHeight,
    MAX_EXPENSE_PHOTO_EDGE,
  );
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }
  ctx.drawImage(source, 0, 0, width, height);
  return canvas.toDataURL('image/jpeg', 0.85);
}

function readProofFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const dataUrl = encodeUploadedImageToJpeg(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
        );
        URL.revokeObjectURL(objectUrl);
        if (!isValidExpensePhotoDataUrl(dataUrl)) {
          reject(new Error('Image is too large after compression. Try a smaller screenshot.'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string' || !isValidExpensePhotoDataUrl(reader.result)) {
          reject(new Error('Please upload a valid PNG, JPEG, or WebP screenshot under 1.5 MB.'));
          return;
        }
        resolve(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read the selected file.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export function buildTargetFromTransfer(
  transfer: Transfer,
  todayIso: string,
): SettlementModalTarget {
  return {
    mode: 'create',
    fromId: transfer.fromId,
    fromName: transfer.fromName,
    toId: transfer.toId,
    toName: transfer.toName,
    amountMinor: transfer.amountMinor,
    initialDate: todayIso,
    initialMethod: PAYMENT_METHODS[0],
    initialReferenceId: generateSettlementReferenceId(todayIso),
  };
}

export function SettlementPaymentModal({
  target,
  tripName,
  currency,
  recipientHandles,
  onOpenPayQr,
  onClose,
  onConfirm,
}: SettlementPaymentModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [date, setDate] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [method, setMethod] = useState<string>(PAYMENT_METHODS[0]);
  const [referenceId, setReferenceId] = useState('');
  const [note, setNote] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [proofOrigin, setProofOrigin] = useState<'generated' | 'uploaded' | 'captured' | null>(
    null,
  );
  const [error, setError] = useState<string | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOpen(false);
    setCameraStarting(false);
    setVideoReady(false);
  }, []);

  useEffect(() => {
    if (!target) {
      stopCamera();
      return;
    }
    setDate(target.initialDate);
    setAmountInput(formatMinorUnitsInput(target.amountMinor, currency));
    setMethod(target.initialMethod || PAYMENT_METHODS[0]);
    setReferenceId(
      target.initialReferenceId || generateSettlementReferenceId(target.initialDate),
    );
    setNote(target.initialNote || '');
    setPhotoDataUrl(target.initialPhotoDataUrl);
    setProofOrigin(target.initialPhotoDataUrl ? 'uploaded' : null);
    setError(null);
    stopCamera();
  }, [target, currency, stopCamera]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen]);

  useEffect(() => {
    if (!target) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [target, onClose]);

  const parsedPaidMinor = useMemo(() => {
    if (!target) return null;
    if (target.mode === 'edit-proof') return target.amountMinor;
    return parseAmountToMinorUnits(amountInput, currency);
  }, [target, amountInput, currency]);

  const partialPreview = useMemo(() => {
    if (!target) return null;
    return computePartialSettlementPreview(target.amountMinor, parsedPaidMinor, currency);
  }, [target, parsedPaidMinor, currency]);

  const presetAmounts = useMemo(
    () => (target && target.mode === 'create' ? computePresetAmounts(target.amountMinor) : []),
    [target],
  );

  const effectiveAmountMinor =
    partialPreview?.valid ? partialPreview.paidAmountMinor : (target?.amountMinor ?? 0);

  const paymentLinks = useMemo(
    () =>
      target && target.mode === 'create'
        ? buildPaymentLinksForTransfer({
            recipient: {
              name: target.toName,
              paymentHandles: recipientHandles,
            },
            amountMinor: effectiveAmountMinor,
            currency,
            note: `${tripName} settlement`,
          })
        : [],
    [target, recipientHandles, effectiveAmountMinor, currency, tripName],
  );

  if (!target) return null;

  const totalFormatted = formatMinorUnits(target.amountMinor, currency);
  const amountFormatted = formatMinorUnits(effectiveAmountMinor, currency);
  const downloadFilename = buildProofDownloadFilename(
    target.fromName,
    target.toName,
    date || target.initialDate,
  );
  const proofSizeLabel = photoDataUrl
    ? formatPhotoSizeLabel(estimateDataUrlBytes(photoDataUrl))
    : '';

  const handleGenerateReceipt = () => {
    stopCamera();
    setError(null);
    const activeRef =
      referenceId.trim() || generateSettlementReferenceId(date || target.initialDate);
    if (!referenceId.trim()) {
      setReferenceId(activeRef);
    }
    try {
      const dataUrl = renderSettlementReceiptDataUrl({
        tripName,
        fromName: target.fromName,
        toName: target.toName,
        amountFormatted,
        method: method.trim() || PAYMENT_METHODS[0],
        referenceId: activeRef,
        date: date || target.initialDate,
        note: note.trim() || undefined,
      });
      setPhotoDataUrl(dataUrl);
      setProofOrigin('generated');
    } catch (err: unknown) {
      setError(
        err instanceof Error
          ? err.message
          : 'Could not generate payment receipt image.',
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    setError(null);
    try {
      const dataUrl = await readProofFile(file);
      setPhotoDataUrl(dataUrl);
      setProofOrigin('uploaded');
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Could not load the selected screenshot.',
      );
    }
  };

  const startCamera = async () => {
    setError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        'Camera capture is unavailable in this browser. Upload a screenshot or generate a receipt instead.',
      );
      return;
    }

    stopCamera();
    setCameraOpen(true);
    setCameraStarting(true);
    setVideoReady(false);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 960 },
        },
        audio: false,
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
      }
      setCameraStarting(false);
    } catch (err: unknown) {
      stopCamera();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setError(
          'Camera permission denied. Upload a screenshot or generate a receipt instead.',
        );
      } else {
        setError(
          'Could not start camera. Upload a screenshot or generate a receipt instead.',
        );
      }
    }
  };

  const handleCaptureCamera = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setError('Camera frame is not ready yet. Please try capturing again.');
      return;
    }
    try {
      const dataUrl = encodeUploadedImageToJpeg(
        video,
        video.videoWidth,
        video.videoHeight,
      );
      stopCamera();
      setPhotoDataUrl(dataUrl);
      setProofOrigin('captured');
      setError(null);
    } catch (err: unknown) {
      stopCamera();
      setError(
        err instanceof Error ? err.message : 'Could not capture payment proof photo.',
      );
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setError('Please select a valid settlement payment date.');
      return;
    }
    if (target.mode === 'create' && (!partialPreview || !partialPreview.valid)) {
      setError(
        partialPreview?.error ?? 'Please enter a valid payment amount greater than 0.',
      );
      return;
    }
    onConfirm(target, {
      date,
      paidAmountMinor:
        target.mode === 'create' && partialPreview
          ? partialPreview.paidAmountMinor
          : target.amountMinor,
      method: method.trim() || PAYMENT_METHODS[0],
      referenceId: referenceId.trim() || generateSettlementReferenceId(date),
      note: note.trim() || undefined,
      photoDataUrl,
    });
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
        aria-labelledby="settlement-payment-modal-title"
        data-testid="settlement-payment-modal"
        className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div>
            <h2
              id="settlement-payment-modal-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {target.mode === 'create'
                ? 'Confirm Settlement Payment'
                : 'Settlement Payment Proof'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Upload a transfer screenshot or generate a receipt confirmation to attach.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settlement payment modal"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Transfer Summary Banner */}
          <div className="flex items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-3">
            <div className="flex min-w-0 items-center gap-2 text-sm">
              <span className="truncate font-semibold text-slate-900">{target.fromName}</span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0 text-slate-400" aria-hidden="true" />
              <span className="truncate font-semibold text-slate-900">{target.toName}</span>
            </div>
            <div className="text-right shrink-0">
              <span className="font-mono text-base font-semibold text-blue-700 tabular-nums">
                {totalFormatted}
              </span>
              {target.mode === 'create' && partialPreview?.isPartial && (
                <p className="font-mono text-[11px] font-medium text-emerald-700 tabular-nums">
                  Paying {amountFormatted}
                </p>
              )}
            </div>
          </div>

          {/* Partial vs Full Payment Controls */}
          {target.mode === 'create' && (
            <div
              data-testid="partial-settlement-controls"
              className="space-y-2.5 rounded-lg border border-slate-200 bg-white p-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="settlement-amount"
                  className="text-xs font-semibold text-slate-800"
                >
                  Payment Amount ({currency})
                </label>
                <div className="inline-flex items-center gap-1 rounded-md bg-slate-100 p-0.5 text-[11px]">
                  {presetAmounts.map((preset) => {
                    const isSelected =
                      partialPreview?.valid &&
                      partialPreview.paidAmountMinor === preset.amountMinor;
                    return (
                      <button
                        key={preset.id}
                        type="button"
                        data-testid={`settlement-preset-${preset.id}`}
                        aria-pressed={Boolean(isSelected)}
                        onClick={() => {
                          setAmountInput(formatMinorUnitsInput(preset.amountMinor, currency));
                          if (error) setError(null);
                        }}
                        className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isSelected
                            ? 'bg-white text-slate-900 shadow-xs'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        {preset.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <input
                  id="settlement-amount"
                  data-testid="settlement-amount-input"
                  type="text"
                  inputMode="decimal"
                  value={amountInput}
                  onChange={(e) => {
                    setAmountInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={formatMinorUnitsInput(target.amountMinor, currency)}
                  className="w-full sm:w-44 rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm font-semibold text-slate-900 tabular-nums focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />

                {partialPreview?.valid ? (
                  partialPreview.isPartial ? (
                    <div
                      data-testid="settlement-remaining-preview"
                      className="text-xs text-slate-600 tabular-nums whitespace-nowrap"
                    >
                      <span className="font-semibold text-amber-700">Partial</span>
                      {' · '}
                      <span className="font-mono font-semibold text-slate-900">
                        {formatMinorUnits(partialPreview.remainingMinor, currency)}
                      </span>{' '}
                      left ({partialPreview.percentPaid}% paid)
                    </div>
                  ) : (
                    <div
                      data-testid="settlement-remaining-preview"
                      className="text-xs font-medium text-emerald-700"
                    >
                      Settles full balance ({formatMinorUnits(0, currency)} remaining)
                    </div>
                  )
                ) : (
                  <p className="text-xs font-medium text-red-700">
                    {partialPreview?.error}
                  </p>
                )}
              </div>

              {partialPreview?.valid && partialPreview.isPartial && (
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-blue-600 transition-all"
                    style={{ width: `${Math.min(100, Math.max(4, partialPreview.percentPaid))}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {paymentLinks.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-100 bg-blue-50/40 px-3 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 min-w-0">
                <span className="font-medium text-slate-700">Pay {target.toName}:</span>
                {paymentLinks.slice(0, 3).map((link) =>
                  link.url ? (
                    <a
                      key={link.provider}
                      href={link.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => setMethod(link.settlementMethod)}
                      className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <ExternalLink className="h-3 w-3" aria-hidden="true" />
                      <span>{link.label}</span>
                    </a>
                  ) : (
                    <span key={link.provider} className="font-mono text-slate-600">
                      {link.label}: {link.displayHandle}
                    </span>
                  ),
                )}
              </div>
              {onOpenPayQr && (
                <button
                  type="button"
                  onClick={onOpenPayQr}
                  className="inline-flex items-center gap-1 font-medium text-blue-700 hover:underline whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Show QR</span>
                </button>
              )}
            </div>
          )}

          {/* Payment Metadata Inputs */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="settlement-method"
                className="block text-xs font-medium text-slate-700"
              >
                Payment Method
              </label>
              <select
                id="settlement-method"
                value={method}
                onChange={(e) => setMethod(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {PAYMENT_METHODS.map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="settlement-date"
                className="block text-xs font-medium text-slate-700"
              >
                Payment Date
              </label>
              <input
                id="settlement-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                disabled={target.mode === 'edit-proof'}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 disabled:bg-slate-50 disabled:text-slate-500 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="settlement-ref"
                className="block text-xs font-medium text-slate-700"
              >
                Reference ID
              </label>
              <input
                id="settlement-ref"
                type="text"
                value={referenceId}
                onChange={(e) => setReferenceId(e.target.value)}
                placeholder="WF-20261215-ABCD"
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <div>
              <label
                htmlFor="settlement-note"
                className="block text-xs font-medium text-slate-700"
              >
                Note <span className="font-normal text-slate-400">(optional)</span>
              </label>
              <input
                id="settlement-note"
                type="text"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="e.g. Sent via @priya"
                maxLength={80}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Payment Proof Upload / Camera / Generate Section */}
          <div
            data-testid="settlement-proof-section"
            className="space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3.5"
          >
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/*"
              onChange={handleFileChange}
              className="sr-only"
              aria-label="Upload payment proof screenshot"
              data-testid="settlement-proof-file-input"
            />

            {!cameraOpen && !photoDataUrl && (
              <div className="space-y-3">
                <div>
                  <p className="text-xs font-semibold text-slate-800">
                    Payment proof screenshot or receipt{' '}
                    <span className="font-normal text-slate-400">(optional)</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-500">
                    Attach a bank or app transfer screenshot, or generate a stamped payment receipt.
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateReceipt}
                    data-testid="generate-settlement-receipt"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Generate Receipt</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    data-testid="upload-settlement-proof"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>Upload Screenshot</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => void startCamera()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Camera className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Camera</span>
                  </button>
                </div>
              </div>
            )}

            {cameraOpen && (
              <div className="space-y-2.5">
                <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    onLoadedMetadata={() => setVideoReady(true)}
                    onCanPlay={() => setVideoReady(true)}
                    className="w-full max-h-48 object-cover"
                  />
                  {(cameraStarting || !videoReady) && (
                    <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 text-xs font-medium text-white">
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>Starting camera...</span>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs text-slate-500">Frame the confirmation receipt clearly.</p>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={stopCamera}
                      className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleCaptureCamera}
                      disabled={cameraStarting || !videoReady}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Take Photo</span>
                    </button>
                  </div>
                </div>
              </div>
            )}

            {photoDataUrl && !cameraOpen && (
              <div data-testid="settlement-proof-preview" className="space-y-2.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-semibold text-slate-800">
                    {proofOrigin === 'generated'
                      ? 'Generated payment receipt'
                      : proofOrigin === 'captured'
                        ? 'Captured payment proof'
                        : 'Attached payment screenshot'}
                    <span className="ml-1.5 font-normal text-slate-500 tabular-nums">
                      · {proofSizeLabel}
                    </span>
                  </span>
                </div>

                <div className="overflow-hidden rounded-lg border border-slate-200 bg-slate-100/70 p-2">
                  <img
                    src={photoDataUrl}
                    alt={`Payment proof for ${target.fromName} to ${target.toName}`}
                    referrerPolicy="no-referrer"
                    className="mx-auto max-h-56 w-auto rounded object-contain"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleGenerateReceipt}
                    data-testid="regenerate-settlement-receipt"
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>{proofOrigin === 'generated' ? 'Regenerate' : 'Generate Receipt'}</span>
                  </button>

                  <a
                    href={photoDataUrl}
                    download={downloadFilename}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Download className="h-3 w-3" aria-hidden="true" />
                    <span>Download PNG</span>
                  </a>

                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Upload className="h-3 w-3" aria-hidden="true" />
                    <span>Replace</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setPhotoDataUrl(undefined);
                      setProofOrigin(null);
                      setError(null);
                    }}
                    aria-label="Remove payment proof"
                    className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                    <span>Remove</span>
                  </button>
                </div>
              </div>
            )}

            {error && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {error}
              </p>
            )}
          </div>

          <div className="flex items-center justify-end gap-2.5 border-t border-slate-200 pt-4">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="submit"
              data-testid="confirm-settlement-payment"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
              <span>
                {target.mode === 'edit-proof'
                  ? 'Save Proof'
                  : partialPreview?.valid && partialPreview.isPartial
                    ? `Record ${amountFormatted} Partial Payment`
                    : 'Confirm Full Payment'}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
