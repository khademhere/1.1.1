import { Camera, CheckCircle2, Loader2, RefreshCw, Upload, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { CurrencyCode } from '../types/trip';
import { formatMinorUnits, parseAmountToMinorUnits } from '../utils/currency';
import type { ScannedReceiptData } from '../utils/receiptScan';

interface ReceiptScannerPanelProps {
  isModalOpen: boolean;
  autoStartCamera?: boolean;
  fallbackCurrency: CurrencyCode;
  onExtracted: (data: ScannedReceiptData) => void;
  onPhotoCaptured?: (dataUrl: string) => void;
}

const MAX_IMAGE_EDGE = 1600;

async function encodeImageElementToJpeg(
  source: HTMLVideoElement | HTMLImageElement,
  naturalWidth: number,
  naturalHeight: number,
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' }> {
  const scale =
    Math.max(naturalWidth, naturalHeight) > MAX_IMAGE_EDGE
      ? MAX_IMAGE_EDGE / Math.max(naturalWidth, naturalHeight)
      : 1;
  const width = Math.max(1, Math.round(naturalWidth * scale));
  const height = Math.max(1, Math.round(naturalHeight * scale));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize image canvas.');
  }
  ctx.drawImage(source, 0, 0, width, height);

  const dataUrl = canvas.toDataURL('image/jpeg', 0.86);
  const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
  return { dataUrl, base64, mimeType: 'image/jpeg' };
}

function readFileAsImageData(
  file: File,
): Promise<{ dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = async () => {
      try {
        const encoded = await encodeImageElementToJpeg(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
        );
        URL.revokeObjectURL(objectUrl);
        resolve(encoded);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string') {
          reject(new Error('Could not read selected image file.'));
          return;
        }
        const match = reader.result.match(/^data:(image\/(?:jpeg|png|webp));base64,(.+)$/i);
        if (!match) {
          reject(new Error('Please select a JPEG, PNG, or WebP receipt image.'));
          return;
        }
        resolve({
          dataUrl: reader.result,
          base64: match[2],
          mimeType: match[1].toLowerCase() as 'image/jpeg' | 'image/png' | 'image/webp',
        });
      };
      reader.onerror = () => reject(new Error('Failed to read image file.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export function ReceiptScannerPanel({
  isModalOpen,
  autoStartCamera = false,
  fallbackCurrency,
  onExtracted,
  onPhotoCaptured,
}: ReceiptScannerPanelProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [previewDataUrl, setPreviewDataUrl] = useState<string | null>(null);
  const [scanning, setScanning] = useState(false);
  const [extractedSummary, setExtractedSummary] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  const stopCameraStream = useCallback(() => {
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

  const resetScanner = useCallback(() => {
    stopCameraStream();
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setPreviewDataUrl(null);
    setScanning(false);
    setExtractedSummary(null);
    setScanError(null);
  }, [stopCameraStream]);

  useEffect(() => {
    if (!isModalOpen) {
      resetScanner();
    }
  }, [isModalOpen, resetScanner]);

  useEffect(() => {
    return () => {
      if (streamRef.current) {
        for (const track of streamRef.current.getTracks()) {
          track.stop();
        }
        streamRef.current = null;
      }
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
    };
  }, []);

  // Attach MediaStream to <video> whenever camera view mounts
  useEffect(() => {
    if (cameraOpen && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
    }
  }, [cameraOpen]);

  const startCamera = useCallback(async () => {
    setScanError(null);
    setExtractedSummary(null);
    setPreviewDataUrl(null);

    if (!navigator.mediaDevices?.getUserMedia) {
      setScanError(
        'Live camera capture is unavailable in this browser. Upload a receipt photo instead.',
      );
      return;
    }

    stopCameraStream();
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
      stopCameraStream();
      const name = err instanceof Error ? err.name : '';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
        setScanError(
          'Camera permission was denied. Allow camera access or upload a receipt photo instead.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setScanError(
          'No camera device was detected. Upload a receipt photo from your device instead.',
        );
      } else {
        setScanError(
          'Could not start the camera. You can upload a receipt photo instead.',
        );
      }
    }
  }, [stopCameraStream]);

  useEffect(() => {
    if (isModalOpen && autoStartCamera) {
      void startCamera();
    }
  }, [isModalOpen, autoStartCamera, startCamera]);

  const analyzeImage = useCallback(
    async (payload: { dataUrl: string; base64: string; mimeType: 'image/jpeg' | 'image/png' | 'image/webp' }) => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }
      const controller = new AbortController();
      abortControllerRef.current = controller;

      setPreviewDataUrl(payload.dataUrl);
      onPhotoCaptured?.(payload.dataUrl);
      setScanning(true);
      setScanError(null);
      setExtractedSummary(null);

      try {
        const res = await fetch('/api/scan-receipt', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          signal: controller.signal,
          body: JSON.stringify({
            imageBase64: payload.base64,
            mimeType: payload.mimeType,
          }),
        });

        const data = (await res.json().catch(() => null)) as
          | { receipt?: ScannedReceiptData; error?: string }
          | null;

        if (!res.ok || !data?.receipt) {
          throw new Error(
            data?.error ?? `Receipt scanning failed (${res.status}).`,
          );
        }

        const extracted = data.receipt;
        onExtracted(extracted);

        const parts: string[] = [];
        const cur = extracted.currency ?? fallbackCurrency;
        if (extracted.merchant) parts.push(extracted.merchant);
        if (extracted.totalAmount !== null) {
          const minor = parseAmountToMinorUnits(String(extracted.totalAmount), cur);
          parts.push(
            minor !== null ? formatMinorUnits(minor, cur) : `${extracted.totalAmount}`,
          );
        }
        if (extracted.lineItems && extracted.lineItems.length > 0) {
          parts.push(
            `${extracted.lineItems.length} ${extracted.lineItems.length === 1 ? 'item' : 'items'}`,
          );
        }
        if (extracted.taxAmount && extracted.taxAmount > 0) {
          const taxMinor = parseAmountToMinorUnits(String(extracted.taxAmount), cur);
          if (taxMinor !== null) {
            parts.push(`Tax ${formatMinorUnits(taxMinor, cur)}`);
          }
        }
        if (extracted.tipAmount && extracted.tipAmount > 0) {
          const tipMinor = parseAmountToMinorUnits(String(extracted.tipAmount), cur);
          if (tipMinor !== null) {
            parts.push(`Tip ${formatMinorUnits(tipMinor, cur)}`);
          }
        }
        if (extracted.date) parts.push(extracted.date);

        setExtractedSummary(
          parts.length > 0
            ? `Extracted: ${parts.join(' · ')}`
            : 'Receipt analyzed — review fields below.',
        );
      } catch (err: unknown) {
        if (err instanceof Error && err.name === 'AbortError') return;
        setScanError(
          err instanceof Error
            ? err.message
            : 'Could not extract receipt details. Please enter them manually.',
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
        }
        setScanning(false);
      }
    },
    [fallbackCurrency, onExtracted],
  );

  const handleCaptureFrame = async () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setScanError('Camera frame is not ready yet. Please try capturing again.');
      return;
    }

    try {
      const encoded = await encodeImageElementToJpeg(
        video,
        video.videoWidth,
        video.videoHeight,
      );
      stopCameraStream();
      await analyzeImage(encoded);
    } catch (err: unknown) {
      stopCameraStream();
      setScanError(
        err instanceof Error ? err.message : 'Failed to capture receipt photo.',
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCameraStream();
    try {
      const encoded = await readFileAsImageData(file);
      await analyzeImage(encoded);
    } catch (err: unknown) {
      setScanError(
        err instanceof Error ? err.message : 'Could not read the selected photo.',
      );
    }
  };

  return (
    <div
      data-testid="receipt-scanner-panel"
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload receipt photo"
      />

      {!cameraOpen && !previewDataUrl && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800">
              Scan receipt with camera
            </p>
            <p className="text-xs text-slate-500">
              Capture or upload a receipt to auto-fill line items, tax, tip, merchant, and date.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Camera className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Use Camera</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Upload Photo</span>
            </button>
          </div>
        </div>
      )}

      {cameraOpen && (
        <div data-testid="receipt-camera-viewfinder" className="space-y-2.5">
          <div className="relative overflow-hidden rounded-lg border border-slate-200 bg-slate-900">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={() => setVideoReady(true)}
              onCanPlay={() => setVideoReady(true)}
              className="w-full max-h-52 object-cover"
            />
            {(cameraStarting || !videoReady) && (
              <div className="absolute inset-0 flex items-center justify-center bg-slate-900/70 text-xs font-medium text-white">
                <Loader2 className="mr-2 h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Starting camera...</span>
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-slate-500">
              Center the receipt total and date in frame.
            </p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={stopCameraStream}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleCaptureFrame()}
                disabled={cameraStarting || !videoReady}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Capture Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {previewDataUrl && !cameraOpen && (
        <div className="flex items-start gap-3">
          <img
            src={previewDataUrl}
            alt="Captured receipt preview"
            className="h-16 w-16 shrink-0 rounded-md border border-slate-200 bg-white object-cover"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            {scanning ? (
              <div className="flex items-center gap-2 text-xs font-medium text-slate-700">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-blue-700" aria-hidden="true" />
                <span>Analyzing receipt with Gemini vision...</span>
              </div>
            ) : extractedSummary ? (
              <div className="flex items-start gap-1.5 text-xs font-medium text-emerald-700">
                <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span data-testid="receipt-scan-summary" className="break-words">
                  {extractedSummary}
                </span>
              </div>
            ) : (
              <p className="text-xs font-medium text-slate-700">Receipt photo captured</p>
            )}

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                disabled={scanning}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={scanning}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                <span>Upload Another</span>
              </button>
              <button
                type="button"
                onClick={resetScanner}
                aria-label="Clear scanned receipt"
                className="inline-flex items-center gap-1 rounded-md px-1.5 py-1 text-xs font-medium text-slate-500 hover:text-slate-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-3 w-3" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {scanError && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {scanError}
        </p>
      )}
    </div>
  );
}
