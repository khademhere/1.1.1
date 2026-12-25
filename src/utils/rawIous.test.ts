import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense, Friend } from '../types/trip';
import {
  computeMinimumTransfers,
  computePersonBalances,
} from './settlement';
import { compareSettlementPlans, computeRawPairwiseIous } from './rawIous';

const friends: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
  { id: 'f3', name: 'Priya' },
  { id: 'f4', name: 'Noah' },
];

test('computeRawPairwiseIous keeps transitive chains unsimplified vs Minimum Transfers', () => {
  // Classic transitive chain: Liam owes Maya $40, Priya owes Liam $40
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Lunch',
      amountMinor: 4000,
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f2'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e2',
      description: 'Taxi',
      amountMinor: 4000,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f3'],
      splitMode: 'equal',
      date: '2026-11-15',
    },
  ];

  const raw = computeRawPairwiseIous(friends, expenses);
  const balances = computePersonBalances(friends, expenses);
  const min = computeMinimumTransfers(balances);
  const comparison = compareSettlementPlans(raw, min);

  assert.equal(raw.length, 2);
  assert.equal(min.length, 1);
  assert.equal(comparison.transfersSaved, 1);
  assert.equal(comparison.rawVolumeMinor, 8000);
  assert.equal(comparison.simplifiedVolumeMinor, 4000);
  assert.equal(comparison.volumeSavedMinor, 4000);
  assert.equal(comparison.savingsPercent, 50);
});

test('computeRawPairwiseIous handles multi-payer receipts and nets opposite pairs', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Ryokan split pay',
      amountMinor: 10000,
      category: 'lodging',
      paidById: 'f1',
      paidBySharesMinor: { f1: 6000, f2: 4000 }, // Maya paid 60, Liam paid 40
      participantIds: ['f1', 'f2', 'f3', 'f4'], // $25 each
      splitMode: 'equal',
      date: '2026-11-16',
    },
    {
      id: 'e2',
      description: 'Settlement from Priya to Maya',
      amountMinor: 2500,
      category: 'other',
      paidById: 'f3',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-17',
      isSettlement: true,
    },
  ];

  const raw = computeRawPairwiseIous(friends, expenses);
  // After e1: Maya +35, Liam +15, Priya -25, Noah -25 -> Priya owes Maya 25, Noah owes Maya 10 & Liam 15
  // After e2 settlement (Priya paid Maya 25): Priya->Maya cancels to 0!
  assert.equal(raw.length, 2);
  const noahToMaya = raw.find((t) => t.fromId === 'f4' && t.toId === 'f1');
  const noahToLiam = raw.find((t) => t.fromId === 'f4' && t.toId === 'f2');
  assert.equal(noahToMaya?.amountMinor, 1000);
  assert.equal(noahToLiam?.amountMinor, 1500);
});
