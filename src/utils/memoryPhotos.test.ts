import assert from 'node:assert/strict';
import test from 'node:test';
import type { Friend, TripMemoryPhoto, TripMilestone } from '../types/trip';
import {
  buildMemoryPhotoFilename,
  computeGallerySummary,
  filterMemoryPhotos,
  normalizeMemoryPhotos,
  pruneDeletedMilestoneFromPhotos,
  unassignDeletedFriendFromPhotos,
} from './memoryPhotos';

const VALID_TINY_PNG =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==';

const friends: Friend[] = [
  { id: 'f-maya', name: 'Maya' },
  { id: 'f-liam', name: 'Liam' },
];

const milestones: TripMilestone[] = [
  {
    id: 'ms-1',
    date: '2026-11-14',
    title: 'Shinkansen departs Tokyo Station',
    kind: 'departure',
    location: 'Tokyo -> Kyoto',
  },
  {
    id: 'ms-2',
    date: '2026-11-16',
    title: 'Arashiyama Bamboo Grove cycling',
    kind: 'activity',
    location: 'Arashiyama',
  },
];

const samplePhotos: TripMemoryPhoto[] = [
  {
    id: 'mem-2',
    date: '2026-11-16',
    milestoneId: 'ms-2',
    caption: 'Early morning ride through bamboo trail',
    uploadedById: 'f-liam',
    photoDataUrl: VALID_TINY_PNG,
    createdAt: '2026-11-16T09:10:00Z',
  },
  {
    id: 'mem-1',
    date: '2026-11-14',
    milestoneId: 'ms-1',
    caption: 'Mt. Fuji view from Shinkansen window',
    uploadedById: 'f-maya',
    photoDataUrl: VALID_TINY_PNG,
    createdAt: '2026-11-14T10:30:00Z',
  },
  {
    id: 'mem-3',
    date: '2026-11-15',
    caption: 'Lanterns along Pontocho Alley',
    uploadedById: 'f-maya',
    photoDataUrl: VALID_TINY_PNG,
    createdAt: '2026-11-15T20:00:00Z',
  },
];

test('normalizeMemoryPhotos retains valid entries and drops invalid dates or image payloads', () => {
  const result = normalizeMemoryPhotos([
    samplePhotos[0],
    { ...samplePhotos[1], date: 'invalid-date' },
    { ...samplePhotos[2], photoDataUrl: 'https://example.com/nope.jpg' },
    null,
  ]);
  assert.equal(result.length, 1);
  assert.equal(result[0].id, 'mem-2');
});

test('filterMemoryPhotos sorts chronologically and filters by date, milestone, and search query', () => {
  const allSorted = filterMemoryPhotos(samplePhotos, { milestones, friends });
  assert.deepEqual(
    allSorted.map((p) => p.id),
    ['mem-1', 'mem-3', 'mem-2'],
  );

  const byDay = filterMemoryPhotos(samplePhotos, {
    dateFilter: '2026-11-16',
    milestones,
    friends,
  });
  assert.deepEqual(
    byDay.map((p) => p.id),
    ['mem-2'],
  );

  const byMilestone = filterMemoryPhotos(samplePhotos, {
    milestoneIdFilter: 'ms-1',
    milestones,
    friends,
  });
  assert.deepEqual(
    byMilestone.map((p) => p.id),
    ['mem-1'],
  );

  const unlinkedOnly = filterMemoryPhotos(samplePhotos, {
    milestoneIdFilter: 'unlinked',
    milestones,
    friends,
  });
  assert.deepEqual(
    unlinkedOnly.map((p) => p.id),
    ['mem-3'],
  );

  const bySearch = filterMemoryPhotos(samplePhotos, {
    query: 'arashiyama',
    milestones,
    friends,
  });
  assert.deepEqual(
    bySearch.map((p) => p.id),
    ['mem-2'],
  );

  const byMember = filterMemoryPhotos(samplePhotos, {
    query: 'liam',
    milestones,
    friends,
  });
  assert.deepEqual(
    byMember.map((p) => p.id),
    ['mem-2'],
  );
});

test('computeGallerySummary, milestone/friend cleanup, and download filenames work cleanly', () => {
  const summary = computeGallerySummary(samplePhotos);
  assert.deepEqual(summary, {
    totalCount: 3,
    dayCount: 3,
    linkedMilestoneCount: 2,
  });

  const prunedMs = pruneDeletedMilestoneFromPhotos(samplePhotos, 'ms-1');
  assert.equal(prunedMs.find((p) => p.id === 'mem-1')?.milestoneId, undefined);
  assert.equal(prunedMs.find((p) => p.id === 'mem-2')?.milestoneId, 'ms-2');

  const prunedFriend = unassignDeletedFriendFromPhotos(samplePhotos, 'f-maya');
  assert.equal(prunedFriend.find((p) => p.id === 'mem-1')?.uploadedById, undefined);
  assert.equal(prunedFriend.find((p) => p.id === 'mem-2')?.uploadedById, 'f-liam');

  assert.equal(
    buildMemoryPhotoFilename(samplePhotos[1]),
    '2026-11-14-mt-fuji-view-from-shinkansen-window.jpg',
  );
});
