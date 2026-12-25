import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildFxSparklineGeometry,
  formatCalendarRangeSummary,
  formatShortAxisDate,
  formatSparklineRateLabel,
} from './fxSparkline';

test('formatCalendarRangeSummary formats same-year and cross-year trip windows cleanly', () => {
  const sameYear = formatCalendarRangeSummary('2026-11-14', '2026-11-27');
  assert.equal(sameYear.label, 'Nov 14 – Nov 27, 2026');
  assert.equal(sameYear.calendarDays, 14);

  const crossYear = formatCalendarRangeSummary('2026-12-28', '2027-01-04');
  assert.equal(crossYear.label, 'Dec 28, 2026 – Jan 4, 2027');
  assert.equal(crossYear.calendarDays, 8);

  assert.equal(formatShortAxisDate('2026-11-14'), 'Nov 14');
  assert.equal(formatSparklineRateLabel(159.54), '159.5');
  assert.equal(formatSparklineRateLabel(0.9234), '0.9234');
});

test('buildFxSparklineGeometry positions points proportionally on the exact calendar date range', () => {
  const geo = buildFxSparklineGeometry(
    {
      requestedStartDate: '2026-11-10',
      requestedEndDate: '2026-11-20',
      bookingPoint: { date: '2026-11-10', rate: 150 },
      settlementPoint: { date: '2026-11-20', rate: 153 },
      minPoint: { date: '2026-11-15', rate: 148 },
      maxPoint: { date: '2026-11-20', rate: 153 },
      points: [
        { date: '2026-11-10', rate: 150 },
        { date: '2026-11-15', rate: 148 },
        { date: '2026-11-20', rate: 153 },
      ],
    },
    { effectiveStartDate: '2026-11-10', effectiveEndDate: '2026-11-20' },
  );

  assert.ok(geo);
  assert.equal(geo.totalCalendarDays, 11);
  assert.equal(geo.tradingDays, 3);
  assert.equal(geo.xTicks.length, 3);
  assert.equal(geo.xTicks[0].label, 'Nov 10');
  assert.equal(geo.xTicks[1].label, 'Nov 15');
  assert.equal(geo.xTicks[2].label, 'Nov 20');

  // Nov 15 is exact midpoint between Nov 10 and Nov 20
  const midX = (geo.plotLeft + geo.plotRight) / 2;
  assert.ok(Math.abs(geo.coords[1].x - midX) < 0.01);
  assert.equal(geo.hasDriftAboveBaseline, true);
  assert.equal(geo.hasDriftBelowBaseline, true);
  assert.ok(geo.coords[2].y < geo.baselineY);
  assert.ok(geo.coords[1].y > geo.baselineY);
});

test('buildFxSparklineGeometry maps weekend-shifted booking rate and filters receipt markers to range', () => {
  const geo = buildFxSparklineGeometry(
    {
      requestedStartDate: '2026-11-14',
      requestedEndDate: '2026-11-27',
      bookingPoint: { date: '2026-11-13', rate: 160 },
      settlementPoint: { date: '2026-11-25', rate: 159.2 },
      minPoint: { date: '2026-11-25', rate: 159.2 },
      maxPoint: { date: '2026-11-13', rate: 160 },
      points: [
        { date: '2026-11-13', rate: 160 },
        { date: '2026-11-20', rate: 159.6 },
        { date: '2026-11-25', rate: 159.2 },
      ],
    },
    {
      effectiveStartDate: '2026-11-14',
      effectiveEndDate: '2026-11-27',
      expenses: [
        { date: '2026-11-10', description: 'Before trip' },
        { date: '2026-11-14', description: 'Hotel deposit' },
        { date: '2026-11-14', description: 'Train pass' },
        { date: '2026-11-21', description: 'Ramen dinner' },
        { date: '2026-11-27', description: 'Settled transfer', isSettlement: true },
        { date: '2026-11-28', description: 'After trip' },
      ],
    },
  );

  assert.ok(geo);
  assert.equal(geo.wasCarriedFromBeforeStart, true);
  assert.ok(geo.trailingBridgePath, 'Expected dashed trailing extension for settlement date after last trading day');
  assert.equal(geo.receiptMarkers.length, 2);
  assert.equal(geo.receiptMarkers[0].date, '2026-11-14');
  assert.equal(geo.receiptMarkers[0].count, 2);
  assert.equal(geo.receiptMarkers[1].date, '2026-11-21');
  assert.equal(geo.receiptMarkers[1].count, 1);
});

test('buildFxSparklineGeometry handles flat parity rates cleanly', () => {
  const geo = buildFxSparklineGeometry({
    requestedStartDate: '2026-11-14',
    requestedEndDate: '2026-11-20',
    bookingPoint: { date: '2026-11-14', rate: 1 },
    settlementPoint: { date: '2026-11-20', rate: 1 },
    minPoint: { date: '2026-11-14', rate: 1 },
    maxPoint: { date: '2026-11-20', rate: 1 },
    points: [
      { date: '2026-11-14', rate: 1 },
      { date: '2026-11-20', rate: 1 },
    ],
  });

  assert.ok(geo);
  assert.equal(geo.isFlat, true);
  assert.equal(geo.yTicks.length, 1);
  assert.equal(geo.yTicks[0].kind, 'baseline');
  assert.equal(geo.hasDriftAboveBaseline, false);
  assert.equal(geo.hasDriftBelowBaseline, false);
});
