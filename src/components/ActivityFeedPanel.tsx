import {
  ArrowRight,
  CheckCircle2,
  History,
  Pencil,
  Plus,
  Receipt,
  RotateCcw,
  Search,
  Settings2,
  Trash2,
  UserCheck,
  UserPlus,
  Vote,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { TripActivityEntry, TripActivityKind } from '../types/trip';
import {
  filterActivityLog,
  formatRelativeActivityTime,
  isActivityReversible,
  type ActivityFilterCategory,
} from '../utils/activityLog';

interface ActivityFeedPanelProps {
  entries: TripActivityEntry[];
  myFriendId?: string | null;
  myUid?: string | null;
  onUndo?: (activityId: string) => void;
}

interface RecentActivityPreviewProps {
  entries: TripActivityEntry[];
  myFriendId?: string | null;
  myUid?: string | null;
  onUndo?: (activityId: string) => void;
  onViewAll: () => void;
}

const FILTER_TABS: Array<{ id: ActivityFilterCategory; label: string }> = [
  { id: 'all', label: 'All' },
  { id: 'expenses', label: 'Receipts' },
  { id: 'settlements', label: 'Settlements' },
  { id: 'collaboration', label: 'Collaboration' },
];

function getActivityIcon(kind: TripActivityKind) {
  switch (kind) {
    case 'expense-added':
      return Plus;
    case 'expense-edited':
      return Pencil;
    case 'expense-deleted':
    case 'settlement-deleted':
      return Trash2;
    case 'settlement-recorded':
      return CheckCircle2;
    case 'poll-created':
    case 'poll-voted':
    case 'poll-closed':
      return Vote;
    case 'traveler-added':
      return UserPlus;
    case 'traveler-claimed':
      return UserCheck;
    case 'trip-updated':
      return Settings2;
    default:
      return Receipt;
  }
}

function getIconTone(kind: TripActivityKind, undone: boolean): string {
  if (undone) return 'border-slate-200 bg-slate-50 text-slate-400';
  if (kind === 'expense-deleted' || kind === 'settlement-deleted') {
    return 'border-red-200 bg-red-50/70 text-red-700';
  }
  if (kind === 'settlement-recorded') {
    return 'border-emerald-200 bg-emerald-50/70 text-emerald-700';
  }
  if (kind === 'traveler-claimed' || kind === 'expense-added') {
    return 'border-blue-200 bg-blue-50/70 text-blue-700';
  }
  return 'border-slate-200 bg-slate-50 text-slate-600';
}

function isActorCurrentUser(
  entry: TripActivityEntry,
  myFriendId?: string | null,
  myUid?: string | null,
): boolean {
  if (myUid && entry.actorUid && entry.actorUid === myUid) return true;
  if (myFriendId && entry.actorFriendId && entry.actorFriendId === myFriendId) {
    return true;
  }
  return false;
}

export function ActivityFeedPanel({
  entries,
  myFriendId,
  myUid,
  onUndo,
}: ActivityFeedPanelProps) {
  const [filter, setFilter] = useState<ActivityFilterCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const visibleEntries = useMemo(
    () => filterActivityLog(entries, filter, searchQuery),
    [entries, filter, searchQuery],
  );

  const reversibleCount = useMemo(
    () => entries.filter(isActivityReversible).length,
    [entries],
  );

  return (
    <section
      id="activity-feed"
      aria-labelledby="activity-feed-heading"
      data-testid="activity-feed-panel"
      className="space-y-4"
    >
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2
              id="activity-feed-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Live Activity &amp; Change History
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {entries.length === 0
                ? 'Every receipt change, settlement, poll vote, and profile claim appears here.'
                : `${entries.length} recorded ${
                    entries.length === 1 ? 'change' : 'changes'
                  }${
                    reversibleCount > 0
                      ? ` · ${reversibleCount} reversible with one-click Undo`
                      : ''
                  }`}
            </p>
          </div>
        </div>

        {entries.length > 0 && (
          <div className="mt-4 flex flex-col gap-3 border-t border-slate-100 pt-3.5 sm:flex-row sm:items-center sm:justify-between">
            <div
              role="group"
              aria-label="Filter activity by type"
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              {FILTER_TABS.map((tab) => {
                const active = filter === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setFilter(tab.id)}
                    aria-pressed={active}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </div>

            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <label htmlFor="activity-search-input" className="sr-only">
                Search activity history
              </label>
              <input
                id="activity-search-input"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search person or change..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <History className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No trip edits recorded yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add, edit, or delete a receipt, record a settlement, or claim a traveler profile to see live history and undo options.
          </p>
        </div>
      ) : visibleEntries.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No activity matches this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setFilter('all');
              setSearchQuery('');
            }}
            className="mt-2 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Reset activity filters
          </button>
        </div>
      ) : (
        <div className="rounded-xl border border-slate-200 bg-white overflow-hidden">
          <ul className="divide-y divide-slate-100" data-testid="activity-log-list">
            {visibleEntries.map((entry) => {
              const Icon = getActivityIcon(entry.kind);
              const isUndone = Boolean(entry.undoneAt);
              const canUndo = isActivityReversible(entry);
              const isMe = isActorCurrentUser(entry, myFriendId, myUid);
              const timeLabel = formatRelativeActivityTime(entry.createdAt);

              return (
                <li
                  key={entry.id}
                  data-testid={`activity-item-${entry.id}`}
                  className="flex flex-col gap-3 px-5 py-3.5 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border ${getIconTone(
                        entry.kind,
                        isUndone,
                      )}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-3.5 w-3.5" />
                    </div>

                    <div className="min-w-0">
                      <p
                        className={`text-sm font-medium ${
                          isUndone
                            ? 'text-slate-400 line-through'
                            : 'text-slate-900'
                        }`}
                      >
                        {entry.summary}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                        <span className="font-medium text-slate-700">
                          {entry.actorName}
                          {isMe ? ' (You)' : ''}
                        </span>
                        {entry.detail && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{entry.detail}</span>
                          </>
                        )}
                        {timeLabel && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="tabular-nums">{timeLabel}</span>
                          </>
                        )}
                        {isUndone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-medium text-slate-400">
                              Undone
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {canUndo && onUndo && (
                    <button
                      type="button"
                      onClick={() => onUndo(entry.id)}
                      data-testid={`undo-activity-${entry.id}`}
                      className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0 sm:self-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Undo</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </section>
  );
}

export function RecentActivityPreview({
  entries,
  myFriendId,
  myUid,
  onUndo,
  onViewAll,
}: RecentActivityPreviewProps) {
  const recent = entries.slice(0, 3);

  return (
    <section
      aria-labelledby="recent-activity-heading"
      data-testid="recent-activity-preview"
      className="rounded-xl border border-slate-200 bg-white"
    >
      <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-4">
        <div>
          <h2
            id="recent-activity-heading"
            className="font-display text-base font-semibold text-slate-900"
          >
            Recent Activity
          </h2>
          <p className="mt-0.5 text-xs text-slate-500">
            Live trip updates with quick undo.
          </p>
        </div>

        <button
          type="button"
          onClick={onViewAll}
          data-testid="view-all-activity-button"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <span>Full History</span>
          <ArrowRight className="h-3 w-3 text-slate-400" aria-hidden="true" />
        </button>
      </div>

      {recent.length === 0 ? (
        <div className="px-5 py-6 text-center text-xs text-slate-500">
          Edits, deletions, and group votes appear here as collaborators make changes.
        </div>
      ) : (
        <ul className="divide-y divide-slate-100">
          {recent.map((entry) => {
            const isUndone = Boolean(entry.undoneAt);
            const canUndo = isActivityReversible(entry);
            const isMe = isActorCurrentUser(entry, myFriendId, myUid);
            const timeLabel = formatRelativeActivityTime(entry.createdAt);

            return (
              <li
                key={entry.id}
                className="flex items-center justify-between gap-3 px-5 py-3 text-xs"
              >
                <div className="min-w-0">
                  <p
                    className={`truncate font-medium ${
                      isUndone ? 'text-slate-400 line-through' : 'text-slate-800'
                    }`}
                  >
                    {entry.summary}
                  </p>
                  <p className="mt-0.5 truncate text-slate-500 tabular-nums">
                    {entry.actorName}
                    {isMe ? ' (You)' : ''}
                    {timeLabel ? ` · ${timeLabel}` : ''}
                    {isUndone ? ' · Undone' : ''}
                  </p>
                </div>

                {canUndo && onUndo && (
                  <button
                    type="button"
                    onClick={() => onUndo(entry.id)}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:border-blue-300 hover:bg-blue-50 hover:text-blue-700 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    <span>Undo</span>
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
