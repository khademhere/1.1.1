import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Friend } from '../types/trip';
import {
  MAX_SPLIT_PRESETS,
  buildAppliedPresetDraft,
  formatSplitPresetSummary,
  normalizeSplitPresets,
  shouldIgnoreKeyboardShortcut,
} from './splitPresets';

const FRIENDS: Friend[] = [
  { id: 'f-1', name: 'Maya' },
  { id: 'f-2', name: 'Liam' },
  { id: 'f-3', name: 'Priya' },
  { id: 'f-4', name: 'Noah' },
];

describe('splitPresets', () => {
  it('normalizes valid presets and strips stale friend IDs or duplicate IDs', () => {
    const out = normalizeSplitPresets(
      [
        {
          id: 'p-1',
          name: '  Couples   Split  ',
          participantIds: ['f-1', 'f-2', 'f-ghost', 'f-1'],
          splitMode: 'weighted',
          splitWeights: { 'f-1': 2, 'f-2': 1 },
        },
        {
          id: 'p-1',
          name: 'Duplicate ID',
          participantIds: ['f-1'],
          splitMode: 'equal',
        },
        {
          id: 'p-2',
          name: 'Invalid Pct falls back to equal',
          participantIds: ['f-1', 'f-2'],
          splitMode: 'percentage',
          splitPercentages: { 'f-1': 30, 'f-2': 30 },
        },
        {
          id: 'p-3',
          name: 'Valid Pct',
          category: 'meals',
          participantIds: ['f-1', 'f-2'],
          splitMode: 'percentage',
          splitPercentages: { 'f-1': 60, 'f-2': 40 },
        },
        {
          id: 'p-empty',
          name: 'No valid friends',
          participantIds: ['f-ghost'],
          splitMode: 'equal',
        },
      ],
      FRIENDS,
    );

    assert.equal(out.length, 3);
    assert.equal(out[0].name, 'Couples Split');
    assert.deepEqual(out[0].participantIds, ['f-1', 'f-2']);
    assert.deepEqual(out[0].splitWeights, { 'f-1': 2, 'f-2': 1 });

    assert.equal(out[1].splitMode, 'equal');
    assert.equal(out[1].splitPercentages, undefined);

    assert.equal(out[2].splitMode, 'percentage');
    assert.equal(out[2].category, 'meals');
    assert.deepEqual(out[2].splitPercentages, { 'f-1': 60, 'f-2': 40 });
  });

  it('caps normalized presets at MAX_SPLIT_PRESETS', () => {
    const raw = Array.from({ length: MAX_SPLIT_PRESETS + 5 }, (_, i) => ({
      id: `p-${i}`,
      name: `Preset ${i}`,
      participantIds: ['f-1', 'f-2'],
      splitMode: 'equal',
    }));
    assert.equal(normalizeSplitPresets(raw, FRIENDS).length, MAX_SPLIT_PRESETS);
  });

  it('formats concise summaries for equal, weighted, and percentage presets', () => {
    assert.equal(
      formatSplitPresetSummary(
        {
          id: 'p1',
          name: 'All',
          participantIds: ['f-1', 'f-2', 'f-3', 'f-4'],
          splitMode: 'equal',
        },
        FRIENDS,
      ),
      'All 4 · Equal',
    );
    assert.equal(
      formatSplitPresetSummary(
        {
          id: 'p2',
          name: 'Ratio',
          participantIds: ['f-1', 'f-2'],
          splitMode: 'weighted',
          splitWeights: { 'f-1': 2, 'f-2': 1 },
        },
        FRIENDS,
      ),
      'Maya, Liam · 2:1',
    );
    assert.equal(
      formatSplitPresetSummary(
        {
          id: 'p3',
          name: 'Trio',
          participantIds: ['f-1', 'f-2', 'f-3'],
          splitMode: 'percentage',
          splitPercentages: { 'f-1': 50, 'f-2': 25, 'f-3': 25 },
        },
        FRIENDS,
      ),
      '3 friends · 50%/25%/25%',
    );
  });

  it('builds applied modal draft inputs with safe defaults', () => {
    const draft = buildAppliedPresetDraft(
      {
        id: 'p1',
        name: '60/40',
        category: 'transit',
        participantIds: ['f-1', 'f-2'],
        splitMode: 'percentage',
        splitPercentages: { 'f-1': 60, 'f-2': 40 },
      },
      FRIENDS,
    );
    assert.equal(draft.category, 'transit');
    assert.equal(draft.splitMode, 'percentage');
    assert.deepEqual(draft.participantIds, ['f-1', 'f-2']);
    assert.equal(draft.percentageInputs['f-1'], '60');
    assert.equal(draft.percentageInputs['f-2'], '40');
    assert.equal(draft.percentageInputs['f-3'], '0');
  });

  it('ignores keyboard shortcuts when typing in inputs or holding modifiers', () => {
    const baseEvent = {
      metaKey: false,
      ctrlKey: false,
      altKey: false,
      defaultPrevented: false,
    };
    assert.equal(shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'INPUT' }), true);
    assert.equal(shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'TEXTAREA' }), true);
    assert.equal(shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'SELECT' }), true);
    assert.equal(
      shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'DIV', isContentEditable: true }),
      true,
    );
    assert.equal(
      shouldIgnoreKeyboardShortcut({ ...baseEvent, metaKey: true }, { tagName: 'BODY' }),
      true,
    );
    assert.equal(shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'BODY' }), false);
    assert.equal(shouldIgnoreKeyboardShortcut(baseEvent, { tagName: 'BUTTON' }), false);
  });
});
