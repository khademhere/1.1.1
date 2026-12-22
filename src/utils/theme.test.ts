import assert from 'node:assert/strict';
import test from 'node:test';
import {
  normalizeThemePreference,
  resolveIsDark,
  toggleThemePreference,
} from './theme';

test('normalizeThemePreference accepts valid modes and defaults to light', () => {
  assert.equal(normalizeThemePreference('dark'), 'dark');
  assert.equal(normalizeThemePreference('light'), 'light');
  assert.equal(normalizeThemePreference('system'), 'system');
  assert.equal(normalizeThemePreference('midnight'), 'light');
  assert.equal(normalizeThemePreference(null), 'light');
  assert.equal(normalizeThemePreference(undefined), 'light');
});

test('resolveIsDark resolves explicit and system preferences', () => {
  assert.equal(resolveIsDark('dark', false), true);
  assert.equal(resolveIsDark('light', true), false);
  assert.equal(resolveIsDark('system', true), true);
  assert.equal(resolveIsDark('system', false), false);
});

test('toggleThemePreference flips effective visual mode', () => {
  assert.equal(toggleThemePreference('light', false), 'dark');
  assert.equal(toggleThemePreference('dark', true), 'light');
  assert.equal(toggleThemePreference('system', true), 'light');
  assert.equal(toggleThemePreference('system', false), 'dark');
});
