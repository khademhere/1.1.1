import assert from 'node:assert/strict';
import test from 'node:test';
import {
  computeBudgetStatus,
  formatBudgetPercent,
  getBudgetAlertCopy,
  sanitizeBudgetLimitMinor,
} from './budget.ts';

test('computeBudgetStatus returns level "none" when limit is unset or non-positive', () => {
  for (const invalid of [undefined, null, 0, -5000, Number.NaN]) {
    const status = computeBudgetStatus(125000, invalid);
    assert.equal(status.hasLimit, false);
    assert.equal(status.level, 'none');
    assert.equal(status.barPercent, 0);
    assert.equal(getBudgetAlertCopy(status, 'USD'), null);
  }
  assert.equal(sanitizeBudgetLimitMinor(240000.4), 240000);
  assert.equal(sanitizeBudgetLimitMinor(0), undefined);
});

test('computeBudgetStatus distinguishes healthy (<80%), warning (>=80%), and exceeded (>=100%)', () => {
  // 79.9% => healthy (1919 of 2400 = 79.958%, strictly < 80%)
  const below80 = computeBudgetStatus(191900, 240000);
  assert.equal(below80.hasLimit, true);
  assert.equal(below80.level, 'healthy');
  assert.equal(below80.remainingMinor, 48100);
  assert.equal(below80.overageMinor, 0);
  assert.equal(getBudgetAlertCopy(below80, 'USD'), null);

  // Exact 80.0% boundary => warning
  const exact80 = computeBudgetStatus(192000, 240000);
  assert.equal(exact80.level, 'warning');
  assert.equal(exact80.percentUsed, 80);
  assert.equal(formatBudgetPercent(exact80.percentUsed), '80%');
  const warningCopy = getBudgetAlertCopy(exact80, 'USD');
  assert.ok(warningCopy);
  assert.equal(warningCopy.level, 'warning');
  assert.match(warningCopy.title, /80% budget threshold reached/);
  assert.match(warningCopy.detail, /\$480\.00 remaining/);

  // 85.6% (demo trip spend $2,055 / $2,400) => warning
  const demoStatus = computeBudgetStatus(205500, 240000);
  assert.equal(demoStatus.level, 'warning');
  assert.equal(demoStatus.percentUsed, 85.6);
  assert.equal(formatBudgetPercent(demoStatus.percentUsed), '85.6%');

  // Exact 100.0% boundary => exceeded (cap reached)
  const exact100 = computeBudgetStatus(240000, 240000);
  assert.equal(exact100.level, 'exceeded');
  assert.equal(exact100.barPercent, 100);
  assert.equal(exact100.overageMinor, 0);
  const reachedCopy = getBudgetAlertCopy(exact100, 'USD');
  assert.ok(reachedCopy);
  assert.equal(reachedCopy.level, 'exceeded');
  assert.match(reachedCopy.title, /100% budget limit reached/);

  // 115.0% => exceeded with clamped barPercent and positive overage
  const over100 = computeBudgetStatus(276000, 240000);
  assert.equal(over100.level, 'exceeded');
  assert.equal(over100.percentUsed, 115);
  assert.equal(over100.barPercent, 100);
  assert.equal(over100.overageMinor, 36000);
  assert.equal(over100.remainingMinor, -36000);
  const exceededCopy = getBudgetAlertCopy(over100, 'USD');
  assert.ok(exceededCopy);
  assert.match(exceededCopy.title, /100% budget limit exceeded/);
  assert.match(exceededCopy.detail, /\$360\.00 over/);
});

test('getBudgetAlertCopy formats JPY without decimals', () => {
  const jpyOver = computeBudgetStatus(325000, 300000);
  assert.equal(jpyOver.level, 'exceeded');
  const copy = getBudgetAlertCopy(jpyOver, 'JPY');
  assert.ok(copy);
  assert.match(copy.detail, /¥25,000 over the ¥300,000/);
});
