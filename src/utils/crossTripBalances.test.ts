import assert from 'node:assert/strict';
import test from 'node:test';
import type { TripLibraryState } from '../types/trip';
import {
  buildCrossTripReminderMessage,
  collectAvailableIdentityNames,
  computeCrossTripBalances,
} from './crossTripBalances.ts';

const SAMPLE_LIBRARY: TripLibraryState = {
  version: 1,
  activeTripId: 't1',
  trips: [
    {
      id: 't1',
      updatedAt: '2026-11-10T00:00:00Z',
      trip: {
        tripName: 'Kyoto Autumn',
        currency: 'USD',
        friends: [
          { id: 'f1', name: 'Maya' },
          { id: 'f2', name: 'Liam' },
          { id: 'f3', name: 'Priya' },
        ],
        memberProfiles: { 'uid-maya': 'f1' },
        expenses: [
          {
            id: 'e1',
            description: 'Townhouse',
            amountMinor: 30000,
            category: 'lodging',
            paidById: 'f1',
            participantIds: ['f1', 'f2', 'f3'],
            splitMode: 'equal',
            date: '2026-11-10',
          },
        ],
      },
    },
    {
      id: 't2',
      updatedAt: '2026-11-20T00:00:00Z',
      trip: {
        tripName: 'Lisbon Weekend',
        currency: 'USD',
        friends: [
          { id: 'a1', name: 'maya' }, // lower-case match check
          { id: 'a2', name: 'Liam' },
        ],
        expenses: [
          {
            id: 'e2',
            description: 'Hotel',
            amountMinor: 8000,
            category: 'lodging',
            paidById: 'a2',
            participantIds: ['a1', 'a2'],
            splitMode: 'equal',
            date: '2026-11-20',
          },
        ],
      },
    },
    {
      id: 't3',
      updatedAt: '2026-11-25T00:00:00Z',
      trip: {
        tripName: 'Tokyo Express',
        currency: 'JPY',
        isLocked: true,
        friends: [
          { id: 'j1', name: 'Maya' },
          { id: 'j2', name: 'Noah' },
        ],
        expenses: [
          {
            id: 'e3',
            description: 'Ramen',
            amountMinor: 4000,
            category: 'meals',
            paidById: 'j1',
            participantIds: ['j1', 'j2'],
            splitMode: 'equal',
            date: '2026-11-25',
          },
        ],
      },
    },
    {
      id: 't4',
      updatedAt: '2026-11-28T00:00:00Z',
      trip: {
        tripName: 'Solo Errands',
        currency: 'EUR',
        friends: [{ id: 's1', name: 'Elena' }],
        expenses: [],
      },
    },
  ],
};

test('collectAvailableIdentityNames deduplicates case-insensitively and sorts by trip count', () => {
  const options = collectAvailableIdentityNames(SAMPLE_LIBRARY);
  assert.equal(options[0].key, 'maya');
  assert.equal(options[0].tripCount, 3);
  assert.equal(options[1].key, 'liam');
  assert.equal(options[1].tripCount, 2);
});

test('computeCrossTripBalances aggregates net per counterparty and keeps currencies separate', () => {
  const result = computeCrossTripBalances(SAMPLE_LIBRARY, {
    currentUserUid: 'uid-maya',
    fallbackIdentityName: 'Maya',
    includeLocked: true,
  });

  assert.equal(result.matchedTripCount, 3);
  assert.equal(result.unclaimedTrips.length, 1);
  assert.equal(result.unclaimedTrips[0].tripId, 't4');

  // USD: Kyoto (Liam owes 100, Priya owes 100) + Lisbon (Maya owes Liam 40)
  // => owedToMe 200, iOwe 40, net +160
  const usd = result.totalsByCurrency.find((t) => t.currency === 'USD');
  assert.ok(usd);
  assert.equal(usd.owedToMeMinor, 20000);
  assert.equal(usd.iOweMinor, 4000);
  assert.equal(usd.netMinor, 16000);

  // JPY: Tokyo (Noah owes Maya 2000)
  const jpy = result.totalsByCurrency.find((t) => t.currency === 'JPY');
  assert.ok(jpy);
  assert.equal(jpy.owedToMeMinor, 2000);
  assert.equal(jpy.iOweMinor, 0);
  assert.equal(jpy.netMinor, 2000);

  // Liam net USD: owes 100 in Kyoto, owed 40 in Lisbon => net +60 to Maya
  const liam = result.counterparties.find((c) => c.key === 'liam');
  assert.ok(liam);
  assert.equal(liam.tripCount, 2);
  assert.equal(liam.byCurrency[0].netMinor, 6000);

  const reminder = buildCrossTripReminderMessage(liam, 'Maya');
  assert.match(reminder, /Kyoto Autumn/);
  assert.match(reminder, /Lisbon Weekend/);
  assert.match(reminder, /\$60\.00 to me/);
});

test('computeCrossTripBalances respects includeLocked: false', () => {
  const result = computeCrossTripBalances(SAMPLE_LIBRARY, {
    fallbackIdentityName: 'Maya',
    includeLocked: false,
  });
  assert.equal(result.totalTripCount, 3);
  assert.equal(result.totalsByCurrency.find((t) => t.currency === 'JPY'), undefined);
});
