import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense, Friend } from '../types/trip';
import {
  computeCategoryBreakdown,
  computeExpenseShares,
  computeMinimumTransfers,
  computePersonBalances,
  computeSpendingTrend,
  computeTripSpendMinor,
  distributeEvenPayerShares,
  filterTripExpenses,
  formatExpensePayersLabel,
  getExpensePayerSharesMinor,
  normalizePaidBySharesMinor,
} from './settlement';
import {
  formatMinorUnits,
  formatSignedMinorUnits,
  parseAmountToMinorUnits,
} from './currency';

const friends: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
  { id: 'f3', name: 'Priya' },
  { id: 'f4', name: 'Noah' },
];

test('computeExpenseShares splits indivisible cents deterministically and preserves exact sum', () => {
  const expense: Expense = {
    id: 'e1',
    description: 'Ramen Lunch',
    amountMinor: 10000, // $100.00 split 3 ways -> 33.34 + 33.33 + 33.33
    category: 'meals',
    paidById: 'f1',
    participantIds: ['f1', 'f2', 'f3'],
    splitMode: 'equal',
    date: '2026-11-18',
  };

  const shares = computeExpenseShares(expense, friends.map((f) => f.id));
  assert.deepEqual(shares, { f1: 3334, f2: 3333, f3: 3333 });
  const sum = Object.values(shares).reduce((a, b) => a + b, 0);
  assert.equal(sum, 10000);
});

test('computePersonBalances maintains zero-sum invariant across partial participants', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Mountain Ryokan',
      amountMinor: 48000, // $480.00 split 4 ways = $120 each
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2', 'f3', 'f4'],
      splitMode: 'equal',
      date: '2026-11-18',
    },
    {
      id: 'e2',
      description: 'Izakaya Dinner (no Noah)',
      amountMinor: 9000, // $90.00 split 3 ways = $30 each
      category: 'meals',
      paidById: 'f2',
      participantIds: ['f1', 'f2', 'f3'],
      splitMode: 'equal',
      date: '2026-11-19',
    },
  ];

  const balances = computePersonBalances(friends, expenses);
  const netSum = balances.reduce((sum, b) => sum + b.netMinor, 0);
  assert.equal(netSum, 0);

  // Maya paid 480, share = 120 + 30 = 150 -> net +330
  assert.equal(balances[0].netMinor, 33000);
  // Liam paid 90, share = 120 + 30 = 150 -> net -60
  assert.equal(balances[1].netMinor, -6000);
  // Priya paid 0, share = 120 + 30 = 150 -> net -150
  assert.equal(balances[2].netMinor, -15000);
  // Noah paid 0, share = 120 -> net -120
  assert.equal(balances[3].netMinor, -12000);
});

test('computeMinimumTransfers uses exact-match pass to minimize number of transfers', () => {
  // Balances: A:+60, B:+40, C:-30, D:-30, E:-40
  // Optimal is 3 transfers: E->B (40), C->A (30), D->A (30).
  const customBalances = [
    { friendId: 'a', name: 'A', paidTripMinor: 6000, shareTripMinor: 0, settledOutMinor: 0, settledInMinor: 0, netMinor: 6000, involvedExpenseCount: 1 },
    { friendId: 'b', name: 'B', paidTripMinor: 4000, shareTripMinor: 0, settledOutMinor: 0, settledInMinor: 0, netMinor: 4000, involvedExpenseCount: 1 },
    { friendId: 'c', name: 'C', paidTripMinor: 0, shareTripMinor: 3000, settledOutMinor: 0, settledInMinor: 0, netMinor: -3000, involvedExpenseCount: 1 },
    { friendId: 'd', name: 'D', paidTripMinor: 0, shareTripMinor: 3000, settledOutMinor: 0, settledInMinor: 0, netMinor: -3000, involvedExpenseCount: 1 },
    { friendId: 'e', name: 'E', paidTripMinor: 0, shareTripMinor: 4000, settledOutMinor: 0, settledInMinor: 0, netMinor: -4000, involvedExpenseCount: 1 },
  ];

  const transfers = computeMinimumTransfers(customBalances);
  assert.equal(transfers.length, 3);
  assert.deepEqual(
    transfers.map((t) => `${t.fromName}->${t.toName}:${t.amountMinor}`),
    ['E->B:4000', 'C->A:3000', 'D->A:3000'],
  );
});

test('recording settlement transactions zeros out target transfer without inflating trip spend', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Hotel',
      amountMinor: 20000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-18',
    },
    {
      id: 's1',
      description: 'Settlement: Liam → Maya',
      amountMinor: 10000,
      category: 'other',
      paidById: 'f2',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-20',
      isSettlement: true,
    },
  ];

  assert.equal(computeTripSpendMinor(expenses), 20000);
  const balances = computePersonBalances(friends.slice(0, 2), expenses);
  assert.equal(balances[0].netMinor, 0);
  assert.equal(balances[1].netMinor, 0);
  assert.equal(computeMinimumTransfers(balances).length, 0);
});

test('custom split shares are honored when exact sum matches', () => {
  const expense: Expense = {
    id: 'e-custom',
    description: 'Sushi Omakase',
    amountMinor: 15000,
    category: 'meals',
    paidById: 'f1',
    participantIds: ['f1', 'f2', 'f3'],
    splitMode: 'custom',
    customSharesMinor: { f1: 7000, f2: 5000, f3: 3000 },
    date: '2026-11-19',
  };

  const shares = computeExpenseShares(expense, friends.map((f) => f.id));
  assert.deepEqual(shares, { f1: 7000, f2: 5000, f3: 3000 });
});

test('category breakdown and currency utilities format USD and JPY accurately', () => {
  const expenses: Expense[] = [
    { id: '1', description: 'Inn', amountMinor: 30000, category: 'lodging', paidById: 'f1', participantIds: ['f1', 'f2'], splitMode: 'equal', date: '2026-11-18' },
    { id: '2', description: 'Train', amountMinor: 10000, category: 'transit', paidById: 'f2', participantIds: ['f1', 'f2'], splitMode: 'equal', date: '2026-11-18' },
  ];
  const breakdown = computeCategoryBreakdown(expenses);
  assert.equal(breakdown.find((c) => c.category === 'lodging')?.percent, 75);
  assert.equal(breakdown.find((c) => c.category === 'transit')?.percent, 25);

  assert.equal(parseAmountToMinorUnits('42.50', 'USD'), 4250);
  assert.equal(parseAmountToMinorUnits('4500', 'JPY'), 4500);
  assert.equal(formatMinorUnits(4250, 'USD'), '$42.50');
  assert.equal(formatSignedMinorUnits(-4250, 'USD'), '-$42.50');
  assert.equal(formatMinorUnits(4500, 'JPY'), '¥4,500');
});

test('filterTripExpenses filters by category and search query across description, payer, and participants', () => {
  const sampleExpenses: Expense[] = [
    {
      id: '1',
      description: 'Hakone Ryokan Stay',
      amountMinor: 54000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2', 'f3', 'f4'],
      splitMode: 'equal',
      date: '2026-11-16',
    },
    {
      id: '2',
      description: 'Izakaya Dinner',
      amountMinor: 16800,
      category: 'meals',
      paidById: 'f3',
      participantIds: ['f1', 'f2', 'f3'],
      splitMode: 'equal',
      date: '2026-11-15',
    },
    {
      id: '3',
      description: 'Shinkansen Train',
      amountMinor: 38400,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f1', 'f2', 'f3', 'f4'],
      splitMode: 'equal',
      date: '2026-11-14',
    },
  ];

  assert.equal(filterTripExpenses(sampleExpenses, friends, 'lodging', '').length, 1);
  assert.equal(filterTripExpenses(sampleExpenses, friends, 'meals', '').length, 1);
  assert.equal(filterTripExpenses(sampleExpenses, friends, 'all', 'shinkansen')[0]?.id, '3');
  assert.equal(filterTripExpenses(sampleExpenses, friends, 'all', 'priya').length, 3);
  assert.equal(filterTripExpenses(sampleExpenses, friends, 'meals', 'priya')[0]?.id, '2');
  assert.equal(filterTripExpenses(sampleExpenses, friends, 'transit', 'ryokan').length, 0);
});

test('computeSpendingTrend computes day-over-day increases, baseline decreases, and empty states', () => {
  const expenses: Expense[] = [
    {
      id: '1',
      description: 'Hotel',
      amountMinor: 188700,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
    },
    {
      id: '2',
      description: 'Ropeway',
      amountMinor: 11200,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-17',
    },
  ];

  // Fallback on historical sample trip: latest day 2026-11-17 added $112.00 over $1,887.00
  const upTrend = computeSpendingTrend(expenses, '2026-11-28');
  assert.equal(upTrend.deltaMinor, 11200);
  assert.equal(upTrend.direction, 'up');
  assert.equal(upTrend.percentChange, 5.9);

  // Persisted previous-day baseline higher than current spend produces a decrease
  const downTrend = computeSpendingTrend(expenses, '2026-11-28', {
    date: '2026-11-27',
    totalMinor: 220000,
  });
  assert.equal(downTrend.deltaMinor, -20100);
  assert.equal(downTrend.direction, 'down');
  assert.equal(downTrend.percentChange, -9.1);
  assert.equal(downTrend.comparisonLabel, 'since previous day');

  // Empty trip without baseline is flat
  const flatTrend = computeSpendingTrend([], '2026-11-28');
  assert.equal(flatTrend.deltaMinor, 0);
  assert.equal(flatTrend.direction, 'flat');
  assert.equal(flatTrend.percentChange, null);
});

test('computePersonBalances accurately credits multi-payer receipts and keeps zero-sum invariant', () => {
  const expenses: Expense[] = [
    {
      id: 'e-mp-1',
      description: 'Group Airbnb Split Payment',
      amountMinor: 10000, // $100 split 4 ways = $25 each
      category: 'lodging',
      paidById: 'f1',
      paidBySharesMinor: { f1: 6000, f2: 4000 }, // Maya paid $60, Liam paid $40
      participantIds: ['f1', 'f2', 'f3', 'f4'],
      splitMode: 'equal',
      date: '2026-11-20',
    },
  ];

  const balances = computePersonBalances(friends, expenses);
  assert.equal(
    balances.reduce((acc, b) => acc + b.netMinor, 0),
    0,
  );
  // Maya: paid 60, share 25 -> +35
  assert.equal(balances[0].paidTripMinor, 6000);
  assert.equal(balances[0].netMinor, 3500);
  // Liam: paid 40, share 25 -> +15
  assert.equal(balances[1].paidTripMinor, 4000);
  assert.equal(balances[1].netMinor, 1500);
  // Priya & Noah: paid 0, share 25 -> -25 each
  assert.equal(balances[2].netMinor, -2500);
  assert.equal(balances[3].netMinor, -2500);

  const friendMap = new Map(friends.map((f) => [f.id, f.name]));
  assert.equal(
    formatExpensePayersLabel(expenses[0], friendMap, 'f2', 'USD'),
    'Maya ($60.00) & Liam (You) ($40.00)',
  );

  // Search matches secondary payer even when not in participantIds
  const nonPartExpense: Expense = {
    id: 'e-mp-2',
    description: 'Snacks',
    amountMinor: 5000,
    category: 'meals',
    paidById: 'f1',
    paidBySharesMinor: { f1: 3000, f4: 2000 },
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    date: '2026-11-21',
  };
  assert.equal(filterTripExpenses([nonPartExpense], friends, 'all', 'noah').length, 1);

  // Fallback when shares mismatch amountMinor
  assert.deepEqual(
    getExpensePayerSharesMinor({
      paidById: 'f1',
      paidBySharesMinor: { f1: 1000, f2: 1000 },
      amountMinor: 5000,
    }),
    { f1: 5000 },
  );

  // normalizePaidBySharesMinor drops single-payer and mismatched sums
  assert.equal(normalizePaidBySharesMinor({ f1: 5000 }, 5000), undefined);
  assert.equal(normalizePaidBySharesMinor({ f1: 3000, f2: 1000 }, 5000), undefined);
  assert.deepEqual(normalizePaidBySharesMinor({ f1: 3000, f2: 2000 }, 5000), {
    f1: 3000,
    f2: 2000,
  });

  // distributeEvenPayerShares handles indivisible cents cleanly
  assert.deepEqual(distributeEvenPayerShares(10000, ['f1', 'f2', 'f3']), {
    f1: 3334,
    f2: 3333,
    f3: 3333,
  });
});
