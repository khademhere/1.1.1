import type {
  Expense,
  ExpenseCategory,
  ExpenseLocation,
  TripMilestone,
  TripMilestoneKind,
  TripState,
} from '../types/trip';
import { BLUEPRINT_LIMITS, clampString } from './cloudInvite';
import { getExpenseCityLabel, isValidCoordinatePair } from './expenseLocation';
import { computeTripDurationDays } from './recurring';

const VALID_KINDS = new Set<TripMilestoneKind>([
  'departure',
  'lodging',
  'activity',
  'settlement',
  'custom',
]);

const TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export interface KnownCityPreset {
  key: string;
  label: string;
  lat: number;
  lng: number;
}

/**
 * Sanitizes a single TripMilestone while keeping backward compatibility with legacy milestones.
 */
export function sanitizeMilestone(raw: unknown): TripMilestone | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const obj = raw as Record<string, unknown>;
  const id = typeof obj.id === 'string' && obj.id.trim() ? obj.id.trim().slice(0, 64) : '';
  const date = typeof obj.date === 'string' ? obj.date.trim() : '';
  const title = typeof obj.title === 'string' ? clampString(obj.title, 80, '') : '';
  if (!id || !/^\d{4}-\d{2}-\d{2}$/.test(date) || !title) return null;

  const kind: TripMilestoneKind =
    typeof obj.kind === 'string' && VALID_KINDS.has(obj.kind as TripMilestoneKind)
      ? (obj.kind as TripMilestoneKind)
      : 'custom';

  const result: TripMilestone = {
    id,
    date,
    title,
    kind,
  };

  if (typeof obj.time === 'string' && TIME_REGEX.test(obj.time.trim())) {
    result.time = obj.time.trim();
  }
  if (typeof obj.endTime === 'string' && TIME_REGEX.test(obj.endTime.trim())) {
    result.endTime = obj.endTime.trim();
  }
  if (typeof obj.location === 'string' && obj.location.trim()) {
    result.location = clampString(
      obj.location,
      BLUEPRINT_LIMITS.milestoneLocationMax,
      '',
    );
  }
  if (typeof obj.city === 'string' && obj.city.trim()) {
    result.city = clampString(obj.city, BLUEPRINT_LIMITS.locationCityMax, '');
  }
  if (isValidCoordinatePair(obj.lat, obj.lng)) {
    result.lat = Math.round((obj.lat as number) * 100000) / 100000;
    result.lng = Math.round((obj.lng as number) * 100000) / 100000;
  }
  if (
    typeof obj.plannedAmountMinor === 'number' &&
    Number.isFinite(obj.plannedAmountMinor) &&
    obj.plannedAmountMinor > 0
  ) {
    result.plannedAmountMinor = Math.min(
      1_000_000_000,
      Math.round(obj.plannedAmountMinor),
    );
  }
  if (typeof obj.notes === 'string' && obj.notes.trim()) {
    result.notes = clampString(obj.notes, BLUEPRINT_LIMITS.milestoneNotesMax, '');
  }
  if (typeof obj.linkedExpenseId === 'string' && obj.linkedExpenseId.trim()) {
    result.linkedExpenseId = obj.linkedExpenseId.trim().slice(0, 120);
  }

  return result;
}

export function normalizeMilestones(raw: unknown): TripMilestone[] {
  if (!Array.isArray(raw)) return [];
  const out: TripMilestone[] = [];
  for (const item of raw) {
    const clean = sanitizeMilestone(item);
    if (clean) out.push(clean);
    if (out.length >= BLUEPRINT_LIMITS.milestonesMax) break;
  }
  return out;
}

export function hasMilestoneCoordinates(
  ms: TripMilestone,
): ms is TripMilestone & { lat: number; lng: number } {
  return isValidCoordinatePair(ms.lat, ms.lng);
}

export function getMilestoneCityLabel(ms: TripMilestone): string | null {
  if (ms.city?.trim()) return ms.city.trim();
  if (!ms.location?.trim()) return null;
  const raw = ms.location.trim();
  if (raw.includes('→')) {
    return raw.split('→')[0]?.trim() || null;
  }
  const parts = raw
    .split(',')
    .map((p) => p.trim())
    .filter(Boolean);
  if (parts.length === 0) return null;
  return parts[parts.length - 1];
}

export function getMilestoneCityKey(ms: TripMilestone): string | null {
  const label = getMilestoneCityLabel(ms);
  return label ? label.toLowerCase() : null;
}

export function formatMilestoneTimeRange(ms: TripMilestone): string | null {
  if (ms.time && ms.endTime) return `${ms.time}–${ms.endTime}`;
  if (ms.time) return ms.time;
  return null;
}

export function mapMilestoneKindToExpenseCategory(
  kind: TripMilestoneKind,
): ExpenseCategory {
  switch (kind) {
    case 'departure':
      return 'transit';
    case 'lodging':
      return 'lodging';
    case 'activity':
      return 'other';
    case 'settlement':
    case 'custom':
    default:
      return 'other';
  }
}

export function buildLocationFromMilestone(
  ms: TripMilestone,
): ExpenseLocation | undefined {
  const label = ms.location?.trim() || ms.city?.trim() || '';
  const hasCoords = hasMilestoneCoordinates(ms);
  if (!label && !hasCoords) return undefined;
  return {
    label: (label || `${ms.lat!.toFixed(3)}, ${ms.lng!.toFixed(3)}`).slice(
      0,
      BLUEPRINT_LIMITS.locationLabelMax,
    ),
    city: getMilestoneCityLabel(ms) ?? undefined,
    lat: hasCoords ? ms.lat : undefined,
    lng: hasCoords ? ms.lng : undefined,
    source: 'manual',
  };
}

/**
 * Computes an evenly spread daily budget target from the overall trip budget cap.
 */
export function computeDailyBudgetTargetMinor(
  budgetLimitMinor: number | undefined,
  tripStartDate: string,
  tripEndDate: string,
): number | null {
  if (!budgetLimitMinor || !Number.isFinite(budgetLimitMinor) || budgetLimitMinor <= 0) {
    return null;
  }
  const days = Math.max(1, computeTripDurationDays(tripStartDate, tripEndDate));
  return Math.round(budgetLimitMinor / days);
}

/**
 * Collects unique known cities with coordinates from existing trip expenses & milestones
 * so travelers can quickly pin itinerary items without typing coordinates manually.
 */
export function collectKnownCityPresets(
  expenses: Expense[],
  milestones: TripMilestone[],
): KnownCityPreset[] {
  const buckets = new Map<
    string,
    { label: string; latSum: number; lngSum: number; count: number }
  >();

  for (const exp of expenses) {
    const loc = exp.location;
    if (!loc || !isValidCoordinatePair(loc.lat, loc.lng)) {
      continue;
    }
    const label = getExpenseCityLabel(loc);
    if (!label) continue;
    const key = label.toLowerCase();
    const existing = buckets.get(key) ?? { label, latSum: 0, lngSum: 0, count: 0 };
    existing.latSum += loc.lat!;
    existing.lngSum += loc.lng!;
    existing.count += 1;
    buckets.set(key, existing);
  }

  for (const ms of milestones) {
    if (!hasMilestoneCoordinates(ms)) continue;
    const label = getMilestoneCityLabel(ms);
    if (!label) continue;
    const key = label.toLowerCase();
    const existing = buckets.get(key) ?? { label, latSum: 0, lngSum: 0, count: 0 };
    existing.latSum += ms.lat;
    existing.lngSum += ms.lng;
    existing.count += 1;
    buckets.set(key, existing);
  }

  return Array.from(buckets.entries())
    .map(([key, b]) => ({
      key,
      label: b.label,
      lat: Math.round((b.latSum / b.count) * 100000) / 100000,
      lng: Math.round((b.lngSum / b.count) * 100000) / 100000,
    }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

export function sortMilestonesChronologically(
  milestones: TripMilestone[],
): TripMilestone[] {
  return [...milestones].sort((a, b) => {
    const d = a.date.localeCompare(b.date);
    if (d !== 0) return d;
    const t = (a.time ?? '99:99').localeCompare(b.time ?? '99:99');
    if (t !== 0) return t;
    return a.title.localeCompare(b.title);
  });
}

export function sanitizeTripLockMetadata(
  raw: Pick<TripState, 'isLocked' | 'lockedAt' | 'lockedByUid' | 'lockedByName'>,
): Pick<TripState, 'isLocked' | 'lockedAt' | 'lockedByUid' | 'lockedByName'> {
  if (raw.isLocked !== true) {
    return {};
  }
  const out: Pick<TripState, 'isLocked' | 'lockedAt' | 'lockedByUid' | 'lockedByName'> = {
    isLocked: true,
  };
  if (typeof raw.lockedAt === 'string' && raw.lockedAt.trim()) {
    out.lockedAt = raw.lockedAt.trim().slice(0, BLUEPRINT_LIMITS.lockedAtMax);
  }
  if (typeof raw.lockedByUid === 'string' && raw.lockedByUid.trim()) {
    out.lockedByUid = raw.lockedByUid.trim().slice(0, 128);
  }
  if (typeof raw.lockedByName === 'string' && raw.lockedByName.trim()) {
    out.lockedByName = clampString(
      raw.lockedByName,
      BLUEPRINT_LIMITS.lockedByNameMax,
      'Traveler',
    );
  }
  return out;
}
