import type {
  CurrencyCode,
  TripLibraryEntry,
  TripLibraryState,
} from '../types/trip';
import { formatMinorUnits } from './currency';
import { computeMinimumTransfers, computePersonBalances } from './settlement';

export type CrossTripDirection = 'owed_to_me' | 'i_owe';

export interface CrossTripBalanceItem {
  tripId: string;
  tripName: string;
  currency: CurrencyCode;
  direction: CrossTripDirection;
  amountMinor: number;
  isLocked: boolean;
  isActive: boolean;
  syncMode?: 'local' | 'cloud';
}

export interface CurrencyBalanceAggregate {
  currency: CurrencyCode;
  owedToMeMinor: number;
  iOweMinor: number;
  netMinor: number; // Positive => they owe me net; negative => I owe them net
}

export interface CrossTripCounterpartySummary {
  key: string; // lowercased trimmed name
  name: string;
  byCurrency: CurrencyBalanceAggregate[];
  items: CrossTripBalanceItem[];
  tripCount: number;
  hasUnsettled: boolean;
}

export interface CrossTripCurrencyTotal extends CurrencyBalanceAggregate {
  unsettledTripCount: number;
}

export interface CrossTripIdentityOption {
  name: string;
  key: string;
  tripCount: number;
}

export interface UnclaimedTripInfo {
  tripId: string;
  tripName: string;
  currency: CurrencyCode;
  isLocked: boolean;
  unsettledTransferCount: number;
}

export interface CrossTripBalancesResult {
  matchedTripCount: number;
  totalTripCount: number;
  settledMatchedTripCount: number;
  unclaimedTrips: UnclaimedTripInfo[];
  totalsByCurrency: CrossTripCurrencyTotal[];
  counterparties: CrossTripCounterpartySummary[];
}

export interface ComputeCrossTripOptions {
  currentUserUid?: string | null;
  fallbackIdentityName?: string | null;
  includeLocked?: boolean;
}

function resolveMyFriendIdForTrip(
  entry: TripLibraryEntry,
  currentUserUid?: string | null,
  fallbackIdentityName?: string | null,
): string | null {
  const validFriendIds = new Set(entry.trip.friends.map((f) => f.id));

  if (currentUserUid && entry.trip.memberProfiles) {
    const claimedId = entry.trip.memberProfiles[currentUserUid];
    if (claimedId && validFriendIds.has(claimedId)) {
      return claimedId;
    }
  }

  const normalizedFallback = fallbackIdentityName?.trim().toLowerCase();
  if (normalizedFallback) {
    const match = entry.trip.friends.find(
      (f) => f.name.trim().toLowerCase() === normalizedFallback,
    );
    if (match) return match.id;
  }

  return null;
}

export function collectAvailableIdentityNames(
  library: TripLibraryState,
): CrossTripIdentityOption[] {
  const map = new Map<string, { name: string; count: number }>();

  for (const entry of library.trips) {
    const seenInTrip = new Set<string>();
    for (const friend of entry.trip.friends) {
      const trimmed = friend.name.trim();
      if (!trimmed) continue;
      const key = trimmed.toLowerCase();
      if (seenInTrip.has(key)) continue;
      seenInTrip.add(key);

      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, { name: trimmed, count: 1 });
      }
    }
  }

  return Array.from(map.entries())
    .map(([key, value]) => ({ key, name: value.name, tripCount: value.count }))
    .sort((a, b) => {
      if (b.tripCount !== a.tripCount) return b.tripCount - a.tripCount;
      return a.name.localeCompare(b.name);
    });
}

export function computeCrossTripBalances(
  library: TripLibraryState,
  options: ComputeCrossTripOptions = {},
): CrossTripBalancesResult {
  const {
    currentUserUid = null,
    fallbackIdentityName = null,
    includeLocked = true,
  } = options;

  const eligibleTrips = library.trips.filter(
    (entry) => includeLocked || !entry.trip.isLocked,
  );

  const counterpartyMap = new Map<
    string,
    {
      name: string;
      currencyTotals: Map<CurrencyCode, { owedToMeMinor: number; iOweMinor: number }>;
      items: CrossTripBalanceItem[];
      tripIds: Set<string>;
    }
  >();

  const globalCurrencyMap = new Map<
    CurrencyCode,
    { owedToMeMinor: number; iOweMinor: number; unsettledTripIds: Set<string> }
  >();

  const unclaimedTrips: UnclaimedTripInfo[] = [];
  let matchedTripCount = 0;
  let settledMatchedTripCount = 0;

  for (const entry of eligibleTrips) {
    const balances = computePersonBalances(entry.trip.friends, entry.trip.expenses);
    const transfers = computeMinimumTransfers(balances);
    const myFriendId = resolveMyFriendIdForTrip(
      entry,
      currentUserUid,
      fallbackIdentityName,
    );

    if (!myFriendId) {
      unclaimedTrips.push({
        tripId: entry.id,
        tripName: entry.trip.tripName,
        currency: entry.trip.currency,
        isLocked: Boolean(entry.trip.isLocked),
        unsettledTransferCount: transfers.length,
      });
      continue;
    }

    matchedTripCount += 1;
    const myTransfers = transfers.filter(
      (tx) => tx.fromId === myFriendId || tx.toId === myFriendId,
    );

    if (myTransfers.length === 0) {
      settledMatchedTripCount += 1;
      continue;
    }

    const currency = entry.trip.currency;
    let globalBucket = globalCurrencyMap.get(currency);
    if (!globalBucket) {
      globalBucket = {
        owedToMeMinor: 0,
        iOweMinor: 0,
        unsettledTripIds: new Set<string>(),
      };
      globalCurrencyMap.set(currency, globalBucket);
    }

    for (const tx of myTransfers) {
      const isOwedToMe = tx.toId === myFriendId;
      const otherName = (isOwedToMe ? tx.fromName : tx.toName).trim();
      const otherKey = otherName.toLowerCase();
      if (!otherKey) continue;

      globalBucket.unsettledTripIds.add(entry.id);
      if (isOwedToMe) {
        globalBucket.owedToMeMinor += tx.amountMinor;
      } else {
        globalBucket.iOweMinor += tx.amountMinor;
      }

      let cp = counterpartyMap.get(otherKey);
      if (!cp) {
        cp = {
          name: otherName,
          currencyTotals: new Map(),
          items: [],
          tripIds: new Set<string>(),
        };
        counterpartyMap.set(otherKey, cp);
      }

      cp.tripIds.add(entry.id);
      cp.items.push({
        tripId: entry.id,
        tripName: entry.trip.tripName,
        currency,
        direction: isOwedToMe ? 'owed_to_me' : 'i_owe',
        amountMinor: tx.amountMinor,
        isLocked: Boolean(entry.trip.isLocked),
        isActive: entry.id === library.activeTripId,
        syncMode: entry.syncMode,
      });

      const curTotals = cp.currencyTotals.get(currency) ?? {
        owedToMeMinor: 0,
        iOweMinor: 0,
      };
      if (isOwedToMe) {
        curTotals.owedToMeMinor += tx.amountMinor;
      } else {
        curTotals.iOweMinor += tx.amountMinor;
      }
      cp.currencyTotals.set(currency, curTotals);
    }
  }

  const totalsByCurrency: CrossTripCurrencyTotal[] = Array.from(
    globalCurrencyMap.entries(),
  )
    .map(([currency, bucket]) => ({
      currency,
      owedToMeMinor: bucket.owedToMeMinor,
      iOweMinor: bucket.iOweMinor,
      netMinor: bucket.owedToMeMinor - bucket.iOweMinor,
      unsettledTripCount: bucket.unsettledTripIds.size,
    }))
    .sort((a, b) => Math.abs(b.netMinor) - Math.abs(a.netMinor));

  const counterparties: CrossTripCounterpartySummary[] = Array.from(
    counterpartyMap.entries(),
  )
    .map(([key, cp]) => {
      const byCurrency: CurrencyBalanceAggregate[] = Array.from(
        cp.currencyTotals.entries(),
      )
        .map(([currency, t]) => ({
          currency,
          owedToMeMinor: t.owedToMeMinor,
          iOweMinor: t.iOweMinor,
          netMinor: t.owedToMeMinor - t.iOweMinor,
        }))
        .sort((a, b) => Math.abs(b.netMinor) - Math.abs(a.netMinor));

      const hasUnsettled = byCurrency.some((c) => c.netMinor !== 0);

      return {
        key,
        name: cp.name,
        byCurrency,
        items: cp.items.sort((a, b) => b.amountMinor - a.amountMinor),
        tripCount: cp.tripIds.size,
        hasUnsettled,
      };
    })
    .sort((a, b) => {
      const aScore = a.byCurrency.reduce((sum, c) => sum + Math.abs(c.netMinor), 0);
      const bScore = b.byCurrency.reduce((sum, c) => sum + Math.abs(c.netMinor), 0);
      if (bScore !== aScore) return bScore - aScore;
      return a.name.localeCompare(b.name);
    });

  return {
    matchedTripCount,
    totalTripCount: eligibleTrips.length,
    settledMatchedTripCount,
    unclaimedTrips,
    totalsByCurrency,
    counterparties,
  };
}

export function buildCrossTripReminderMessage(
  counterparty: CrossTripCounterpartySummary,
  senderName?: string | null,
): string {
  const lines: string[] = [];
  const greeting = senderName
    ? `Hey ${counterparty.name}, here's a quick Wayfare Split summary from ${senderName}:`
    : `Hey ${counterparty.name}, here's a quick Wayfare Split summary across our trips:`;
  lines.push(greeting);

  for (const item of counterparty.items) {
    const formatted = formatMinorUnits(item.amountMinor, item.currency);
    const label =
      item.direction === 'owed_to_me'
        ? `you owe ${formatted}`
        : `I owe you ${formatted}`;
    lines.push(`- ${item.tripName}: ${label}`);
  }

  const netParts = counterparty.byCurrency
    .filter((c) => c.netMinor !== 0)
    .map((c) => {
      const absFormatted = formatMinorUnits(Math.abs(c.netMinor), c.currency);
      return c.netMinor > 0
        ? `net ${absFormatted} to me`
        : `net ${absFormatted} to you`;
    });

  if (netParts.length > 0) {
    lines.push(`Total: ${netParts.join(' · ')}.`);
  }

  return lines.join('\n');
}
