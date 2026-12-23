import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, Friend } from '../types/trip';
import { computeSafeToSpendGauge } from './budget.ts';
import { buildExpensesCsv } from './csv.ts';
import { computeDailySpendingSeries } from './dailySpend.ts';
import { analyzeExpenseAlerts } from './receiptAlerts.ts';
import {
  computeCategoryBreakdown,
  computeMinimumTransfers,
  computePersonBalances,
  computeTripRefundTotalMinor,
  computeTripSpendMinor,
} from './settlement.ts';
import { computeTripRecap } from './tripRecap.ts';
import { buildPreLockAuditReport } from './tripAudit.ts';

const friends: Friend[] = [
  { id: 'maya', name: 'Maya' },
  { id: 'liam', name: 'Liam' },
  { id: 'priya', name: 'Priya' },
  { id: 'noah', name: 'Noah' },
];

const baseExpenses: Expense[] = [
  {
    id: 'exp-hotel',
    description: 'Hotel Deposit',
    amountMinor: 20000,
    category: 'lodging',
    paidById: 'maya',
    participantIds: ['maya', 'liam', 'priya', 'noah'],
    splitMode: 'equal',
    date: '2026-11-14',
  },
  {
    id: 'exp-refund',
    description: 'Hotel Deposit',
    amountMinor: 8000,
    category: 'lodging',
    paidById: 'maya',
    participantIds: ['maya', 'liam', 'priya', 'noah'],
    splitMode: 'equal',
    date: '2026-11-15',
    isRefund: true,
  },
];

test('refund reduces net trip spend, category totals, balances, and minimum transfers with exact zero-sum', () => {
  assert.equal(computeTripSpendMinor(baseExpenses), 12000);
  assert.equal(computeTripRefundTotalMinor(baseExpenses), 8000);

  const cats = computeCategoryBreakdown(baseExpenses);
  const lodging = cats.find((c) => c.category === 'lodging')!;
  assert.equal(lodging.totalMinor, 12000);
  assert.equal(lodging.count, 2);
  assert.equal(lodging.percent, 100);

  const balances = computePersonBalances(friends, baseExpenses);
  const maya = balances.find((b) => b.friendId === 'maya')!;
  const liam = balances.find((b) => b.friendId === 'liam')!;
  assert.equal(maya.paidTripMinor, 12000);
  assert.equal(maya.shareTripMinor, 3000);
  assert.equal(maya.netMinor, 9000);
  assert.equal(liam.shareTripMinor, 3000);
  assert.equal(liam.netMinor, -3000);
  assert.equal(
    balances.reduce((acc, b) => acc + b.netMinor, 0),
    0,
  );

  const transfers = computeMinimumTransfers(balances);
  assert.equal(transfers.length, 3);
  assert.ok(transfers.every((t) => t.toId === 'maya' && t.amountMinor === 3000));
});

test('daily spend series applies negative refund amount on its date', () => {
  const series = computeDailySpendingSeries(baseExpenses, '2026-11-14', '2026-11-15');
  assert.equal(series.totalMinor, 12000);
  assert.equal(series.points[0].totalMinor, 20000);
  assert.equal(series.points[1].totalMinor, -8000);
});

test('charge and identical refund on the same day are never flagged as duplicates', () => {
  const mirrored: Expense[] = [
    baseExpenses[0],
    {
      ...baseExpenses[0],
      id: 'exp-full-refund',
      isRefund: true,
    },
  ];
  const alerts = analyzeExpenseAlerts(mirrored, 'USD');
  assert.equal(
    alerts.alerts.filter((a) => a.kind === 'duplicate').length,
    0,
  );

  const audit = buildPreLockAuditReport(
    {
      tripName: 'Test',
      currency: 'USD',
      friends,
      expenses: mirrored,
    },
    [],
  );
  assert.equal(
    audit.issues.filter((i) => i.category === 'duplicate').length,
    0,
  );
});

test('CSV export labels refunds cleanly with negative amounts and negative share columns', () => {
  const csv = buildExpensesCsv({
    tripName: 'Refund Test',
    currency: 'USD',
    friends,
    expenses: baseExpenses,
  });
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.ok(lines[1].includes('Refund / Credit'));
  assert.ok(lines[1].includes('-80.00'));
  assert.ok(lines[1].includes('-20.00'));
});

test('trip recap tracks refund counts and excludes refunds from biggestExpense', () => {
  const recap = computeTripRecap({
    tripName: 'Refund Test',
    currency: 'USD',
    startDate: '2026-11-14',
    endDate: '2026-11-15',
    friends,
    expenses: [
      { ...baseExpenses[0], amountMinor: 5000 },
      { ...baseExpenses[1], amountMinor: 9000 },
    ],
  });
  assert.equal(recap.refundCount, 1);
  assert.equal(recap.refundTotalMinor, 9000);
  assert.equal(recap.biggestExpense?.amountMinor, 5000);
});

test('computeSafeToSpendGauge calculates active, per-person, refund offset, and exhausted states', () => {
  const active = computeSafeToSpendGauge({
    spentMinor: 60000,
    limitMinor: 140000,
    refundTotalMinor: 8000,
    friendCount: 4,
    startDate: '2026-11-14',
    endDate: '2026-11-27', // 14 days
    todayIso: '2026-11-17', // day 4 elapsed -> 10 days left
  });
  assert.equal(active.hasLimit, true);
  assert.equal(active.phase, 'active');
  assert.equal(active.remainingDays, 10);
  assert.equal(active.groupSafePerDayMinor, 8000); // $800 / 10 days
  assert.equal(active.perPersonSafePerDayMinor, 2000); // $20/person/day
  assert.equal(active.targetPerDayMinor, 10000); // $100/day original
  assert.equal(active.refundOffsetMinor, 8000);
  assert.equal(active.level, 'steady');

  const tight = computeSafeToSpendGauge({
    spentMinor: 120000,
    limitMinor: 140000,
    friendCount: 2,
    startDate: '2026-11-14',
    endDate: '2026-11-27',
    todayIso: '2026-11-17',
  });
  assert.equal(tight.level, 'tight');

  const over = computeSafeToSpendGauge({
    spentMinor: 150000,
    limitMinor: 140000,
    friendCount: 4,
    startDate: '2026-11-14',
    endDate: '2026-11-27',
    todayIso: '2026-11-17',
  });
  assert.equal(over.level, 'exhausted');
  assert.equal(over.groupSafePerDayMinor, 0);
  assert.equal(over.gaugePercent, 0);
});
