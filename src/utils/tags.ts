import type { Expense, RecurringExpense, TagSummary } from '../types/trip';

export const DEFAULT_TAG_SUGGESTIONS: readonly string[] = [
  'Excursions',
  'Dinner Parties',
  'Nightlife',
  'Museum & Tickets',
  'Souvenirs',
  'Airport Transfer',
];

const MAX_TAG_LENGTH = 28;

export function normalizeTagName(raw: string): string {
  return raw
    .trim()
    .replace(/^#+/, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_TAG_LENGTH);
}

export function normalizeTagList(tags: readonly string[] | undefined): string[] {
  if (!tags || tags.length === 0) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const raw of tags) {
    const clean = normalizeTagName(raw);
    if (!clean) continue;
    const key = clean.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(clean);
  }

  return result;
}

export function parseCommaSeparatedTags(input: string): string[] {
  if (!input.trim()) return [];
  return normalizeTagList(input.split(','));
}

export function computeTagBreakdown(expenses: readonly Expense[]): TagSummary[] {
  const byKey = new Map<
    string,
    { tag: string; totalMinor: number; count: number }
  >();

  for (const exp of expenses) {
    if (exp.isSettlement || !exp.tags || exp.tags.length === 0) continue;
    const cleanTags = normalizeTagList(exp.tags);
    for (const tag of cleanTags) {
      const key = tag.toLowerCase();
      const existing = byKey.get(key);
      if (existing) {
        existing.totalMinor += exp.amountMinor;
        existing.count += 1;
      } else {
        byKey.set(key, {
          tag,
          totalMinor: exp.amountMinor,
          count: 1,
        });
      }
    }
  }

  return Array.from(byKey.values()).sort(
    (a, b) =>
      b.totalMinor - a.totalMinor ||
      b.count - a.count ||
      a.tag.localeCompare(b.tag),
  );
}

export function collectTripTags(
  expenses: readonly Expense[],
  recurringExpenses: readonly RecurringExpense[] = [],
): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const summary = computeTagBreakdown(expenses);
  for (const item of summary) {
    const key = item.tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      ordered.push(item.tag);
    }
  }

  for (const rule of recurringExpenses) {
    for (const tag of normalizeTagList(rule.tags)) {
      const key = tag.toLowerCase();
      if (!seen.has(key)) {
        seen.add(key);
        ordered.push(tag);
      }
    }
  }

  return ordered;
}
