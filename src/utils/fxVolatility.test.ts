import test from 'node:test';
import assert from 'node:assert/strict';
import type { Expense } from '../types/trip';
import {
  analyzeFxVolatility,
  clampFxDateWindow,
  classifyFxVolatility,
  computeReceiptFxDrift,
  fetchHistoricalRateSeries,
  inferVolatilityTargetCurrency,
} from './fxVolatility';

test('clampFxDateWindow clamps future end dates and identical dates cleanly', () => {
  const clamped = clampFxDateWindow('2027-01-10', '2027-01-20', '2026-12-25');
  assert.equal(clamped.endDate, '2026-12-25');
  assert.equal(clamped.startDate, '2026-11-25');
  assert.equal(clamped.wasClampedToToday, true);

  const singleDay = clampFxDateWindow('2026-11-14', '2026-11-14', '2026-12-25');
  assert.equal(singleDay.endDate, '2026-11-14');
  assert.equal(singleDay.startDate, '2026-11-07');
  assert.equal(singleDay.wasClampedToToday, false);
});

test('inferVolatilityTargetCurrency prefers logged foreign receipts then destination keywords', () => {
  assert.equal(
    inferVolatilityTargetCurrency({
      tripName: 'Kyoto & Hakone Autumn Trip',
      currency: 'USD',
      expenses: [
        {
          id: 'e1',
          description: 'Dinner',
          amountMinor: 5000,
          category: 'meals',
          paidById: 'f1',
          participantIds: ['f1'],
          splitMode: 'equal',
          date: '2026-11-14',
          originalCurrency: 'EUR',
        },
      ],
    }),
    'EUR',
  );

  assert.equal(
    inferVolatilityTargetCurrency({
      tripName: 'Kyoto & Hakone Autumn Trip',
      currency: 'USD',
      expenses: [],
    }),
    'JPY',
  );

  assert.equal(
    inferVolatilityTargetCurrency({
      tripName: 'Weekend in London',
      currency: 'USD',
      expenses: [],
    }),
    'GBP',
  );

  assert.equal(
    inferVolatilityTargetCurrency({
      tripName: 'Kyoto & Hakone Autumn Trip',
      currency: 'JPY',
      expenses: [],
    }),
    'USD',
  );
});

test('classifyFxVolatility categorizes calm, moderate, and high shifts', () => {
  assert.equal(classifyFxVolatility(0.4, 0.9), 'calm');
  assert.equal(classifyFxVolatility(1.8, 1.9), 'moderate');
  assert.equal(classifyFxVolatility(0.5, 2.5), 'moderate');
  assert.equal(classifyFxVolatility(3.2, 3.5), 'high');
  assert.equal(classifyFxVolatility(1.1, 5.4), 'high');
});

test('analyzeFxVolatility computes shift, range, severity, and trip spend impact accurately', () => {
  const report = analyzeFxVolatility(
    {
      base: 'USD',
      quote: 'JPY',
      startDate: '2026-11-14',
      endDate: '2026-11-27',
      source: 'Frankfurter (ECB)',
      fetchedAt: '2026-12-25T12:00:00Z',
      points: [
        { date: '2026-11-14', rate: 150 },
        { date: '2026-11-18', rate: 156 },
        { date: '2026-11-27', rate: 145.5 },
      ],
    },
    { totalTripSpendMinor: 200000 }, // $2,000.00
  );

  assert.ok(report);
  assert.equal(report.severity, 'high');
  assert.equal(report.direction, 'down');
  assert.equal(report.bookingPoint.rate, 150);
  assert.equal(report.settlementPoint.rate, 145.5);
  assert.equal(report.minPoint.rate, 145.5);
  assert.equal(report.maxPoint.rate, 156);
  // ((145.5 - 150) / 150) * 100 = -3.0%
  assert.equal(Math.round(report.percentShift * 10) / 10, -3.0);
  // Same yen basket (2000 * 150 = 300,000 JPY) costs 300,000 / 145.5 = $2,061.86 -> +$61.86
  assert.equal(report.tripSpendImpactBaseMinor, 6186);
});

test('fetchHistoricalRateSeries parses Frankfurter time-series response', async () => {
  let requestedUrl = '';
  const mockFetch: typeof fetch = async (input) => {
    requestedUrl = String(input);
    return new Response(
      JSON.stringify({
        amount: 1,
        base: 'USD',
        start_date: '2026-11-14',
        end_date: '2026-11-27',
        rates: {
          '2026-11-14': { JPY: 154.2 },
          '2026-11-20': { JPY: 156.8 },
          '2026-11-27': { JPY: 151.1 },
        },
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } },
    );
  };

  const series = await fetchHistoricalRateSeries(
    'USD',
    'JPY',
    '2026-11-14',
    '2026-11-27',
    { fetchImpl: mockFetch, todayIso: '2026-12-25' },
  );

  assert.equal(
    requestedUrl,
    'https://api.frankfurter.dev/v1/2026-11-14..2026-11-27?base=USD&symbols=JPY',
  );
  assert.equal(series.points.length, 3);
  assert.equal(series.points[0].rate, 154.2);
  assert.equal(series.points[2].rate, 151.1);
});

test('computeReceiptFxDrift calculates per-receipt delta vs settlement ECB rate', () => {
  const expenses: Expense[] = [
    {
      id: 'exp-1',
      description: 'Ramen Dinner',
      amountMinor: 10000, // $100.00 recorded at 0.006667 USD/JPY
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-15',
      originalCurrency: 'JPY',
      originalAmountMinor: 15000,
      exchangeRate: 100 / 15000,
    },
    {
      id: 'exp-2',
      description: 'Same Currency Taxi',
      amountMinor: 2500,
      category: 'transit',
      paidById: 'f1',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-16',
    },
  ];

  // At settlement, JPY is stronger: 1 JPY = 0.0070 USD -> 15,000 JPY = $105.00 (+$5.00)
  const drift = computeReceiptFxDrift(expenses, 'USD', { JPY: 0.007 });
  assert.equal(drift.length, 1);
  assert.equal(drift[0].expenseId, 'exp-1');
  assert.equal(drift[0].atSettlementBaseMinor, 10500);
  assert.equal(drift[0].deltaBaseMinor, 500);
});
