import assert from 'node:assert/strict';
import test from 'node:test';
import type { Friend } from '../types/trip';
import {
  computeFriendStayNights,
  computeNightsBetween,
  computeStayNightWeights,
  formatStayRangeLabel,
  normalizeFriendStayDates,
} from './stayProration';
import { computeWeightedShares } from './weightedSplit';

test('normalizeFriendStayDates validates YYYY-MM-DD and clamps inverted ranges', () => {
  assert.deepEqual(normalizeFriendStayDates('2026-11-14', '2026-11-18'), {
    arrivalDate: '2026-11-14',
    departureDate: '2026-11-18',
  });
  assert.deepEqual(normalizeFriendStayDates('2026-11-20', '2026-11-16'), {
    arrivalDate: '2026-11-20',
    departureDate: '2026-11-20',
  });
  assert.deepEqual(normalizeFriendStayDates('not-a-date', '2026-02-31'), {});
});

test('computeStayNightWeights prorates lodging accurately and excludes non-overlapping travelers', () => {
  const friends: Friend[] = [
    { id: 'maya', name: 'Maya' }, // full stay: Nov 14-18 = 4 nights
    { id: 'liam', name: 'Liam', arrivalDate: '2026-11-15', departureDate: '2026-11-18' }, // 3 nights
    { id: 'priya', name: 'Priya', arrivalDate: '2026-11-14', departureDate: '2026-11-15' }, // 1 night
    { id: 'noah', name: 'Noah', arrivalDate: '2026-11-19', departureDate: '2026-11-22' }, // 0 overlapping nights
  ];

  assert.equal(computeNightsBetween('2026-11-14', '2026-11-18'), 4);
  assert.equal(computeFriendStayNights(friends[1], '2026-11-14', '2026-11-18'), 3);

  const proration = computeStayNightWeights(friends, '2026-11-14', '2026-11-18');
  assert.equal(proration.hasCustomStayDates, true);
  assert.equal(proration.totalNights, 8);
  assert.deepEqual(proration.includedParticipantIds, ['maya', 'liam', 'priya']);
  assert.deepEqual(proration.excludedParticipantIds, ['noah']);
  assert.deepEqual(proration.weights, { maya: 4, liam: 3, priya: 1 });

  // $800 lodging split across 8 traveler-nights -> $100/night
  const shares = computeWeightedShares(
    80000,
    proration.includedParticipantIds,
    proration.weights,
    friends.map((f) => f.id),
  );
  assert.deepEqual(shares, { maya: 40000, liam: 30000, priya: 10000 });
});

test('formatStayRangeLabel returns compact range only for custom stay dates', () => {
  assert.equal(formatStayRangeLabel({}, '2026-11-14', '2026-11-18'), null);
  assert.equal(
    formatStayRangeLabel(
      { arrivalDate: '2026-11-15', departureDate: '2026-11-18' },
      '2026-11-14',
      '2026-11-18',
    ),
    'Nov 15 – Nov 18 (3 nights)',
  );
});
