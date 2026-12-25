import type { Friend } from '../types/trip';
import { isValidTripDate } from './recurring';

const MS_PER_DAY = 86_400_000;

function toUtcDayMs(dateStr: string): number {
  const [y, m, d] = dateStr.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/**
 * Returns a valid YYYY-MM-DD date string or undefined.
 */
export function sanitizeStayDate(raw: unknown): string | undefined {
  if (typeof raw !== 'string') return undefined;
  const trimmed = raw.trim();
  if (!isValidTripDate(trimmed)) return undefined;
  return trimmed;
}

/**
 * Normalizes a traveler's optional arrival/departure pair so dates are valid
 * and departure is never earlier than arrival.
 */
export function normalizeFriendStayDates(
  arrivalRaw: unknown,
  departureRaw: unknown,
): { arrivalDate?: string; departureDate?: string } {
  const arrivalDate = sanitizeStayDate(arrivalRaw);
  const departureDate = sanitizeStayDate(departureRaw);

  if (arrivalDate && departureDate && departureDate < arrivalDate) {
    return { arrivalDate, departureDate: arrivalDate };
  }
  return {
    ...(arrivalDate ? { arrivalDate } : {}),
    ...(departureDate ? { departureDate } : {}),
  };
}

/**
 * Computes integer nights between check-in and check-out dates (check-out minus check-in).
 * Never returns a negative value.
 */
export function computeNightsBetween(startDate: string, endDate: string): number {
  if (!isValidTripDate(startDate) || !isValidTripDate(endDate)) return 0;
  const diff = Math.round((toUtcDayMs(endDate) - toUtcDayMs(startDate)) / MS_PER_DAY);
  return Math.max(0, diff);
}

/**
 * Formats YYYY-MM-DD into a short display label like "Nov 14".
 */
export function formatShortStayDate(dateStr: string): string {
  if (!isValidTripDate(dateStr)) return dateStr;
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(y, m - 1, d)));
}

/**
 * Computes overlapping nights for a traveler within [rangeStart, rangeEnd].
 * Travelers without custom arrival/departure dates default to the full range.
 * If rangeEnd === rangeStart, treats it as a 0-night day (callers can handle single-day stays).
 */
export function computeFriendStayNights(
  friend: Pick<Friend, 'arrivalDate' | 'departureDate'>,
  rangeStart: string,
  rangeEnd: string,
): number {
  if (!isValidTripDate(rangeStart) || !isValidTripDate(rangeEnd)) return 0;
  if (rangeEnd <= rangeStart) return 0;

  const stayStart = sanitizeStayDate(friend.arrivalDate) ?? rangeStart;
  const stayEnd = sanitizeStayDate(friend.departureDate) ?? rangeEnd;

  const effectiveStart = stayStart > rangeStart ? stayStart : rangeStart;
  const effectiveEnd = stayEnd < rangeEnd ? stayEnd : rangeEnd;

  return computeNightsBetween(effectiveStart, effectiveEnd);
}

export interface StayNightWeightsResult {
  weights: Record<string, number>;
  nightsById: Record<string, number>;
  includedParticipantIds: string[];
  excludedParticipantIds: string[];
  totalNights: number;
  rangeNights: number;
  hasCustomStayDates: boolean;
}

/**
 * Builds weighted-split weights directly from each traveler's overlapping nights
 * inside the stay window [rangeStart, rangeEnd].
 */
export function computeStayNightWeights(
  friends: Friend[],
  rangeStart: string,
  rangeEnd: string,
  candidateIds?: string[],
): StayNightWeightsResult {
  const allowedSet = candidateIds ? new Set(candidateIds) : null;
  const relevantFriends = allowedSet
    ? friends.filter((f) => allowedSet.has(f.id))
    : friends;

  const rangeNights = computeNightsBetween(rangeStart, rangeEnd);
  const nightsById: Record<string, number> = {};
  const weights: Record<string, number> = {};
  const includedParticipantIds: string[] = [];
  const excludedParticipantIds: string[] = [];
  let totalNights = 0;
  let hasCustomStayDates = false;

  for (const friend of relevantFriends) {
    if (friend.arrivalDate || friend.departureDate) {
      hasCustomStayDates = true;
    }
    const nights = computeFriendStayNights(friend, rangeStart, rangeEnd);
    nightsById[friend.id] = nights;
    if (nights > 0) {
      weights[friend.id] = nights;
      includedParticipantIds.push(friend.id);
      totalNights += nights;
    } else {
      excludedParticipantIds.push(friend.id);
    }
  }

  return {
    weights,
    nightsById,
    includedParticipantIds,
    excludedParticipantIds,
    totalNights,
    rangeNights,
    hasCustomStayDates,
  };
}

/**
 * Returns a human-readable stay range label only when the traveler has custom stay dates.
 */
export function formatStayRangeLabel(
  friend: Pick<Friend, 'arrivalDate' | 'departureDate'>,
  tripStartDate: string,
  tripEndDate: string,
): string | null {
  const arrival = sanitizeStayDate(friend.arrivalDate);
  const departure = sanitizeStayDate(friend.departureDate);
  if (!arrival && !departure) return null;

  const effectiveStart = arrival ?? tripStartDate;
  const effectiveEnd = departure ?? tripEndDate;
  const nights = computeNightsBetween(effectiveStart, effectiveEnd);
  const nightsLabel = `${nights} ${nights === 1 ? 'night' : 'nights'}`;
  return `${formatShortStayDate(effectiveStart)} – ${formatShortStayDate(effectiveEnd)} (${nightsLabel})`;
}
