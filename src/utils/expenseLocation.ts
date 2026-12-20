import type {
  Expense,
  ExpenseLocation,
  ExpenseLocationSource,
} from '../types/trip';
import { BLUEPRINT_LIMITS } from './cloudInvite';
import type {
  DetectedReceiptLocation,
  ResolvedCurrencyLocation,
} from './receiptGeo';

const VALID_SOURCES = new Set<ExpenseLocationSource>([
  'receipt',
  'exif',
  'device',
  'manual',
]);

function clampOptionalText(raw: unknown, maxLen: number): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim().replace(/\s+/g, ' ');
  if (!trimmed) return undefined;
  return trimmed.slice(0, maxLen);
}

export function isValidCoordinatePair(
  lat: unknown,
  lng: unknown,
): lat is number {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

/**
 * Sanitizes an ExpenseLocation strictly within Firestore blueprint limits.
 */
export function sanitizeExpenseLocation(raw: unknown): ExpenseLocation | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const obj = raw as Record<string, unknown>;

  const city = clampOptionalText(obj.city, BLUEPRINT_LIMITS.locationCityMax);
  const country = clampOptionalText(obj.country, BLUEPRINT_LIMITS.locationCountryMax);
  const rawCountryCode = clampOptionalText(
    obj.countryCode,
    BLUEPRINT_LIMITS.locationCountryCodeMax,
  );
  const countryCode = rawCountryCode ? rawCountryCode.toUpperCase() : undefined;
  const address = clampOptionalText(obj.address, BLUEPRINT_LIMITS.locationAddressMax);

  let label = clampOptionalText(obj.label, BLUEPRINT_LIMITS.locationLabelMax);
  if (!label) {
    if (city && countryCode) {
      label = `${city}, ${countryCode}`;
    } else if (city && country) {
      label = `${city}, ${country}`;
    } else {
      label = city ?? country ?? address;
    }
  }

  const hasCoords = isValidCoordinatePair(obj.lat, obj.lng);
  if (!label && !hasCoords) return undefined;

  const finalLabel = (
    label ??
    `${(obj.lat as number).toFixed(3)}, ${(obj.lng as number).toFixed(3)}`
  ).slice(0, BLUEPRINT_LIMITS.locationLabelMax);

  const source: ExpenseLocationSource | undefined =
    typeof obj.source === 'string' && VALID_SOURCES.has(obj.source as ExpenseLocationSource)
      ? (obj.source as ExpenseLocationSource)
      : undefined;

  const result: ExpenseLocation = { label: finalLabel };
  if (city) result.city = city;
  if (country) result.country = country;
  if (countryCode && /^[A-Z]{2,3}$/.test(countryCode)) {
    result.countryCode = countryCode;
  }
  if (address) result.address = address;
  if (hasCoords) {
    result.lat = Math.round((obj.lat as number) * 100000) / 100000;
    result.lng = Math.round((obj.lng as number) * 100000) / 100000;
  }
  if (source) result.source = source;

  return result;
}

/**
 * Extracts a normalized ExpenseLocation from ReceiptScannerPanel output.
 */
export function buildLocationFromScan(
  resolved?: ResolvedCurrencyLocation | null,
  detectedLocation?: DetectedReceiptLocation | null,
): ExpenseLocation | undefined {
  if (!resolved && !detectedLocation) return undefined;

  const city = detectedLocation?.city?.trim() || undefined;
  const country = detectedLocation?.country?.trim() || undefined;
  const countryCode = detectedLocation?.countryCode?.trim().toUpperCase() || undefined;
  const address = detectedLocation?.address?.trim() || undefined;
  const label =
    resolved?.locationLabel?.trim() ||
    [city, countryCode ?? country].filter(Boolean).join(', ') ||
    address;

  return sanitizeExpenseLocation({
    label,
    city,
    country,
    countryCode,
    address,
    lat: resolved?.coordinates?.lat,
    lng: resolved?.coordinates?.lng,
    source: resolved?.locationSource ?? (detectedLocation ? 'receipt' : undefined),
  });
}

/**
 * Extracts a clean city grouping label from a location.
 */
export function getExpenseCityLabel(location?: ExpenseLocation): string | null {
  if (!location) return null;
  if (location.city?.trim()) return location.city.trim();

  const label = location.label.trim();
  if (!label) return null;

  // For labels like "Gion, Kyoto" or "Kyoto, JP", pick the meaningful city token
  const parts = label
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  if (parts.length === 1) return parts[0];

  const last = parts[parts.length - 1];
  const isCodeOrCountry =
    /^[A-Z]{2,3}$/.test(last) ||
    Boolean(
      location.country && last.toLowerCase() === location.country.toLowerCase(),
    );
  return isCodeOrCountry ? parts[parts.length - 2] : parts[parts.length - 1];
}

export function getExpenseCityKey(location?: ExpenseLocation): string | null {
  const label = getExpenseCityLabel(location);
  return label ? label.toLowerCase() : null;
}

/**
 * Short display badge text for receipt rows (e.g. "Kyoto" or "Kyoto, JP").
 */
export function formatExpenseLocationBadge(location?: ExpenseLocation): string | null {
  if (!location) return null;
  const city = getExpenseCityLabel(location);
  if (city) return city;
  return location.label;
}

export function hasCoordinates(
  expense: Pick<Expense, 'location'>,
): expense is Expense & { location: ExpenseLocation & { lat: number; lng: number } } {
  return Boolean(
    expense.location &&
      isValidCoordinatePair(expense.location.lat, expense.location.lng),
  );
}

export interface CitySpendSummary {
  key: string;
  label: string;
  countryCode?: string;
  totalMinor: number;
  count: number;
  pinnedCount: number;
  expenseIds: string[];
  centroid: { lat: number; lng: number } | null;
}

/**
 * Computes spend totals and pin counts grouped by city.
 */
export function computeCityTotals(expenses: Expense[]): CitySpendSummary[] {
  const buckets = new Map<
    string,
    {
      label: string;
      countryCode?: string;
      totalMinor: number;
      count: number;
      pinnedCount: number;
      expenseIds: string[];
      latSum: number;
      lngSum: number;
    }
  >();

  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    const key = getExpenseCityKey(exp.location);
    const label = getExpenseCityLabel(exp.location);
    if (!key || !label) continue;

    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = {
        label,
        countryCode: exp.location?.countryCode,
        totalMinor: 0,
        count: 0,
        pinnedCount: 0,
        expenseIds: [],
        latSum: 0,
        lngSum: 0,
      };
      buckets.set(key, bucket);
    }

    bucket.totalMinor += exp.amountMinor;
    bucket.count += 1;
    bucket.expenseIds.push(exp.id);
    if (!bucket.countryCode && exp.location?.countryCode) {
      bucket.countryCode = exp.location.countryCode;
    }
    if (hasCoordinates(exp)) {
      bucket.pinnedCount += 1;
      bucket.latSum += exp.location.lat;
      bucket.lngSum += exp.location.lng;
    }
  }

  return Array.from(buckets.entries())
    .map(([key, b]) => ({
      key,
      label: b.label,
      countryCode: b.countryCode,
      totalMinor: b.totalMinor,
      count: b.count,
      pinnedCount: b.pinnedCount,
      expenseIds: b.expenseIds,
      centroid:
        b.pinnedCount > 0
          ? { lat: b.latSum / b.pinnedCount, lng: b.lngSum / b.pinnedCount }
          : null,
    }))
    .sort((a, b) => b.totalMinor - a.totalMinor || a.label.localeCompare(b.label));
}

export function getPinnedExpenses(expenses: Expense[]): Array<
  Expense & { location: ExpenseLocation & { lat: number; lng: number } }
> {
  return expenses
    .filter((exp) => !exp.isSettlement && hasCoordinates(exp))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id)) as Array<
    Expense & { location: ExpenseLocation & { lat: number; lng: number } }
  >;
}

/**
 * Great-circle distance between two coordinates in kilometers (Haversine).
 */
export function haversineDistanceKm(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const sinDLat = Math.sin(dLat / 2);
  const sinDLng = Math.sin(dLng / 2);
  const h =
    sinDLat * sinDLat + Math.cos(lat1) * Math.cos(lat2) * sinDLng * sinDLng;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function estimateTotalRouteKm(
  pinned: Array<{ location: { lat: number; lng: number } }>,
): number {
  let total = 0;
  for (let i = 1; i < pinned.length; i += 1) {
    total += haversineDistanceKm(pinned[i - 1].location, pinned[i].location);
  }
  return Math.round(total);
}

export function matchesExpenseCity(
  expense: Pick<Expense, 'location'>,
  cityKey: string | null,
): boolean {
  if (!cityKey) return true;
  return getExpenseCityKey(expense.location) === cityKey.toLowerCase();
}
