import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildPaymentLinksForTransfer,
  formatCompactHandlesSummary,
  hasAnyPaymentHandle,
  normalizeFriendPaymentHandles,
  sanitizePaymentHandle,
} from './paymentLinks.ts';

test('sanitizePaymentHandle strips prefixes/URLs and rejects unsafe strings', () => {
  assert.equal(sanitizePaymentHandle('venmo', '@maya-trips'), 'maya-trips');
  assert.equal(
    sanitizePaymentHandle('venmo', 'https://venmo.com/u/maya_chen?foo=1'),
    'maya_chen',
  );
  assert.equal(
    sanitizePaymentHandle('paypal', 'https://paypal.me/maya.chen/25'),
    'maya.chen',
  );
  assert.equal(sanitizePaymentHandle('cashapp', '$MayaTrips'), 'MayaTrips');
  assert.equal(sanitizePaymentHandle('upi', 'maya.trips@okaxis'), 'maya.trips@okaxis');
  assert.equal(sanitizePaymentHandle('upi', 'not-a-upi'), undefined);
  assert.equal(sanitizePaymentHandle('zelle', 'javascript:alert(1)'), undefined);
  assert.equal(sanitizePaymentHandle('zelle', 'maya@example.com'), 'maya@example.com');
});

test('normalizeFriendPaymentHandles omits invalid or empty fields', () => {
  assert.equal(normalizeFriendPaymentHandles({ venmo: '   ', upi: 'bad' }), undefined);
  assert.deepEqual(
    normalizeFriendPaymentHandles({
      venmo: '@maya-k',
      cashapp: '$mayak',
      zelle: 'maya@example.com',
    }),
    {
      venmo: 'maya-k',
      cashapp: 'mayak',
      zelle: 'maya@example.com',
    },
  );
});

test('buildPaymentLinksForTransfer builds accurate HTTPS pay URLs and UPI QR payloads', () => {
  const links = buildPaymentLinksForTransfer({
    recipient: {
      name: 'Maya Chen',
      paymentHandles: {
        venmo: '@maya-chen',
        paypal: 'mayachen',
        cashapp: '$mayachen',
        zelle: 'maya@example.com',
        upi: 'maya@okaxis',
      },
    },
    amountMinor: 4250,
    currency: 'USD',
    note: 'Kyoto trip',
  });

  assert.equal(links.length, 5);
  const byProvider = new Map(links.map((l) => [l.provider, l]));

  assert.equal(
    byProvider.get('venmo')?.url,
    'https://venmo.com/maya-chen?txn=pay&amount=42.50&note=Kyoto%20trip',
  );
  assert.equal(
    byProvider.get('paypal')?.url,
    'https://paypal.me/mayachen/42.50USD',
  );
  assert.equal(
    byProvider.get('cashapp')?.url,
    'https://cash.app/$mayachen/42.50',
  );
  assert.equal(byProvider.get('zelle')?.url, null);
  assert.equal(byProvider.get('zelle')?.qrPayload, 'maya@example.com');
  assert.ok(byProvider.get('upi')?.qrPayload.startsWith('upi://pay?pa=maya%40okaxis'));
  assert.ok(byProvider.get('upi')?.qrPayload.includes('am=42.50'));
  assert.ok(byProvider.get('upi')?.qrPayload.includes('cu=USD'));
});

test('hasAnyPaymentHandle and formatCompactHandlesSummary reflect saved handles', () => {
  const noHandles = { id: 'f2', name: 'Liam', paymentHandles: undefined };
  const withHandles = {
    id: 'f1',
    name: 'Maya',
    paymentHandles: { venmo: 'maya-c', cashapp: 'mayac' },
  };

  assert.equal(hasAnyPaymentHandle(noHandles), false);
  assert.equal(hasAnyPaymentHandle(withHandles), true);
  assert.equal(
    formatCompactHandlesSummary(withHandles),
    'Venmo @maya-c · Cash App $mayac',
  );
});
