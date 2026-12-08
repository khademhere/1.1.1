import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense } from '../types/trip';
import {
  computeDailySpendingSeries,
  formatCompactCurrencyTick,
} from './dailySpend';

test('computeDailySpendingSeries aggregates per-day totals, ignores settlements, and fills zero-spend days', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Hotel',
      amountMinor: 72000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e2',
      description: 'Train',
      amountMinor: 38400,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e3',
      description: 'Dinner',
      amountMinor: 16800,
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
    },
    {
      id: 's1',
      description: 'Settlement',
      amountMinor: 20000,
      category: 'other',
      paidById: 'f2',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-17',
      isSettlement: true,
    },
  ];

  const series = computeDailySpendingSeries(expenses, '2026-11-14', '2026-11-17');
  assert.equal(series.isSparse, false);
  assert.equal(series.points.length, 4);
  assert.equal(series.totalMinor, 127200);
  assert.equal(series.activeDayCount, 2);
  assert.equal(series.peakDay?.date, '2026-11-14');
  assert.equal(series.peakDay?.totalMinor, 110400);
  assert.equal(series.peakDay?.receiptCount, 2);
  assert.equal(series.points[1].date, '2026-11-15');
  assert.equal(series.points[1].totalMinor, 0);
  assert.equal(series.points[3].totalMinor, 0); // settlement excluded
  assert.equal(series.avgPerTripDayMinor, 31800);
  assert.equal(series.avgPerActiveDayMinor, 63600);
});

test('computeDailySpendingSeries switches to sparse mode for spans longer than 62 days', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Flight',
      amountMinor: 50000,
      category: 'transit',
      paidById: 'f1',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-01-01',
    },
    {
      id: 'e2',
      description: 'Return',
      amountMinor: 50000,
      category: 'transit',
      paidById: 'f1',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-06-01',
    },
  ];

  const series = computeDailySpendingSeries(expenses, '2026-01-01', '2026-06-01');
  assert.equal(series.isSparse, true);
  assert.equal(series.points.length, 2);
});

test('computeDailySpendingSeries handles empty expense lists safely', () => {
  const series = computeDailySpendingSeries([], '2026-11-14', '2026-11-27');
  assert.equal(series.points.length, 0);
  assert.equal(series.peakDay, null);
  assert.equal(series.totalMinor, 0);
});

test('formatCompactCurrencyTick formats USD and JPY values concisely', () => {
  assert.equal(formatCompactCurrencyTick(0, 'USD'), '$0');
  assert.equal(formatCompactCurrencyTick(25000, 'USD'), '$250');
  assert.equal(formatCompactCurrencyTick(100000, 'USD'), '$1k');
  assert.equal(formatCompactCurrencyTick(125000, 'USD'), '$1.3k');
  assert.equal(formatCompactCurrencyTick(15000, 'JPY'), '¥15k');
});
