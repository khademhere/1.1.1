import assert from 'node:assert/strict';
import test from 'node:test';
import {
  MAX_CUSTOM_CATEGORIES,
  buildCustomCategoryId,
  normalizeCustomCategories,
  resolveExpenseCategoryDisplay,
  sanitizeCustomCategory,
} from './customCategories';

test('sanitizeCustomCategory cleans fields and falls back on invalid icon/color/base', () => {
  const valid = sanitizeCustomCategory({
    id: 'cc-coffee',
    name: '  Street Coffee  ',
    icon: 'coffee',
    color: 'amber',
    baseCategory: 'meals',
  });
  assert.deepEqual(valid, {
    id: 'cc-coffee',
    name: 'Street Coffee',
    icon: 'coffee',
    color: 'amber',
    baseCategory: 'meals',
  });

  const fallback = sanitizeCustomCategory({
    id: 'cc-bad',
    name: 'Misc',
    icon: 'invalid',
    color: 'neon',
    baseCategory: 'unknown',
  });
  assert.deepEqual(fallback, {
    id: 'cc-bad',
    name: 'Misc',
    icon: 'sparkles',
    color: 'indigo',
    baseCategory: 'other',
  });

  assert.equal(sanitizeCustomCategory({ id: '', name: 'Test' }), null);
  assert.equal(sanitizeCustomCategory({ id: 'cc-1', name: '   ' }), null);
});

test('normalizeCustomCategories deduplicates by id and case-insensitive name and bounds length', () => {
  const input = [
    { id: 'cc-1', name: 'Coffee', icon: 'coffee', color: 'amber', baseCategory: 'meals' },
    { id: 'cc-2', name: 'coffee', icon: 'wine', color: 'rose', baseCategory: 'meals' },
    { id: 'cc-1', name: 'Tea', icon: 'coffee', color: 'teal', baseCategory: 'meals' },
  ];
  const normalized = normalizeCustomCategories(input);
  assert.equal(normalized.length, 1);
  assert.equal(normalized[0].id, 'cc-1');

  const many = Array.from({ length: MAX_CUSTOM_CATEGORIES + 5 }, (_, idx) => ({
    id: `cc-${idx}`,
    name: `Category ${idx}`,
    icon: 'sparkles',
    color: 'indigo',
    baseCategory: 'other',
  }));
  assert.equal(normalizeCustomCategories(many).length, MAX_CUSTOM_CATEGORIES);
});

test('buildCustomCategoryId avoids collisions', () => {
  const id1 = buildCustomCategoryId('Street Food!', new Set());
  assert.equal(id1, 'cc-street-food');
  const id2 = buildCustomCategoryId('Street Food!', new Set([id1]));
  assert.equal(id2, 'cc-street-food-2');
});

test('resolveExpenseCategoryDisplay prefers matching custom category and falls back to base', () => {
  const customs = normalizeCustomCategories([
    { id: 'cc-coffee', name: 'Coffee', icon: 'coffee', color: 'amber', baseCategory: 'meals' },
  ]);

  const matched = resolveExpenseCategoryDisplay(
    { category: 'meals', customCategoryId: 'cc-coffee' },
    customs,
  );
  assert.equal(matched.isCustom, true);
  assert.equal(matched.label, 'Coffee');

  const missing = resolveExpenseCategoryDisplay(
    { category: 'transit', customCategoryId: 'cc-deleted' },
    customs,
  );
  assert.equal(missing.isCustom, false);
  assert.equal(missing.label, 'Transit');
});
