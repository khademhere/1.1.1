import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computePercentageShares,
  computeWeightedShares,
  distributeEvenPercentages,
  formatPercentageSummary,
  formatWeightedSummary,
  parseSplitPercentage,
  parseSplitWeight,
} from './weightedSplit';

test('computeWeightedShares allocates exact proportional minor units', () => {
  const shares = computeWeightedShares(
    12000,
    ['maya', 'liam', 'priya'],
    { maya: 2, liam: 1, priya: 1 },
    ['maya', 'liam', 'priya', 'noah'],
  );
  assert.deepEqual(shares, {
    maya: 6000,
    liam: 3000,
    priya: 3000,
  });
});

test('computeWeightedShares handles decimal weights and indivisible pennies cleanly', () => {
  const shares = computeWeightedShares(
    1000,
    ['maya', 'liam', 'priya'],
    { maya: 1.5, liam: 1, priya: 0.5 },
    ['maya', 'liam', 'priya'],
  );
  assert.ok(shares);
  assert.equal(shares.maya, 500);
  // 1/3 of 1000 = 333.33, 0.5/3 = 166.67 -> largest remainder gives 167 to priya
  assert.equal(shares.liam + shares.priya + shares.maya, 1000);
});

test('computeWeightedShares returns null when any participant weight is missing or zero', () => {
  const shares = computeWeightedShares(
    1000,
    ['maya', 'liam'],
    { maya: 2, liam: 0 },
    ['maya', 'liam'],
  );
  assert.equal(shares, null);
});

test('computePercentageShares allocates exact shares when percentages sum to 100', () => {
  const shares = computePercentageShares(
    10000,
    ['maya', 'liam', 'priya'],
    { maya: 50, liam: 30, priya: 20 },
    ['maya', 'liam', 'priya'],
  );
  assert.deepEqual(shares, {
    maya: 5000,
    liam: 3000,
    priya: 2000,
  });
});

test('computePercentageShares supports 33.33/33.33/33.34 and rejects non-100 sums', () => {
  const valid = computePercentageShares(
    1000,
    ['maya', 'liam', 'priya'],
    { maya: 33.33, liam: 33.33, priya: 33.34 },
    ['maya', 'liam', 'priya'],
  );
  assert.ok(valid);
  assert.equal(valid.maya + valid.liam + valid.priya, 1000);

  const invalid = computePercentageShares(
    1000,
    ['maya', 'liam'],
    { maya: 60, liam: 30 },
    ['maya', 'liam'],
  );
  assert.equal(invalid, null);
});

test('distributeEvenPercentages sums strictly to 100.00', () => {
  const even3 = distributeEvenPercentages(['a', 'b', 'c']);
  assert.deepEqual(even3, { a: 33.34, b: 33.33, c: 33.33 });
  const sum = Object.values(even3).reduce((acc, v) => acc + v, 0);
  assert.ok(Math.abs(sum - 100) < 0.001);
});

test('parse helpers and summary formatters validate inputs cleanly', () => {
  assert.equal(parseSplitWeight('2.5'), 2.5);
  assert.equal(parseSplitWeight('0'), null);
  assert.equal(parseSplitPercentage('45.5%'), 45.5);
  assert.equal(parseSplitPercentage('105'), null);

  const map = new Map([
    ['maya', 'Maya'],
    ['liam', 'Liam'],
  ]);
  assert.equal(
    formatWeightedSummary(['maya', 'liam'], { maya: 2, liam: 1 }, map),
    'Weighted (Maya 2x, Liam 1x)',
  );
  assert.equal(
    formatPercentageSummary(['maya', 'liam'], { maya: 60, liam: 40 }, map),
    'Split (Maya 60%, Liam 40%)',
  );
});
