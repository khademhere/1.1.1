import test from 'node:test';
import assert from 'node:assert/strict';
import type { ChecklistItem, Friend } from '../types/trip';
import {
  computeAssigneeWorkload,
  computeChecklistStats,
  filterChecklistItems,
  normalizeChecklistTitle,
  sortChecklistItems,
  unassignDeletedFriendFromChecklist,
} from './checklist';

const FRIENDS: Friend[] = [
  { id: 'f-1', name: 'Maya' },
  { id: 'f-2', name: 'Liam' },
];

const ITEMS: ChecklistItem[] = [
  {
    id: 'chk-1',
    title: 'Packable rain jacket',
    category: 'packing',
    assignedToId: 'f-1',
    completed: false,
    createdAt: '2026-11-10T10:00:00Z',
  },
  {
    id: 'chk-2',
    title: 'JR Rail Pass vouchers',
    category: 'packing',
    assignedToId: 'f-2',
    completed: true,
    createdAt: '2026-11-10T11:00:00Z',
  },
  {
    id: 'chk-3',
    title: 'Book Ryokan dinner seating',
    category: 'activity',
    assignedToId: 'f-1',
    completed: true,
    createdAt: '2026-11-10T12:00:00Z',
  },
  {
    id: 'chk-4',
    title: 'Cash envelope for shrines',
    category: 'packing',
    completed: false,
    createdAt: '2026-11-10T13:00:00Z',
  },
];

test('normalizeChecklistTitle collapses whitespace cleanly', () => {
  assert.equal(normalizeChecklistTitle('  USB-C   charger  '), 'USB-C charger');
});

test('computeChecklistStats calculates totals, category counts, and percentage', () => {
  const stats = computeChecklistStats(ITEMS);
  assert.deepEqual(stats, {
    total: 4,
    completed: 2,
    pending: 2,
    packingCount: 3,
    activityCount: 1,
    percentComplete: 50,
  });

  const emptyStats = computeChecklistStats([]);
  assert.equal(emptyStats.percentComplete, 0);
  assert.equal(emptyStats.total, 0);
});

test('computeAssigneeWorkload aggregates pending and completed items per traveler and unassigned', () => {
  const workload = computeAssigneeWorkload(ITEMS, FRIENDS);
  assert.deepEqual(workload, [
    { friendId: 'f-1', name: 'Maya', total: 2, pending: 1, completed: 1 },
    { friendId: 'f-2', name: 'Liam', total: 1, pending: 0, completed: 1 },
    { friendId: 'unassigned', name: 'Unassigned', total: 1, pending: 1, completed: 0 },
  ]);
});

test('filterChecklistItems filters by category, status, and assignee', () => {
  const friendIds = new Set(FRIENDS.map((f) => f.id));
  assert.equal(
    filterChecklistItems(ITEMS, { category: 'activity' }, friendIds).length,
    1,
  );
  assert.equal(
    filterChecklistItems(ITEMS, { status: 'pending' }, friendIds).length,
    2,
  );
  assert.equal(
    filterChecklistItems(ITEMS, { assigneeId: 'unassigned' }, friendIds).length,
    1,
  );
  assert.equal(
    filterChecklistItems(ITEMS, { assigneeId: 'f-1', status: 'done' }, friendIds).length,
    1,
  );
});

test('sortChecklistItems places pending items first and unassignDeletedFriendFromChecklist clears removed friend', () => {
  const sorted = sortChecklistItems(ITEMS);
  assert.equal(sorted[0].completed, false);
  assert.equal(sorted[1].completed, false);
  assert.equal(sorted[2].completed, true);
  assert.equal(sorted[3].completed, true);

  const cleaned = unassignDeletedFriendFromChecklist(ITEMS, 'f-1');
  assert.equal(cleaned[0].assignedToId, undefined);
  assert.equal(cleaned[1].assignedToId, 'f-2');
  assert.equal(cleaned[2].assignedToId, undefined);
});
