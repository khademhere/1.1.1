import { createBlankTrip, createDemoTrip } from '../data/demoTrip';
import type {
  CurrencyCode,
  TripLibraryEntry,
  TripLibraryState,
  TripState,
} from '../types/trip';
import { sanitizeBudgetLimitMinor, sanitizeCategoryBudgets } from './budget';
import { CURRENCIES } from './currency';
import { sanitizeExpenseLocation } from './expenseLocation';
import { normalizeMemoryPhotos } from './memoryPhotos';
import { normalizeFriendPaymentHandles } from './paymentLinks';
import { normalizePolls } from './polls';
import { normalizeActivityLog, normalizeMemberProfiles } from './activityLog';
import { normalizeMilestones, sanitizeTripLockMetadata } from './itinerary';
import { normalizeCustomCategories } from './customCategories';
import { normalizeCashPoolEntries } from './cashPool';
import { normalizeSplitPresets } from './splitPresets';
import { normalizeFriendStayDates } from './stayProration';
import { sanitizeTravelerBudgetCapMinor } from './travelerBudget';
import {
  addDaysIso,
  deriveDefaultTripDates,
  isValidTripDate,
  syncRecurringExpenses,
} from './recurring';

export const LIBRARY_STORAGE_KEY = 'wayfare-split:library-v1';
export const LEGACY_TRIP_STORAGE_KEY = 'wayfare-split:trip-v1';

export interface TripBackupDocument {
  app: 'wayfare-split';
  schemaVersion: 1;
  backupType: 'trip' | 'library';
  exportedAt: string;
  activeTripId?: string;
  trips: TripLibraryEntry[];
}

export interface CreateTripInput {
  tripName: string;
  currency: CurrencyCode;
  startDate: string;
  endDate: string;
  budgetLimitMinor?: number;
  friendNames: string[];
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidCurrencyCode(code: unknown): code is CurrencyCode {
  return typeof code === 'string' && Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

export function isTripStateShape(raw: unknown): raw is TripState {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const obj = raw as Record<string, unknown>;
  return (
    typeof obj.tripName === 'string' &&
    Array.isArray(obj.friends) &&
    Array.isArray(obj.expenses)
  );
}

export function normalizeTripState(
  rawTrip: TripState,
  todayStr = getTodayIsoDate(),
): TripState {
  const tripName = rawTrip.tripName.trim() || 'Untitled Trip';
  const currency: CurrencyCode = isValidCurrencyCode(rawTrip.currency)
    ? rawTrip.currency
    : 'USD';

  const friends = rawTrip.friends
    .filter(
      (f) =>
        f &&
        typeof f.id === 'string' &&
        f.id.trim().length > 0 &&
        typeof f.name === 'string' &&
        f.name.trim().length > 0,
    )
    .map((f) => {
      const paymentHandles = normalizeFriendPaymentHandles(f.paymentHandles);
      const budgetCapMinor = sanitizeTravelerBudgetCapMinor(f.budgetCapMinor);
      const stayDates = normalizeFriendStayDates(f.arrivalDate, f.departureDate);
      return {
        id: f.id.trim(),
        name: f.name.trim(),
        ...(paymentHandles ? { paymentHandles } : {}),
        ...(budgetCapMinor !== undefined ? { budgetCapMinor } : {}),
        ...(stayDates.arrivalDate ? { arrivalDate: stayDates.arrivalDate } : {}),
        ...(stayDates.departureDate ? { departureDate: stayDates.departureDate } : {}),
      };
    });

  const safeFriends =
    friends.length > 0
      ? friends
      : [
          { id: 'f-1', name: 'Traveler 1' },
          { id: 'f-2', name: 'Traveler 2' },
        ];

  const expenses = Array.isArray(rawTrip.expenses)
    ? rawTrip.expenses.map((exp) => {
        if (!exp || typeof exp !== 'object') return exp;
        const cleanLocation = sanitizeExpenseLocation(exp.location);
        if (!cleanLocation && !exp.location) return exp;
        return {
          ...exp,
          location: cleanLocation,
        };
      })
    : [];
  const fallbackDates = deriveDefaultTripDates(expenses, todayStr);
  const startDate = isValidTripDate(rawTrip.startDate)
    ? rawTrip.startDate
    : fallbackDates.startDate;
  const endDate =
    isValidTripDate(rawTrip.endDate) && rawTrip.endDate >= startDate
      ? rawTrip.endDate
      : fallbackDates.endDate >= startDate
        ? fallbackDates.endDate
        : startDate;

  const recurringExpenses = Array.isArray(rawTrip.recurringExpenses)
    ? rawTrip.recurringExpenses
    : [];
  const splitPresets = normalizeSplitPresets(rawTrip.splitPresets, safeFriends);
  const customCategories = normalizeCustomCategories(rawTrip.customCategories);
  const checklist = Array.isArray(rawTrip.checklist) ? rawTrip.checklist : [];
  const milestones = normalizeMilestones(rawTrip.milestones);
  const memoryPhotos = normalizeMemoryPhotos(rawTrip.memoryPhotos);
  const validFriendIds = new Set(safeFriends.map((f) => f.id));
  const polls = normalizePolls(rawTrip.polls, validFriendIds);
  const memberProfiles = normalizeMemberProfiles(rawTrip.memberProfiles, safeFriends);
  const activityLog = normalizeActivityLog(rawTrip.activityLog);
  const budgetLimitMinor = sanitizeBudgetLimitMinor(rawTrip.budgetLimitMinor);
  const categoryBudgets = sanitizeCategoryBudgets(rawTrip.categoryBudgets);
  const lockMeta = sanitizeTripLockMetadata(rawTrip);

  return {
    ...rawTrip,
    tripName,
    currency,
    friends: safeFriends,
    startDate,
    endDate,
    budgetLimitMinor,
    categoryBudgets,
    recurringExpenses,
    splitPresets,
    customCategories: customCategories.length > 0 ? customCategories : undefined,
    checklist,
    milestones,
    memoryPhotos,
    polls,
    memberProfiles,
    activityLog,
    cashPoolEntries: (() => {
      const normalized = normalizeCashPoolEntries(
        rawTrip.cashPoolEntries,
        validFriendIds,
        todayStr,
      );
      return normalized.length > 0 ? normalized : undefined;
    })(),
    isLocked: lockMeta.isLocked,
    lockedAt: lockMeta.lockedAt,
    lockedByUid: lockMeta.lockedByUid,
    lockedByName: lockMeta.lockedByName,
    expenses: syncRecurringExpenses(expenses, recurringExpenses, startDate, endDate),
  };
}

function generateTripEntryId(existingIds: Set<string>, prefix = 'trip'): string {
  let candidate = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  while (existingIds.has(candidate)) {
    candidate = `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  }
  return candidate;
}

export function createInitialLibrary(
  legacyRawTrip?: string | null,
  libraryRaw?: string | null,
  todayStr = getTodayIsoDate(),
  nowIso = new Date().toISOString(),
): TripLibraryState {
  if (libraryRaw) {
    try {
      const parsed = JSON.parse(libraryRaw) as Partial<TripLibraryState>;
      if (parsed && Array.isArray(parsed.trips) && parsed.trips.length > 0) {
        const seenIds = new Set<string>();
        const normalizedEntries: TripLibraryEntry[] = [];

        for (const entry of parsed.trips) {
          if (!entry || !isTripStateShape(entry.trip)) continue;
          const rawId =
            typeof entry.id === 'string' && entry.id.trim().length > 0
              ? entry.id.trim()
              : generateTripEntryId(seenIds);
          const id = seenIds.has(rawId) ? generateTripEntryId(seenIds) : rawId;
          seenIds.add(id);
          normalizedEntries.push({
            id,
            updatedAt:
              typeof entry.updatedAt === 'string' && entry.updatedAt
                ? entry.updatedAt
                : nowIso,
            trip: normalizeTripState(entry.trip, todayStr),
            syncMode: entry.syncMode === 'cloud' ? 'cloud' : undefined,
            cloudTripId:
              typeof entry.cloudTripId === 'string' ? entry.cloudTripId : undefined,
            inviteCode:
              typeof entry.inviteCode === 'string' ? entry.inviteCode : undefined,
            ownerUid: typeof entry.ownerUid === 'string' ? entry.ownerUid : undefined,
            memberUids: Array.isArray(entry.memberUids)
              ? entry.memberUids.map(String)
              : undefined,
            lastSyncedAt:
              typeof entry.lastSyncedAt === 'string' ? entry.lastSyncedAt : undefined,
          });
        }

        if (normalizedEntries.length > 0) {
          const activeTripId =
            typeof parsed.activeTripId === 'string' &&
            normalizedEntries.some((e) => e.id === parsed.activeTripId)
              ? parsed.activeTripId
              : normalizedEntries[0].id;

          return {
            version: 1,
            activeTripId,
            trips: normalizedEntries,
          };
        }
      }
    } catch {
      // Ignore malformed library JSON and fall through to legacy/demo
    }
  }

  if (legacyRawTrip) {
    try {
      const parsedLegacy = JSON.parse(legacyRawTrip) as unknown;
      if (isTripStateShape(parsedLegacy)) {
        const migrated = normalizeTripState(parsedLegacy, todayStr);
        return {
          version: 1,
          activeTripId: 'trip-1',
          trips: [
            {
              id: 'trip-1',
              updatedAt: nowIso,
              trip: migrated,
            },
          ],
        };
      }
    } catch {
      // Ignore malformed legacy trip JSON
    }
  }

  const demo = normalizeTripState(createDemoTrip(), todayStr);
  return {
    version: 1,
    activeTripId: 'trip-kyoto-demo',
    trips: [
      {
        id: 'trip-kyoto-demo',
        updatedAt: nowIso,
        trip: demo,
      },
    ],
  };
}

export function getActiveTripEntry(library: TripLibraryState): TripLibraryEntry {
  return (
    library.trips.find((entry) => entry.id === library.activeTripId) ??
    library.trips[0]
  );
}

export function createNewTripState(
  input: CreateTripInput,
  todayStr = getTodayIsoDate(),
): TripState {
  const tripName = input.tripName.trim() || 'New Group Trip';
  const currency: CurrencyCode = isValidCurrencyCode(input.currency)
    ? input.currency
    : 'USD';
  const startDate = isValidTripDate(input.startDate) ? input.startDate : todayStr;
  const endDate =
    isValidTripDate(input.endDate) && input.endDate >= startDate
      ? input.endDate
      : addDaysIso(startDate, 6);

  const uniqueNames = Array.from(
    new Set(
      input.friendNames
        .map((n) => n.trim())
        .filter((n) => n.length > 0),
    ),
  );
  const finalNames = uniqueNames.length > 0 ? uniqueNames : ['Maya', 'Liam'];

  const friends = finalNames.map((name, idx) => ({
    id: `f-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 8) || idx + 1}`,
    name,
  }));

  return {
    tripName,
    currency,
    startDate,
    endDate,
    budgetLimitMinor: sanitizeBudgetLimitMinor(input.budgetLimitMinor),
    friends,
    expenses: [],
    recurringExpenses: [],
    checklist: [],
    milestones: [],
    memoryPhotos: [],
    polls: [],
  };
}

export function addTripToLibrary(
  library: TripLibraryState,
  trip: TripState,
  nowIso = new Date().toISOString(),
  todayStr = getTodayIsoDate(),
): { library: TripLibraryState; entryId: string } {
  const existingIds = new Set(library.trips.map((t) => t.id));
  const entryId = generateTripEntryId(existingIds);
  const normalized = normalizeTripState(trip, todayStr);
  const entry: TripLibraryEntry = {
    id: entryId,
    updatedAt: nowIso,
    trip: normalized,
  };

  return {
    entryId,
    library: {
      ...library,
      activeTripId: entryId,
      trips: [entry, ...library.trips],
    },
  };
}

export function switchActiveTrip(
  library: TripLibraryState,
  tripId: string,
): TripLibraryState {
  if (!library.trips.some((t) => t.id === tripId)) {
    return library;
  }
  return {
    ...library,
    activeTripId: tripId,
  };
}

export function updateActiveTrip(
  library: TripLibraryState,
  updater: (trip: TripState) => TripState,
  nowIso = new Date().toISOString(),
): TripLibraryState {
  const activeId = getActiveTripEntry(library).id;
  return {
    ...library,
    trips: library.trips.map((entry) =>
      entry.id === activeId
        ? {
            ...entry,
            updatedAt: nowIso,
            trip: updater(entry.trip),
          }
        : entry,
    ),
  };
}

export function duplicateTripInLibrary(
  library: TripLibraryState,
  tripId: string,
  nowIso = new Date().toISOString(),
): { library: TripLibraryState; entryId: string } | null {
  const target = library.trips.find((t) => t.id === tripId);
  if (!target) return null;

  const clonedTrip = JSON.parse(JSON.stringify(target.trip)) as TripState;
  clonedTrip.tripName = `${clonedTrip.tripName} (Copy)`.slice(0, 64);
  delete clonedTrip.isLocked;
  delete clonedTrip.lockedAt;
  delete clonedTrip.lockedByUid;
  delete clonedTrip.lockedByName;

  return addTripToLibrary(library, clonedTrip, nowIso);
}

export function deleteTripFromLibrary(
  library: TripLibraryState,
  tripId: string,
  nowIso = new Date().toISOString(),
): TripLibraryState {
  const remaining = library.trips.filter((t) => t.id !== tripId);
  if (remaining.length === 0) {
    const blank = createBlankTrip();
    return {
      version: 1,
      activeTripId: 'trip-blank-1',
      trips: [
        {
          id: 'trip-blank-1',
          updatedAt: nowIso,
          trip: blank,
        },
      ],
    };
  }

  const nextActiveId =
    library.activeTripId === tripId ? remaining[0].id : library.activeTripId;

  return {
    ...library,
    activeTripId: nextActiveId,
    trips: remaining,
  };
}

export function buildTripBackupDocument(
  entry: TripLibraryEntry,
  nowIso = new Date().toISOString(),
): TripBackupDocument {
  return {
    app: 'wayfare-split',
    schemaVersion: 1,
    backupType: 'trip',
    exportedAt: nowIso,
    activeTripId: entry.id,
    trips: [entry],
  };
}

export function buildLibraryBackupDocument(
  library: TripLibraryState,
  nowIso = new Date().toISOString(),
): TripBackupDocument {
  return {
    app: 'wayfare-split',
    schemaVersion: 1,
    backupType: 'library',
    exportedAt: nowIso,
    activeTripId: library.activeTripId,
    trips: library.trips,
  };
}

export function buildBackupFilename(label: string): string {
  const slug = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'wayfare-split'}-backup.json`;
}

export type ParseBackupResult =
  | {
      ok: true;
      trips: TripState[];
    }
  | {
      ok: false;
      error: string;
    };

export function parseBackupJson(
  rawJson: string,
  todayStr = getTodayIsoDate(),
): ParseBackupResult {
  const trimmed = rawJson.trim();
  if (!trimmed) {
    return { ok: false, error: 'Backup file is empty.' };
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    return { ok: false, error: 'Invalid JSON file. Choose a Wayfare Split backup (.json).' };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return { ok: false, error: 'Backup file does not contain a valid trip object.' };
  }

  const record = parsed as Record<string, unknown>;

  // Case 1: Wayfare Split backup document or TripLibraryState ({ trips: [...] })
  if (Array.isArray(record.trips)) {
    const validTrips: TripState[] = [];
    for (const item of record.trips) {
      if (item && typeof item === 'object' && 'trip' in item) {
        const maybeTrip = (item as { trip: unknown }).trip;
        if (isTripStateShape(maybeTrip)) {
          validTrips.push(normalizeTripState(maybeTrip, todayStr));
        }
      } else if (isTripStateShape(item)) {
        validTrips.push(normalizeTripState(item, todayStr));
      }
    }

    if (validTrips.length === 0) {
      return { ok: false, error: 'No valid trips found in this backup file.' };
    }
    return { ok: true, trips: validTrips };
  }

  // Case 2: Raw single TripState export
  if (isTripStateShape(record)) {
    return {
      ok: true,
      trips: [normalizeTripState(record, todayStr)],
    };
  }

  return {
    ok: false,
    error: 'Unrecognized backup format. Export a trip backup from Wayfare Split first.',
  };
}

export function importTripsIntoLibrary(
  library: TripLibraryState,
  importedTrips: TripState[],
  nowIso = new Date().toISOString(),
  todayStr = getTodayIsoDate(),
): { library: TripLibraryState; importedCount: number; firstEntryId: string } {
  const existingIds = new Set(library.trips.map((t) => t.id));
  const newEntries: TripLibraryEntry[] = [];

  for (const trip of importedTrips) {
    const entryId = generateTripEntryId(existingIds, 'imp');
    existingIds.add(entryId);
    newEntries.push({
      id: entryId,
      updatedAt: nowIso,
      trip: normalizeTripState(trip, todayStr),
    });
  }

  if (newEntries.length === 0) {
    return {
      library,
      importedCount: 0,
      firstEntryId: library.activeTripId,
    };
  }

  return {
    importedCount: newEntries.length,
    firstEntryId: newEntries[0].id,
    library: {
      ...library,
      activeTripId: newEntries[0].id,
      trips: [...newEntries, ...library.trips],
    },
  };
}
