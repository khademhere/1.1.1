import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCashPoolSummary } from './cashPool';
import {
  foldCashPoolIntoBalances,
  pickDefaultCashPoolCustodian,
} from './cashPoolReconciliation';
import { computeMinimumTransfers } from './settlement';
import type { CashPoolEntry, Friend, PersonBalance } from '../types/trip';

const FRIENDS: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
  { id: 'f3', name: 'Priya' },
  { id: 'f4', name: 'Noah' },
];

const ZERO_BALANCES: PersonBalance[] = FRIENDS.map((f) => ({
  friendId: f.id,
  name: f.name,
  paidTripMinor: 0,
  shareTripMinor: 0,
  settledOutMinor: 0,
  settledInMinor: 0,
  netMinor: 0,
  involvedExpenseCount: 0,
}));

describe('cashPoolReconciliation', () => {
  it('picks the highest depositor as default custodian', () => {
    const entries: CashPoolEntry[] = [
      { id: 'p1', type: 'deposit', amountMinor: 5000, date: '2026-06-01', description: 'Liam', friendId: 'f2', createdAt: '2026-06-01T10:00:00Z' },
      { id: 'p2', type: 'deposit', amountMinor: 20000, date: '2026-06-01', description: 'Maya', friendId: 'f1', createdAt: '2026-06-01T10:05:00Z' },
    ];
    const summary = computeCashPoolSummary(entries, FRIENDS);
    assert.equal(pickDefaultCashPoolCustodian(summary, FRIENDS), 'f1');
  });

  it('folds positive leftover cash envelope into balances keeping strict zero-sum', () => {
    // Maya drops $200 cash, $60 spent equally among 4 ($15 each), $140 left in envelope
    const entries: CashPoolEntry[] = [
      { id: 'p1', type: 'deposit', amountMinor: 20000, date: '2026-06-01', description: 'ATM cash', friendId: 'f1', createdAt: '2026-06-01T09:00:00Z' },
      { id: 'p2', type: 'drawdown', amountMinor: 6000, date: '2026-06-02', description: 'Ferry', participantIds: ['f1', 'f2', 'f3', 'f4'], createdAt: '2026-06-02T10:00:00Z' },
    ];
    const summary = computeCashPoolSummary(entries, FRIENDS);
    const result = foldCashPoolIntoBalances(ZERO_BALANCES, summary, 'f1');

    assert.equal(result.envelopeBalanceMinor, 14000);
    const netSum = result.adjustedBalances.reduce((acc, b) => acc + b.netMinor, 0);
    assert.equal(netSum, 0);

    // Maya holds $140 envelope, so she is owed $45 total ($15 each from Liam, Priya, Noah)
    const maya = result.adjustedBalances.find((b) => b.friendId === 'f1')!;
    assert.equal(maya.netMinor, 4500);

    const transfers = computeMinimumTransfers(result.adjustedBalances);
    assert.equal(transfers.length, 3);
    assert.equal(transfers.reduce((acc, t) => acc + t.amountMinor, 0), 4500);
    assert.ok(transfers.every((t) => t.toId === 'f1' && t.amountMinor === 1500));
  });

  it('handles overdrawn cash pool strictly summing to zero', () => {
    const entries: CashPoolEntry[] = [
      { id: 'p1', type: 'deposit', amountMinor: 4000, date: '2026-06-01', description: 'Maya cash', friendId: 'f1', createdAt: '2026-06-01T09:00:00Z' },
      { id: 'p2', type: 'drawdown', amountMinor: 8000, date: '2026-06-02', description: 'Cash taxi', participantIds: ['f1', 'f2'], createdAt: '2026-06-02T10:00:00Z' },
    ];
    const summary = computeCashPoolSummary(entries, FRIENDS.slice(0, 2));
    const result = foldCashPoolIntoBalances(ZERO_BALANCES.slice(0, 2), summary, 'f2');

    // Envelope is -$40 (Liam covered the $40 overrun)
    assert.equal(result.envelopeBalanceMinor, -4000);
    const netSum = result.adjustedBalances.reduce((acc, b) => acc + b.netMinor, 0);
    assert.equal(netSum, 0);

    // Maya deposited $40, spent $40 => net $0; Liam spent $40, covered -$40 => net $0
    assert.equal(result.adjustedBalances[0].netMinor, 0);
    assert.equal(result.adjustedBalances[1].netMinor, 0);
  });

  it('folds cleanly when cash pool is completely empty (balanced to $0)', () => {
    const entries: CashPoolEntry[] = [
      { id: 'p1', type: 'deposit', amountMinor: 6000, date: '2026-06-01', description: 'Maya', friendId: 'f1', createdAt: '2026-06-01T09:00:00Z' },
      { id: 'p2', type: 'drawdown', amountMinor: 6000, date: '2026-06-02', description: 'Lunch', participantIds: ['f1', 'f2'], createdAt: '2026-06-02T10:00:00Z' },
    ];
    const summary = computeCashPoolSummary(entries, FRIENDS.slice(0, 2));
    const result = foldCashPoolIntoBalances(ZERO_BALANCES.slice(0, 2), summary, 'f1');

    assert.equal(result.envelopeBalanceMinor, 0);
    assert.equal(result.adjustedBalances[0].netMinor, 3000);
    assert.equal(result.adjustedBalances[1].netMinor, -3000);
  });
});
