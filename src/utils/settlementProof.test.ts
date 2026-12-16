import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildProofDownloadFilename,
  buildSettlementDescription,
  buildSettlementReceiptLines,
  generateSettlementReferenceId,
} from './settlementProof';

test('generateSettlementReferenceId formats clean uppercase reference codes from ISO dates', () => {
  const ref = generateSettlementReferenceId('2026-11-18', 'ab9z');
  assert.equal(ref, 'WF-20261118-AB9Z');

  const padded = generateSettlementReferenceId('2026-11-18', 'x-1');
  assert.equal(padded, 'WF-20261118-X100');
});

test('buildSettlementDescription includes optional payment method without breaking transfer format', () => {
  assert.equal(
    buildSettlementDescription('Priya', 'Maya'),
    'Settlement: Priya → Maya',
  );
  assert.equal(
    buildSettlementDescription('Priya', 'Maya', 'Venmo'),
    'Settlement: Priya → Maya (Venmo)',
  );
});

test('buildProofDownloadFilename produces safe slugified PNG filename', () => {
  assert.equal(
    buildProofDownloadFilename('Priya Patel', 'Maya Lin', '2026-11-18'),
    'settlement-priya-patel-to-maya-lin-2026-11-18.png',
  );
});

test('buildSettlementReceiptLines constructs complete receipt rows and omits empty notes', () => {
  const rowsWithoutNote = buildSettlementReceiptLines({
    tripName: 'Kyoto & Hakone Autumn Trip',
    fromName: 'Priya',
    toName: 'Maya',
    amountFormatted: '$352.00',
    method: 'Venmo',
    referenceId: 'WF-20261118-K92A',
    date: '2026-11-18',
  });
  assert.equal(rowsWithoutNote.length, 6);
  assert.deepEqual(rowsWithoutNote[0], { label: 'Paid By', value: 'Priya' });
  assert.deepEqual(rowsWithoutNote[2], { label: 'Payment Method', value: 'Venmo' });

  const rowsWithNote = buildSettlementReceiptLines({
    tripName: 'Kyoto & Hakone Autumn Trip',
    fromName: 'Priya',
    toName: 'Maya',
    amountFormatted: '$352.00',
    method: 'Zelle',
    referenceId: 'WF-20261118-K92A',
    date: '2026-11-18',
    note: 'Hotel + Izakaya split',
  });
  assert.equal(rowsWithNote.length, 7);
  assert.deepEqual(rowsWithNote[6], {
    label: 'Note',
    value: 'Hotel + Izakaya split',
  });
});
