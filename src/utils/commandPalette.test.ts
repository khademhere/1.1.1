import assert from 'node:assert/strict';
import test from 'node:test';
import {
  filterCommandItems,
  groupCommandsByCategory,
  isCommandPaletteShortcut,
  type CommandItem,
} from './commandPalette.ts';

const noop = () => {};

const ITEMS: CommandItem[] = [
  {
    id: 'nav-map',
    category: 'Navigate',
    label: 'Trip Map',
    subtitle: 'View pinned receipts and route',
    keywords: ['geo', 'leaflet'],
    onSelect: noop,
  },
  {
    id: 'act-csv',
    category: 'Actions',
    label: 'Import Bank CSV',
    subtitle: 'Bulk add card statements',
    keywords: ['upload', 'statement'],
    onSelect: noop,
  },
  {
    id: 'act-owes',
    category: 'Actions',
    label: 'Who Owes Me Dashboard',
    subtitle: 'Cross-trip balances',
    keywords: ['balances', 'settle'],
    onSelect: noop,
  },
  {
    id: 'trip-1',
    category: 'Trips',
    label: 'Kyoto Autumn Trip',
    subtitle: 'Active trip',
    onSelect: noop,
  },
  {
    id: 'rec-1',
    category: 'Receipts',
    label: 'Gion Machiya Townhouse',
    subtitle: '$720.00 · Maya',
    disabled: false,
    onSelect: noop,
  },
  {
    id: 'disabled-1',
    category: 'Actions',
    label: 'Add Expense',
    disabled: true,
    onSelect: noop,
  },
];

test('filterCommandItems excludes disabled items and ranks exact/prefix matches first', () => {
  const all = filterCommandItems(ITEMS, '');
  assert.equal(all.some((i) => i.id === 'disabled-1'), false);
  assert.equal(all.length, 5);

  const csv = filterCommandItems(ITEMS, 'csv');
  assert.equal(csv[0].id, 'act-csv');

  const multiToken = filterCommandItems(ITEMS, 'cross balances');
  assert.equal(multiToken.length, 1);
  assert.equal(multiToken[0].id, 'act-owes');
});

test('groupCommandsByCategory preserves canonical category order', () => {
  const grouped = groupCommandsByCategory(ITEMS.filter((i) => !i.disabled));
  assert.deepEqual(
    grouped.map((g) => g.category),
    ['Navigate', 'Actions', 'Trips', 'Receipts'],
  );
});

test('isCommandPaletteShortcut matches Cmd+K and Ctrl+K only', () => {
  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: true, ctrlKey: false, altKey: false }),
    true,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'K', metaKey: false, ctrlKey: true, altKey: false }),
    true,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: false, ctrlKey: false, altKey: false }),
    false,
  );
  assert.equal(
    isCommandPaletteShortcut({ key: 'k', metaKey: true, ctrlKey: false, altKey: true }),
    false,
  );
});
