import {
  CheckSquare,
  ListChecks,
  Plus,
  Square,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ChecklistCategory, ChecklistItem, Friend } from '../types/trip';
import {
  CHECKLIST_CATEGORY_LABELS,
  computeAssigneeWorkload,
  computeChecklistStats,
  filterChecklistItems,
  normalizeChecklistTitle,
  sortChecklistItems,
} from '../utils/checklist';

interface TripChecklistPanelProps {
  items: ChecklistItem[];
  friends: Friend[];
  fullHeight?: boolean;
  onAddItem: (item: {
    title: string;
    category: ChecklistCategory;
    assignedToId?: string;
  }) => void;
  onToggleItem: (itemId: string) => void;
  onAssignItem: (itemId: string, assignedToId?: string) => void;
  onDeleteItem: (itemId: string) => void;
  onClearCompleted: () => void;
}

export function TripChecklistPanel({
  items,
  friends,
  fullHeight = false,
  onAddItem,
  onToggleItem,
  onAssignItem,
  onDeleteItem,
  onClearCompleted,
}: TripChecklistPanelProps) {
  const [titleInput, setTitleInput] = useState('');
  const [categoryInput, setCategoryInput] = useState<ChecklistCategory>('packing');
  const [assigneeInput, setAssigneeInput] = useState<string>('');
  const [formError, setFormError] = useState<string | null>(null);

  const [categoryFilter, setCategoryFilter] = useState<'all' | ChecklistCategory>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'done'>('all');
  const [assigneeFilter, setAssigneeFilter] = useState<string>('all');

  const validFriendIds = useMemo(
    () => new Set(friends.map((f) => f.id)),
    [friends],
  );

  const stats = useMemo(() => computeChecklistStats(items), [items]);
  const workload = useMemo(
    () => computeAssigneeWorkload(items, friends),
    [items, friends],
  );

  const filteredItems = useMemo(() => {
    const filtered = filterChecklistItems(
      items,
      {
        category: categoryFilter,
        status: statusFilter,
        assigneeId: assigneeFilter,
      },
      validFriendIds,
    );
    return sortChecklistItems(filtered);
  }, [items, categoryFilter, statusFilter, assigneeFilter, validFriendIds]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeChecklistTitle(titleInput);
    if (!cleaned) {
      setFormError('Enter a gear item or activity task to add.');
      return;
    }
    onAddItem({
      title: cleaned,
      category: categoryInput,
      assignedToId: assigneeInput || undefined,
    });
    setTitleInput('');
    setFormError(null);
  };

  const pendingSummary = workload.filter((entry) => entry.pending > 0);

  return (
    <section
      id="checklist"
      aria-labelledby="checklist-heading"
      data-testid="trip-checklist-panel"
      className="scroll-mt-20 rounded-xl border border-slate-200 bg-white"
    >
      {/* Header + Progress Bar */}
      <div className="border-b border-slate-200 p-5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2
              id="checklist-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Packing &amp; Activity Checklist
            </h2>
            <p
              className="mt-0.5 text-xs text-slate-500 tabular-nums"
              data-testid="checklist-progress-label"
            >
              {stats.total === 0
                ? 'Assign shared gear and activity tasks across travelers.'
                : `${stats.completed} of ${stats.total} ready · ${stats.pending} pending`}
            </p>
          </div>

          {stats.completed > 0 && (
            <button
              type="button"
              onClick={onClearCompleted}
              data-testid="checklist-clear-done"
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Clear Done
            </button>
          )}
        </div>

        {stats.total > 0 && (
          <div className="mt-3 flex items-center gap-2.5">
            <div
              className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100"
              role="progressbar"
              aria-valuenow={stats.percentComplete}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-label="Checklist completion progress"
            >
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-200"
                style={{ width: `${stats.percentComplete}%` }}
              />
            </div>
            <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
              {stats.percentComplete}%
            </span>
          </div>
        )}
      </div>

      {/* Inline Add Item Form */}
      <form
        onSubmit={handleSubmit}
        className="border-b border-slate-100 bg-slate-50/50 px-5 py-3.5 space-y-2.5"
      >
        <div>
          <label htmlFor="checklist-title-input" className="sr-only">
            Packing or activity item
          </label>
          <input
            id="checklist-title-input"
            type="text"
            value={titleInput}
            onChange={(e) => {
              setTitleInput(e.target.value);
              if (formError) setFormError(null);
            }}
            placeholder="Add gear or activity task (e.g. Trail adapter)..."
            maxLength={90}
            className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_1fr_auto]">
          <div>
            <label htmlFor="checklist-category-select" className="sr-only">
              Checklist category
            </label>
            <select
              id="checklist-category-select"
              value={categoryInput}
              onChange={(e) => setCategoryInput(e.target.value as ChecklistCategory)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="packing">Packing Gear</option>
              <option value="activity">Activity Prep</option>
            </select>
          </div>

          <div>
            <label htmlFor="checklist-assignee-select" className="sr-only">
              Assign to traveler
            </label>
            <select
              id="checklist-assignee-select"
              value={assigneeInput}
              onChange={(e) => setAssigneeInput(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus-visible:ring-2 focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="">Unassigned</option>
              {friends.map((f) => (
                <option key={f.id} value={f.id}>
                  Assign: {f.name}
                </option>
              ))}
            </select>
          </div>

          <button
            type="submit"
            data-testid="checklist-add-button"
            className="inline-flex items-center justify-center gap-1 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Item</span>
          </button>
        </div>

        {formError && (
          <p role="alert" className="text-xs font-medium text-red-700">
            {formError}
          </p>
        )}
      </form>

      {/* Filter Toolbar (only shown when items exist) */}
      {items.length > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 px-5 py-2.5">
          <div
            role="group"
            aria-label="Filter checklist by category"
            className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5"
          >
            {(
              [
                { id: 'all', label: 'All' },
                { id: 'packing', label: 'Packing' },
                { id: 'activity', label: 'Activities' },
              ] as const
            ).map((tab) => {
              const active = categoryFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setCategoryFilter(tab.id)}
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

          <div className="flex items-center gap-1.5">
            <label htmlFor="checklist-filter-status" className="sr-only">
              Filter by completion status
            </label>
            <select
              id="checklist-filter-status"
              value={statusFilter}
              onChange={(e) =>
                setStatusFilter(e.target.value as 'all' | 'pending' | 'done')
              }
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="all">All Status</option>
              <option value="pending">Pending</option>
              <option value="done">Ready</option>
            </select>

            <label htmlFor="checklist-filter-assignee" className="sr-only">
              Filter by traveler
            </label>
            <select
              id="checklist-filter-assignee"
              value={assigneeFilter}
              onChange={(e) => setAssigneeFilter(e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            >
              <option value="all">All Travelers</option>
              <option value="unassigned">Unassigned</option>
              {friends.map((f) => {
                const count =
                  workload.find((w) => w.friendId === f.id)?.total ?? 0;
                return (
                  <option key={f.id} value={f.id}>
                    {f.name} ({count})
                  </option>
                );
              })}
            </select>
          </div>
        </div>
      )}

      {/* Checklist Rows / Empty States */}
      {items.length === 0 ? (
        <div className="px-5 py-8 text-center">
          <div className="mx-auto flex h-9 w-9 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-500">
            <ListChecks className="h-4 w-4" aria-hidden="true" />
          </div>
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No packing or activity items yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add shared gear or trip prep tasks above and assign who brings what.
          </p>
        </div>
      ) : filteredItems.length === 0 ? (
        <div className="px-5 py-7 text-center">
          <p className="text-xs font-medium text-slate-600">
            No checklist items match this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setStatusFilter('all');
              setAssigneeFilter('all');
            }}
            className="mt-1.5 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Reset checklist filters
          </button>
        </div>
      ) : (
        <ul
          className={`divide-y divide-slate-100 ${fullHeight ? '' : 'max-h-96 overflow-y-auto'}`}
          data-testid="checklist-items"
        >
          {filteredItems.map((item) => {
            const currentAssignee =
              item.assignedToId && validFriendIds.has(item.assignedToId)
                ? item.assignedToId
                : '';

            return (
              <li
                key={item.id}
                className="flex items-start justify-between gap-2.5 px-5 py-3 transition-colors hover:bg-slate-50/70"
              >
                <div className="flex min-w-0 flex-1 items-start gap-2.5">
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={item.completed}
                    onClick={() => onToggleItem(item.id)}
                    aria-label={
                      item.completed
                        ? `Mark '${item.title}' as pending`
                        : `Mark '${item.title}' as packed or done`
                    }
                    className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      item.completed
                        ? 'text-emerald-700 hover:text-emerald-800'
                        : 'text-slate-400 hover:text-blue-700'
                    }`}
                  >
                    {item.completed ? (
                      <CheckSquare className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Square className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>

                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-sm leading-snug ${
                        item.completed
                          ? 'text-slate-400 line-through'
                          : 'font-medium text-slate-900'
                      }`}
                    >
                      {item.title}
                    </p>
                    <p className="mt-0.5 text-xs text-slate-500">
                      {CHECKLIST_CATEGORY_LABELS[item.category]}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <select
                    value={currentAssignee}
                    onChange={(e) =>
                      onAssignItem(item.id, e.target.value || undefined)
                    }
                    aria-label={`Assign '${item.title}' to traveler`}
                    className={`max-w-[6.75rem] rounded-md border px-2 py-1 text-xs font-medium transition-colors focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${
                      currentAssignee
                        ? 'border-slate-200 bg-white text-slate-700'
                        : 'border-amber-200 bg-amber-50/70 text-amber-800'
                    }`}
                  >
                    <option value="">Unassigned</option>
                    {friends.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => onDeleteItem(item.id)}
                    aria-label={`Delete checklist item '${item.title}'`}
                    title="Remove item"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Workload Summary Footer */}
      {items.length > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 bg-slate-50/50 px-5 py-2.5 text-xs text-slate-600 rounded-b-xl"
          data-testid="checklist-workload-summary"
        >
          {pendingSummary.length === 0 ? (
            <span className="font-medium text-emerald-700">
              All group gear and activity tasks are ready.
            </span>
          ) : (
            <span className="tabular-nums">
              Pending:{' '}
              {pendingSummary
                .map((entry) => `${entry.name} (${entry.pending})`)
                .join(' · ')}
            </span>
          )}
        </div>
      )}
    </section>
  );
}
