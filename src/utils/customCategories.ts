import type {
  CustomCategory,
  CustomCategoryColor,
  CustomCategoryIcon,
  Expense,
  ExpenseCategory,
} from '../types/trip';
import { CATEGORY_LABELS } from './settlement';

export const MAX_CUSTOM_CATEGORIES = 16;

export const CUSTOM_CATEGORY_ICONS: ReadonlyArray<{
  id: CustomCategoryIcon;
  label: string;
}> = [
  { id: 'utensils', label: 'Dining' },
  { id: 'coffee', label: 'Coffee' },
  { id: 'wine', label: 'Drinks' },
  { id: 'plane', label: 'Flights' },
  { id: 'car', label: 'Road' },
  { id: 'fuel', label: 'Fuel' },
  { id: 'ticket', label: 'Tickets' },
  { id: 'camera', label: 'Tours' },
  { id: 'shopping-bag', label: 'Shopping' },
  { id: 'home', label: 'Stay' },
  { id: 'heart', label: 'Wellness' },
  { id: 'gift', label: 'Gifts' },
  { id: 'wifi', label: 'Data' },
  { id: 'sparkles', label: 'Other' },
];

export const CUSTOM_CATEGORY_COLORS: ReadonlyArray<{
  id: CustomCategoryColor;
  label: string;
  swatchHex: string;
}> = [
  { id: 'indigo', label: 'Indigo', swatchHex: '#4f46e5' },
  { id: 'rose', label: 'Rose', swatchHex: '#e11d48' },
  { id: 'teal', label: 'Teal', swatchHex: '#0d9488' },
  { id: 'amber', label: 'Amber', swatchHex: '#d97706' },
  { id: 'violet', label: 'Violet', swatchHex: '#7c3aed' },
  { id: 'cyan', label: 'Cyan', swatchHex: '#0891b2' },
  { id: 'emerald', label: 'Emerald', swatchHex: '#059669' },
  { id: 'slate', label: 'Slate', swatchHex: '#475569' },
];

const VALID_ICON_SET = new Set<string>(CUSTOM_CATEGORY_ICONS.map((i) => i.id));
const VALID_COLOR_SET = new Set<string>(CUSTOM_CATEGORY_COLORS.map((c) => c.id));
const VALID_BASE_CATEGORIES = new Set<ExpenseCategory>([
  'lodging',
  'meals',
  'transit',
  'other',
]);

export function sanitizeCustomCategory(raw: unknown): CustomCategory | null {
  if (!raw || typeof raw !== 'object') return null;
  const record = raw as Record<string, unknown>;
  const id = typeof record.id === 'string' ? record.id.trim().slice(0, 64) : '';
  const name = typeof record.name === 'string' ? record.name.trim().slice(0, 32) : '';
  if (!id || !name) return null;

  const icon: CustomCategoryIcon =
    typeof record.icon === 'string' && VALID_ICON_SET.has(record.icon)
      ? (record.icon as CustomCategoryIcon)
      : 'sparkles';

  const color: CustomCategoryColor =
    typeof record.color === 'string' && VALID_COLOR_SET.has(record.color)
      ? (record.color as CustomCategoryColor)
      : 'indigo';

  const baseCategory: ExpenseCategory =
    typeof record.baseCategory === 'string' &&
    VALID_BASE_CATEGORIES.has(record.baseCategory as ExpenseCategory)
      ? (record.baseCategory as ExpenseCategory)
      : 'other';

  return { id, name, icon, color, baseCategory };
}

export function normalizeCustomCategories(raw: unknown): CustomCategory[] {
  if (!Array.isArray(raw)) return [];
  const seenIds = new Set<string>();
  const seenNames = new Set<string>();
  const out: CustomCategory[] = [];

  for (const item of raw) {
    const clean = sanitizeCustomCategory(item);
    if (!clean) continue;
    const nameKey = clean.name.toLowerCase();
    if (seenIds.has(clean.id) || seenNames.has(nameKey)) continue;
    seenIds.add(clean.id);
    seenNames.add(nameKey);
    out.push(clean);
    if (out.length >= MAX_CUSTOM_CATEGORIES) break;
  }

  return out;
}

export function getCustomCategoryById(
  categories: CustomCategory[] | undefined,
  id: string | undefined,
): CustomCategory | undefined {
  if (!categories || !id) return undefined;
  return categories.find((cat) => cat.id === id);
}

export function buildCustomCategoryId(name: string, existingIds: Set<string>): string {
  const slug = name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 20);
  const base = `cc-${slug || 'cat'}`;
  let candidate = base;
  let counter = 2;
  while (existingIds.has(candidate)) {
    candidate = `${base}-${counter}`.slice(0, 64);
    counter += 1;
  }
  return candidate;
}

export interface ResolvedCategoryDisplay {
  label: string;
  isCustom: boolean;
  custom?: CustomCategory;
  baseCategory: ExpenseCategory;
}

export function resolveExpenseCategoryDisplay(
  expense: Pick<Expense, 'category' | 'customCategoryId'>,
  customCategories: CustomCategory[] | undefined,
): ResolvedCategoryDisplay {
  const custom = getCustomCategoryById(customCategories, expense.customCategoryId);
  if (custom) {
    return {
      label: custom.name,
      isCustom: true,
      custom,
      baseCategory: expense.category,
    };
  }
  return {
    label: CATEGORY_LABELS[expense.category] ?? 'Other',
    isCustom: false,
    baseCategory: expense.category,
  };
}
