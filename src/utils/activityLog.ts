import type {
  Expense,
  Friend,
  TripActivityEntry,
  TripActivityKind,
  TripState,
  TripUndoPayload,
} from '../types/trip';
import { clampString } from './cloudInvite';

export const ACTIVITY_LOG_LIMIT = 40;

export type ActivityFilterCategory =
  | 'all'
  | 'expenses'
  | 'settlements'
  | 'collaboration';

export interface ClaimTravelerResult {
  ok: boolean;
  memberProfiles: Record<string, string>;
  error?: string;
}

export function normalizeMemberProfiles(
  raw: unknown,
  friends: Friend[],
): Record<string, string> {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return {};
  }
  const validFriendIds = new Set(friends.map((f) => f.id));
  const usedFriendIds = new Set<string>();
  const normalized: Record<string, string> = {};

  for (const [uid, friendId] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof uid !== 'string' || !uid.trim()) continue;
    if (typeof friendId !== 'string' || !validFriendIds.has(friendId)) continue;
    if (usedFriendIds.has(friendId)) continue;
    usedFriendIds.add(friendId);
    normalized[uid.trim()] = friendId;
  }

  return normalized;
}

export function pruneDeletedFriendFromMemberProfiles(
  memberProfiles: Record<string, string> | undefined,
  deletedFriendId: string,
): Record<string, string> {
  if (!memberProfiles) return {};
  const next: Record<string, string> = {};
  for (const [uid, fId] of Object.entries(memberProfiles)) {
    if (fId !== deletedFriendId) {
      next[uid] = fId;
    }
  }
  return next;
}

export function findClaimedUidForFriend(
  memberProfiles: Record<string, string> | undefined,
  friendId: string,
): string | null {
  if (!memberProfiles || !friendId) return null;
  for (const [uid, claimedId] of Object.entries(memberProfiles)) {
    if (claimedId === friendId) {
      return uid;
    }
  }
  return null;
}

/**
 * Claims or unclaims a traveler profile for a signed-in Firebase user UID.
 * Enforces 1:1 uniqueness: a UID maps to at most one traveler, and a traveler
 * claimed by another signed-in UID cannot be silently overwritten.
 */
export function claimTravelerProfile(
  memberProfiles: Record<string, string> | undefined,
  friends: Friend[],
  uid: string,
  friendId: string,
): ClaimTravelerResult {
  const cleanUid = uid.trim();
  if (!cleanUid) {
    return {
      ok: false,
      memberProfiles: { ...(memberProfiles ?? {}) },
      error: 'Sign in required to claim a cloud profile.',
    };
  }

  const normalized = normalizeMemberProfiles(memberProfiles, friends);
  if (!friendId) {
    delete normalized[cleanUid];
    return { ok: true, memberProfiles: normalized };
  }

  if (!friends.some((f) => f.id === friendId)) {
    return {
      ok: false,
      memberProfiles: normalized,
      error: 'Selected traveler no longer exists on this trip.',
    };
  }

  const existingOwnerUid = findClaimedUidForFriend(normalized, friendId);
  if (existingOwnerUid && existingOwnerUid !== cleanUid) {
    const friendName = friends.find((f) => f.id === friendId)?.name ?? 'That traveler';
    return {
      ok: false,
      memberProfiles: normalized,
      error: `${friendName} is already claimed by another collaborator.`,
    };
  }

  normalized[cleanUid] = friendId;
  return { ok: true, memberProfiles: normalized };
}

/**
 * Strips heavy photo payloads before embedding an Expense inside an activity undo snapshot
 * so Firestore trip metadata stays lightweight and fast to sync.
 */
export function sanitizeExpenseForUndoSnapshot(expense: Expense): Expense {
  const { photoDataUrl: _omitPhoto, ...rest } = expense;
  return { ...rest };
}

export function normalizeActivityLog(raw: unknown): TripActivityEntry[] {
  if (!Array.isArray(raw)) return [];
  const entries: TripActivityEntry[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const candidate = item as Partial<TripActivityEntry>;
    if (
      typeof candidate.id !== 'string' ||
      !candidate.id.trim() ||
      typeof candidate.kind !== 'string' ||
      typeof candidate.actorName !== 'string' ||
      typeof candidate.summary !== 'string' ||
      typeof candidate.createdAt !== 'string'
    ) {
      continue;
    }
    entries.push({
      id: candidate.id.trim(),
      kind: candidate.kind,
      actorUid:
        typeof candidate.actorUid === 'string' ? candidate.actorUid : undefined,
      actorFriendId:
        typeof candidate.actorFriendId === 'string'
          ? candidate.actorFriendId
          : undefined,
      actorName: clampString(candidate.actorName, 60, 'Traveler'),
      summary: clampString(candidate.summary, 160, 'Updated trip'),
      detail:
        typeof candidate.detail === 'string' && candidate.detail.trim()
          ? clampString(candidate.detail, 200)
          : undefined,
      createdAt: candidate.createdAt,
      undoPayload: candidate.undoPayload,
      undoneAt:
        typeof candidate.undoneAt === 'string' ? candidate.undoneAt : undefined,
    });
    if (entries.length >= ACTIVITY_LOG_LIMIT) break;
  }
  return entries;
}

export function createActivityEntry(input: {
  kind: TripActivityKind;
  actorName: string;
  actorUid?: string;
  actorFriendId?: string;
  summary: string;
  detail?: string;
  undoPayload?: TripUndoPayload;
  nowIso?: string;
}): TripActivityEntry {
  const nowIso = input.nowIso ?? new Date().toISOString();
  return {
    id: `act-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    kind: input.kind,
    actorUid: input.actorUid,
    actorFriendId: input.actorFriendId,
    actorName: clampString(input.actorName, 60, 'Traveler'),
    summary: clampString(input.summary, 160, 'Updated trip'),
    detail: input.detail ? clampString(input.detail, 200) : undefined,
    createdAt: nowIso,
    undoPayload: input.undoPayload,
  };
}

export function appendActivityEntry(
  existingLog: TripActivityEntry[] | undefined,
  entry: TripActivityEntry,
): TripActivityEntry[] {
  const normalized = normalizeActivityLog(existingLog);
  return [entry, ...normalized].slice(0, ACTIVITY_LOG_LIMIT);
}

export function markActivityUndone(
  existingLog: TripActivityEntry[] | undefined,
  activityId: string,
  undoneAtIso = new Date().toISOString(),
): TripActivityEntry[] {
  return normalizeActivityLog(existingLog).map((entry) =>
    entry.id === activityId ? { ...entry, undoneAt: undoneAtIso } : entry,
  );
}

export function isActivityReversible(entry: TripActivityEntry): boolean {
  return Boolean(entry.undoPayload && !entry.undoneAt);
}

export function filterActivityLog(
  log: TripActivityEntry[] | undefined,
  filter: ActivityFilterCategory,
  searchQuery = '',
): TripActivityEntry[] {
  const items = normalizeActivityLog(log);
  const q = searchQuery.trim().toLowerCase();

  return items.filter((item) => {
    if (filter === 'expenses') {
      if (
        item.kind !== 'expense-added' &&
        item.kind !== 'expense-edited' &&
        item.kind !== 'expense-deleted'
      ) {
        return false;
      }
    } else if (filter === 'settlements') {
      if (
        item.kind !== 'settlement-recorded' &&
        item.kind !== 'settlement-deleted'
      ) {
        return false;
      }
    } else if (filter === 'collaboration') {
      if (
        item.kind !== 'poll-created' &&
        item.kind !== 'poll-voted' &&
        item.kind !== 'poll-closed' &&
        item.kind !== 'traveler-added' &&
        item.kind !== 'traveler-claimed' &&
        item.kind !== 'trip-updated'
      ) {
        return false;
      }
    }

    if (!q) return true;
    return (
      item.actorName.toLowerCase().includes(q) ||
      item.summary.toLowerCase().includes(q) ||
      (item.detail?.toLowerCase().includes(q) ?? false)
    );
  });
}

export function formatRelativeActivityTime(
  isoString: string,
  nowMs = Date.now(),
): string {
  const parsedMs = Date.parse(isoString);
  if (!Number.isFinite(parsedMs)) return '';
  const diffSec = Math.max(0, Math.floor((nowMs - parsedMs) / 1000));
  if (diffSec < 45) return 'Just now';
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  const diffDay = Math.floor(diffHr / 24);
  if (diffDay < 7) return `${diffDay}d ago`;
  return new Date(parsedMs).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  });
}

export function resolveActorLabel(
  trip: Pick<TripState, 'friends' | 'memberProfiles'>,
  activeUid?: string | null,
  activeDisplayName?: string | null,
  localClaimedFriendId?: string | null,
): { actorFriendId?: string; actorName: string } {
  const claimedFriendId =
    (activeUid ? trip.memberProfiles?.[activeUid] : undefined) ??
    localClaimedFriendId ??
    undefined;

  const claimedFriend = claimedFriendId
    ? trip.friends.find((f) => f.id === claimedFriendId)
    : undefined;

  if (claimedFriend) {
    return {
      actorFriendId: claimedFriend.id,
      actorName: claimedFriend.name,
    };
  }

  if (activeDisplayName?.trim()) {
    return {
      actorName: activeDisplayName.trim(),
    };
  }

  return {
    actorName: trip.friends[0]?.name ?? 'Traveler',
  };
}
