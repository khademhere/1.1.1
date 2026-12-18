import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense, Friend, RecurringExpense } from '../types/trip';
import { filterTripExpenses } from './settlement';
import {
  addTagToList,
  collectTripTags,
  computeTagBreakdown,
  normalizeTagList,
  normalizeTagName,
  parseCommaSeparatedTags,
  removeTagFromList,
} from './tags';

const FRIENDS: Friend[] = [
  { id: 'f1', name: 'Maya' },
  { id: 'f2', name: 'Liam' },
];

test('normalizeTagName and normalizeTagList trim, strip hashes, and deduplicate case-insensitively', () => {
  assert.equal(normalizeTagName('  #Dinner   Parties '), 'Dinner Parties');
  assert.equal(normalizeTagName('  #group-dinner '), 'group-dinner');
  assert.equal(normalizeTagName('   '), '');
  assert.deepEqual(
    normalizeTagList(['Excursions', ' #excursions ', 'Dinner Parties', '']),
    ['Excursions', 'Dinner Parties'],
  );
  assert.deepEqual(
    parseCommaSeparatedTags('#group-dinner, #ski-pass'),
    ['group-dinner', 'ski-pass'],
  );
  assert.deepEqual(
    parseCommaSeparatedTags('#group-dinner #ski-pass'),
    ['group-dinner', 'ski-pass'],
  );
  assert.deepEqual(
    addTagToList(['group-dinner'], '#ski-pass, #GROUP-DINNER'),
    ['group-dinner', 'ski-pass'],
  );
  assert.deepEqual(
    removeTagFromList(['group-dinner', 'ski-pass'], '#GROUP-DINNER'),
    ['ski-pass'],
  );
});

test('computeTagBreakdown aggregates non-settlement spend by tag and sorts descending', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Izakaya',
      amountMinor: 12000,
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-15',
      tags: ['Dinner Parties'],
    },
    {
      id: 'e2',
      description: 'Ropeway',
      amountMinor: 8000,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
      tags: ['Excursions', 'Hakone Weekend'],
    },
    {
      id: 'e3',
      description: 'Bike Rental',
      amountMinor: 6000,
      category: 'other',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
      tags: ['excursions'],
    },
    {
      id: 's1',
      description: 'Settlement',
      amountMinor: 5000,
      category: 'other',
      paidById: 'f2',
      participantIds: ['f1'],
      splitMode: 'equal',
      date: '2026-11-17',
      isSettlement: true,
      tags: ['Excursions'],
    },
  ];

  const breakdown = computeTagBreakdown(expenses);
  assert.deepEqual(breakdown, [
    { tag: 'Excursions', totalMinor: 14000, count: 2 },
    { tag: 'Dinner Parties', totalMinor: 12000, count: 1 },
    { tag: 'Hakone Weekend', totalMinor: 8000, count: 1 },
  ]);
});

test('collectTripTags merges expense tags and recurring rule tags without duplicates', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Dinner',
      amountMinor: 5000,
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-15',
      tags: ['Dinner Parties'],
    },
  ];
  const recurring: RecurringExpense[] = [
    {
      id: 'r1',
      description: 'Wi-Fi',
      amountMinor: 2800,
      category: 'other',
      frequency: 'weekly',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      active: true,
      tags: ['Trip Essentials', 'dinner parties'],
    },
  ];

  assert.deepEqual(collectTripTags(expenses, recurring), [
    'Dinner Parties',
    'Trip Essentials',
  ]);
});

test('filterTripExpenses filters by active tag and matches #-prefixed tags in search queries', () => {
  const expenses: Expense[] = [
    {
      id: 'e1',
      description: 'Izakaya',
      amountMinor: 12000,
      category: 'meals',
      paidById: 'f1',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-15',
      tags: ['group-dinner'],
    },
    {
      id: 'e2',
      description: 'Mountain Gondola',
      amountMinor: 7500,
      category: 'transit',
      paidById: 'f2',
      participantIds: ['f1', 'f2'],
      splitMode: 'equal',
      date: '2026-11-16',
      tags: ['ski-pass'],
    },
  ];

  const byTag = filterTripExpenses(expenses, FRIENDS, 'all', '', '#ski-pass');
  assert.deepEqual(byTag.map((e) => e.id), ['e2']);

  const byHashSearch = filterTripExpenses(expenses, FRIENDS, 'all', '#group-dinner');
  assert.deepEqual(byHashSearch.map((e) => e.id), ['e1']);
});
