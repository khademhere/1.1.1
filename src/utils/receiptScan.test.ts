import assert from 'node:assert/strict';
import test from 'node:test';
import {
  formatExtractedAmountInput,
  isValidIsoDate,
  parseScannedReceiptJson,
  validateScanReceiptPayload,
} from './receiptScan';

test('validateScanReceiptPayload accepts valid JPEG/PNG payloads and strips data URL prefix', () => {
  const sampleBase64 = Buffer.from('fake-jpeg-bytes').toString('base64');
  const res = validateScanReceiptPayload({
    imageBase64: `data:image/jpeg;base64,${sampleBase64}`,
    mimeType: 'image/jpeg',
  });

  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.mimeType, 'image/jpeg');
    assert.equal(res.imageBase64, sampleBase64);
  }
});

test('validateScanReceiptPayload rejects unsupported MIME types and oversized payloads', () => {
  const badMime = validateScanReceiptPayload({
    imageBase64: 'YWJj',
    mimeType: 'image/svg+xml',
  });
  assert.equal(badMime.ok, false);
  if (!badMime.ok) {
    assert.equal(badMime.status, 400);
  }

  const hugeBase64 = 'A'.repeat(12 * 1024 * 1024);
  const tooLarge = validateScanReceiptPayload({
    imageBase64: hugeBase64,
    mimeType: 'image/png',
  });
  assert.equal(tooLarge.ok, false);
  if (!tooLarge.ok) {
    assert.equal(tooLarge.status, 413);
  }
});

test('parseScannedReceiptJson normalizes markdown-fenced Gemini JSON output', () => {
  const raw = `\`\`\`json
  {
    "merchant": "  Ichiran   Ramen Shibuya  ",
    "totalAmount": 3480,
    "currency": "jpy",
    "date": "2026-11-18",
    "category": "meals"
  }
  \`\`\``;

  const parsed = parseScannedReceiptJson(raw);
  assert.deepEqual(parsed, {
    merchant: 'Ichiran Ramen Shibuya',
    totalAmount: 3480,
    currency: 'JPY',
    date: '2026-11-18',
    category: 'meals',
  });
});

test('parseScannedReceiptJson drops invalid dates and unsupported currencies while keeping valid fields', () => {
  const raw = JSON.stringify({
    merchant: 'Zurich SBB Rail',
    totalAmount: '48.50',
    currency: 'CHF',
    date: '2026-02-30',
    category: 'transit',
  });

  const parsed = parseScannedReceiptJson(raw);
  assert.deepEqual(parsed, {
    merchant: 'Zurich SBB Rail',
    totalAmount: 48.5,
    currency: null,
    date: null,
    category: 'transit',
  });
});

test('parseScannedReceiptJson returns null when response has no extractable receipt details', () => {
  assert.equal(
    parseScannedReceiptJson(
      JSON.stringify({ merchant: '', totalAmount: 0, currency: '', date: '', category: 'other' }),
    ),
    null,
  );
  assert.equal(parseScannedReceiptJson('not valid json'), null);
});

test('isValidIsoDate and formatExtractedAmountInput handle currency decimals and calendar dates', () => {
  assert.equal(isValidIsoDate('2026-11-30'), true);
  assert.equal(isValidIsoDate('2026-02-29'), false);
  assert.equal(formatExtractedAmountInput(42.5, 'USD'), '42.50');
  assert.equal(formatExtractedAmountInput(4500.4, 'JPY'), '4500');
});

test('parseScannedReceiptJson extracts valid lineItems, taxAmount, and tipAmount while dropping bad items', () => {
  const raw = JSON.stringify({
    merchant: 'Tonkatsu Maisen',
    totalAmount: 55.8,
    currency: 'USD',
    date: '2026-11-19',
    category: 'meals',
    taxAmount: 4.5,
    tipAmount: '8.30',
    lineItems: [
      { label: '  Kurobuta   Loin Set  ', amount: 24.0 },
      { label: 'Matcha Beer', amount: '19.00' },
      { label: '', amount: 10 },
      { label: 'Free Water', amount: 0 },
    ],
  });

  const parsed = parseScannedReceiptJson(raw);
  assert.deepEqual(parsed, {
    merchant: 'Tonkatsu Maisen',
    totalAmount: 55.8,
    currency: 'USD',
    date: '2026-11-19',
    category: 'meals',
    lineItems: [
      { label: 'Kurobuta Loin Set', amount: 24 },
      { label: 'Matcha Beer', amount: 19 },
    ],
    taxAmount: 4.5,
    tipAmount: 8.3,
  });
});
