import type { ChecklistCategory, ChecklistItem, Friend } from '../types/trip';

export const CHECKLIST_CATEGORY_LABELS: Record<ChecklistCategory, string> = {
  packing: 'Packing Gear',
  activity: 'Activity Prep',
};

export interface ChecklistStats {
  total: number;
  completed: number;
  pending: number;
  packingCount: number;
  activityCount: number;
  percentComplete: number;
}

export interface AssigneeWorkload {
  friendId: string;
  name: string;
  total: number;
  pending: number;
  completed: number;
}

export interface ChecklistFilterOptions {
  category?: 'all' | ChecklistCategory;
  status?: 'all' | 'pending' | 'done';
  assigneeId?: 'all' | 'unassigned' | string;
}

export function normalizeChecklistTitle(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ');
}

export function computeChecklistStats(items: ChecklistItem[]): ChecklistStats {
  const total = items.length;
  let completed = 0;
  let packingCount = 0;
  let activityCount = 0;

  for (const item of items) {
    if (item.completed) completed += 1;
    if (item.category === 'packing') packingCount += 1;
    else if (item.category === 'activity') activityCount += 1;
  }

  const pending = total - completed;
  const percentComplete = total > 0 ? Math.round((completed / total) * 100) : 0;

  return {
    total,
    completed,
    pending,
    packingCount,
    activityCount,
    percentComplete,
  };
}

export function computeAssigneeWorkload(
  items: ChecklistItem[],
  friends: Friend[],
): AssigneeWorkload[] {
  const friendIds = new Set(friends.map((f) => f.id));
  const counts = new Map<string, { total: number; pending: number; completed: number }>();

  for (const f of friends) {
    counts.set(f.id, { total: 0, pending: 0, completed: 0 });
  }
  const unassigned = { total: 0, pending: 0, completed: 0 };

  for (const item of items) {
    const bucket =
      item.assignedToId && friendIds.has(item.assignedToId)
        ? counts.get(item.assignedToId)!
        : unassigned;
    bucket.total += 1;
    if (item.completed) bucket.completed += 1;
    else bucket.pending += 1;
  }

  const result: AssigneeWorkload[] = friends.map((f) => {
    const bucket = counts.get(f.id)!;
    return {
      friendId: f.id,
      name: f.name,
      total: bucket.total,
      pending: bucket.pending,
      completed: bucket.completed,
    };
  });

  if (unassigned.total > 0) {
    result.push({
      friendId: 'unassigned',
      name: 'Unassigned',
      total: unassigned.total,
      pending: unassigned.pending,
      completed: unassigned.completed,
    });
  }

  return result;
}

export function filterChecklistItems(
  items: ChecklistItem[],
  options: ChecklistFilterOptions,
  validFriendIds?: Set<string>,
): ChecklistItem[] {
  const category = options.category ?? 'all';
  const status = options.status ?? 'all';
  const assigneeId = options.assigneeId ?? 'all';

  return items.filter((item) => {
    if (category !== 'all' && item.category !== category) {
      return false;
    }
    if (status === 'pending' && item.completed) {
      return false;
    }
    if (status === 'done' && !item.completed) {
      return false;
    }
    if (assigneeId !== 'all') {
      const effectiveAssigned =
        item.assignedToId && (!validFriendIds || validFriendIds.has(item.assignedToId))
          ? item.assignedToId
          : undefined;
      if (assigneeId === 'unassigned') {
        if (effectiveAssigned !== undefined) return false;
      } else if (effectiveAssigned !== assigneeId) {
        return false;
      }
    }
    return true;
  });
}

export function sortChecklistItems(items: ChecklistItem[]): ChecklistItem[] {
  return [...items].sort((a, b) => {
    if (a.completed !== b.completed) {
      return a.completed ? 1 : -1;
    }
    return b.createdAt.localeCompare(a.createdAt);
  });
}

export function unassignDeletedFriendFromChecklist(
  items: ChecklistItem[],
  deletedFriendId: string,
): ChecklistItem[] {
  return items.map((item) =>
    item.assignedToId === deletedFriendId
      ? { ...item, assignedToId: undefined }
      : item,
  );
}
