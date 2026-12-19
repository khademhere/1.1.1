import type { CurrencyCode, ExpenseCategory } from '../types/trip.ts';
import { CURRENCIES, getCurrencyConfig } from './currency.ts';
import {
  detectCurrencyCandidatesFromSymbol,
  isValidCoordinates,
  normalizeCountryCode,
  normalizeWorldCurrencyCode,
  type DetectedReceiptLocation,
  type GeoCoordinates,
} from './receiptGeo.ts';

export const ALLOWED_RECEIPT_MIME_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export type AllowedReceiptMimeType = (typeof ALLOWED_RECEIPT_MIME_TYPES)[number];

export const MAX_RECEIPT_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

export interface ScannedReceiptLineItem {
  label: string;
  amount: number;
}

export interface ScannedReceiptData {
  merchant: string | null;
  totalAmount: number | null;
  currency: CurrencyCode | null;
  currencySymbol?: string | null;
  detectedCurrencyCode?: string | null;
  detectedLocation?: DetectedReceiptLocation | null;
  date: string | null;
  category: ExpenseCategory | null;
  lineItems?: ScannedReceiptLineItem[];
  taxAmount?: number | null;
  tipAmount?: number | null;
}

export type ScanRequestValidationResult =
  | {
      ok: true;
      imageBase64: string;
      mimeType: AllowedReceiptMimeType;
      geoHint?: GeoCoordinates;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function isAllowedReceiptMimeType(
  mimeType: string,
): mimeType is AllowedReceiptMimeType {
  return (ALLOWED_RECEIPT_MIME_TYPES as readonly string[]).includes(mimeType);
}

export function validateScanReceiptPayload(
  payload: unknown,
): ScanRequestValidationResult {
  if (!payload || typeof payload !== 'object') {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }

  const record = payload as Record<string, unknown>;
  const rawMime = typeof record.mimeType === 'string' ? record.mimeType.trim().toLowerCase() : '';
  if (!isAllowedReceiptMimeType(rawMime)) {
    return {
      ok: false,
      status: 400,
      error: 'Unsupported image format. Please capture or upload a JPEG, PNG, or WebP photo.',
    };
  }

  const rawData = typeof record.imageBase64 === 'string' ? record.imageBase64.trim() : '';
  if (!rawData) {
    return {
      ok: false,
      status: 400,
      error: 'Receipt image data is required.',
    };
  }

  const base64Body = rawData.startsWith('data:')
    ? rawData.replace(/^data:[^;]+;base64,/i, '').replace(/\s+/g, '')
    : rawData.replace(/\s+/g, '');

  if (!base64Body || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64Body)) {
    return {
      ok: false,
      status: 400,
      error: 'Invalid base64 receipt image encoding.',
    };
  }

  const paddingBytes = base64Body.endsWith('==') ? 2 : base64Body.endsWith('=') ? 1 : 0;
  const decodedBytes = Math.floor((base64Body.length * 3) / 4) - paddingBytes;
  if (decodedBytes <= 0) {
    return {
      ok: false,
      status: 400,
      error: 'Receipt image is empty.',
    };
  }
  if (decodedBytes > MAX_RECEIPT_IMAGE_BYTES) {
    return {
      ok: false,
      status: 413,
      error: 'Receipt image exceeds the 8 MB limit. Please capture a smaller photo.',
    };
  }

  let geoHint: GeoCoordinates | undefined;
  if (record.geoHint && typeof record.geoHint === 'object' && !Array.isArray(record.geoHint)) {
    const g = record.geoHint as Record<string, unknown>;
    if (!isValidCoordinates(g.lat, g.lng)) {
      return {
        ok: false,
        status: 400,
        error: 'Invalid geoHint coordinates.',
      };
    }
    const source = g.source === 'exif' || g.source === 'device' ? g.source : 'device';
    geoHint = {
      lat: Number((g.lat as number).toFixed(6)),
      lng: Number((g.lng as number).toFixed(6)),
      source,
    };
  }

  return {
    ok: true,
    imageBase64: base64Body,
    mimeType: rawMime,
    ...(geoHint ? { geoHint } : {}),
  };
}

export function isValidIsoDate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const [yearStr, monthStr, dayStr] = value.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const day = Number(dayStr);

  if (month < 1 || month > 12 || day < 1 || day > 31) {
    return false;
  }

  const parsed = new Date(Date.UTC(year, month - 1, day));
  return (
    parsed.getUTCFullYear() === year &&
    parsed.getUTCMonth() === month - 1 &&
    parsed.getUTCDate() === day
  );
}

export function normalizeCurrencyCode(raw: unknown): CurrencyCode | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (Object.prototype.hasOwnProperty.call(CURRENCIES, code)) {
    return code as CurrencyCode;
  }
  return null;
}

export function normalizeExpenseCategory(raw: unknown): ExpenseCategory | null {
  if (typeof raw !== 'string') return null;
  const cat = raw.trim().toLowerCase();
  if (cat === 'lodging' || cat === 'meals' || cat === 'transit' || cat === 'other') {
    return cat;
  }
  return null;
}

function parsePositiveAmount(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? Number(raw.toFixed(2)) : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.-]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? Number(num.toFixed(2)) : null;
  }
  return null;
}

export function parseScannedReceiptJson(rawText: string): ScannedReceiptData | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  if (!cleaned) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;

  const rawMerchant =
    typeof obj.merchant === 'string'
      ? obj.merchant.replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
  const merchant = rawMerchant.length > 0 ? rawMerchant : null;

  const totalAmount = parsePositiveAmount(obj.totalAmount);
  const rawCurrencyCode = normalizeWorldCurrencyCode(obj.currency);
  const currencySymbol =
    typeof obj.currencySymbol === 'string'
      ? obj.currencySymbol.replace(/\s+/g, ' ').trim().slice(0, 12) || null
      : null;

  const detectedLocationRaw = obj.detectedLocation;
  let detectedLocation: DetectedReceiptLocation | null = null;
  if (
    detectedLocationRaw &&
    typeof detectedLocationRaw === 'object' &&
    !Array.isArray(detectedLocationRaw)
  ) {
    const locObj = detectedLocationRaw as Record<string, unknown>;
    const city =
      typeof locObj.city === 'string'
        ? locObj.city.replace(/\s+/g, ' ').trim().slice(0, 60)
        : '';
    const country =
      typeof locObj.country === 'string'
        ? locObj.country.replace(/\s+/g, ' ').trim().slice(0, 60)
        : '';
    const address =
      typeof locObj.address === 'string'
        ? locObj.address.replace(/\s+/g, ' ').trim().slice(0, 120)
        : '';
    const countryCode = normalizeCountryCode(locObj.countryCode, country);
    if (city || country || countryCode || address) {
      detectedLocation = {
        ...(city ? { city } : {}),
        ...(country ? { country } : {}),
        ...(countryCode ? { countryCode } : {}),
        ...(address ? { address } : {}),
      };
    }
  }

  let resolvedWorldCode = rawCurrencyCode;
  let currency = normalizeCurrencyCode(obj.currency);
  if (currencySymbol) {
    const candidates = detectCurrencyCandidatesFromSymbol(currencySymbol);
    if (!resolvedWorldCode && candidates.length === 1) {
      resolvedWorldCode = candidates[0];
    }
    if (!currency && candidates.length === 1) {
      currency = normalizeCurrencyCode(candidates[0]);
    }
  }

  const rawDate = typeof obj.date === 'string' ? obj.date.trim() : '';
  const date = isValidIsoDate(rawDate) ? rawDate : null;

  const category = normalizeExpenseCategory(obj.category);

  const rawTax = parsePositiveAmount(obj.taxAmount);
  const rawTip = parsePositiveAmount(obj.tipAmount);

  const lineItems: ScannedReceiptLineItem[] = [];
  if (Array.isArray(obj.lineItems)) {
    for (const rawItem of obj.lineItems) {
      if (!rawItem || typeof rawItem !== 'object' || Array.isArray(rawItem)) {
        continue;
      }
      const itemObj = rawItem as Record<string, unknown>;
      const rawLabel =
        typeof itemObj.label === 'string'
          ? itemObj.label.replace(/\s+/g, ' ').trim().slice(0, 64)
          : '';
      const itemAmount = parsePositiveAmount(itemObj.amount);
      if (rawLabel.length > 0 && itemAmount !== null) {
        lineItems.push({ label: rawLabel, amount: itemAmount });
      }
      if (lineItems.length >= 40) break;
    }
  }

  if (!merchant && totalAmount === null && !date && lineItems.length === 0) {
    return null;
  }

  const result: ScannedReceiptData = {
    merchant,
    totalAmount,
    currency,
    date,
    category,
  };

  if (currencySymbol) {
    result.currencySymbol = currencySymbol;
  }
  if (resolvedWorldCode && resolvedWorldCode !== currency) {
    result.detectedCurrencyCode = resolvedWorldCode;
  } else if (currency) {
    if (currencySymbol || detectedLocation) {
      result.detectedCurrencyCode = currency;
    }
  }
  if (detectedLocation) {
    result.detectedLocation = detectedLocation;
  }
  if (lineItems.length > 0) {
    result.lineItems = lineItems;
  }
  if (rawTax !== null) {
    result.taxAmount = rawTax;
  }
  if (rawTip !== null) {
    result.tipAmount = rawTip;
  }

  return result;
}

export function formatExtractedAmountInput(
  totalAmount: number,
  currency: CurrencyCode,
): string {
  const { decimals } = getCurrencyConfig(currency);
  if (decimals === 0) {
    return String(Math.round(totalAmount));
  }
  return totalAmount.toFixed(2);
}
