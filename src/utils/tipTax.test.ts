import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { computeTipTaxBreakdown, parseNonNegativePercent } from './tipTax';

describe('tipTax', () => {
  it('parses percentages safely and rejects out-of-range values', () => {
    assert.equal(parseNonNegativePercent(''), 0);
    assert.equal(parseNonNegativePercent('18%'), 18);
    assert.equal(parseNonNegativePercent('8.875'), 8.875);
    assert.equal(parseNonNegativePercent('-5'), null);
    assert.equal(parseNonNegativePercent('120'), null);
    assert.equal(parseNonNegativePercent('abc'), null);
  });

  it('computes pre-tax tip and tax percentages accurately', () => {
    const result = computeTipTaxBreakdown({
      subtotalInput: '100.00',
      taxMode: 'percent',
      taxInput: '8.5',
      tipMode: 'percent',
      tipInput: '18',
      tipOnPostTax: false,
      currency: 'USD',
      participantCount: 4,
    });
    assert.equal(result.isValid, true);
    assert.equal(result.subtotalMinor, 10000);
    assert.equal(result.taxMinor, 850);
    assert.equal(result.tipMinor, 1800);
    assert.equal(result.totalMinor, 12650);
    assert.equal(result.perPersonTotalMinor, 3163);
    assert.equal(result.effectiveTaxPercent, 8.5);
    assert.equal(result.effectiveTipPercent, 18);
  });

  it('computes post-tax tip when toggled', () => {
    const result = computeTipTaxBreakdown({
      subtotalInput: '100.00',
      taxMode: 'percent',
      taxInput: '8.5',
      tipMode: 'percent',
      tipInput: '18',
      tipOnPostTax: true,
      currency: 'USD',
      participantCount: 4,
    });
    assert.equal(result.isValid, true);
    assert.equal(result.taxMinor, 850);
    // 18% of 108.50 = 19.53
    assert.equal(result.tipMinor, 1953);
    assert.equal(result.totalMinor, 12803);
    assert.equal(result.perPersonTotalMinor, 3201);
  });

  it('supports fixed tax/tip amounts and zero-decimal currencies (JPY)', () => {
    const jpy = computeTipTaxBreakdown({
      subtotalInput: '10000',
      taxMode: 'percent',
      taxInput: '10',
      tipMode: 'amount',
      tipInput: '500',
      tipOnPostTax: false,
      currency: 'JPY',
      participantCount: 3,
    });
    assert.equal(jpy.isValid, true);
    assert.equal(jpy.subtotalMinor, 10000);
    assert.equal(jpy.taxMinor, 1000);
    assert.equal(jpy.tipMinor, 500);
    assert.equal(jpy.totalMinor, 11500);
    assert.equal(jpy.perPersonTotalMinor, 3833);
  });

  it('returns clear validation error for invalid inputs', () => {
    const badTax = computeTipTaxBreakdown({
      subtotalInput: '50.00',
      taxMode: 'percent',
      taxInput: '150',
      tipMode: 'percent',
      tipInput: '15',
      tipOnPostTax: false,
      currency: 'USD',
      participantCount: 2,
    });
    assert.equal(badTax.isValid, false);
    assert.match(badTax.error ?? '', /tax/i);
  });
});
