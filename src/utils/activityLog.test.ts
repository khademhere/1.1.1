import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, Friend, TripActivityEntry } from '../types/trip';
import {
  ACTIVITY_LOG_LIMIT,
  appendActivityEntry,
  claimTravelerProfile,
  createActivityEntry,
  filterActivityLog,
  formatRelativeActivityTime,
  isActivityReversible,
  markActivityUndone,
  pruneDeletedFriendFromMemberProfiles,
  resolveActorLabel,
  sanitizeExpenseForUndoSnapshot,
} from './activityLog';

const FRIENDS: Friend[] = [
  { id: 'f-maya', name: 'Maya' },
  { id: 'f-liam', name: 'Liam' },
  { id: 'f-priya', name: 'Priya' },
];

const SAMPLE_EXPENSE: Expense = {
  id: 'exp-1',
  description: 'Ramen Dinner',
  amountMinor: 4800,
  category: 'meals',
  paidById: 'f-maya',
  participantIds: ['f-maya', 'f-liam'],
  splitMode: 'equal',
  date: '2026-11-15',
  photoDataUrl: 'data:image/jpeg;base64,ABC123',
};

test('claimTravelerProfile enforces 1:1 unique claim per signed-in user', () => {
  const first = claimTravelerProfile({}, FRIENDS, 'uid-1', 'f-maya');
  assert.equal(first.ok, true);
  assert.deepEqual(first.memberProfiles, { 'uid-1': 'f-maya' });

  // Second user cannot steal Maya while claimed by uid-1
  const conflict = claimTravelerProfile(
    first.memberProfiles,
    FRIENDS,
    'uid-2',
    'f-maya',
  );
  assert.equal(conflict.ok, false);
  assert.match(conflict.error ?? '', /already claimed/i);

  // Second user can claim Liam
  const second = claimTravelerProfile(
    first.memberProfiles,
    FRIENDS,
    'uid-2',
    'f-liam',
  );
  assert.equal(second.ok, true);
  assert.deepEqual(second.memberProfiles, {
    'uid-1': 'f-maya',
    'uid-2': 'f-liam',
  });

  // uid-1 can unclaim and free Maya
  const released = claimTravelerProfile(second.memberProfiles, FRIENDS, 'uid-1', '');
  assert.equal(released.ok, true);
  assert.deepEqual(released.memberProfiles, { 'uid-2': 'f-liam' });

  const reclaimed = claimTravelerProfile(
    released.memberProfiles,
    FRIENDS,
    'uid-3',
    'f-maya',
  );
  assert.equal(reclaimed.ok, true);
  assert.equal(reclaimed.memberProfiles['uid-3'], 'f-maya');
});

test('pruneDeletedFriendFromMemberProfiles removes mappings to deleted travelers', () => {
  const pruned = pruneDeletedFriendFromMemberProfiles(
    { 'uid-1': 'f-maya', 'uid-2': 'f-liam' },
    'f-maya',
  );
  assert.deepEqual(pruned, { 'uid-2': 'f-liam' });
});

test('appendActivityEntry prepends, bounds to ACTIVITY_LOG_LIMIT, and supports markActivityUndone', () => {
  let log: TripActivityEntry[] = [];
  for (let i = 0; i < ACTIVITY_LOG_LIMIT + 5; i++) {
    const entry = createActivityEntry({
      kind: 'expense-added',
      actorName: 'Maya',
      summary: `Expense ${i}`,
      undoPayload: { kind: 'remove-added-expense', expenseId: `exp-${i}` },
      nowIso: '2026-11-15T10:00:00.000Z',
    });
    log = appendActivityEntry(log, entry);
  }

  assert.equal(log.length, ACTIVITY_LOG_LIMIT);
  assert.equal(log[0].summary, `Expense ${ACTIVITY_LOG_LIMIT + 4}`);
  assert.equal(isActivityReversible(log[0]), true);

  const undone = markActivityUndone(log, log[0].id, '2026-11-15T10:05:00.000Z');
  assert.equal(isActivityReversible(undone[0]), false);
  assert.equal(undone[0].undoneAt, '2026-11-15T10:05:00.000Z');
});

test('filterActivityLog filters by category and search query accurately', () => {
  const a1 = createActivityEntry({
    kind: 'expense-added',
    actorName: 'Maya',
    summary: 'Added Shinkansen Tickets',
  });
  const a2 = createActivityEntry({
    kind: 'settlement-recorded',
    actorName: 'Liam',
    summary: 'Recorded $50.00 payment to Maya',
  });
  const a3 = createActivityEntry({
    kind: 'poll-voted',
    actorName: 'Priya',
    summary: 'Voted on Dinner spot',
  });
  const log = [a3, a2, a1];

  assert.equal(filterActivityLog(log, 'all').length, 3);
  assert.equal(filterActivityLog(log, 'expenses').length, 1);
  assert.equal(filterActivityLog(log, 'settlements').length, 1);
  assert.equal(filterActivityLog(log, 'collaboration').length, 1);
  assert.equal(filterActivityLog(log, 'all', 'shinkansen').length, 1);
  assert.equal(filterActivityLog(log, 'all', 'priya').length, 1);
});

test('sanitizeExpenseForUndoSnapshot strips heavy photoDataUrl and preserves financial fields', () => {
  const snap = sanitizeExpenseForUndoSnapshot(SAMPLE_EXPENSE);
  assert.equal(snap.photoDataUrl, undefined);
  assert.equal(snap.amountMinor, 4800);
  assert.equal(snap.description, 'Ramen Dinner');
});

test('resolveActorLabel prefers claimed traveler name then displayName then fallback', () => {
  const trip = {
    friends: FRIENDS,
    memberProfiles: { 'uid-1': 'f-liam' },
  };
  assert.deepEqual(resolveActorLabel(trip, 'uid-1', 'Liam Chen', 'f-maya'), {
    actorFriendId: 'f-liam',
    actorName: 'Liam',
  });
  assert.deepEqual(resolveActorLabel(trip, null, null, 'f-priya'), {
    actorFriendId: 'f-priya',
    actorName: 'Priya',
  });
  assert.deepEqual(resolveActorLabel(trip, 'uid-99', 'Jordan', null), {
    actorName: 'Jordan',
  });
});

test('formatRelativeActivityTime formats recent and older timestamps cleanly', () => {
  const base = Date.parse('2026-12-18T12:00:00.000Z');
  assert.equal(formatRelativeActivityTime('2026-12-18T11:59:30.000Z', base), 'Just now');
  assert.equal(formatRelativeActivityTime('2026-12-18T11:45:00.000Z', base), '15m ago');
  assert.equal(formatRelativeActivityTime('2026-12-18T09:00:00.000Z', base), '3h ago');
  assert.equal(formatRelativeActivityTime('2026-12-16T12:00:00.000Z', base), '2d ago');
});
