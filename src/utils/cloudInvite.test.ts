import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildInviteShareUrl,
  clampString,
  generateInviteCode,
  isValidInviteCode,
  parseInviteInput,
  stripUndefinedDeep,
} from './cloudInvite';

test('generateInviteCode produces valid uppercase WAY-XXXXXX codes', () => {
  const code = generateInviteCode(() => 0.25);
  assert.match(code, /^WAY-[A-Z0-9]{6}$/);
  assert.equal(isValidInviteCode(code), true);
});

test('buildInviteShareUrl and parseInviteInput round-trip tripId and inviteCode', () => {
  const url = buildInviteShareUrl(
    'https://wayfare.example.com',
    '/',
    'trip-kyoto-123',
    'way-abc234',
  );
  assert.equal(
    url,
    'https://wayfare.example.com/?join=trip-kyoto-123&code=WAY-ABC234',
  );

  const parsed = parseInviteInput(url);
  assert.deepEqual(parsed, {
    inviteCode: 'WAY-ABC234',
    tripId: 'trip-kyoto-123',
  });
});

test('parseInviteInput accepts bare invite codes and query fragments', () => {
  assert.deepEqual(parseInviteInput(' way-9m4k2p '), {
    inviteCode: 'WAY-9M4K2P',
  });
  assert.deepEqual(parseInviteInput('?join=trip-77&code=WAY-223344'), {
    inviteCode: 'WAY-223344',
    tripId: 'trip-77',
  });
  assert.equal(parseInviteInput('bad'), null);
});

test('stripUndefinedDeep removes undefined keys recursively without mutating nested values', () => {
  const cleaned = stripUndefinedDeep({
    tripName: 'Kyoto',
    budgetLimitMinor: undefined,
    nested: { a: 1, b: undefined },
    arr: [{ x: 'ok', y: undefined }],
  });
  assert.deepEqual(cleaned, {
    tripName: 'Kyoto',
    nested: { a: 1 },
    arr: [{ x: 'ok' }],
  });
  assert.equal(clampString('  Hello World  ', 5), 'Hello');
});
