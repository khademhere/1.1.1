import type { CurrencyCode, TripMilestone, TripMilestoneKind, TripState } from '../types/trip';

export interface PocketSheetMilestone {
  id: string;
  date: string;
  time?: string;
  endTime?: string;
  timeRangeLabel: string;
  title: string;
  kind: TripMilestoneKind;
  kindLabel: string;
  location?: string;
  city?: string;
  plannedAmountMinor?: number;
  notes?: string;
  linkedExpenseId?: string;
}

export interface PocketSheetDayGroup {
  dayNumber: number;
  date: string;
  items: PocketSheetMilestone[];
  dayPlannedMinor: number;
  cities: string[];
}

export interface PocketItineraryModel {
  tripName: string;
  currency: CurrencyCode;
  startDate: string;
  endDate: string;
  travelers: string[];
  totalDays: number;
  totalMilestones: number;
  totalPlannedMinor: number;
  bookingNotesCount: number;
  cities: string[];
  hasCashPool: boolean;
  cashPoolBalanceMinor: number;
  isLocked: boolean;
  generatedDate: string;
  days: PocketSheetDayGroup[];
}

const KIND_LABELS: Record<TripMilestoneKind, string> = {
  departure: 'Transit / Departure',
  lodging: 'Stay / Lodging',
  activity: 'Activity',
  settlement: 'Settlement',
  custom: 'Stop',
};

function parseIsoDateUtcMs(iso: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

function formatTimeRange(time?: string, endTime?: string): string {
  const start = time?.trim();
  const end = endTime?.trim();
  if (start && end) return `${start}–${end}`;
  if (start) return start;
  return 'Anytime';
}

function compareMilestonesWithinDay(a: TripMilestone, b: TripMilestone): number {
  const timeA = a.time?.trim() || '99:99';
  const timeB = b.time?.trim() || '99:99';
  if (timeA !== timeB) return timeA.localeCompare(timeB);
  return a.title.localeCompare(b.title);
}

export function buildPocketItineraryModel(
  trip: TripState,
  options?: {
    cashPoolBalanceMinor?: number;
    hasCashPool?: boolean;
    generatedDate?: string;
  },
): PocketItineraryModel {
  const rawMilestones = Array.isArray(trip.milestones) ? trip.milestones : [];
  const startDate = trip.startDate || rawMilestones[0]?.date || new Date().toISOString().slice(0, 10);
  const endDate = trip.endDate || startDate;

  const grouped = new Map<string, TripMilestone[]>();
  for (const m of rawMilestones) {
    if (!m || typeof m.date !== 'string') continue;
    const list = grouped.get(m.date) ?? [];
    list.push(m);
    grouped.set(m.date, list);
  }

  const sortedDates = Array.from(grouped.keys()).sort((a, b) => a.localeCompare(b));
  const startMs = parseIsoDateUtcMs(startDate);
  const endMs = parseIsoDateUtcMs(endDate);
  const totalDays =
    startMs !== null && endMs !== null && endMs >= startMs
      ? Math.round((endMs - startMs) / 86_400_000) + 1
      : Math.max(1, sortedDates.length);

  let totalPlannedMinor = 0;
  let bookingNotesCount = 0;
  const tripCitiesSet = new Set<string>();

  const days: PocketSheetDayGroup[] = sortedDates.map((date, idx) => {
    const dayItems = [...(grouped.get(date) ?? [])].sort(compareMilestonesWithinDay);
    let dayPlannedMinor = 0;
    const dayCitiesSet = new Set<string>();

    const enriched: PocketSheetMilestone[] = dayItems.map((m) => {
      const planned =
        typeof m.plannedAmountMinor === 'number' && m.plannedAmountMinor > 0
          ? Math.round(m.plannedAmountMinor)
          : undefined;
      if (planned) {
        dayPlannedMinor += planned;
        totalPlannedMinor += planned;
      }
      if (m.notes && m.notes.trim().length > 0) {
        bookingNotesCount += 1;
      }
      const cleanCity = m.city?.trim();
      if (cleanCity) {
        dayCitiesSet.add(cleanCity);
        tripCitiesSet.add(cleanCity);
      }

      return {
        id: m.id,
        date: m.date,
        time: m.time?.trim() || undefined,
        endTime: m.endTime?.trim() || undefined,
        timeRangeLabel: formatTimeRange(m.time, m.endTime),
        title: m.title,
        kind: m.kind,
        kindLabel: KIND_LABELS[m.kind] ?? 'Stop',
        location: m.location?.trim() || undefined,
        city: cleanCity || undefined,
        plannedAmountMinor: planned,
        notes: m.notes?.trim() || undefined,
        linkedExpenseId: m.linkedExpenseId,
      };
    });

    const dateMs = parseIsoDateUtcMs(date);
    const dayNumber =
      startMs !== null && dateMs !== null
        ? Math.round((dateMs - startMs) / 86_400_000) + 1
        : idx + 1;

    return {
      dayNumber,
      date,
      items: enriched,
      dayPlannedMinor,
      cities: Array.from(dayCitiesSet),
    };
  });

  return {
    tripName: trip.tripName || 'Untitled Trip',
    currency: trip.currency,
    startDate,
    endDate,
    travelers: trip.friends.map((f) => f.name),
    totalDays,
    totalMilestones: rawMilestones.length,
    totalPlannedMinor,
    bookingNotesCount,
    cities: Array.from(tripCitiesSet),
    hasCashPool: Boolean(options?.hasCashPool),
    cashPoolBalanceMinor: options?.cashPoolBalanceMinor ?? 0,
    isLocked: Boolean(trip.isLocked),
    generatedDate: options?.generatedDate ?? new Date().toISOString().slice(0, 10),
    days,
  };
}
