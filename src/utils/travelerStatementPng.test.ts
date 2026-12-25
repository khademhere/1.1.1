import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, Friend, Transfer } from '../types/trip';
import {
  buildTravelerStatementData,
  buildTravelerStatementFilename,
  buildTravelerStatementText,
} from './travelerStatementPng';

test('buildTravelerStatementData calculates share, out-of-pocket, categories, and DM text', () => {
  const friends: Friend[] = [
    { id: 'maya', name: 'Maya', paymentHandles: { venmo: '@maya-k' } },
    { id: 'priya', name: 'Priya', budgetCapMinor: 15000, arrivalDate: '2026-11-14', departureDate: '2026-11-17' },
  ];
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Kyoto Ryokan',
      amountMinor: 40000,
      category: 'lodging',
      paidById: 'maya',
      participantIds: ['maya', 'priya'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
    {
      id: 'e2',
      description: 'Matcha Cafe',
      amountMinor: 2000,
      category: 'meals',
      paidById: 'priya',
      participantIds: ['maya', 'priya'],
      splitMode: 'equal',
      date: '2026-11-15',
    },
  ];
  const transfers: Transfer[] = [
    { id: 't1', fromId: 'priya', fromName: 'Priya', toId: 'maya', toName: 'Maya', amountMinor: 19000 },
  ];

  const statement = buildTravelerStatementData({
    tripName: 'Kyoto Autumn',
    tripStartDate: '2026-11-14',
    tripEndDate: '2026-11-20',
    currency: 'USD',
    friends,
    expenses,
    transfers,
    friendId: 'priya',
  });

  assert.ok(statement);
  assert.equal(statement.personalCostMinor, 21000);
  assert.equal(statement.paidOutOfPocketMinor, 2000);
  assert.equal(statement.netMinor, -19000);
  assert.equal(statement.budgetLevel, 'over');
  assert.equal(statement.stayRangeLabel, 'Nov 14 – Nov 17 (3 nights)');
  assert.equal(statement.transfers.length, 1);
  assert.equal(statement.transfers[0].direction, 'pay');
  assert.match(statement.transfers[0].handleSummary, /@maya-k/);

  const dmText = buildTravelerStatementText(statement);
  assert.match(dmText, /Priya's Statement — Kyoto Autumn/);
  assert.match(dmText, /Pay Maya: \$190\.00/);
  assert.match(dmText, /Personal budget: \$60\.00 over \$150\.00 cap/);
  assert.equal(
    buildTravelerStatementFilename('Kyoto Autumn', 'Priya'),
    'wayfare-kyoto-autumn-priya-statement.png',
  );
});
