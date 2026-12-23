import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  buildPhotoDownloadFilename,
  buildUnifiedPhotoGallery,
  computeGalleryCounts,
  filterPhotoGallery,
} from './photoGallery';
import type { Expense, Friend, TripMemoryPhoto } from '../types/trip';

const FRIENDS: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
];

const SAMPLE_IMG = 'data:image/jpeg;base64,/9j/4AAQSkZJRgABAQEASABIAAD/';

const EXPENSES: Expense[] = [
  {
    id: 'exp-1',
    description: 'Ramen dinner',
    amountMinor: 4800,
    category: 'meals',
    paidById: 'f1',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    date: '2026-06-02',
    photoDataUrl: SAMPLE_IMG,
    location: { label: 'Ichiran', city: 'Kyoto' },
  },
  {
    id: 'exp-2',
    description: 'Maya settled Liam',
    amountMinor: 2400,
    category: 'other',
    paidById: 'f2',
    participantIds: ['f1'],
    splitMode: 'equal',
    date: '2026-06-04',
    isSettlement: true,
    settlementMethod: 'Venmo',
    photoDataUrl: SAMPLE_IMG,
  },
  {
    id: 'exp-no-photo',
    description: 'Bus ticket',
    amountMinor: 500,
    category: 'transit',
    paidById: 'f1',
    participantIds: ['f1', 'f2'],
    splitMode: 'equal',
    date: '2026-06-01',
  },
];

const MEMORIES: TripMemoryPhoto[] = [
  {
    id: 'mem-1',
    date: '2026-06-03',
    caption: 'Bamboo Grove walk',
    uploadedById: 'f2',
    photoDataUrl: 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
    createdAt: '2026-06-03T14:00:00Z',
  },
];

describe('photoGallery utilities', () => {
  it('combines receipts, settlement proofs, and memories newest-first', () => {
    const gallery = buildUnifiedPhotoGallery(EXPENSES, MEMORIES, FRIENDS, 'USD');
    assert.equal(gallery.length, 3);
    assert.deepEqual(
      gallery.map((g) => g.kind),
      ['settlement', 'memory', 'receipt'],
    );
    assert.equal(gallery[0].subtitle, 'Settlement via Venmo');
    assert.equal(gallery[1].uploaderName, 'Liam');
    assert.equal(gallery[2].subtitle, 'Kyoto');
    assert.equal(gallery[2].amountMinor, 4800);
  });

  it('computes accurate counts per photo kind', () => {
    const gallery = buildUnifiedPhotoGallery(EXPENSES, MEMORIES, FRIENDS, 'USD');
    assert.deepEqual(computeGalleryCounts(gallery), {
      all: 3,
      receipt: 1,
      settlement: 1,
      memory: 1,
    });
  });

  it('filters by kind and search query case-insensitively', () => {
    const gallery = buildUnifiedPhotoGallery(EXPENSES, MEMORIES, FRIENDS, 'USD');
    assert.equal(filterPhotoGallery(gallery, 'receipt', '').length, 1);
    assert.equal(filterPhotoGallery(gallery, 'all', 'bamboo').length, 1);
    assert.equal(filterPhotoGallery(gallery, 'all', 'kyoto')[0].sourceId, 'exp-1');
    assert.equal(filterPhotoGallery(gallery, 'memory', 'venmo').length, 0);
  });

  it('builds safe download filenames matching mime type', () => {
    const gallery = buildUnifiedPhotoGallery(EXPENSES, MEMORIES, FRIENDS, 'USD');
    assert.equal(
      buildPhotoDownloadFilename(gallery[1]),
      '2026-06-03-memory-bamboo-grove-walk.png',
    );
    assert.equal(
      buildPhotoDownloadFilename(gallery[2]),
      '2026-06-02-receipt-ramen-dinner.jpg',
    );
  });
});
