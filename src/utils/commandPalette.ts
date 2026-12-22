export type CommandCategory =
  | 'Navigate'
  | 'Actions'
  | 'Trips'
  | 'Receipts'
  | 'Itinerary';

export interface CommandItem {
  id: string;
  category: CommandCategory;
  label: string;
  subtitle?: string;
  shortcut?: string;
  keywords?: string[];
  disabled?: boolean;
  onSelect: () => void;
}

const CATEGORY_ORDER: CommandCategory[] = [
  'Navigate',
  'Actions',
  'Trips',
  'Receipts',
  'Itinerary',
];

function scoreCommand(item: CommandItem, normalizedQuery: string): number {
  if (!normalizedQuery) return 1;

  const label = item.label.toLowerCase();
  const subtitle = (item.subtitle ?? '').toLowerCase();
  const keywords = (item.keywords ?? []).join(' ').toLowerCase();

  if (label === normalizedQuery) return 100;
  if (label.startsWith(normalizedQuery)) return 85;

  const tokens = normalizedQuery.split(/\s+/).filter(Boolean);
  const haystack = `${label} ${subtitle} ${keywords} ${item.category.toLowerCase()}`;

  for (const token of tokens) {
    if (!haystack.includes(token)) return 0;
  }

  if (label.includes(normalizedQuery)) return 70;
  if (tokens.every((t) => label.includes(t))) return 60;
  if (subtitle.includes(normalizedQuery)) return 45;
  if (keywords.includes(normalizedQuery)) return 35;
  return 25;
}

export function filterCommandItems(
  items: CommandItem[],
  rawQuery: string,
  maxPerCategoryEmpty = 6,
): CommandItem[] {
  const query = rawQuery.trim().toLowerCase();

  if (!query) {
    const result: CommandItem[] = [];
    for (const category of CATEGORY_ORDER) {
      const catItems = items
        .filter((i) => i.category === category && !i.disabled)
        .slice(0, maxPerCategoryEmpty);
      result.push(...catItems);
    }
    return result;
  }

  return items
    .map((item, idx) => ({ item, score: scoreCommand(item, query), idx }))
    .filter((entry) => entry.score > 0 && !entry.item.disabled)
    .sort((a, b) => {
      if (b.score !== a.score) return b.score - a.score;
      const catDiff =
        CATEGORY_ORDER.indexOf(a.item.category) -
        CATEGORY_ORDER.indexOf(b.item.category);
      if (catDiff !== 0) return catDiff;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

export function groupCommandsByCategory(
  items: CommandItem[],
): Array<{ category: CommandCategory; items: CommandItem[] }> {
  const buckets = new Map<CommandCategory, CommandItem[]>();
  for (const item of items) {
    const existing = buckets.get(item.category);
    if (existing) {
      existing.push(item);
    } else {
      buckets.set(item.category, [item]);
    }
  }

  return CATEGORY_ORDER.filter((cat) => buckets.has(cat)).map((category) => ({
    category,
    items: buckets.get(category)!,
  }));
}

export function isCommandPaletteShortcut(
  event: Pick<KeyboardEvent, 'key' | 'metaKey' | 'ctrlKey' | 'altKey'>,
): boolean {
  if (event.altKey) return false;
  if (!(event.metaKey || event.ctrlKey)) return false;
  return event.key.toLowerCase() === 'k';
}
