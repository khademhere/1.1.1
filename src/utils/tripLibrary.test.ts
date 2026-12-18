import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addTripToLibrary,
  buildLibraryBackupDocument,
  buildTripBackupDocument,
  createInitialLibrary,
  createNewTripState,
  deleteTripFromLibrary,
  duplicateTripInLibrary,
  getActiveTripEntry,
  importTripsIntoLibrary,
  parseBackupJson,
  switchActiveTrip,
  updateActiveTrip,
} from './tripLibrary';

test('createInitialLibrary migrates legacy single-trip storage cleanly', () => {
  const legacyTrip = JSON.stringify({
    tripName: 'Lisbon Surf Week',
    currency: 'EUR',
    friends: [
      { id: 'f1', name: 'Ava' },
      { id: 'f2', name: 'Ben' },
    ],
    expenses: [
      {
        id: 'e1',
        description: 'Surfboard rental',
        amountMinor: 8000,
        category: 'other',
        paidById: 'f1',
        participantIds: ['f1', 'f2'],
        splitMode: 'equal',
        date: '2026-09-10',
      },
    ],
  });

  const library = createInitialLibrary(legacyTrip, null, '2026-09-15');
  assert.equal(library.trips.length, 1);
  assert.equal(getActiveTripEntry(library).trip.tripName, 'Lisbon Surf Week');
  assert.equal(getActiveTripEntry(library).trip.currency, 'EUR');
  assert.equal(getActiveTripEntry(library).trip.expenses.length, 1);
});

test('multi-trip creation, switching, duplicating, and deletion preserve isolated trip state', () => {
  let library = createInitialLibrary(null, null, '2026-11-18');
  const initialId = library.activeTripId;
  assert.equal(getActiveTripEntry(library).trip.tripName, 'Kyoto & Hakone Autumn Trip');

  const skiTrip = createNewTripState({
    tripName: 'Dolomites Ski Week',
    currency: 'EUR',
    startDate: '2027-01-10',
    endDate: '2027-01-17',
    budgetLimitMinor: 300000,
    friendNames: ['Maya', 'Liam', 'Chloe'],
  });

  const added = addTripToLibrary(library, skiTrip);
  library = added.library;
  assert.equal(library.trips.length, 2);
  assert.equal(library.activeTripId, added.entryId);
  assert.equal(getActiveTripEntry(library).trip.tripName, 'Dolomites Ski Week');

  // Switch back to Kyoto trip
  library = switchActiveTrip(library, initialId);
  assert.equal(getActiveTripEntry(library).trip.tripName, 'Kyoto & Hakone Autumn Trip');

  // Duplicate active trip
  const dup = duplicateTripInLibrary(library, initialId);
  assert.ok(dup);
  library = dup.library;
  assert.equal(library.trips.length, 3);
  assert.equal(
    getActiveTripEntry(library).trip.tripName,
    'Kyoto & Hakone Autumn Trip (Copy)',
  );

  // Update active trip without touching others
  library = updateActiveTrip(library, (t) => ({ ...t, tripName: 'Kyoto Spring' }));
  assert.equal(getActiveTripEntry(library).trip.tripName, 'Kyoto Spring');

  // Delete duplicate
  library = deleteTripFromLibrary(library, dup.entryId);
  assert.equal(library.trips.length, 2);
});

test('JSON backup export and import round-trip both single trips and full libraries', () => {
  let library = createInitialLibrary(null, null, '2026-11-18');
  const extraTrip = createNewTripState({
    tripName: 'Montreal Jazz Trip',
    currency: 'CAD',
    startDate: '2026-07-01',
    endDate: '2026-07-05',
    friendNames: ['Sam', 'Eli'],
  });
  library = addTripToLibrary(library, extraTrip).library;

  const singleBackup = JSON.stringify(
    buildTripBackupDocument(getActiveTripEntry(library)),
  );
  const parsedSingle = parseBackupJson(singleBackup);
  assert.equal(parsedSingle.ok, true);
  if (parsedSingle.ok) {
    assert.equal(parsedSingle.trips.length, 1);
    assert.equal(parsedSingle.trips[0].tripName, 'Montreal Jazz Trip');
  }

  const fullBackup = JSON.stringify(buildLibraryBackupDocument(library));
  const parsedFull = parseBackupJson(fullBackup);
  assert.equal(parsedFull.ok, true);
  if (parsedFull.ok) {
    assert.equal(parsedFull.trips.length, 2);
    const imported = importTripsIntoLibrary(library, parsedFull.trips);
    assert.equal(imported.importedCount, 2);
    assert.equal(imported.library.trips.length, 4);
  }

  const badResult = parseBackupJson('{not json');
  assert.equal(badResult.ok, false);
});
