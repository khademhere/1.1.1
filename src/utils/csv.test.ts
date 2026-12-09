import test from 'node:test';
import assert from 'node:assert/strict';
import type { TripState } from '../types/trip';
import { buildCsvFilename, buildExpensesCsv, escapeCsvField } from './csv';

test('escapeCsvField quotes special characters and neutralizes spreadsheet formulas', () => {
  assert.equal(escapeCsvField('Dinner, Kyoto'), '"Dinner, Kyoto"');
  assert.equal(escapeCsvField('Say "Hi"'), '"Say ""Hi"""');
  assert.equal(escapeCsvField('=SUM(A1:A2)'), "'=SUM(A1:A2)");
  assert.equal(escapeCsvField('+100'), "'+100");
  assert.equal(escapeCsvField('42.50', false), '42.50');
});

test('buildCsvFilename creates clean lowercase hyphenated filename', () => {
  assert.equal(
    buildCsvFilename('Kyoto & Hakone Autumn Trip'),
    'kyoto-hakone-autumn-trip-expenses.csv',
  );
  assert.equal(buildCsvFilename('   '), 'trip-expenses.csv');
});

test('buildExpensesCsv exports headers, expenses, settlements, and exact per-person shares', () => {
  const trip: TripState = {
    tripName: 'Weekend Trip',
    currency: 'USD',
    friends: [
      { id: 'f1', name: 'Maya' },
      { id: 'f2', name: 'Liam' },
      { id: 'f3', name: 'Priya' },
    ],
    expenses: [
      {
        id: 'e1',
        description: 'Cabin, Lake View',
        amountMinor: 10000,
        category: 'lodging',
        paidById: 'f1',
        participantIds: ['f1', 'f2', 'f3'],
        splitMode: 'equal',
        date: '2026-11-18',
        tags: ['Excursions', 'Lake Stay'],
      },
      {
        id: 's1',
        description: 'Settlement: Liam -> Maya',
        amountMinor: 3333,
        category: 'other',
        paidById: 'f2',
        participantIds: ['f1'],
        splitMode: 'equal',
        date: '2026-11-19',
        isSettlement: true,
      },
    ],
  };

  const csv = buildExpensesCsv(trip);
  const lines = csv.split('\r\n');
  assert.equal(lines.length, 3);
  assert.equal(
    lines[0],
    'Date,Type,Description,Category,Tags,Paid By,Currency,Amount,Split Mode,Participants,Maya Share,Liam Share,Priya Share',
  );
  // Sorted descending by date: settlement 2026-11-19 first, then cabin 2026-11-18
  assert.equal(
    lines[1],
    '2026-11-19,Settlement,Settlement: Liam -> Maya,Settlement,,Liam,USD,33.33,Equal,Maya,33.33,0.00,0.00',
  );
  assert.equal(
    lines[2],
    '2026-11-18,Expense,"Cabin, Lake View",Lodging,Excursions; Lake Stay,Maya,USD,100.00,Equal,Maya; Liam; Priya,33.34,33.33,33.33',
  );
});
