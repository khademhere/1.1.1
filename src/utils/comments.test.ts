import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense, Friend } from '../types/trip';
import {
  MAX_COMMENT_LENGTH,
  addExpenseComment,
  deleteExpenseComment,
  formatCommentTimestamp,
  getAuthorInitials,
  getExpenseCommentCount,
  normalizeCommentBody,
  resolveCommentAuthorName,
  validateCommentInput,
} from './comments';

const FRIENDS: Friend[] = [
  { id: 'f-maya', name: 'Maya' },
  { id: 'f-liam', name: 'Liam' },
];

function makeExpense(overrides: Partial<Expense> = {}): Expense {
  return {
    id: 'exp-1',
    description: 'Gion Machiya Townhouse',
    amountMinor: 72000,
    category: 'lodging',
    paidById: 'f-maya',
    participantIds: ['f-maya', 'f-liam'],
    splitMode: 'equal',
    date: '2026-11-14',
    ...overrides,
  };
}

test('normalizeCommentBody trims whitespace and normalizes line endings', () => {
  assert.equal(normalizeCommentBody('  Hello\r\nWorld  \n'), 'Hello\nWorld');
  assert.equal(normalizeCommentBody('   \n\t '), '');
});

test('validateCommentInput rejects empty, unknown author, and over-limit comments', () => {
  const emptyRes = validateCommentInput('   ', 'f-maya', FRIENDS);
  assert.equal(emptyRes.ok, false);

  const missingAuthor = validateCommentInput('Note here', 'f-unknown', FRIENDS);
  assert.equal(missingAuthor.ok, false);

  const tooLong = validateCommentInput(
    'a'.repeat(MAX_COMMENT_LENGTH + 1),
    'f-maya',
    FRIENDS,
  );
  assert.equal(tooLong.ok, false);

  const valid = validateCommentInput('  Lockbox code is 4829#  ', 'f-liam', FRIENDS);
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.body, 'Lockbox code is 4829#');
    assert.equal(valid.author.name, 'Liam');
  }
});

test('addExpenseComment and deleteExpenseComment update only the target expense immutably', () => {
  const expenses: Expense[] = [makeExpense({ id: 'exp-1' }), makeExpense({ id: 'exp-2' })];
  const updated = addExpenseComment(
    expenses,
    'exp-1',
    FRIENDS[0],
    'Check-in starts at 3 PM.',
    '2026-11-14T10:15:00.000Z',
  );

  assert.equal(getExpenseCommentCount(updated[0]), 1);
  assert.equal(getExpenseCommentCount(updated[1]), 0);
  assert.equal(updated[0].comments?.[0].authorName, 'Maya');
  assert.equal(updated[0].comments?.[0].body, 'Check-in starts at 3 PM.');

  const commentId = updated[0].comments![0].id;
  const afterDelete = deleteExpenseComment(updated, 'exp-1', commentId);
  assert.equal(getExpenseCommentCount(afterDelete[0]), 0);
  assert.equal(afterDelete[0].comments, undefined);
});

test('resolveCommentAuthorName and getAuthorInitials handle current and removed members', () => {
  assert.equal(
    resolveCommentAuthorName(
      {
        id: 'c1',
        authorId: 'f-maya',
        authorName: 'Old Maya',
        body: 'hi',
        createdAt: '2026-11-14T10:00:00.000Z',
      },
      FRIENDS,
    ),
    'Maya',
  );

  assert.equal(
    resolveCommentAuthorName(
      {
        id: 'c2',
        authorId: 'f-removed',
        authorName: 'Priya',
        body: 'hi',
        createdAt: '2026-11-14T10:00:00.000Z',
      },
      FRIENDS,
    ),
    'Priya',
  );

  assert.equal(getAuthorInitials('Maya Chen'), 'MC');
  assert.equal(getAuthorInitials('Liam'), 'LI');
});

test('formatCommentTimestamp formats valid timestamps cleanly and handles invalid strings', () => {
  const formatted = formatCommentTimestamp('2026-11-14T14:05:00');
  assert.equal(formatted, 'Nov 14 · 2:05 PM');
  assert.equal(formatCommentTimestamp('not-a-date'), '');
});
