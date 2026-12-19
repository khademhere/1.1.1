import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { createDemoTrip } from '../data/demoTrip';
import { buildTripRecapText, computeTripRecap } from './tripRecap';

describe('tripRecap', () => {
  it('computes accurate headline highlights and sorted balances for demo trip', () => {
    const trip = createDemoTrip();
    const recap = computeTripRecap(trip);

    assert.equal(recap.tripName, 'Kyoto & Hakone Autumn Trip');
    assert.equal(recap.travelerCount, 4);
    assert.equal(recap.receiptCount, 8);
    assert.equal(recap.totalSpendMinor, 205500);
    assert.equal(recap.avgPerPersonMinor, 51375);
    assert.equal(recap.durationDays, 14);
    assert.equal(recap.topCategory?.category, 'lodging');
    assert.equal(recap.biggestExpense?.description, 'Gion Machiya Townhouse (3 nights)');
    assert.equal(recap.topPayer?.name, 'Maya');
    assert.equal(recap.topPayer?.paidMinor, 126000);
    assert.equal(recap.budgetSummary?.isExceeded, false);
    assert.equal(recap.budgetSummary?.deltaMinor, 34500);
    assert.equal(recap.isAllSettled, false);
    assert.equal(recap.transfers.length, 3);
    assert.equal(recap.travelerRows[0].name, 'Maya');

    const text = buildTripRecapText(recap);
    assert.match(text, /Kyoto & Hakone Autumn Trip — Trip Wrap-Up/);
    assert.match(text, /\$2,055\.00/);
    assert.match(text, /Top category: Lodging/);
    assert.match(text, /To Settle Up:/);
    assert.match(text, /Priya → Maya/);
  });

  it('handles empty trip cleanly without NaN or crashes', () => {
    const recap = computeTripRecap({
      tripName: 'Empty Plan',
      currency: 'EUR',
      friends: [{ id: 'f-1', name: 'Alex' }],
      expenses: [],
    });

    assert.equal(recap.totalSpendMinor, 0);
    assert.equal(recap.avgPerPersonMinor, 0);
    assert.equal(recap.avgPerDayMinor, 0);
    assert.equal(recap.topCategory, null);
    assert.equal(recap.biggestExpense, null);
    assert.equal(recap.topPayer, null);
    assert.equal(recap.budgetSummary, null);
    assert.equal(recap.isAllSettled, false);

    const text = buildTripRecapText(recap);
    assert.match(text, /Empty Plan — Trip Wrap-Up/);
    assert.match(text, /€0\.00/);
  });
});
