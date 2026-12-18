import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense, Friend } from '../types/trip';
import { computePersonBalances } from './settlement';
import { computeTravelerSpendStats } from './travelerStats';

const FRIENDS: Friend[] = [
  { id: 'maya', name: 'Maya' },
  { id: 'liam', name: 'Liam' },
  { id: 'priya', name: 'Priya' },
];

test('computeTravelerSpendStats breaks down personal category shares and top category', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Mountain Cabin',
      amountMinor: 30000,
      category: 'lodging',
      paidById: 'maya',
      participantIds: ['maya', 'liam', 'priya'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e2',
      description: 'Steak Dinner',
      amountMinor: 10000,
      category: 'meals',
      paidById: 'liam',
      participantIds: ['maya', 'liam'],
      splitMode: 'weighted',
      splitWeights: { maya: 3, liam: 1 },
      date: '2026-11-15',
    },
    {
      id: 'e3',
      description: 'Settlement',
      amountMinor: 5000,
      category: 'other',
      paidById: 'priya',
      participantIds: ['maya'],
      splitMode: 'equal',
      date: '2026-11-16',
      isSettlement: true,
    },
  ];

  const balances = computePersonBalances(FRIENDS, expenses);
  const summary = computeTravelerSpendStats(FRIENDS, expenses, balances);

  const maya = summary.profiles.find((p) => p.friendId === 'maya');
  assert.ok(maya);
  // Maya's share: 10000 lodging + 7500 meals = 17500
  assert.equal(maya.shareTripMinor, 17500);
  assert.equal(maya.paidTripMinor, 30000);
  assert.equal(maya.paidCount, 1);
  assert.equal(maya.involvedCount, 2);
  assert.equal(maya.topCategory?.category, 'lodging');
  assert.equal(maya.topCategory?.shareMinor, 10000);
  assert.equal(maya.largestExpense?.id, 'e1');

  const priya = summary.profiles.find((p) => p.friendId === 'priya');
  assert.ok(priya);
  assert.equal(priya.shareTripMinor, 10000);
  assert.equal(priya.involvedCount, 1);
  // Group avg = (17500 + 12500 + 10000) / 3 = 13333
  assert.equal(summary.groupAvgShareMinor, 13333);
  assert.ok((maya.vsGroupAvgPercent ?? 0) > 0);
  assert.ok((priya.vsGroupAvgPercent ?? 0) < 0);
});
