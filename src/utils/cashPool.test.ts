import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  MAX_CASH_POOL_ENTRIES,
  computeCashPoolSummary,
  distributeCashPoolShare,
  normalizeCashPoolEntries,
  sortCashPoolEntriesDesc,
} from './cashPool';
import type { CashPoolEntry, Friend } from '../types/trip';

const FRIENDS: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
  { id: 'f3', name: 'Noah' },
];

describe('cashPool utilities', () => {
  it('distributes odd integer remainders strictly summing to amountMinor', () => {
    const shares = distributeCashPoolShare(100, ['f1', 'f2', 'f3']);
    assert.deepEqual(shares, { f1: 34, f2: 33, f3: 33 });
    assert.equal(Object.values(shares).reduce((a, b) => a + b, 0), 100);
  });

  it('deduplicates participant IDs and handles empty input', () => {
    assert.deepEqual(distributeCashPoolShare(60, ['f1', 'f1', 'f2']), { f1: 30, f2: 30 });
    assert.deepEqual(distributeCashPoolShare(0, ['f1', 'f2']), {});
    assert.deepEqual(distributeCashPoolShare(50, []), {});
  });

  it('normalizes entries, skips invalid rows, and enforces MAX_CASH_POOL_ENTRIES', () => {
    const validIds = new Set(['f1', 'f2']);
    const normalized = normalizeCashPoolEntries(
      [
        { id: 'p1', type: 'deposit', amountMinor: 20000, date: '2026-06-01', description: 'ATM cash', friendId: 'f1' },
        { id: 'bad-type', type: 'transfer', amountMinor: 500, date: '2026-06-01' },
        { id: 'bad-amt', type: 'deposit', amountMinor: -100, date: '2026-06-01' },
        { id: 'p2', type: 'drawdown', amountMinor: 6000, date: 'bad-date', description: 'Snacks', participantIds: ['f1', 'f2', 'unknown'] },
        { id: 'p1', type: 'refund', amountMinor: 1000, date: '2026-06-02', friendId: 'f2' }, // dup id
      ],
      validIds,
      '2026-06-05',
    );
    assert.equal(normalized.length, 2);
    assert.equal(normalized[0].id, 'p1');
    assert.equal(normalized[1].date, '2026-06-05');
    assert.deepEqual(normalized[1].participantIds, ['f1', 'f2']);

    const many = Array.from({ length: MAX_CASH_POOL_ENTRIES + 15 }, (_, idx) => ({
      id: `m-${idx}`,
      type: 'deposit',
      amountMinor: 100,
      date: '2026-06-01',
      description: `Drop ${idx}`,
      friendId: 'f1',
    }));
    assert.equal(normalizeCashPoolEntries(many, validIds).length, MAX_CASH_POOL_ENTRIES);
  });

  it('computes zero-sum pool summary with deposit, drawdown, and refund', () => {
    const entries: CashPoolEntry[] = [
      { id: 'e1', type: 'deposit', amountMinor: 20000, date: '2026-06-01', description: 'Maya cash', friendId: 'f1', createdAt: '2026-06-01T09:00:00Z' },
      { id: 'e2', type: 'deposit', amountMinor: 10000, date: '2026-06-01', description: 'Liam cash', friendId: 'f2', createdAt: '2026-06-01T09:30:00Z' },
      { id: 'e3', type: 'drawdown', amountMinor: 10000, date: '2026-06-02', description: 'Ferry tickets', participantIds: ['f1', 'f2', 'f3'], createdAt: '2026-06-02T10:00:00Z' },
      { id: 'e4', type: 'refund', amountMinor: 5000, date: '2026-06-03', description: 'Leftover returned to Maya', friendId: 'f1', createdAt: '2026-06-03T18:00:00Z' },
    ];

    const summary = computeCashPoolSummary(entries, FRIENDS);
    assert.equal(summary.totalDepositsMinor, 30000);
    assert.equal(summary.totalDrawdownsMinor, 10000);
    assert.equal(summary.totalRefundsMinor, 5000);
    assert.equal(summary.balanceRemainingMinor, 15000);
    assert.equal(summary.isOverdrawn, false);

    const netSum = summary.friendBreakdown.reduce((acc, row) => acc + row.netEquityMinor, 0);
    assert.equal(netSum, summary.balanceRemainingMinor);

    const maya = summary.friendBreakdown.find((r) => r.friendId === 'f1')!;
    const liam = summary.friendBreakdown.find((r) => r.friendId === 'f2')!;
    const noah = summary.friendBreakdown.find((r) => r.friendId === 'f3')!;
    assert.equal(maya.netEquityMinor, 20000 - 3334 - 5000);
    assert.equal(liam.netEquityMinor, 10000 - 3333);
    assert.equal(noah.netEquityMinor, -3333);
  });

  it('flags overdrawn pool when drawdowns exceed deposits', () => {
    const entries: CashPoolEntry[] = [
      { id: 'e1', type: 'deposit', amountMinor: 5000, date: '2026-06-01', description: 'Starter cash', friendId: 'f1', createdAt: '2026-06-01T08:00:00Z' },
      { id: 'e2', type: 'drawdown', amountMinor: 7500, date: '2026-06-02', description: 'Taxi', participantIds: ['f1', 'f2'], createdAt: '2026-06-02T08:00:00Z' },
    ];
    const summary = computeCashPoolSummary(entries, FRIENDS.slice(0, 2));
    assert.equal(summary.balanceRemainingMinor, -2500);
    assert.equal(summary.isOverdrawn, true);
  });

  it('sorts entries newest-first by date then createdAt', () => {
    const sorted = sortCashPoolEntriesDesc([
      { id: 'a', type: 'deposit', amountMinor: 100, date: '2026-06-01', description: 'A', createdAt: '2026-06-01T08:00:00Z' },
      { id: 'b', type: 'deposit', amountMinor: 200, date: '2026-06-02', description: 'B', createdAt: '2026-06-02T08:00:00Z' },
      { id: 'c', type: 'deposit', amountMinor: 300, date: '2026-06-01', description: 'C', createdAt: '2026-06-01T12:00:00Z' },
    ]);
    assert.deepEqual(sorted.map((e) => e.id), ['b', 'c', 'a']);
  });
});
