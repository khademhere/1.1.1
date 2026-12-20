import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense } from '../types/trip';
import {
  buildLocationFromScan,
  computeCityTotals,
  estimateTotalRouteKm,
  formatExpenseLocationBadge,
  getExpenseCityKey,
  getExpenseCityLabel,
  getPinnedExpenses,
  haversineDistanceKm,
  matchesExpenseCity,
  sanitizeExpenseLocation,
} from './expenseLocation';

function makeExpense(overrides: Partial<Expense>): Expense {
  return {
    id: overrides.id ?? 'e-1',
    description: overrides.description ?? 'Test',
    amountMinor: overrides.amountMinor ?? 1000,
    category: overrides.category ?? 'meals',
    paidById: overrides.paidById ?? 'f-1',
    participantIds: overrides.participantIds ?? ['f-1'],
    splitMode: overrides.splitMode ?? 'equal',
    date: overrides.date ?? '2026-11-15',
    ...overrides,
  };
}

test('sanitizeExpenseLocation enforces bounds and strips invalid coordinates', () => {
  const clean = sanitizeExpenseLocation({
    label: '  Gion, Kyoto  ',
    city: 'Kyoto',
    country: 'Japan',
    countryCode: 'jp',
    lat: 35.00371234,
    lng: 135.77851234,
    source: 'receipt',
  });
  assert.deepEqual(clean, {
    label: 'Gion, Kyoto',
    city: 'Kyoto',
    country: 'Japan',
    countryCode: 'JP',
    lat: 35.00371,
    lng: 135.77851,
    source: 'receipt',
  });

  // Null-island (0, 0) ignored
  const noNullIsland = sanitizeExpenseLocation({
    label: 'Downtown',
    lat: 0,
    lng: 0,
  });
  assert.deepEqual(noNullIsland, { label: 'Downtown' });

  // Out-of-range coords rejected
  assert.equal(sanitizeExpenseLocation({ lat: 95, lng: 139 }), undefined);
  assert.equal(sanitizeExpenseLocation(null), undefined);
});

test('getExpenseCityLabel extracts city cleanly from structured and plain labels', () => {
  assert.equal(getExpenseCityLabel({ label: 'Gion, Kyoto', city: 'Kyoto' }), 'Kyoto');
  assert.equal(getExpenseCityLabel({ label: 'Bangkok, TH', countryCode: 'TH' }), 'Bangkok');
  assert.equal(getExpenseCityLabel({ label: 'Gion, Kyoto' }), 'Kyoto');
  assert.equal(getExpenseCityLabel({ label: 'Osaka' }), 'Osaka');
  assert.equal(formatExpenseLocationBadge({ label: 'Hakone, JP', countryCode: 'JP' }), 'Hakone');
  assert.equal(getExpenseCityKey({ label: 'Kyoto, JP', city: 'Kyoto' }), 'kyoto');
});

test('computeCityTotals aggregates non-settlement spend by city and tracks pin counts', () => {
  const expenses: Expense[] = [
    makeExpense({
      id: '1',
      amountMinor: 5000,
      location: { label: 'Gion, Kyoto', city: 'Kyoto', countryCode: 'JP', lat: 35.0, lng: 135.7 },
    }),
    makeExpense({
      id: '2',
      amountMinor: 3000,
      location: { label: 'Kyoto Station', city: 'Kyoto', countryCode: 'JP' },
    }),
    makeExpense({
      id: '3',
      amountMinor: 12000,
      location: { label: 'Hakone', city: 'Hakone', countryCode: 'JP', lat: 35.23, lng: 139.1 },
    }),
    makeExpense({
      id: '4',
      amountMinor: 99999,
      isSettlement: true,
      location: { label: 'Hakone', city: 'Hakone' },
    }),
  ];

  const totals = computeCityTotals(expenses);
  assert.equal(totals.length, 2);
  assert.equal(totals[0].label, 'Hakone');
  assert.equal(totals[0].totalMinor, 12000);
  assert.equal(totals[0].pinnedCount, 1);
  assert.equal(totals[1].label, 'Kyoto');
  assert.equal(totals[1].totalMinor, 8000);
  assert.equal(totals[1].count, 2);
  assert.equal(totals[1].pinnedCount, 1);
  assert.equal(matchesExpenseCity(expenses[0], 'kyoto'), true);
  assert.equal(matchesExpenseCity(expenses[2], 'kyoto'), false);
});

test('getPinnedExpenses sorts chronologically and estimateTotalRouteKm computes haversine distance', () => {
  const expenses: Expense[] = [
    makeExpense({
      id: 'b',
      date: '2026-11-16',
      location: { label: 'Tokyo', lat: 35.6812, lng: 139.7671 },
    }),
    makeExpense({
      id: 'a',
      date: '2026-11-14',
      location: { label: 'Kyoto', lat: 35.0116, lng: 135.7681 },
    }),
    makeExpense({
      id: 'c',
      date: '2026-11-15',
      location: { label: 'Osaka (unpinned)' },
    }),
  ];

  const pinned = getPinnedExpenses(expenses);
  assert.deepEqual(
    pinned.map((e) => e.id),
    ['a', 'b'],
  );

  const km = haversineDistanceKm(pinned[0].location, pinned[1].location);
  assert.ok(km > 350 && km < 400, `Expected Kyoto-Tokyo ~370km, got ${km}`);
  assert.equal(estimateTotalRouteKm(pinned), Math.round(km));
});

test('buildLocationFromScan preserves source attribution and coordinates', () => {
  const loc = buildLocationFromScan(
    {
      currencyCode: 'THB',
      currencySymbol: '฿',
      currencyName: 'Thai Baht',
      currencyDecimals: 2,
      printedSymbol: '฿',
      ledgerCurrency: null,
      isSupportedLedgerCurrency: false,
      resolutionSource: 'receipt-location',
      confidence: 'high',
      locationLabel: 'Bangkok, Thailand',
      locationSource: 'receipt',
      countryCode: 'TH',
      countryName: 'Thailand',
      coordinates: { lat: 13.7563, lng: 100.5018, source: 'exif' },
      note: 'Detected THB',
    },
    {
      city: 'Bangkok',
      country: 'Thailand',
      countryCode: 'TH',
      address: '327 Maha Chai Rd',
    },
  );

  assert.equal(loc?.city, 'Bangkok');
  assert.equal(loc?.countryCode, 'TH');
  assert.equal(loc?.source, 'receipt');
  assert.equal(loc?.lat, 13.7563);
  assert.equal(loc?.lng, 100.5018);
});
