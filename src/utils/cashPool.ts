import type { CashPoolEntry, CashPoolEntryType, Friend } from '../types/trip';

export const MAX_CASH_POOL_ENTRIES = 120;
export const MAX_CASH_POOL_DESCRIPTION_LENGTH = 120;
export const MAX_CASH_POOL_NOTE_LENGTH = 160;
const MAX_AMOUNT_MINOR = 1_000_000_000;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const VALID_ENTRY_TYPES = new Set<CashPoolEntryType>(['deposit', 'drawdown', 'refund']);

export interface CashPoolFriendSummary {
  friendId: string;
  name: string;
  depositedMinor: number;
  drawdownShareMinor: number;
  refundedMinor: number;
  netEquityMinor: number;
  depositCount: number;
  drawdownCount: number;
  refundCount: number;
}

export interface CashPoolSummary {
  totalDepositsMinor: number;
  totalDrawdownsMinor: number;
  totalRefundsMinor: number;
  balanceRemainingMinor: number;
  isOverdrawn: boolean;
  entryCount: number;
  depositCount: number;
  drawdownCount: number;
  refundCount: number;
  friendBreakdown: CashPoolFriendSummary[];
}

export function distributeCashPoolShare(
  amountMinor: number,
  participantIds: string[],
): Record<string, number> {
  const cleanAmount = Math.max(0, Math.round(amountMinor));
  const uniqueIds = Array.from(new Set(participantIds.filter((id) => id.trim().length > 0)));
  if (cleanAmount === 0 || uniqueIds.length === 0) {
    return {};
  }

  const baseShare = Math.floor(cleanAmount / uniqueIds.length);
  const remainder = cleanAmount % uniqueIds.length;
  const result: Record<string, number> = {};

  for (let i = 0; i < uniqueIds.length; i += 1) {
    result[uniqueIds[i]] = baseShare + (i < remainder ? 1 : 0);
  }

  return result;
}

export function normalizeCashPoolEntries(
  rawEntries: unknown,
  validFriendIds?: Set<string>,
  fallbackDate = new Date().toISOString().slice(0, 10),
): CashPoolEntry[] {
  if (!Array.isArray(rawEntries)) return [];

  const result: CashPoolEntry[] = [];
  const seenIds = new Set<string>();

  for (const item of rawEntries) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const raw = item as Record<string, unknown>;

    const type = raw.type as CashPoolEntryType;
    if (!VALID_ENTRY_TYPES.has(type)) continue;

    const rawAmount = typeof raw.amountMinor === 'number' ? raw.amountMinor : Number(raw.amountMinor);
    if (!Number.isFinite(rawAmount)) continue;
    const amountMinor = Math.round(rawAmount);
    if (amountMinor <= 0 || amountMinor > MAX_AMOUNT_MINOR) continue;

    const rawId = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : '';
    if (rawId && seenIds.has(rawId)) continue;
    const id = rawId || `pool-${result.length + 1}-${Math.abs(amountMinor)}`;
    if (seenIds.has(id)) continue;
    seenIds.add(id);

    const date =
      typeof raw.date === 'string' && ISO_DATE_RE.test(raw.date.trim())
        ? raw.date.trim()
        : fallbackDate;

    const defaultDesc =
      type === 'deposit'
        ? 'Cash pool deposit'
        : type === 'refund'
          ? 'Cash pool refund'
          : 'Cash pool expense';
    const description =
      typeof raw.description === 'string' && raw.description.trim()
        ? raw.description.trim().slice(0, MAX_CASH_POOL_DESCRIPTION_LENGTH)
        : defaultDesc;

    const rawFriendId =
      typeof raw.friendId === 'string' && raw.friendId.trim()
        ? raw.friendId.trim().slice(0, 64)
        : undefined;
    const friendId =
      rawFriendId && (!validFriendIds || validFriendIds.has(rawFriendId))
        ? rawFriendId
        : undefined;

    const rawParticipants = Array.isArray(raw.participantIds)
      ? Array.from(
          new Set(
            raw.participantIds
              .filter((p): p is string => typeof p === 'string' && p.trim().length > 0)
              .map((p) => p.trim().slice(0, 64))
              .filter((p) => !validFriendIds || validFriendIds.has(p)),
          ),
        )
      : [];

    const note =
      typeof raw.note === 'string' && raw.note.trim()
        ? raw.note.trim().slice(0, MAX_CASH_POOL_NOTE_LENGTH)
        : undefined;

    const createdAt =
      typeof raw.createdAt === 'string' && raw.createdAt.trim()
        ? raw.createdAt.trim().slice(0, 40)
        : `${date}T12:00:00.000Z`;

    if (type === 'drawdown') {
      const fallbackParticipants =
        rawParticipants.length > 0
          ? rawParticipants
          : friendId
            ? [friendId]
            : [];
      if (fallbackParticipants.length === 0 && validFriendIds && validFriendIds.size > 0) {
        result.push({
          id,
          type,
          amountMinor,
          date,
          description,
          participantIds: Array.from(validFriendIds),
          ...(note ? { note } : {}),
          createdAt,
        });
      } else {
        result.push({
          id,
          type,
          amountMinor,
          date,
          description,
          participantIds: fallbackParticipants,
          ...(note ? { note } : {}),
          createdAt,
        });
      }
    } else {
      result.push({
        id,
        type,
        amountMinor,
        date,
        description,
        ...(friendId ? { friendId } : {}),
        ...(note ? { note } : {}),
        createdAt,
      });
    }

    if (result.length >= MAX_CASH_POOL_ENTRIES) break;
  }

  return result;
}

export function sortCashPoolEntriesDesc(entries: CashPoolEntry[]): CashPoolEntry[] {
  return [...entries].sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    if (a.createdAt !== b.createdAt) return b.createdAt.localeCompare(a.createdAt);
    return b.id.localeCompare(a.id);
  });
}

export function computeCashPoolSummary(
  entries: CashPoolEntry[],
  friends: Friend[],
): CashPoolSummary {
  const byFriend = new Map<string, CashPoolFriendSummary>();
  for (const friend of friends) {
    byFriend.set(friend.id, {
      friendId: friend.id,
      name: friend.name,
      depositedMinor: 0,
      drawdownShareMinor: 0,
      refundedMinor: 0,
      netEquityMinor: 0,
      depositCount: 0,
      drawdownCount: 0,
      refundCount: 0,
    });
  }

  const allFriendIds = friends.map((f) => f.id);
  let totalDepositsMinor = 0;
  let totalDrawdownsMinor = 0;
  let totalRefundsMinor = 0;
  let depositCount = 0;
  let drawdownCount = 0;
  let refundCount = 0;

  for (const entry of entries) {
    const amount = Math.max(0, Math.round(entry.amountMinor));
    if (amount === 0) continue;

    if (entry.type === 'deposit') {
      totalDepositsMinor += amount;
      depositCount += 1;
      const target = entry.friendId ? byFriend.get(entry.friendId) : undefined;
      if (target) {
        target.depositedMinor += amount;
        target.depositCount += 1;
      }
    } else if (entry.type === 'refund') {
      totalRefundsMinor += amount;
      refundCount += 1;
      const target = entry.friendId ? byFriend.get(entry.friendId) : undefined;
      if (target) {
        target.refundedMinor += amount;
        target.refundCount += 1;
      }
    } else if (entry.type === 'drawdown') {
      totalDrawdownsMinor += amount;
      drawdownCount += 1;
      const validParticipants = (entry.participantIds ?? []).filter((id) => byFriend.has(id));
      const participants = validParticipants.length > 0 ? validParticipants : allFriendIds;
      const shares = distributeCashPoolShare(amount, participants);
      for (const [friendId, shareMinor] of Object.entries(shares)) {
        const target = byFriend.get(friendId);
        if (target) {
          target.drawdownShareMinor += shareMinor;
          target.drawdownCount += 1;
        }
      }
    }
  }

  const balanceRemainingMinor = totalDepositsMinor - totalDrawdownsMinor - totalRefundsMinor;
  const friendBreakdown = friends.map((friend) => {
    const row = byFriend.get(friend.id)!;
    return {
      ...row,
      netEquityMinor: row.depositedMinor - row.drawdownShareMinor - row.refundedMinor,
    };
  });

  return {
    totalDepositsMinor,
    totalDrawdownsMinor,
    totalRefundsMinor,
    balanceRemainingMinor,
    isOverdrawn: balanceRemainingMinor < 0,
    entryCount: entries.length,
    depositCount,
    drawdownCount,
    refundCount,
    friendBreakdown,
  };
}
