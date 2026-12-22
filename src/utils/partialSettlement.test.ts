import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPartialSettlementNote,
  computePartialSettlementPreview,
  computePresetAmounts,
  isPartialSettlementNote,
} from './partialSettlement';

test('computePresetAmounts computes 25%, 50%, 75%, and Full rounded presets', () => {
  const presets = computePresetAmounts(10000);
  assert.deepEqual(
    presets.map((p) => [p.label, p.amountMinor, p.isFull]),
    [
      ['25%', 2500, false],
      ['50%', 5000, false],
      ['75%', 7500, false],
      ['Full', 10000, true],
    ],
  );
  assert.deepEqual(computePresetAmounts(0), []);
});

test('computePartialSettlementPreview handles valid partial, full, and invalid amounts', () => {
  const partial = computePartialSettlementPreview(10000, 4000, 'USD');
  assert.equal(partial.valid, true);
  assert.equal(partial.isPartial, true);
  assert.equal(partial.isFull, false);
  assert.equal(partial.remainingMinor, 6000);
  assert.equal(partial.percentPaid, 40);

  const full = computePartialSettlementPreview(10000, 10000, 'USD');
  assert.equal(full.valid, true);
  assert.equal(full.isPartial, false);
  assert.equal(full.isFull, true);
  assert.equal(full.remainingMinor, 0);
  assert.equal(full.percentPaid, 100);

  const zero = computePartialSettlementPreview(10000, 0, 'USD');
  assert.equal(zero.valid, false);
  assert.ok(zero.error);

  const over = computePartialSettlementPreview(10000, 12000, 'USD');
  assert.equal(over.valid, false);
  assert.match(over.error ?? '', /exceed/i);

  const missing = computePartialSettlementPreview(10000, null, 'USD');
  assert.equal(missing.valid, false);
});

test('buildPartialSettlementNote formats partial note and leaves full payment note untouched', () => {
  const partialNote = buildPartialSettlementNote('First installment', 5000, 10000, 'USD');
  assert.ok(partialNote?.includes('First installment'));
  assert.ok(partialNote?.includes('$50.00 of $100.00'));
  assert.ok(partialNote?.includes('$50.00 left'));
  assert.equal(isPartialSettlementNote(partialNote), true);

  const autoNote = buildPartialSettlementNote(undefined, 2500, 10000, 'USD');
  assert.ok(autoNote?.startsWith('Partial payment'));
  assert.equal(isPartialSettlementNote(autoNote), true);

  const fullNote = buildPartialSettlementNote('All set', 10000, 10000, 'USD');
  assert.equal(fullNote, 'All set');
  assert.equal(isPartialSettlementNote(fullNote), false);

  assert.equal(buildPartialSettlementNote(undefined, 10000, 10000, 'USD'), undefined);
});
