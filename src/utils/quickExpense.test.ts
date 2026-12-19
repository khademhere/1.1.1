import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildExpenseFromQuickParse,
  formatQuickParseSplitSummary,
  parseQuickExpenseJson,
  validateParseExpensePayload,
} from './quickExpense.ts';

const FRIENDS = [
  { id: 'f-maya', name: 'Maya' },
  { id: 'f-liam', name: 'Liam' },
  { id: 'f-priya', name: 'Priya' },
  { id: 'f-noah', name: 'Noah' },
];

test('validateParseExpensePayload accepts valid prompts and rejects empty or oversized input', () => {
  const valid = validateParseExpensePayload({
    text: 'Maya and Liam split $120 ferry 60/40',
    friends: FRIENDS,
    tripCurrency: 'USD',
    todayIso: '2026-11-16',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.text, 'Maya and Liam split $120 ferry 60/40');
    assert.equal(valid.data.friends.length, 4);
    assert.equal(valid.data.tripCurrency, 'USD');
    assert.equal(valid.data.todayIso, '2026-11-16');
  }

  const empty = validateParseExpensePayload({
    text: '   ',
    friends: FRIENDS,
    tripCurrency: 'USD',
    todayIso: '2026-11-16',
  });
  assert.equal(empty.ok, false);
  if (!empty.ok) assert.equal(empty.status, 400);

  const tooLong = validateParseExpensePayload({
    text: 'x'.repeat(301),
    friends: FRIENDS,
    tripCurrency: 'USD',
    todayIso: '2026-11-16',
  });
  assert.equal(tooLong.ok, false);
  if (!tooLong.ok) assert.equal(tooLong.status, 400);

  const noFriends = validateParseExpensePayload({
    text: 'Dinner $50',
    friends: [],
    tripCurrency: 'USD',
    todayIso: '2026-11-16',
  });
  assert.equal(noFriends.ok, false);
});

test('parseQuickExpenseJson parses multi-payer percentage splits accurately', () => {
  const raw = JSON.stringify({
    description: 'Ferry Tickets',
    amount: 120,
    currency: 'USD',
    category: 'transit',
    date: '2026-11-16',
    paidById: 'f-maya',
    payers: [
      { friendId: 'f-maya', amount: 70 },
      { friendId: 'Liam', amount: 50 },
    ],
    participantIds: ['f-maya', 'f-liam'],
    splitMode: 'percentage',
    shares: [
      { friendId: 'f-maya', value: 60 },
      { friendId: 'f-liam', value: 40 },
    ],
    tags: ['#ferry', 'Hakone Weekend'],
  });

  const parsed = parseQuickExpenseJson(raw, {
    friends: FRIENDS,
    tripCurrency: 'USD',
    todayIso: '2026-11-19',
  });
  assert.ok(parsed);
  assert.equal(parsed.description, 'Ferry Tickets');
  assert.equal(parsed.amountMinor, 12000);
  assert.equal(parsed.currency, 'USD');
  assert.equal(parsed.category, 'transit');
  assert.equal(parsed.date, '2026-11-16');
  assert.equal(parsed.paidById, 'f-maya');
  assert.deepEqual(parsed.paidBySharesMinor, { 'f-maya': 7000, 'f-liam': 5000 });
  assert.deepEqual(parsed.participantIds, ['f-maya', 'f-liam']);
  assert.equal(parsed.splitMode, 'percentage');
  assert.deepEqual(parsed.splitPercentages, { 'f-maya': 60, 'f-liam': 40 });
  assert.deepEqual(parsed.customSharesMinor, { 'f-maya': 7200, 'f-liam': 4800 });
  assert.deepEqual(parsed.tags, ['ferry', 'Hakone Weekend']);

  const expense = buildExpenseFromQuickParse(parsed);
  assert.equal(expense.amountMinor, 12000);
  assert.deepEqual(expense.paidBySharesMinor, { 'f-maya': 7000, 'f-liam': 5000 });

  assert.equal(
    formatQuickParseSplitSummary(parsed, FRIENDS),
    'Maya 60% · Liam 40%',
  );
});

test('parseQuickExpenseJson handles foreign zero-decimal currency and weighted/custom fallbacks', () => {
  const jpy = parseQuickExpenseJson(
    '```json\n{"description":"Ichiran Ramen","amount":4200,"currency":"JPY","category":"meals","date":"bad-date","paidById":"Priya","participantIds":[],"splitMode":"equal","tags":[]}\n```',
    {
      friends: FRIENDS,
      tripCurrency: 'USD',
      todayIso: '2026-11-18',
    },
  );
  assert.ok(jpy);
  assert.equal(jpy.currency, 'JPY');
  assert.equal(jpy.amountMinor, 4200);
  assert.equal(jpy.date, '2026-11-18');
  assert.equal(jpy.paidById, 'f-priya');
  assert.equal(jpy.participantIds.length, 4);
  assert.equal(jpy.splitMode, 'equal');

  // Invalid percentage sum safely falls back to equal split
  const badPct = parseQuickExpenseJson(
    JSON.stringify({
      description: 'Tea House',
      amount: 40,
      currency: 'USD',
      category: 'meals',
      paidById: 'f-noah',
      participantIds: ['f-noah', 'f-maya'],
      splitMode: 'percentage',
      shares: [
        { friendId: 'f-noah', value: 70 },
        { friendId: 'f-maya', value: 50 },
      ],
    }),
    {
      friends: FRIENDS,
      tripCurrency: 'USD',
      todayIso: '2026-11-18',
    },
  );
  assert.ok(badPct);
  assert.equal(badPct.splitMode, 'equal');
  assert.equal(badPct.customSharesMinor, undefined);
});

test('parseQuickExpenseJson rejects missing amount or description', () => {
  assert.equal(
    parseQuickExpenseJson('{"description":"Coffee","amount":0}', {
      friends: FRIENDS,
      tripCurrency: 'USD',
      todayIso: '2026-11-18',
    }),
    null,
  );
  assert.equal(
    parseQuickExpenseJson('{"description":"","amount":12.5}', {
      friends: FRIENDS,
      tripCurrency: 'USD',
      todayIso: '2026-11-18',
    }),
    null,
  );
  assert.equal(
    parseQuickExpenseJson('not valid json', {
      friends: FRIENDS,
      tripCurrency: 'USD',
      todayIso: '2026-11-18',
    }),
    null,
  );
});
