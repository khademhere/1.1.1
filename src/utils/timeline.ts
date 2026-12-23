import type {
  Expense,
  TripMemoryPhoto,
  TripMilestone,
  TripMilestoneKind,
  TripState,
} from '../types/trip';
import { computeDailyBudgetTargetMinor } from './itinerary';
import { addDaysIso, computeTripDurationDays } from './recurring';
import { getSignedExpenseAmountMinor } from './settlement';

export const MILESTONE_KIND_LABELS: Record<TripMilestoneKind, string> = {
  departure: 'Transit & Travel',
  lodging: 'Check-In / Stay',
  activity: 'Activity',
  settlement: 'Settlement',
  custom: 'Milestone',
};

export interface TimelineActivityEntry {
  id: string;
  title: string;
  subtitle: string;
  tag?: string;
  time?: string;
}

export interface TimelineDay {
  date: string;
  dayNumber: number | null; // 1-indexed within trip dates, null if outside trip range
  formattedDate: string;
  activities: TimelineActivityEntry[];
  expenses: Expense[];
  settlements: Expense[];
  milestones: TripMilestone[];
  photos: TripMemoryPhoto[];
  dailySpendMinor: number;
  dailyPlannedMinor: number;
  dailyBudgetTargetMinor: number | null;
  isTripBoundary: 'start' | 'end' | 'both' | null;
}

export interface TimelineFilterOptions {
  activeOnly?: boolean;
  query?: string;
}

export interface TimelineSummary {
  totalDays: number;
  activeDays: number;
  activityCount: number;
  expenseCount: number;
  milestoneCount: number;
  photoCount: number;
  totalSpendMinor: number;
  totalPlannedMinor: number;
  dailyBudgetTargetMinor: number | null;
}

function parseIsoParts(dateIso: string): { year: number; month: number; day: number } | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateIso);
  if (!m) return null;
  return {
    year: Number(m[1]),
    month: Number(m[2]),
    day: Number(m[3]),
  };
}

export function formatTimelineDayHeading(dateIso: string): string {
  const parts = parseIsoParts(dateIso);
  if (!parts) return dateIso;
  const utc = new Date(Date.UTC(parts.year, parts.month - 1, parts.day));
  return utc.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });
}

export function computeTripDayNumber(
  dateIso: string,
  tripStartDate: string,
  tripEndDate: string,
): number | null {
  if (dateIso < tripStartDate || dateIso > tripEndDate) {
    return null;
  }
  return computeTripDurationDays(tripStartDate, dateIso);
}

export function buildTripTimelineDays(
  trip: TripState,
  tripStartDate: string,
  tripEndDate: string,
): TimelineDay[] {
  const dateSet = new Set<string>();
  const duration = Math.min(90, computeTripDurationDays(tripStartDate, tripEndDate));
  for (let i = 0; i < duration; i += 1) {
    dateSet.add(addDaysIso(tripStartDate, i));
  }

  for (const exp of trip.expenses) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(exp.date)) {
      dateSet.add(exp.date);
    }
  }
  for (const m of trip.milestones ?? []) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(m.date)) {
      dateSet.add(m.date);
    }
  }
  for (const p of trip.memoryPhotos ?? []) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(p.date)) {
      dateSet.add(p.date);
    }
  }

  const sortedDates = Array.from(dateSet).sort((a, b) => a.localeCompare(b));
  const milestonesList = trip.milestones ?? [];
  const photosList = trip.memoryPhotos ?? [];
  const dailyBudgetTargetMinor = computeDailyBudgetTargetMinor(
    trip.budgetLimitMinor,
    tripStartDate,
    tripEndDate,
  );

  return sortedDates.map((date) => {
    const dayExpenses = trip.expenses.filter(
      (e) => !e.isSettlement && e.date === date,
    );
    const daySettlements = trip.expenses.filter(
      (e) => Boolean(e.isSettlement) && e.date === date,
    );
    const dayMilestones = milestonesList
      .filter((m) => m.date === date)
      .sort((a, b) => (a.time ?? '99:99').localeCompare(b.time ?? '99:99'));
    const dayPhotos = photosList
      .filter((p) => p.date === date)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));

    const activities: TimelineActivityEntry[] = [];
    const seenActivityKeys = new Set<string>();

    // Include activity milestones in the Activities column
    for (const m of dayMilestones) {
      if (m.kind === 'activity') {
        const key = `ms:${m.title.toLowerCase()}`;
        if (!seenActivityKeys.has(key)) {
          seenActivityKeys.add(key);
          activities.push({
            id: `act-${m.id}`,
            title: m.title,
            subtitle: m.location ? m.location : 'Planned activity',
            time: m.time,
          });
        }
      }
    }

    // Derive daily activities from tagged expenses / excursions / dinner parties
    for (const exp of dayExpenses) {
      const tags = exp.tags ?? [];
      if (tags.length > 0) {
        for (const tag of tags) {
          const key = `tag:${exp.id}:${tag.toLowerCase()}`;
          if (!seenActivityKeys.has(key)) {
            seenActivityKeys.add(key);
            activities.push({
              id: `act-${exp.id}-${tag}`,
              title: exp.description,
              subtitle: `Tagged #${tag}`,
              tag,
            });
          }
        }
      } else if (exp.category === 'meals' || exp.category === 'transit') {
        const key = `exp:${exp.id}`;
        if (!seenActivityKeys.has(key)) {
          seenActivityKeys.add(key);
          activities.push({
            id: `act-${exp.id}`,
            title: exp.description,
            subtitle: exp.category === 'meals' ? 'Group dining' : 'Transit & travel',
          });
        }
      }
    }

    const dailySpendMinor = dayExpenses.reduce(
      (sum, exp) => sum + getSignedExpenseAmountMinor(exp),
      0,
    );
    const dailyPlannedMinor = dayMilestones.reduce(
      (sum, m) => sum + (m.plannedAmountMinor ?? 0),
      0,
    );

    const isStart = date === tripStartDate;
    const isEnd = date === tripEndDate;
    const isTripBoundary =
      isStart && isEnd ? 'both' : isStart ? 'start' : isEnd ? 'end' : null;

    return {
      date,
      dayNumber: computeTripDayNumber(date, tripStartDate, tripEndDate),
      formattedDate: formatTimelineDayHeading(date),
      activities,
      expenses: dayExpenses,
      settlements: daySettlements,
      milestones: dayMilestones,
      photos: dayPhotos,
      dailySpendMinor,
      dailyPlannedMinor,
      dailyBudgetTargetMinor,
      isTripBoundary,
    };
  });
}

export function isTimelineDayActive(day: TimelineDay): boolean {
  return (
    day.activities.length > 0 ||
    day.expenses.length > 0 ||
    day.settlements.length > 0 ||
    day.milestones.length > 0 ||
    day.photos.length > 0
  );
}

export function filterTimelineDays(
  days: TimelineDay[],
  options: TimelineFilterOptions,
): TimelineDay[] {
  const activeOnly = options.activeOnly ?? true;
  const q = (options.query ?? '').trim().toLowerCase();

  return days.filter((day) => {
    if (activeOnly && !isTimelineDayActive(day) && !day.isTripBoundary) {
      return false;
    }
    if (!q) return true;

    if (
      day.date.includes(q) ||
      day.formattedDate.toLowerCase().includes(q) ||
      (day.dayNumber !== null && `day ${day.dayNumber}`.includes(q))
    ) {
      return true;
    }

    const matchActivity = day.activities.some(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.subtitle.toLowerCase().includes(q) ||
        (a.tag ?? '').toLowerCase().includes(q),
    );
    if (matchActivity) return true;

    const matchExpense = day.expenses.some(
      (e) =>
        e.description.toLowerCase().includes(q) ||
        (e.tags ?? []).some((t) => t.toLowerCase().includes(q)),
    );
    if (matchExpense) return true;

    const matchSettlement = day.settlements.some((s) =>
      s.description.toLowerCase().includes(q),
    );
    if (matchSettlement) return true;

    const matchMilestone = day.milestones.some(
      (m) =>
        m.title.toLowerCase().includes(q) ||
        (m.location ?? '').toLowerCase().includes(q) ||
        (m.city ?? '').toLowerCase().includes(q) ||
        (m.notes ?? '').toLowerCase().includes(q),
    );
    if (matchMilestone) return true;

    return day.photos.some((p) => p.caption.toLowerCase().includes(q));
  });
}

export function computeTimelineSummary(days: TimelineDay[]): TimelineSummary {
  let activeDays = 0;
  let activityCount = 0;
  let expenseCount = 0;
  let milestoneCount = 0;
  let photoCount = 0;
  let totalSpendMinor = 0;
  let totalPlannedMinor = 0;
  let dailyBudgetTargetMinor: number | null = null;

  for (const day of days) {
    if (isTimelineDayActive(day)) activeDays += 1;
    activityCount += day.activities.length;
    expenseCount += day.expenses.length;
    milestoneCount += day.milestones.length;
    photoCount += day.photos.length;
    totalSpendMinor += day.dailySpendMinor;
    totalPlannedMinor += day.dailyPlannedMinor;
    if (dailyBudgetTargetMinor === null && day.dailyBudgetTargetMinor !== null) {
      dailyBudgetTargetMinor = day.dailyBudgetTargetMinor;
    }
  }

  return {
    totalDays: days.length,
    activeDays,
    activityCount,
    expenseCount,
    milestoneCount,
    photoCount,
    totalSpendMinor,
    totalPlannedMinor,
    dailyBudgetTargetMinor,
  };
}
