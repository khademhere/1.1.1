import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTrip } from '../data/demoTrip';
import {
  buildTripTimelineDays,
  computeTimelineSummary,
  filterTimelineDays,
  formatTimelineDayHeading,
} from './timeline';

test('formatTimelineDayHeading formats UTC calendar date cleanly', () => {
  assert.equal(formatTimelineDayHeading('2026-11-14'), 'Sat, Nov 14, 2026');
});

test('buildTripTimelineDays orders days chronologically and groups activities, expenses, and milestones per day', () => {
  const trip = createDemoTrip();
  const days = buildTripTimelineDays(trip, trip.startDate!, trip.endDate!);

  assert.equal(days.length, 14);
  assert.equal(days[0].date, '2026-11-14');
  assert.equal(days[0].dayNumber, 1);
  assert.equal(days[0].isTripBoundary, 'start');
  assert.equal(days[0].expenses.length, 3);
  assert.equal(days[0].dailySpendMinor, 113200);
  assert.ok(days[0].milestones.length >= 2);
  assert.ok(days[0].activities.length >= 2);

  const last = days[days.length - 1];
  assert.equal(last.date, '2026-11-27');
  assert.equal(last.dayNumber, 14);
  assert.equal(last.isTripBoundary, 'end');
});

test('filterTimelineDays handles activeOnly and text queries across expenses, activities, and milestones', () => {
  const trip = createDemoTrip();
  const days = buildTripTimelineDays(trip, trip.startDate!, trip.endDate!);

  const activeDays = filterTimelineDays(days, { activeOnly: true });
  assert.ok(activeDays.length < days.length);
  assert.ok(activeDays.some((d) => d.date === '2026-11-14'));
  assert.ok(activeDays.some((d) => d.date === '2026-11-27'));

  const hakoneSearch = filterTimelineDays(days, {
    activeOnly: false,
    query: 'Owakudani',
  });
  assert.equal(hakoneSearch.length, 1);
  assert.equal(hakoneSearch[0].date, '2026-11-17');

  const summary = computeTimelineSummary(days);
  assert.equal(summary.totalSpendMinor, 205500);
  assert.equal(summary.expenseCount, 8);
  assert.ok(summary.milestoneCount >= 6);
  assert.equal(summary.photoCount, 0);
});

test('memory photos activate timeline days and appear in day entries and search', () => {
  const trip = createDemoTrip();
  trip.memoryPhotos = [
    {
      id: 'mem-day10',
      date: '2026-11-23',
      milestoneId: 'ms-1',
      caption: 'Kiyomizu temple autumn leaves',
      uploadedById: 'f-maya',
      photoDataUrl:
        'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
      createdAt: '2026-11-23T14:00:00Z',
    },
  ];

  const days = buildTripTimelineDays(trip, trip.startDate!, trip.endDate!);
  const active = filterTimelineDays(days, { activeOnly: true });
  assert.ok(active.some((d) => d.date === '2026-11-23' && d.photos.length === 1));

  const searchMatches = filterTimelineDays(days, {
    activeOnly: true,
    query: 'kiyomizu',
  });
  assert.equal(searchMatches.length, 1);
  assert.equal(searchMatches[0].date, '2026-11-23');
  assert.equal(computeTimelineSummary(days).photoCount, 1);
});
