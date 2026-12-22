import { Keyboard, Moon, Plus, Search, Sun } from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';

export type WorkspaceView =
  | 'ledger'
  | 'map'
  | 'timeline'
  | 'packing'
  | 'polls'
  | 'activity';

interface TopBarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  onOpenAddExpense: () => void;
  onOpenCommandPalette?: () => void;
  onOpenShortcuts?: () => void;
  isDark?: boolean;
  onToggleTheme?: () => void;
  disabledAdd?: boolean;
}

const NAV_ITEMS: Array<{ id: WorkspaceView; label: string }> = [
  { id: 'ledger', label: 'Ledger' },
  { id: 'map', label: 'Map' },
  { id: 'timeline', label: 'Itinerary' },
  { id: 'packing', label: 'Packing' },
  { id: 'polls', label: 'Polls' },
  { id: 'activity', label: 'Activity' },
];

export function TopBar({
  activeView,
  onSelectView,
  onOpenAddExpense,
  onOpenCommandPalette,
  onOpenShortcuts,
  isDark = false,
  onToggleTheme,
  disabledAdd = false,
}: TopBarProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-[1280px] items-center justify-between gap-4 px-4 py-3.5 sm:gap-8 sm:px-6 lg:px-8">
        <a
          href="#overview"
          onClick={() => onSelectView('ledger')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2 rounded"
        >
          Wayfare Split
        </a>

        <nav
          aria-label="Primary navigation"
          className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600"
        >
          {NAV_ITEMS.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectView(item.id)}
                aria-current={active ? 'page' : undefined}
                data-testid={`topnav-${item.id}`}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors hover:text-slate-900 hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                  active ? 'font-semibold text-blue-700' : 'text-slate-600'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />
          {onOpenCommandPalette && (
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette (Cmd+K or Ctrl+K)"
              title="Search & jump (⌘K / Ctrl+K)"
              data-testid="open-command-palette-button"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Search className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span className="hidden lg:inline">Search</span>
              <kbd className="hidden lg:inline rounded border border-slate-200 bg-slate-50 px-1 py-0.5 font-mono text-[10px] font-semibold text-slate-500">
                ⌘K
              </kbd>
            </button>
          )}
          {onToggleTheme && (
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              aria-pressed={isDark}
              data-testid="toggle-dark-mode-button"
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {isDark ? (
                <Sun className="h-4 w-4 text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          )}
          {onOpenShortcuts && (
            <button
              type="button"
              onClick={onOpenShortcuts}
              aria-label="Keyboard shortcuts"
              title="Keyboard shortcuts (?)"
              data-testid="open-shortcuts-button"
              className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={onOpenAddExpense}
            disabled={disabledAdd}
            className="inline-flex items-center gap-2 rounded-lg bg-blue-700 px-3.5 py-2 text-sm font-medium text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 sm:px-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
          >
            <Plus className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>Add Expense</span>
          </button>
        </div>
      </div>
    </header>
  );
}
