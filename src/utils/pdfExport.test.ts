import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoTrip } from '../data/demoTrip';
import {
  computeCategoryBreakdown,
  computeMinimumTransfers,
  computePersonBalances,
} from './settlement';
import {
  buildPdfFilename,
  buildPdfReportModel,
  createTripLedgerPdfDocument,
  formatPdfCurrency,
  sanitizePdfText,
} from './pdfExport';

test('buildPdfFilename and sanitizePdfText produce clean ASCII filenames and text', () => {
  assert.equal(
    buildPdfFilename('Kyoto & Hakone Autumn Trip'),
    'kyoto-hakone-autumn-trip-ledger.pdf',
  );
  assert.equal(
    sanitizePdfText('Shinkansen Tokyo → Kyoto — Day 1'),
    'Shinkansen Tokyo -> Kyoto - Day 1',
  );
  assert.equal(formatPdfCurrency(205500, 'USD'), '$2,055.00');
  assert.equal(formatPdfCurrency(-35200, 'USD'), '-$352.00');
  assert.equal(formatPdfCurrency(16204, 'JPY'), 'JPY 16,204');
});

test('buildPdfReportModel populates balances, transfers, categories, and ledger rows accurately', () => {
  const trip = createDemoTrip();
  const balances = computePersonBalances(trip.friends, trip.expenses);
  const transfers = computeMinimumTransfers(balances);
  const categories = computeCategoryBreakdown(trip.expenses);

  const model = buildPdfReportModel(
    trip,
    balances,
    transfers,
    categories,
    '2026-12-16',
  );

  assert.equal(model.filename, 'kyoto-hakone-autumn-trip-ledger.pdf');
  assert.equal(model.totalSpendFormatted, '$2,055.00');
  assert.equal(model.avgPerPersonFormatted, '$513.75');
  assert.equal(model.receiptCount, 8);
  assert.equal(model.transferCount, 3);
  assert.equal(model.categoryRows.length, 4);
  assert.equal(model.balanceRows.length, 4);
  assert.equal(model.transferRows.length, 3);
  assert.equal(model.receiptRows.length, 8);
});

test('createTripLedgerPdfDocument produces a valid multi-section PDF binary', () => {
  const trip = createDemoTrip();
  // Include a settlement record to exercise Section 5 as well
  trip.expenses.unshift({
    id: 'settle-test',
    description: 'Settlement: Priya → Maya (Zelle)',
    amountMinor: 35200,
    category: 'other',
    paidById: 'f-priya',
    participantIds: ['f-maya'],
    splitMode: 'equal',
    date: '2026-12-16',
    isSettlement: true,
    settlementMethod: 'Zelle',
    settlementReference: 'WF-20261216-Z3P2',
  });

  const balances = computePersonBalances(trip.friends, trip.expenses);
  const transfers = computeMinimumTransfers(balances);
  const categories = computeCategoryBreakdown(trip.expenses);

  const { doc, model } = createTripLedgerPdfDocument(
    trip,
    balances,
    transfers,
    categories,
    '2026-12-16',
  );

  assert.equal(model.settlementRows.length, 1);
  const pdfArrayBuffer = doc.output('arraybuffer');
  const header = Buffer.from(pdfArrayBuffer.slice(0, 8)).toString('ascii');
  assert.ok(header.startsWith('%PDF-1.'), `Expected valid PDF header, got ${header}`);
  assert.ok(pdfArrayBuffer.byteLength > 2500);
});
