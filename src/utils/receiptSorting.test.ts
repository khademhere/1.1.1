import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense } from '../types/trip.ts';
import {
  buildDuplicatedExpenseData,
  sortTripExpenses,
} from './receiptSorting.ts';
import { buildPaymentReminderMessage } from './paymentLinks.ts';
import { formatMinorUnits } from './currency.ts';

const SAMPLE_FRIENDS = new Map([
  ['f-maya', 'Maya'],
  ['f-liam', 'Liam'],
  ['f-priya', 'Priya'],
]);

const SAMPLE_EXPENSES: Expense[] = [
  {
    id: 'e1',
    description: 'Dinner',
    amountMinor: 12000,
    category: 'meals',
    paidById: 'f-priya',
    participantIds: ['f-maya', 'f-liam', 'f-priya'],
    splitMode: 'equal',
    date: '2026-11-15',
  },
  {
    id: 'e2',
    description: 'Hotel',
    amountMinor: 50000,
    category: 'lodging',
    paidById: 'f-maya',
    participantIds: ['f-maya', 'f-liam', 'f-priya'],
    splitMode: 'equal',
    date: '2026-11-14',
  },
  {
    id: 'e3',
    description: 'Taxi',
    amountMinor: 3500,
    category: 'transit',
    paidById: 'f-liam',
    participantIds: ['f-maya', 'f-liam'],
    splitMode: 'equal',
    date: '2026-11-16',
  },
];

test('sortTripExpenses sorts by date, amount, and payer deterministically', () => {
  assert.deepEqual(
    sortTripExpenses(SAMPLE_EXPENSES, 'date-desc', SAMPLE_FRIENDS).map((e) => e.id),
    ['e3', 'e1', 'e2'],
  );
  assert.deepEqual(
    sortTripExpenses(SAMPLE_EXPENSES, 'date-asc', SAMPLE_FRIENDS).map((e) => e.id),
    ['e2', 'e1', 'e3'],
  );
  assert.deepEqual(
    sortTripExpenses(SAMPLE_EXPENSES, 'amount-desc', SAMPLE_FRIENDS).map((e) => e.id),
    ['e2', 'e1', 'e3'],
  );
  assert.deepEqual(
    sortTripExpenses(SAMPLE_EXPENSES, 'amount-asc', SAMPLE_FRIENDS).map((e) => e.id),
    ['e3', 'e1', 'e2'],
  );
  assert.deepEqual(
    sortTripExpenses(SAMPLE_EXPENSES, 'payer-asc', SAMPLE_FRIENDS).map((e) => e.id),
    ['e3', 'e2', 'e1'],
  );
});

test('buildDuplicatedExpenseData clones split details safely with today date and copy suffix', () => {
  const original: Expense = {
    id: 'orig-1',
    description: 'Hakone Ferry',
    amountMinor: 10000,
    category: 'transit',
    paidById: 'f-maya',
    paidBySharesMinor: { 'f-maya': 6000, 'f-liam': 4000 },
    participantIds: ['f-maya', 'f-liam'],
    splitMode: 'percentage',
    splitPercentages: { 'f-maya': 60, 'f-liam': 40 },
    customSharesMinor: { 'f-maya': 6000, 'f-liam': 4000 },
    date: '2026-11-14',
    tags: ['Excursions'],
    comments: [{ id: 'c1', authorId: 'f-maya', body: 'hi', createdAt: '2026-11-14T10:00:00Z' }],
  };

  const cloned = buildDuplicatedExpenseData(original, '2026-12-19');
  assert.equal(cloned.description, 'Hakone Ferry (copy)');
  assert.equal(cloned.date, '2026-12-19');
  assert.deepEqual(cloned.paidBySharesMinor, { 'f-maya': 6000, 'f-liam': 4000 });
  assert.deepEqual(cloned.tags, ['Excursions']);
  assert.equal('id' in cloned, false);
  assert.equal('comments' in cloned, false);

  // Avoid double "(copy)" suffix
  const doubleCloned = buildDuplicatedExpenseData(
    { ...original, description: cloned.description },
    '2026-12-19',
  );
  assert.equal(doubleCloned.description, 'Hakone Ferry (copy)');
});

test('buildPaymentReminderMessage includes saved handles when available and falls back cleanly', () => {
  const withHandles = buildPaymentReminderMessage({
    fromName: 'Priya',
    toName: 'Maya',
    amountMinor: 35200,
    currency: 'USD',
    tripName: 'Kyoto Trip',
    recipient: { name: 'Maya', paymentHandles: { venmo: 'maya-k' } },
    formatAmount: formatMinorUnits,
  });
  assert.match(withHandles, /Priya/);
  assert.match(withHandles, /\$352\.00/);
  assert.match(withHandles, /Kyoto Trip/);
  assert.match(withHandles, /Venmo @maya-k/);

  const noHandles = buildPaymentReminderMessage({
    fromName: 'Noah',
    toName: 'Maya',
    amountMinor: 32700,
    currency: 'USD',
    tripName: 'Kyoto Trip',
    recipient: { name: 'Maya' },
    formatAmount: formatMinorUnits,
  });
  assert.match(noHandles, /\$327\.00/);
  assert.match(noHandles, /mark it settled/);
});
