import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { buildPocketItineraryModel } from './pocketSheet';
import type { TripState } from '../types/trip';

const BASE_TRIP: TripState = {
  tripName: 'Kyoto Spring',
  currency: 'USD',
  startDate: '2026-04-10',
  endDate: '2026-04-12',
  friends: [
    { id: 'f1', name: 'Maya' },
    { id: 'f2', name: 'Liam' },
  ],
  expenses: [],
  milestones: [
    {
      id: 'm2',
      date: '2026-04-11',
      title: 'Fushimi Inari',
      kind: 'activity',
      city: 'Kyoto',
      location: 'Main Torii Gate',
    },
    {
      id: 'm1',
      date: '2026-04-10',
      time: '15:00',
      endTime: '16:00',
      title: 'Hotel check-in',
      kind: 'lodging',
      city: 'Kyoto',
      location: 'Nakagyo Ward',
      plannedAmountMinor: 24000,
      notes: 'Confirmation #KY-8821',
    },
    {
      id: 'm3',
      date: '2026-04-10',
      time: '11:30',
      title: 'Shinkansen arrival',
      kind: 'departure',
      city: 'Kyoto',
      plannedAmountMinor: 9500,
      notes: 'Car 7, seats 4A/4B',
    },
  ],
};

describe('pocketSheet utilities', () => {
  it('groups milestones chronologically and sorts timed stops before untimed', () => {
    const model = buildPocketItineraryModel(BASE_TRIP, {
      hasCashPool: true,
      cashPoolBalanceMinor: 14000,
      generatedDate: '2026-04-09',
    });

    assert.equal(model.totalDays, 3);
    assert.equal(model.totalMilestones, 3);
    assert.equal(model.totalPlannedMinor, 33500);
    assert.equal(model.bookingNotesCount, 2);
    assert.deepEqual(model.cities, ['Kyoto']);
    assert.equal(model.hasCashPool, true);
    assert.equal(model.cashPoolBalanceMinor, 14000);
    assert.equal(model.days.length, 2);

    assert.equal(model.days[0].dayNumber, 1);
    assert.deepEqual(
      model.days[0].items.map((i) => i.id),
      ['m3', 'm1'],
    );
    assert.equal(model.days[0].items[1].timeRangeLabel, '15:00–16:00');
    assert.equal(model.days[0].dayPlannedMinor, 33500);

    assert.equal(model.days[1].dayNumber, 2);
    assert.equal(model.days[1].items[0].timeRangeLabel, 'Anytime');
  });

  it('handles empty milestones gracefully', () => {
    const model = buildPocketItineraryModel({ ...BASE_TRIP, milestones: [] });
    assert.equal(model.totalMilestones, 0);
    assert.equal(model.days.length, 0);
    assert.equal(model.totalPlannedMinor, 0);
    assert.equal(model.bookingNotesCount, 0);
  });
});
