import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeTravelerBudgetStatus,
  sanitizeTravelerBudgetCapMinor,
} from './travelerBudget';

test('sanitizeTravelerBudgetCapMinor validates positive finite integers', () => {
  assert.equal(sanitizeTravelerBudgetCapMinor(50000), 50000);
  assert.equal(sanitizeTravelerBudgetCapMinor(49999.7), 50000);
  assert.equal(sanitizeTravelerBudgetCapMinor(0), undefined);
  assert.equal(sanitizeTravelerBudgetCapMinor(-100), undefined);
  assert.equal(sanitizeTravelerBudgetCapMinor(Number.NaN), undefined);
  assert.equal(sanitizeTravelerBudgetCapMinor('500'), undefined);
});

test('computeTravelerBudgetStatus classifies ok, warning, over, and none levels', () => {
  const none = computeTravelerBudgetStatus(30000, undefined);
  assert.equal(none.hasCap, false);
  assert.equal(none.level, 'none');

  const ok = computeTravelerBudgetStatus(30000, 60000);
  assert.equal(ok.level, 'ok');
  assert.equal(ok.percentUsed, 50);
  assert.equal(ok.remainingMinor, 30000);
  assert.equal(ok.overByMinor, 0);

  const warning = computeTravelerBudgetStatus(48000, 60000);
  assert.equal(warning.level, 'warning');
  assert.equal(warning.percentUsed, 80);
  assert.equal(warning.remainingMinor, 12000);

  const over = computeTravelerBudgetStatus(70000, 60000);
  assert.equal(over.level, 'over');
  assert.equal(over.percentUsed, 117);
  assert.equal(over.barPercent, 100);
  assert.equal(over.overByMinor, 10000);
  assert.equal(over.remainingMinor, -10000);
});
