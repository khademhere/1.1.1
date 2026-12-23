import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeCashPoolSummary } from './cashPool';
import { buildPreLockAuditReport } from './tripAudit';
import type { TripState } from '../types/trip';

const BASE_TRIP: TripState = {
  tripName: 'Audit Test',
  currency: 'USD',
  friends: [
    { id: 'f1', name: 'Maya' },
    { id: 'f2', name: 'Liam' },
  ],
  expenses: [],
};

describe('tripAudit', () => {
  it('reports clean when no issues, cash pool empty, and zero transfers', () => {
    const report = buildPreLockAuditReport(BASE_TRIP, []);
    assert.equal(report.status, 'clean');
    assert.equal(report.totalIssueCount, 0);
  });

  it('flags missing participants and custom split mismatches as blockers', () => {
    const trip: TripState = {
      ...BASE_TRIP,
      expenses: [
        {
          id: 'e1',
          description: 'Mystery dinner',
          amountMinor: 5000,
          category: 'meals',
          paidById: 'f1',
          participantIds: [],
          splitMode: 'equal',
          date: '2026-06-01',
        },
        {
          id: 'e2',
          description: 'Bad custom split',
          amountMinor: 10000,
          category: 'lodging',
          paidById: 'f1',
          participantIds: ['f1', 'f2'],
          splitMode: 'custom',
          customSharesMinor: { f1: 4000, f2: 4000 },
          date: '2026-06-01',
        },
      ],
    };
    const report = buildPreLockAuditReport(trip, []);
    assert.equal(report.status, 'blockers');
    assert.equal(report.blockerCount, 2);
  });

  it('detects duplicate receipts within 1 day while ignoring distinct recurring occurrences', () => {
    const trip: TripState = {
      ...BASE_TRIP,
      expenses: [
        {
          id: 'e1',
          description: 'Shinkansen tickets',
          amountMinor: 9600,
          category: 'transit',
          paidById: 'f1',
          participantIds: ['f1', 'f2'],
          splitMode: 'equal',
          date: '2026-06-01',
        },
        {
          id: 'e2',
          description: 'Shinkansen tickets',
          amountMinor: 9600,
          category: 'transit',
          paidById: 'f2',
          participantIds: ['f1', 'f2'],
          splitMode: 'equal',
          date: '2026-06-02',
        },
        {
          id: 'r1',
          description: 'Pocket Wi-Fi',
          amountMinor: 2800,
          category: 'other',
          paidById: 'f1',
          participantIds: ['f1', 'f2'],
          splitMode: 'equal',
          date: '2026-06-01',
          recurringId: 'rec-wifi',
        },
        {
          id: 'r2',
          description: 'Pocket Wi-Fi',
          amountMinor: 2800,
          category: 'other',
          paidById: 'f1',
          participantIds: ['f1', 'f2'],
          splitMode: 'equal',
          date: '2026-06-02',
          recurringId: 'rec-wifi',
        },
      ],
    };
    const report = buildPreLockAuditReport(trip, []);
    const dups = report.issues.filter((i) => i.category === 'duplicate');
    assert.equal(dups.length, 1);
  });

  it('flags large single-person expenses as info and leftover cash pool + transfers as warnings', () => {
    const trip: TripState = {
      ...BASE_TRIP,
      expenses: [
        {
          id: 'e1',
          description: 'Solo spa pass',
          amountMinor: 6000,
          category: 'other',
          paidById: 'f1',
          participantIds: ['f1'],
          splitMode: 'equal',
          date: '2026-06-01',
        },
      ],
    };
    const poolSummary = computeCashPoolSummary(
      [
        {
          id: 'p1',
          type: 'deposit',
          amountMinor: 10000,
          date: '2026-06-01',
          description: 'Cash',
          friendId: 'f1',
          createdAt: '2026-06-01T09:00:00Z',
        },
      ],
      BASE_TRIP.friends,
    );
    const report = buildPreLockAuditReport(
      trip,
      [{ id: 't1', fromId: 'f2', fromName: 'Liam', toId: 'f1', toName: 'Maya', amountMinor: 3000 }],
      poolSummary,
    );
    assert.equal(report.status, 'warnings');
    assert.equal(report.warningCount, 2); // cash pool + unsettled transfer
    assert.equal(report.infoCount, 1); // unsplit cost
  });
});
