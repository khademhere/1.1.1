import {
  CalendarDays,
  ChevronRight,
  CornerDownLeft,
  Layers,
  Receipt,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  filterCommandItems,
  groupCommandsByCategory,
  type CommandCategory,
  type CommandItem,
} from '../utils/commandPalette';

interface CommandPaletteProps {
  isOpen: boolean;
  items: CommandItem[];
  onClose: () => void;
}

function getCategoryIcon(category: CommandCategory) {
  switch (category) {
    case 'Navigate':
      return ChevronRight;
    case 'Actions':
      return Sparkles;
    case 'Trips':
      return Layers;
    case 'Receipts':
      return Receipt;
    case 'Itinerary':
      return CalendarDays;
  }
}

export function CommandPalette({
  isOpen,
  items,
  onClose,
}: CommandPaletteProps) {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const activeItemRef = useRef<HTMLButtonElement | null>(null);

  const filtered = useMemo(
    () => filterCommandItems(items, query),
    [items, query],
  );
  const grouped = useMemo(
    () => groupCommandsByCategory(filtered),
    [filtered],
  );

  // Flat order matching rendered groups so ArrowUp/ArrowDown align visually
  const flatOrdered = useMemo(
    () => grouped.flatMap((group) => group.items),
    [grouped],
  );

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setActiveIndex(0);
    const timer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(timer);
  }, [isOpen]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    activeItemRef.current?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length === 0 ? 0 : (prev + 1) % flatOrdered.length,
        );
        return;
      }
      if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          flatOrdered.length === 0
            ? 0
            : (prev - 1 + flatOrdered.length) % flatOrdered.length,
        );
        return;
      }
      if (e.key === 'Enter' && flatOrdered[activeIndex]) {
        e.preventDefault();
        const chosen = flatOrdered[activeIndex];
        onClose();
        chosen.onSelect();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, flatOrdered, activeIndex, onClose]);

  if (!isOpen) return null;

  let runningIndex = 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-slate-900/45 px-4 pt-[12vh] backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        data-testid="command-palette-modal"
        className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
      >
        <div className="flex items-center gap-3 border-b border-slate-200 px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to a tab, trip, receipt, stop, or action..."
            data-testid="command-palette-input"
            aria-label="Search commands"
            className="min-w-0 flex-1 bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close command palette"
            className="hidden sm:inline-flex items-center rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800"
          >
            Esc
          </button>
        </div>

        <div
          className="max-h-[55vh] overflow-y-auto p-2"
          data-testid="command-palette-results"
        >
          {grouped.length === 0 ? (
            <div className="px-4 py-10 text-center">
              <p className="text-sm font-medium text-slate-700">
                No matching commands
              </p>
              <p className="mt-1 text-xs text-slate-400">
                Try searching for &ldquo;map&rdquo;, &ldquo;csv&rdquo;, &ldquo;owes&rdquo;, &ldquo;template&rdquo;, or a receipt name.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              {grouped.map((group) => {
                const Icon = getCategoryIcon(group.category);
                return (
                  <div key={group.category}>
                    <p className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                      {group.category}
                    </p>
                    <ul className="space-y-0.5">
                      {group.items.map((item) => {
                        const idx = runningIndex;
                        runningIndex += 1;
                        const isActive = idx === activeIndex;
                        return (
                          <li key={item.id}>
                            <button
                              ref={isActive ? activeItemRef : null}
                              type="button"
                              onMouseEnter={() => setActiveIndex(idx)}
                              onClick={() => {
                                onClose();
                                item.onSelect();
                              }}
                              data-testid={`command-item-${item.id}`}
                              className={`flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors ${
                                isActive
                                  ? 'bg-blue-50 text-blue-900'
                                  : 'text-slate-800 hover:bg-slate-50'
                              }`}
                            >
                              <div className="flex min-w-0 items-center gap-2.5">
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-md border ${
                                    isActive
                                      ? 'border-blue-200 bg-white text-blue-700'
                                      : 'border-slate-200 bg-slate-50 text-slate-500'
                                  }`}
                                >
                                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                                </span>
                                <div className="min-w-0">
                                  <p className="truncate text-sm font-medium">
                                    {item.label}
                                  </p>
                                  {item.subtitle && (
                                    <p
                                      className={`truncate text-xs ${
                                        isActive ? 'text-blue-700/80' : 'text-slate-500'
                                      }`}
                                    >
                                      {item.subtitle}
                                    </p>
                                  )}
                                </div>
                              </div>

                              <div className="flex items-center gap-2 shrink-0">
                                {item.shortcut && (
                                  <kbd className="rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-[11px] font-medium text-slate-500">
                                    {item.shortcut}
                                  </kbd>
                                )}
                                {isActive && (
                                  <CornerDownLeft
                                    className="h-3.5 w-3.5 text-blue-600"
                                    aria-hidden="true"
                                  />
                                )}
                              </div>
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-4 py-2 text-[11px] text-slate-500">
          <div className="flex items-center gap-3">
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px]">↑</kbd>
              <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px]">↓</kbd>
              <span>Navigate</span>
            </span>
            <span className="inline-flex items-center gap-1">
              <kbd className="rounded border border-slate-200 bg-white px-1 font-mono text-[10px]">↵</kbd>
              <span>Select</span>
            </span>
          </div>
          <span>
            {flatOrdered.length} {flatOrdered.length === 1 ? 'result' : 'results'}
          </span>
        </div>
      </div>
    </div>
  );
}
