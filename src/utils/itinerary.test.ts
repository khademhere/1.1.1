import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, TripMilestone, TripState } from '../types/trip';
import {
  buildLocationFromMilestone,
  collectKnownCityPresets,
  computeDailyBudgetTargetMinor,
  formatMilestoneTimeRange,
  getMilestoneCityKey,
  getMilestoneCityLabel,
  hasMilestoneCoordinates,
  normalizeMilestones,
  sanitizeMilestone,
  sanitizeTripLockMetadata,
  sortMilestonesChronologically,
} from './itinerary';
import { duplicateTripInLibrary } from './tripLibrary';

test('sanitizeMilestone preserves valid itinerary fields and drops invalid coordinates', () => {
  const clean = sanitizeMilestone({
    id: 'ms-1',
    date: '2026-11-14',
    time: '09:15',
    endTime: '11:30',
    title: '  Shinkansen to Kyoto  ',
    kind: 'departure',
    location: 'Tokyo Station',
    city: 'Tokyo',
    lat: 35.681234,
    lng: 139.767123,
    plannedAmountMinor: 39000.4,
    notes: 'Car 7 seats D/E',
    linkedExpenseId: 'exp-2',
  });
  assert.ok(clean);
  assert.equal(clean.title, 'Shinkansen to Kyoto');
  assert.equal(clean.endTime, '11:30');
  assert.equal(clean.plannedAmountMinor, 39000);
  assert.equal(clean.lat, 35.68123);
  assert.equal(clean.lng, 139.76712);

  const badCoords = sanitizeMilestone({
    id: 'ms-2',
    date: '2026-11-15',
    title: 'Walk',
    kind: 'activity',
    lat: 0,
    lng: 0,
    time: '25:99',
  });
  assert.ok(badCoords);
  assert.equal(badCoords.lat, undefined);
  assert.equal(badCoords.lng, undefined);
  assert.equal(badCoords.time, undefined);
});

test('normalizeMilestones rejects malformed records', () => {
  const result = normalizeMilestones([
    { id: '', date: '2026-11-14', title: 'Bad ID', kind: 'activity' },
    { id: 'ms-ok', date: '2026-11-14', title: 'Fushimi Inari', kind: 'activity' },
    null,
    'invalid',
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'ms-ok');
});

test('formatMilestoneTimeRange and city label helpers handle arrows and commas', () => {
  const ms: TripMilestone = {
    id: 'ms-1',
    date: '2026-11-14',
    time: '09:15',
    endTime: '11:30',
    title: 'Train',
    kind: 'departure',
    location: 'Tokyo → Kyoto',
  };
  assert.equal(formatMilestoneTimeRange(ms), '09:15–11:30');
  assert.equal(getMilestoneCityLabel(ms), 'Tokyo');
  assert.equal(getMilestoneCityKey(ms), 'tokyo');

  const ms2: TripMilestone = {
    id: 'ms-2',
    date: '2026-11-15',
    time: '15:00',
    title: 'Hotel',
    kind: 'lodging',
    location: 'Gion, Kyoto',
  };
  assert.equal(formatMilestoneTimeRange(ms2), '15:00');
  assert.equal(getMilestoneCityLabel(ms2), 'Kyoto');
});

test('computeDailyBudgetTargetMinor divides trip budget across inclusive days', () => {
  assert.equal(computeDailyBudgetTargetMinor(140000, '2026-11-14', '2026-11-27'), 10000);
  assert.equal(computeDailyBudgetTargetMinor(50000, '2026-11-14', '2026-11-14'), 50000);
  assert.equal(computeDailyBudgetTargetMinor(undefined, '2026-11-14', '2026-11-27'), null);
});

test('collectKnownCityPresets averages coordinates from expenses and milestones', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Stay',
      amountMinor: 10000,
      category: 'lodging',
      paidById: 'f1',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-14',
      location: { label: 'Gion, Kyoto', city: 'Kyoto', lat: 35.0, lng: 135.7 },
    },
  ];
  const milestones: TripMilestone[] = [
    {
      id: 'm1',
      date: '2026-11-15',
      title: 'Arashiyama',
      kind: 'activity',
      city: 'Kyoto',
      lat: 35.02,
      lng: 135.68,
    },
    {
      id: 'm2',
      date: '2026-11-16',
      title: 'Hakone',
      kind: 'lodging',
      city: 'Hakone',
      lat: 35.23,
      lng: 139.1,
    },
  ];
  const presets = collectKnownCityPresets(expenses, milestones);
  assert.equal(presets.length, 2);
  assert.equal(presets[0].label, 'Hakone');
  assert.equal(presets[1].label, 'Kyoto');
  assert.equal(presets[1].lat, 35.01);
  assert.equal(presets[1].lng, 135.69);
});

test('buildLocationFromMilestone and hasMilestoneCoordinates', () => {
  const ms: TripMilestone = {
    id: 'm1',
    date: '2026-11-15',
    title: 'Izakaya',
    kind: 'activity',
    location: 'Pontocho, Kyoto',
    city: 'Kyoto',
    lat: 35.0069,
    lng: 135.7711,
  };
  assert.equal(hasMilestoneCoordinates(ms), true);
  const loc = buildLocationFromMilestone(ms);
  assert.ok(loc);
  assert.equal(loc.city, 'Kyoto');
  assert.equal(loc.lat, 35.0069);
});

test('sortMilestonesChronologically orders by date then time', () => {
  const sorted = sortMilestonesChronologically([
    { id: 'b', date: '2026-11-15', title: 'Untimed', kind: 'activity' },
    { id: 'a', date: '2026-11-14', time: '18:00', title: 'Dinner', kind: 'activity' },
    { id: 'c', date: '2026-11-14', time: '09:00', title: 'Train', kind: 'departure' },
  ]);
  assert.deepEqual(
    sorted.map((m) => m.id),
    ['c', 'a', 'b'],
  );
});

test('sanitizeTripLockMetadata and duplicateTripInLibrary reset lock state', () => {
  assert.deepEqual(
    sanitizeTripLockMetadata({
      isLocked: false,
      lockedAt: '2026-11-28T00:00:00Z',
      lockedByName: 'Maya',
    }),
    {},
  );
  const locked = sanitizeTripLockMetadata({
    isLocked: true,
    lockedAt: '2026-11-28T00:00:00Z',
    lockedByUid: 'uid-1',
    lockedByName: 'Maya',
  });
  assert.equal(locked.isLocked, true);
  assert.equal(locked.lockedByName, 'Maya');

  const baseTrip: TripState = {
    tripName: 'Locked Trip',
    currency: 'USD',
    startDate: '2026-11-14',
    endDate: '2026-11-16',
    friends: [{ id: 'f1', name: 'Maya' }],
    expenses: [],
    isLocked: true,
    lockedAt: '2026-11-17T00:00:00Z',
    lockedByUid: 'u1',
    lockedByName: 'Maya',
  };
  const dup = duplicateTripInLibrary(
    {
      version: 1,
      activeTripId: 't1',
      trips: [{ id: 't1', updatedAt: '2026-11-17T00:00:00Z', trip: baseTrip }],
    },
    't1',
  );
  assert.ok(dup);
  const copy = dup.library.trips.find((t) => t.id === dup.entryId);
  assert.ok(copy);
  assert.equal(copy.trip.isLocked, undefined);
  assert.equal(copy.trip.lockedAt, undefined);
});
