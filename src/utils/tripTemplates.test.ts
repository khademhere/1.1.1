import assert from 'node:assert/strict';
import test from 'node:test';
import {
  TRIP_STARTER_TEMPLATES,
  buildTripFromTemplate,
} from './tripTemplates.ts';

test('TRIP_STARTER_TEMPLATES includes four distinct starter templates', () => {
  assert.equal(TRIP_STARTER_TEMPLATES.length, 4);
  const ids = new Set(TRIP_STARTER_TEMPLATES.map((t) => t.id));
  assert.deepEqual(
    ids,
    new Set(['road-trip', 'beach-villa', 'city-break', 'ski-weekend']),
  );
});

test('buildTripFromTemplate populates dates, scaled category budgets, presets, checklist, and milestones', () => {
  const trip = buildTripFromTemplate('road-trip', {
    tripName: 'Big Sur Crew',
    startDate: '2027-06-10',
    currency: 'USD',
    friendNames: ['Alex', 'Sam', 'Jordan'],
    budgetLimitMinor: 200000,
  });

  assert.equal(trip.tripName, 'Big Sur Crew');
  assert.equal(trip.startDate, '2027-06-10');
  assert.equal(trip.endDate, '2027-06-14'); // 5-day trip
  assert.equal(trip.friends.length, 3);
  assert.equal(trip.budgetLimitMinor, 200000);
  assert.ok((trip.categoryBudgets?.lodging ?? 0) > 0);
  assert.ok((trip.categoryBudgets?.transit ?? 0) > 0);
  assert.ok((trip.splitPresets?.length ?? 0) >= 3);
  assert.ok((trip.checklist?.length ?? 0) >= 5);
  assert.ok((trip.milestones?.length ?? 0) >= 3);

  // Every milestone falls inside trip date range
  for (const ms of trip.milestones ?? []) {
    assert.ok(ms.date >= trip.startDate! && ms.date <= trip.endDate!);
  }

  // Every split preset references valid friend IDs
  const validFriendIds = new Set(trip.friends.map((f) => f.id));
  for (const preset of trip.splitPresets ?? []) {
    assert.ok(preset.participantIds.length > 0);
    for (const pid of preset.participantIds) {
      assert.ok(validFriendIds.has(pid));
    }
  }
});
