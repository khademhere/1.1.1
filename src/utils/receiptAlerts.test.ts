import assert from 'node:assert/strict';
import test from 'node:test';
import { createDemoTrip } from '../data/demoTrip';
import type { Expense } from '../types/trip';
import {
  analyzeExpenseAlerts,
  checkDraftExpenseAlerts,
  detectDuplicateExpenses,
  detectUnusuallyLargeExpenses,
} from './receiptAlerts';

function makeExpense(overrides: Partial<Expense>): Expense {
  return {
    id: overrides.id ?? 'e-1',
    description: overrides.description ?? 'Ramen dinner',
    amountMinor: overrides.amountMinor ?? 4500,
    category: overrides.category ?? 'meals',
    paidById: overrides.paidById ?? 'f-1',
    participantIds: overrides.participantIds ?? ['f-1', 'f-2'],
    splitMode: overrides.splitMode ?? 'equal',
    date: overrides.date ?? '2026-11-15',
    ...overrides,
  };
}

test('demo trip produces zero noisy false-positive alerts by default', () => {
  const demo = createDemoTrip();
  const analysis = analyzeExpenseAlerts(demo.expenses, demo.currency);
  assert.equal(analysis.duplicateCount, 0);
  assert.equal(analysis.largeCount, 0);
});

test('detectDuplicateExpenses catches exact and copied duplicates within 2 days', () => {
  const expenses: Expense[] = [
    makeExpense({ id: 'a', description: 'Pontocho Alley Izakaya', amountMinor: 16800, date: '2026-11-15' }),
    makeExpense({ id: 'b', description: 'Pontocho Alley Izakaya (Copy)', amountMinor: 16800, date: '2026-11-15' }),
    makeExpense({ id: 'c', description: 'Airport Express', amountMinor: 4200, date: '2026-11-14' }),
    makeExpense({ id: 'd', description: 'Airport Express', amountMinor: 4200, date: '2026-11-20' }),
  ];

  const dups = detectDuplicateExpenses(expenses, 'USD');
  assert.equal(dups.length, 1);
  assert.equal(dups[0].expenseId, 'b');
  assert.equal(dups[0].relatedExpenseId, 'a');
  assert.match(dups[0].detail, /same day/i);
});

test('detectDuplicateExpenses ignores recurring occurrences from the same rule', () => {
  const expenses: Expense[] = [
    makeExpense({ id: 'r1', recurringId: 'rec-wifi', description: 'Pocket Wi-Fi', amountMinor: 2800, date: '2026-11-14' }),
    makeExpense({ id: 'r2', recurringId: 'rec-wifi', description: 'Pocket Wi-Fi', amountMinor: 2800, date: '2026-11-15' }),
  ];
  assert.equal(detectDuplicateExpenses(expenses, 'USD').length, 0);
});

test('detectUnusuallyLargeExpenses flags extreme meal outliers but stays silent on small trips', () => {
  const smallTrip = [
    makeExpense({ id: '1', amountMinor: 2000 }),
    makeExpense({ id: '2', amountMinor: 2500 }),
    makeExpense({ id: '3', amountMinor: 95000 }),
  ];
  assert.equal(detectUnusuallyLargeExpenses(smallTrip, 'USD').length, 0);

  const regularTrip = [
    makeExpense({ id: '1', description: 'Ramen', amountMinor: 3200, category: 'meals' }),
    makeExpense({ id: '2', description: 'Cafe', amountMinor: 1800, category: 'meals' }),
    makeExpense({ id: '3', description: 'Sushi', amountMinor: 5000, category: 'meals' }),
    makeExpense({ id: '4', description: 'Michelin Kaiseki', amountMinor: 42000, category: 'meals' }),
  ];
  const large = detectUnusuallyLargeExpenses(regularTrip, 'USD');
  assert.equal(large.length, 1);
  assert.equal(large[0].expenseId, '4');
  assert.match(large[0].title, /large/i);
});

test('analyzeExpenseAlerts honors dismissed alert IDs and checkDraftExpenseAlerts warns pre-save', () => {
  const existing: Expense[] = [
    makeExpense({ id: '1', description: 'Gion Dinner', amountMinor: 16800, date: '2026-11-15', paidById: 'f-1' }),
    makeExpense({ id: '2', description: 'Cafe', amountMinor: 2200, date: '2026-11-15', paidById: 'f-2' }),
    makeExpense({ id: '3', description: 'Train', amountMinor: 3500, date: '2026-11-15', paidById: 'f-2' }),
    makeExpense({ id: '4', description: 'Tea', amountMinor: 1800, date: '2026-11-15', paidById: 'f-2' }),
  ];

  const draftWarnings = checkDraftExpenseAlerts(
    {
      description: 'Gion Dinner',
      amountMinor: 16800,
      category: 'meals',
      date: '2026-11-15',
      paidById: 'f-1',
    },
    existing,
    'USD',
  );
  assert.ok(draftWarnings.some((a) => a.kind === 'duplicate'));

  const dupList = [...existing, makeExpense({ id: '5', description: 'Gion Dinner', amountMinor: 16800, date: '2026-11-15', paidById: 'f-1' })];
  const full = analyzeExpenseAlerts(dupList, 'USD');
  const dupId = full.alerts.find((a) => a.kind === 'duplicate')!.id;

  const afterDismiss = analyzeExpenseAlerts(dupList, 'USD', [dupId]);
  assert.equal(afterDismiss.duplicateCount, 0);
});
