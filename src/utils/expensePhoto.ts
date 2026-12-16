export const MAX_EXPENSE_PHOTO_EDGE = 720;
export const MAX_EXPENSE_PHOTO_BYTES = 1_500_000; // 1.5 MB safety cap for localStorage persistence

const PHOTO_DATA_URL_RE =
  /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/i;

export function estimateDataUrlBytes(dataUrl: string): number {
  const match = dataUrl.trim().match(PHOTO_DATA_URL_RE);
  if (!match) return 0;
  const base64 = match[2];
  const padding = base64.endsWith('==') ? 2 : base64.endsWith('=') ? 1 : 0;
  return Math.max(0, Math.floor((base64.length * 3) / 4) - padding);
}

export function isValidExpensePhotoDataUrl(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!PHOTO_DATA_URL_RE.test(trimmed)) return false;
  const bytes = estimateDataUrlBytes(trimmed);
  return bytes > 0 && bytes <= MAX_EXPENSE_PHOTO_BYTES;
}

export function formatPhotoSizeLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes < 1024) return `${Math.round(bytes)} B`;
  const kb = bytes / 1024;
  if (kb < 1024) return `${Math.max(1, Math.round(kb))} KB`;
  return `${(kb / 1024).toFixed(1)} MB`;
}

export function getPhotoDimensionsFromScale(
  naturalWidth: number,
  naturalHeight: number,
  maxEdge = MAX_EXPENSE_PHOTO_EDGE,
): { width: number; height: number } {
  const safeW = Math.max(1, Math.round(naturalWidth));
  const safeH = Math.max(1, Math.round(naturalHeight));
  const longest = Math.max(safeW, safeH);
  if (longest <= maxEdge) {
    return { width: safeW, height: safeH };
  }
  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(safeW * scale)),
    height: Math.max(1, Math.round(safeH * scale)),
  };
}
