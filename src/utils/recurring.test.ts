import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, RecurringExpense } from '../types/trip';
import {
  addDaysIso,
  addMonthsIso,
  computeTripDurationDays,
  formatTripDateRange,
  generateOccurrenceDates,
  syncRecurringExpenses,
} from './recurring';

test('computeTripDurationDays returns inclusive calendar day counts and handles invalid ranges', () => {
  assert.equal(computeTripDurationDays('2026-11-14', '2026-11-14'), 1);
  assert.equal(computeTripDurationDays('2026-11-14', '2026-11-27'), 14);
  assert.equal(computeTripDurationDays('2026-11-14', '2026-12-20'), 37);
  assert.equal(computeTripDurationDays('2026-11-20', '2026-11-14'), 0);
  assert.equal(computeTripDurationDays('invalid', '2026-11-14'), 0);
});

test('addDaysIso and addMonthsIso handle end-of-month clamping cleanly', () => {
  assert.equal(addDaysIso('2026-11-14', 7), '2026-11-21');
  assert.equal(addMonthsIso('2026-01-31', 1), '2026-02-28');
  assert.equal(addMonthsIso('2028-01-31', 1), '2028-02-29'); // leap year
  assert.equal(addMonthsIso('2026-11-14', 2), '2027-01-14');
});

test('generateOccurrenceDates builds weekly and monthly dates across trip durations', () => {
  // 14 days (Nov 14 – Nov 27) -> 2 weekly charges
  assert.deepEqual(
    generateOccurrenceDates('weekly', '2026-11-14', '2026-11-27'),
    ['2026-11-14', '2026-11-21'],
  );

  // 15 days (Nov 14 – Nov 28) -> 3 weekly charges
  assert.deepEqual(
    generateOccurrenceDates('weekly', '2026-11-14', '2026-11-28'),
    ['2026-11-14', '2026-11-21', '2026-11-28'],
  );

  // Monthly across 37 days (Nov 14 – Dec 20) -> 2 monthly charges
  assert.deepEqual(
    generateOccurrenceDates('monthly', '2026-11-14', '2026-12-20'),
    ['2026-11-14', '2026-12-14'],
  );

  // Excluded dates are skipped
  assert.deepEqual(
    generateOccurrenceDates('weekly', '2026-11-14', '2026-11-28', ['2026-11-21']),
    ['2026-11-14', '2026-11-28'],
  );
});

test('syncRecurringExpenses preserves manual receipts, expands active rules, ignores paused rules, and shrinks when duration shortens', () => {
  const manual: Expense = {
    id: 'exp-1',
    description: 'Hotel Stay',
    amountMinor: 50000,
    category: 'lodging',
    paidById: 'f1',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    date: '2026-11-14',
  };

  const weeklyRule: RecurringExpense = {
    id: 'rec-wifi',
    description: 'Pocket Wi-Fi Rental',
    amountMinor: 2800,
    category: 'other',
    frequency: 'weekly',
    paidById: 'f2',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    active: true,
  };

  const pausedRule: RecurringExpense = {
    id: 'rec-gym',
    description: 'Co-working Pass',
    amountMinor: 4000,
    category: 'other',
    frequency: 'weekly',
    paidById: 'f1',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    active: false,
  };

  const monthlyRule: RecurringExpense = {
    id: 'rec-sim',
    description: 'Travel eSIM Plan',
    amountMinor: 4500,
    category: 'transit',
    frequency: 'monthly',
    paidById: 'f1',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    active: true,
  };

  // 14-day trip: 1 manual + 2 weekly + 1 monthly = 4
  const synced14 = syncRecurringExpenses(
    [manual],
    [weeklyRule, pausedRule, monthlyRule],
    '2026-11-14',
    '2026-11-27',
  );
  assert.equal(synced14.length, 4);
  assert.equal(synced14.filter((e) => e.recurringId === 'rec-wifi').length, 2);
  assert.equal(synced14.filter((e) => e.recurringId === 'rec-sim').length, 1);
  assert.equal(synced14.filter((e) => e.recurringId === 'rec-gym').length, 0);

  // Extend to 37 days: 1 manual + 6 weekly + 2 monthly = 9
  const synced37 = syncRecurringExpenses(
    synced14,
    [weeklyRule, pausedRule, monthlyRule],
    '2026-11-14',
    '2026-12-20',
  );
  assert.equal(synced37.length, 9);
  assert.equal(synced37.filter((e) => e.recurringId === 'rec-wifi').length, 6);
  assert.equal(synced37.filter((e) => e.recurringId === 'rec-sim').length, 2);

  // Shrink back to 5 days: 1 manual + 1 weekly + 1 monthly = 3
  const synced5 = syncRecurringExpenses(
    synced37,
    [weeklyRule, pausedRule, monthlyRule],
    '2026-11-14',
    '2026-11-18',
  );
  assert.equal(synced5.length, 3);
  assert.equal(synced5[0].id, 'exp-1');
});

test('formatTripDateRange formats same-year and cross-year ranges concisely', () => {
  assert.equal(
    formatTripDateRange('2026-11-14', '2026-11-27'),
    'Nov 14 – Nov 27, 2026',
  );
  assert.equal(
    formatTripDateRange('2026-12-28', '2027-01-05'),
    'Dec 28, 2026 – Jan 5, 2027',
  );
});
