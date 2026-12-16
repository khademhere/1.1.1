import { Camera, ImagePlus, Loader2, RefreshCw, Trash2, Upload } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  MAX_EXPENSE_PHOTO_EDGE,
  estimateDataUrlBytes,
  formatPhotoSizeLabel,
  getPhotoDimensionsFromScale,
  isValidExpensePhotoDataUrl,
} from '../utils/expensePhoto';

interface ExpensePhotoPickerProps {
  isModalOpen: boolean;
  photoDataUrl?: string;
  onChange: (nextPhotoDataUrl: string | undefined) => void;
}

function encodeSourceToCompressedJpeg(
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
  return canvas.toDataURL('image/jpeg', 0.82);
}

function readUploadedPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const dataUrl = encodeSourceToCompressedJpeg(
          img,
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
        );
        URL.revokeObjectURL(objectUrl);
        if (!isValidExpensePhotoDataUrl(dataUrl)) {
          reject(new Error('Photo is too large after compression. Try a smaller image.'));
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
          reject(new Error('Please select a valid JPEG, PNG, or WebP photo under 1.5 MB.'));
          return;
        }
        resolve(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read the selected photo.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}

export function ExpensePhotoPicker({
  isModalOpen,
  photoDataUrl,
  onChange,
}: ExpensePhotoPickerProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [cameraOpen, setCameraOpen] = useState(false);
  const [cameraStarting, setCameraStarting] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [photoError, setPhotoError] = useState<string | null>(null);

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
    if (!isModalOpen) {
      stopCamera();
      setPhotoError(null);
    }
  }, [isModalOpen, stopCamera]);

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

  const startCamera = async () => {
    setPhotoError(null);
    if (!navigator.mediaDevices?.getUserMedia) {
      setPhotoError(
        'Camera capture is unavailable in this browser. Upload an item photo instead.',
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
        setPhotoError(
          'Camera access was denied. Allow camera permission or upload an item photo instead.',
        );
      } else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') {
        setPhotoError(
          'No camera device found. Upload an item photo from your device instead.',
        );
      } else {
        setPhotoError('Could not start camera. Upload an item photo instead.');
      }
    }
  };

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) {
      setPhotoError('Camera frame is not ready yet. Please try capturing again.');
      return;
    }
    try {
      const dataUrl = encodeSourceToCompressedJpeg(
        video,
        video.videoWidth,
        video.videoHeight,
      );
      stopCamera();
      onChange(dataUrl);
      setPhotoError(null);
    } catch (err: unknown) {
      stopCamera();
      setPhotoError(
        err instanceof Error ? err.message : 'Could not capture item photo.',
      );
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    stopCamera();
    try {
      const dataUrl = await readUploadedPhotoFile(file);
      onChange(dataUrl);
      setPhotoError(null);
    } catch (err: unknown) {
      setPhotoError(
        err instanceof Error ? err.message : 'Could not load the selected photo.',
      );
    }
  };

  const sizeLabel = photoDataUrl
    ? formatPhotoSizeLabel(estimateDataUrlBytes(photoDataUrl))
    : '';

  return (
    <div
      data-testid="expense-photo-picker"
      className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
    >
      <input
        ref={fileInputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/*"
        capture="environment"
        onChange={handleFileChange}
        className="sr-only"
        aria-label="Upload item or receipt photo"
      />

      {!cameraOpen && !photoDataUrl && (
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-500">
              <ImagePlus className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <p className="text-xs font-semibold text-slate-800">
                Item or receipt photo <span className="font-normal text-slate-400">(optional)</span>
              </p>
              <p className="text-xs text-slate-500">
                Capture or attach a photo of the item, menu, or paper receipt.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void startCamera()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Camera className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Capture</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Upload className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Attach Photo</span>
            </button>
          </div>
        </div>
      )}

      {cameraOpen && (
        <div data-testid="expense-photo-camera" className="space-y-2.5">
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
            <p className="text-xs text-slate-500">Frame the item or receipt clearly.</p>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={stopCamera}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleCapture}
                disabled={cameraStarting || !videoReady}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Take Photo</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {photoDataUrl && !cameraOpen && (
        <div className="flex items-center gap-3" data-testid="expense-photo-preview">
          <img
            src={photoDataUrl}
            alt="Attached expense item preview"
            referrerPolicy="no-referrer"
            className="h-16 w-20 shrink-0 rounded-md border border-slate-200 bg-white object-cover"
          />
          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex flex-wrap items-center gap-x-1.5 text-xs">
              <span className="font-semibold text-slate-800">Attached item photo</span>
              <span aria-hidden="true" className="text-slate-300">
                ·
              </span>
              <span className="text-slate-500 tabular-nums">{sizeLabel}</span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => void startCamera()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <RefreshCw className="h-3 w-3" aria-hidden="true" />
                <span>Retake</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Upload className="h-3 w-3" aria-hidden="true" />
                <span>Replace</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  onChange(undefined);
                  setPhotoError(null);
                }}
                aria-label="Remove expense photo"
                className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-medium text-red-700 hover:bg-red-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
                <span>Remove</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {photoError && (
        <p role="alert" className="text-xs font-medium text-red-700">
          {photoError}
        </p>
      )}
    </div>
  );
}
