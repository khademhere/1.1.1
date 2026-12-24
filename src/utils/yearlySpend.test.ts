import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { TripLibraryState } from '../types/trip';
import {
  collectAvailableSpendYears,
  computeYearlySpendSummary,
  convertMinorBetweenCurrencies,
} from './yearlySpend';

const libraryFixture: TripLibraryState = {
  version: 1,
  activeTripId: 't1',
  trips: [
    {
      id: 't1',
      updatedAt: '2026-11-20T00:00:00Z',
      trip: {
        tripName: 'Kyoto Autumn',
        currency: 'USD',
        friends: [
          { id: 'f1', name: 'Maya' },
          { id: 'f2', name: 'Liam' },
        ],
        expenses: [
          {
            id: 'e1',
            description: 'Ryokan',
            amountMinor: 50000,
            category: 'lodging',
            paidById: 'f1',
            participantIds: ['f1', 'f2'],
            splitMode: 'equal',
            date: '2026-11-14',
          },
          {
            id: 'e2',
            description: 'Deposit return',
            amountMinor: 10000,
            category: 'lodging',
            paidById: 'f1',
            participantIds: ['f1', 'f2'],
            splitMode: 'equal',
            date: '2026-11-16',
            isRefund: true,
          },
          {
            id: 's1',
            description: 'Settlement',
            amountMinor: 20000,
            category: 'other',
            paidById: 'f2',
            participantIds: ['f1'],
            splitMode: 'equal',
            date: '2026-11-20',
            isSettlement: true,
          },
        ],
      },
    },
    {
      id: 't2',
      updatedAt: '2026-06-15T00:00:00Z',
      trip: {
        tripName: 'Lisbon Summer',
        currency: 'EUR',
        isLocked: true,
        friends: [{ id: 'f1', name: 'Maya' }],
        expenses: [
          {
            id: 'e3',
            description: 'Pastries & Tram',
            amountMinor: 9200, // €92.00 = $100.00 at fallback rate 0.92
            category: 'meals',
            paidById: 'f1',
            participantIds: ['f1'],
            splitMode: 'equal',
            date: '2026-06-10',
          },
        ],
      },
    },
    {
      id: 't3',
      updatedAt: '2025-03-10T00:00:00Z',
      trip: {
        tripName: 'Banff 2025',
        currency: 'USD',
        friends: [{ id: 'f1', name: 'Maya' }],
        expenses: [
          {
            id: 'e4',
            description: 'Cabin',
            amountMinor: 30000,
            category: 'lodging',
            paidById: 'f1',
            participantIds: ['f1'],
            splitMode: 'equal',
            date: '2025-03-05',
          },
        ],
      },
    },
  ],
};

describe('yearlySpend', () => {
  it('converts across 0-decimal and 2-decimal currencies', () => {
    assert.equal(convertMinorBetweenCurrencies(9200, 'EUR', 'USD'), 10000);
    assert.equal(convertMinorBetweenCurrencies(15200, 'JPY', 'USD'), 10000);
    assert.equal(convertMinorBetweenCurrencies(10000, 'USD', 'JPY'), 15200);
  });

  it('collects unique years descending and respects includeLocked', () => {
    assert.deepEqual(collectAvailableSpendYears(libraryFixture), [2026, 2025]);
  });

  it('aggregates monthly spend, refunds, categories, FX flag, and excludes settlements', () => {
    const summary = computeYearlySpendSummary(libraryFixture, {
      year: 2026,
      targetCurrency: 'USD',
      includeLocked: true,
    });
    assert.equal(summary.usedFxConversion, true);
    assert.equal(summary.tripCount, 2);
    assert.equal(summary.receiptCount, 3);
    assert.equal(summary.grossSpendMinor, 60000); // $500 + $100 converted
    assert.equal(summary.refundTotalMinor, 10000); // $100 refund
    assert.equal(summary.totalSpendMinor, 50000); // $500 net
    assert.equal(summary.months[5].totalMinor, 10000); // Jun
    assert.equal(summary.months[10].totalMinor, 40000); // Nov ($500 - $100)
    assert.equal(summary.months[10].refundMinor, 10000);
    assert.equal(summary.topMonth?.shortLabel, 'Nov');
    assert.equal(summary.activeMonthCount, 2);
    assert.equal(summary.avgActiveMonthMinor, 25000);
    assert.equal(summary.categoryBreakdown[0].category, 'lodging');
    assert.equal(summary.categoryBreakdown[0].totalMinor, 40000);
    assert.equal(summary.categoryBreakdown[1].category, 'meals');
    assert.equal(summary.categoryBreakdown[1].totalMinor, 10000);
  });

  it('excludes locked trips when includeLocked is false', () => {
    const summary = computeYearlySpendSummary(libraryFixture, {
      year: 2026,
      targetCurrency: 'USD',
      includeLocked: false,
    });
    assert.equal(summary.tripCount, 1);
    assert.equal(summary.totalSpendMinor, 40000);
    assert.equal(summary.usedFxConversion, false);
  });
});
