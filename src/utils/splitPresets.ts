import type { ExpenseCategory, Friend, SplitPreset } from '../types/trip';
import { BLUEPRINT_LIMITS } from './cloudInvite';

export const MAX_SPLIT_PRESETS = BLUEPRINT_LIMITS.splitPresetsMax;
export const MAX_SPLIT_PRESET_NAME_LEN = 40;

const VALID_CATEGORIES = new Set<ExpenseCategory>([
  'lodging',
  'meals',
  'transit',
  'other',
]);

export function sanitizePresetName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, MAX_SPLIT_PRESET_NAME_LEN);
}

export function normalizeSplitPresets(
  raw: unknown,
  validFriends: Friend[],
): SplitPreset[] {
  if (!Array.isArray(raw)) return [];
  const validFriendIds = new Set(validFriends.map((f) => f.id));
  const seenIds = new Set<string>();
  const result: SplitPreset[] = [];

  for (const item of raw) {
    if (result.length >= MAX_SPLIT_PRESETS) break;
    if (!item || typeof item !== 'object') continue;
    const obj = item as Partial<SplitPreset>;

    const id =
      typeof obj.id === 'string' && obj.id.trim().length > 0
        ? obj.id.trim().slice(0, 64)
        : '';
    if (!id || seenIds.has(id)) continue;

    const name = sanitizePresetName(obj.name);
    if (!name) continue;

    const rawParticipants = Array.isArray(obj.participantIds)
      ? obj.participantIds
      : [];
    const participantIds = Array.from(
      new Set(
        rawParticipants.filter(
          (pid): pid is string =>
            typeof pid === 'string' && validFriendIds.has(pid),
        ),
      ),
    );
    if (participantIds.length === 0) continue;

    const splitMode: SplitPreset['splitMode'] =
      obj.splitMode === 'weighted' || obj.splitMode === 'percentage'
        ? obj.splitMode
        : 'equal';

    const category =
      typeof obj.category === 'string' &&
      VALID_CATEGORIES.has(obj.category as ExpenseCategory)
        ? (obj.category as ExpenseCategory)
        : undefined;

    let splitWeights: Record<string, number> | undefined;
    if (splitMode === 'weighted' && obj.splitWeights && typeof obj.splitWeights === 'object') {
      const cleaned: Record<string, number> = {};
      for (const pid of participantIds) {
        const val = (obj.splitWeights as Record<string, unknown>)[pid];
        if (typeof val === 'number' && Number.isFinite(val) && val > 0 && val <= 100) {
          cleaned[pid] = Math.round(val * 100) / 100;
        } else {
          cleaned[pid] = 1;
        }
      }
      splitWeights = cleaned;
    }

    let splitPercentages: Record<string, number> | undefined;
    if (
      splitMode === 'percentage' &&
      obj.splitPercentages &&
      typeof obj.splitPercentages === 'object'
    ) {
      const cleaned: Record<string, number> = {};
      let sum = 0;
      for (const pid of participantIds) {
        const val = (obj.splitPercentages as Record<string, unknown>)[pid];
        if (typeof val === 'number' && Number.isFinite(val) && val >= 0 && val <= 100) {
          const rounded = Math.round(val * 100) / 100;
          cleaned[pid] = rounded;
          sum += rounded;
        } else {
          cleaned[pid] = 0;
        }
      }
      if (Math.abs(sum - 100) <= 0.1) {
        splitPercentages = cleaned;
      }
    }

    seenIds.add(id);
    result.push({
      id,
      name,
      ...(category ? { category } : {}),
      participantIds,
      splitMode:
        splitMode === 'percentage' && !splitPercentages ? 'equal' : splitMode,
      ...(splitWeights ? { splitWeights } : {}),
      ...(splitPercentages ? { splitPercentages } : {}),
    });
  }

  return result;
}

export function formatSplitPresetSummary(
  preset: SplitPreset,
  friends: Friend[],
): string {
  const friendMap = new Map(friends.map((f) => [f.id, f.name]));
  const activeIds = preset.participantIds.filter((id) => friendMap.has(id));
  const peopleLabel =
    activeIds.length === friends.length && friends.length > 0
      ? `All ${activeIds.length}`
      : activeIds.length <= 2
        ? activeIds.map((id) => friendMap.get(id)).join(', ')
        : `${activeIds.length} friends`;

  if (preset.splitMode === 'weighted' && preset.splitWeights) {
    const ratio = activeIds
      .map((id) => preset.splitWeights?.[id] ?? 1)
      .join(':');
    return `${peopleLabel} · ${ratio}`;
  }
  if (preset.splitMode === 'percentage' && preset.splitPercentages) {
    const pcts = activeIds
      .map((id) => `${preset.splitPercentages?.[id] ?? 0}%`)
      .join('/');
    return `${peopleLabel} · ${pcts}`;
  }
  return `${peopleLabel} · Equal`;
}

export interface AppliedPresetDraft {
  participantIds: string[];
  splitMode: 'equal' | 'weighted' | 'percentage';
  category?: ExpenseCategory;
  weightInputs: Record<string, string>;
  percentageInputs: Record<string, string>;
}

export function buildAppliedPresetDraft(
  preset: SplitPreset,
  friends: Friend[],
): AppliedPresetDraft {
  const validSet = new Set(friends.map((f) => f.id));
  const participantIds = preset.participantIds.filter((id) => validSet.has(id));
  const weightInputs: Record<string, string> = {};
  const percentageInputs: Record<string, string> = {};

  for (const f of friends) {
    const w = preset.splitWeights?.[f.id];
    weightInputs[f.id] = typeof w === 'number' && w > 0 ? String(w) : '1';

    const p = preset.splitPercentages?.[f.id];
    percentageInputs[f.id] =
      typeof p === 'number' && p >= 0 ? String(p) : '0';
  }

  return {
    participantIds:
      participantIds.length > 0 ? participantIds : friends.map((f) => f.id),
    splitMode: preset.splitMode,
    category: preset.category,
    weightInputs,
    percentageInputs,
  };
}

export interface KeyboardShortcutDef {
  key: string;
  label: string;
  description: string;
  group: 'Capture' | 'Navigate';
}

export const KEYBOARD_SHORTCUTS: KeyboardShortcutDef[] = [
  {
    key: 'N',
    label: 'N',
    description: 'New receipt',
    group: 'Capture',
  },
  {
    key: 'S',
    label: 'S',
    description: 'Scan receipt with camera',
    group: 'Capture',
  },
  {
    key: 'Q',
    label: 'Q',
    description: 'Focus natural-language quick entry',
    group: 'Capture',
  },
  {
    key: '/',
    label: '/',
    description: 'Search shared receipts',
    group: 'Navigate',
  },
  {
    key: 'R',
    label: 'R',
    description: 'Open trip wrap-up recap card',
    group: 'Navigate',
  },
  {
    key: 'Cmd+K',
    label: '⌘K / Ctrl+K',
    description: 'Open command palette',
    group: 'Navigate',
  },
  {
    key: '?',
    label: '?',
    description: 'Show keyboard shortcuts',
    group: 'Navigate',
  },
  {
    key: 'Escape',
    label: 'Esc',
    description: 'Close open dialog',
    group: 'Navigate',
  },
];

export type ShortcutTargetLike =
  | EventTarget
  | {
      tagName?: string;
      isContentEditable?: boolean;
      getAttribute?: (name: string) => string | null;
    }
  | null;

export function shouldIgnoreKeyboardShortcut(
  event: Pick<
    KeyboardEvent,
    'metaKey' | 'ctrlKey' | 'altKey' | 'defaultPrevented'
  >,
  target: ShortcutTargetLike,
): boolean {
  if (
    event.defaultPrevented ||
    event.metaKey ||
    event.ctrlKey ||
    event.altKey
  ) {
    return true;
  }
  if (!target || typeof target !== 'object') return false;
  const el = target as {
    tagName?: string;
    isContentEditable?: boolean;
    getAttribute?: (name: string) => string | null;
  };
  const tag = (el.tagName ?? '').toUpperCase();
  if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
    return true;
  }
  if (el.isContentEditable) return true;
  if (el.getAttribute?.('contenteditable') === 'true') return true;
  return false;
}
