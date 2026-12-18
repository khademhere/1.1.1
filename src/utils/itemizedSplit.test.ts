import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeItemizedSplit,
  distributeLargestRemainder,
  formatItemizedSummary,
} from './itemizedSplit';

const friendOrder = ['f-maya', 'f-liam', 'f-priya', 'f-noah'];

test('distributeLargestRemainder guarantees exact sum on indivisible amounts', () => {
  const shares = distributeLargestRemainder(1000, [1, 1, 1]);
  assert.deepEqual(shares, [334, 333, 333]);
  assert.equal(shares.reduce((a, b) => a + b, 0), 1000);
});

test('computeItemizedSplit allocates tax and tip proportionally to item subtotals', () => {
  // Maya & Liam split $36.00 Ramen ($18 each); Priya & Noah split $24.00 Skewers ($12 each)
  // Subtotal = $60.00. Tax = $6.00 (10%), Tip = $12.00 (20%) => Total = $78.00
  // Maya/Liam: 18 + 1.80 + 3.60 = $23.40 (2340)
  // Priya/Noah: 12 + 1.20 + 2.40 = $15.60 (1560)
  const result = computeItemizedSplit({
    lineItems: [
      {
        id: 'li-1',
        label: 'Ramen Bowls',
        amountMinor: 3600,
        participantIds: ['f-maya', 'f-liam'],
      },
      {
        id: 'li-2',
        label: 'Wagyu Skewers',
        amountMinor: 2400,
        participantIds: ['f-priya', 'f-noah'],
      },
    ],
    taxMinor: 600,
    tipMinor: 1200,
    friendOrderIds: friendOrder,
  });

  assert.equal(result.validItemCount, 2);
  assert.equal(result.subtotalReceiptMinor, 6000);
  assert.equal(result.totalReceiptMinor, 7800);
  assert.equal(result.totalBaseMinor, 7800);
  assert.deepEqual(result.perPersonBaseSharesMinor, {
    'f-maya': 2340,
    'f-liam': 2340,
    'f-priya': 1560,
    'f-noah': 1560,
  });
});

test('computeItemizedSplit converts foreign receipt currency and preserves exact base share sum', () => {
  // 5000 JPY subtotal + 500 JPY tax + 500 JPY tip = 6000 JPY at 0.0067 USD/JPY = $40.20 (4020 cents)
  const result = computeItemizedSplit({
    lineItems: [
      {
        id: 'li-1',
        label: 'Sushi Platter',
        amountMinor: 3000,
        participantIds: ['f-maya', 'f-liam', 'f-priya'],
      },
      {
        id: 'li-2',
        label: 'Sake Flight',
        amountMinor: 2000,
        participantIds: ['f-liam', 'f-noah'],
      },
    ],
    taxMinor: 500,
    tipMinor: 500,
    friendOrderIds: friendOrder,
    receiptCurrency: 'JPY',
    baseCurrency: 'USD',
    exchangeRate: 0.0067,
  });

  assert.equal(result.totalReceiptMinor, 6000);
  assert.equal(result.totalBaseMinor, 4020);
  const baseSum = Object.values(result.perPersonBaseSharesMinor).reduce(
    (acc, v) => acc + v,
    0,
  );
  assert.equal(baseSum, result.totalBaseMinor);
});

test('formatItemizedSummary produces clean human-readable labels', () => {
  assert.equal(
    formatItemizedSummary(
      [
        { id: '1', label: 'Pizza', amountMinor: 2000, participantIds: ['f-maya'] },
        { id: '2', label: 'Drinks', amountMinor: 1000, participantIds: ['f-liam'] },
      ],
      300,
      500,
    ),
    'Itemized (2 items + tax & tip)',
  );
});
