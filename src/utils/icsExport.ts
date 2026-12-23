import type { CurrencyCode, TripMilestone, TripState } from '../types/trip';
import { formatMinorUnits } from './currency';
import { hasMilestoneCoordinates, sortMilestonesChronologically } from './itinerary';
import { addDaysIso, isValidTripDate } from './recurring';
import { MILESTONE_KIND_LABELS } from './timeline';

export interface IcsExportOptions {
  /** Override DTSTAMP for deterministic output in unit tests. */
  now?: Date;
  /** Include trip boundary dates as an all-day span event when dates exist. */
  includeTripSpanEvent?: boolean;
}

/**
 * Escapes characters per RFC 5545 Section 3.3.11 (TEXT values).
 */
export function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/\r\n|\r|\n/g, '\\n')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,');
}

/**
 * Folds a single iCalendar content line at 75 octets (UTF-8 safe) using CRLF + single space.
 */
export function foldIcsLine(line: string): string {
  const encoder = new TextEncoder();
  if (encoder.encode(line).length <= 75) return line;

  const chunks: string[] = [];
  let current = '';
  let currentBytes = 0;

  for (const ch of line) {
    const chBytes = encoder.encode(ch).length;
    const limit = chunks.length === 0 ? 75 : 74; // leading space takes 1 byte on continuation lines
    if (currentBytes + chBytes > limit && current.length > 0) {
      chunks.push(current);
      current = ch;
      currentBytes = chBytes;
    } else {
      current += ch;
      currentBytes += chBytes;
    }
  }
  if (current.length > 0) {
    chunks.push(current);
  }
  return chunks.join('\r\n ');
}

function formatUtcStamp(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return (
    `${date.getUTCFullYear()}` +
    `${pad(date.getUTCMonth() + 1)}` +
    `${pad(date.getUTCDate())}T` +
    `${pad(date.getUTCHours())}` +
    `${pad(date.getUTCMinutes())}` +
    `${pad(date.getUTCSeconds())}Z`
  );
}

function toCompactDate(isoDate: string): string {
  return isoDate.replace(/-/g, '');
}

function toCompactDateTime(isoDate: string, hhmm: string): string {
  const [h, m] = hhmm.split(':');
  return `${toCompactDate(isoDate)}T${h.padStart(2, '0')}${m.padStart(2, '0')}00`;
}

function addMinutesToDateAndTime(
  isoDate: string,
  hhmm: string,
  addMinutes: number,
): { date: string; time: string } {
  const [hStr, mStr] = hhmm.split(':');
  const total = Number(hStr) * 60 + Number(mStr) + addMinutes;
  const dayOffset = Math.floor(total / 1440);
  const minuteOfDay = ((total % 1440) + 1440) % 1440;
  const nextH = String(Math.floor(minuteOfDay / 60)).padStart(2, '0');
  const nextM = String(minuteOfDay % 60).padStart(2, '0');
  return {
    date: dayOffset === 0 ? isoDate : addDaysIso(isoDate, dayOffset),
    time: `${nextH}:${nextM}`,
  };
}

function sanitizeUidPart(raw: string): string {
  const cleaned = raw.toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '');
  return cleaned || 'item';
}

export function buildIcsFilename(tripName: string): string {
  const slug = tripName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'trip'}-itinerary.ics`;
}

function buildMilestoneDescription(ms: TripMilestone, currency: CurrencyCode): string {
  const parts: string[] = [`Type: ${MILESTONE_KIND_LABELS[ms.kind]}`];
  if (ms.plannedAmountMinor && ms.plannedAmountMinor > 0) {
    parts.push(`Estimated Cost: ${formatMinorUnits(ms.plannedAmountMinor, currency)}`);
  }
  if (ms.notes?.trim()) {
    parts.push(ms.notes.trim());
  }
  return parts.join('\n');
}

function buildMilestoneEventLines(
  ms: TripMilestone,
  tripSlug: string,
  currency: CurrencyCode,
  dtStamp: string,
): string[] {
  const lines: string[] = [
    'BEGIN:VEVENT',
    `UID:${tripSlug}-${sanitizeUidPart(ms.id)}@wayfare-split`,
    `DTSTAMP:${dtStamp}`,
  ];

  const hasValidTime = Boolean(ms.time && /^([01]\d|2[0-3]):[0-5]\d$/.test(ms.time));
  if (hasValidTime && ms.time) {
    lines.push(`DTSTART:${toCompactDateTime(ms.date, ms.time)}`);
    if (
      ms.endTime &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(ms.endTime) &&
      ms.endTime > ms.time
    ) {
      lines.push(`DTEND:${toCompactDateTime(ms.date, ms.endTime)}`);
    } else {
      const end = addMinutesToDateAndTime(ms.date, ms.time, 60);
      lines.push(`DTEND:${toCompactDateTime(end.date, end.time)}`);
    }
  } else {
    lines.push(`DTSTART;VALUE=DATE:${toCompactDate(ms.date)}`);
    lines.push(`DTEND;VALUE=DATE:${toCompactDate(addDaysIso(ms.date, 1))}`);
  }

  lines.push(`SUMMARY:${escapeIcsText(ms.title)}`);
  lines.push(`DESCRIPTION:${escapeIcsText(buildMilestoneDescription(ms, currency))}`);
  lines.push(`CATEGORIES:${escapeIcsText(MILESTONE_KIND_LABELS[ms.kind])}`);

  const locationParts = [ms.location?.trim(), ms.city?.trim()].filter(
    (part, idx, arr): part is string =>
      Boolean(part) &&
      (idx === 0 || !arr[0]?.toLowerCase().includes(part!.toLowerCase())),
  );
  if (locationParts.length > 0) {
    lines.push(`LOCATION:${escapeIcsText(locationParts.join(', '))}`);
  }

  if (hasMilestoneCoordinates(ms)) {
    lines.push(`GEO:${ms.lat};${ms.lng}`);
  }

  lines.push('END:VEVENT');
  return lines;
}

/**
 * Generates an RFC 5545 compliant iCalendar (.ics) string for the trip itinerary
 * so stops, times, booking references, locations, and estimates import cleanly
 * into Apple Calendar, Google Calendar, and Outlook.
 */
export function buildItineraryIcs(
  trip: Pick<TripState, 'tripName' | 'currency' | 'milestones' | 'startDate' | 'endDate'>,
  startDate: string,
  endDate: string,
  options: IcsExportOptions = {},
): string {
  const dtStamp = formatUtcStamp(options.now ?? new Date());
  const tripSlug = sanitizeUidPart(trip.tripName);
  const includeSpan = options.includeTripSpanEvent ?? true;
  const sortedMilestones = sortMilestonesChronologically(trip.milestones ?? []);

  const rawLines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Wayfare Split//Itinerary Planner//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escapeIcsText(trip.tripName)}`,
  ];

  if (includeSpan && isValidTripDate(startDate) && isValidTripDate(endDate) && endDate >= startDate) {
    rawLines.push(
      'BEGIN:VEVENT',
      `UID:${tripSlug}-trip-span-${toCompactDate(startDate)}@wayfare-split`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART;VALUE=DATE:${toCompactDate(startDate)}`,
      `DTEND;VALUE=DATE:${toCompactDate(addDaysIso(endDate, 1))}`,
      `SUMMARY:${escapeIcsText(trip.tripName)}`,
      `DESCRIPTION:${escapeIcsText(`Trip dates: ${startDate} to ${endDate} · ${sortedMilestones.length} planned ${sortedMilestones.length === 1 ? 'stop' : 'stops'}`)}`,
      'TRANSP:TRANSPARENT',
      'END:VEVENT',
    );
  }

  for (const ms of sortedMilestones) {
    if (!isValidTripDate(ms.date)) continue;
    rawLines.push(...buildMilestoneEventLines(ms, tripSlug, trip.currency, dtStamp));
  }

  rawLines.push('END:VCALENDAR');
  return rawLines.map(foldIcsLine).join('\r\n') + '\r\n';
}

export function downloadIcsFile(content: string, filename: string): void {
  const blob = new Blob([content], { type: 'text/calendar;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
