import { CheckCircle2, ClipboardList, Users } from 'lucide-react';
import { useMemo } from 'react';
import type { ChecklistCategory, ChecklistItem, Friend } from '../types/trip';
import { computeAssigneeWorkload, computeChecklistStats } from '../utils/checklist';
import { TripChecklistPanel } from './TripChecklistPanel';

interface PackingWorkspaceProps {
  items: ChecklistItem[];
  friends: Friend[];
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

export function PackingWorkspace({
  items,
  friends,
  onAddItem,
  onToggleItem,
  onAssignItem,
  onDeleteItem,
  onClearCompleted,
}: PackingWorkspaceProps) {
  const stats = useMemo(() => computeChecklistStats(items), [items]);
  const workload = useMemo(
    () => computeAssigneeWorkload(items, friends),
    [items, friends],
  );

  const validFriendIds = useMemo(
    () => new Set(friends.map((f) => f.id)),
    [friends],
  );
  const unassignedItems = useMemo(
    () => items.filter((item) => !item.assignedToId || !validFriendIds.has(item.assignedToId)),
    [items, validFriendIds],
  );

  return (
    <div
      data-testid="packing-workspace"
      className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
    >
      <div className="lg:col-span-8">
        <TripChecklistPanel
          items={items}
          friends={friends}
          fullHeight
          onAddItem={onAddItem}
          onToggleItem={onToggleItem}
          onAssignItem={onAssignItem}
          onDeleteItem={onDeleteItem}
          onClearCompleted={onClearCompleted}
        />
      </div>

      <aside className="space-y-6 lg:col-span-4">
        <section className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-4">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4 text-blue-700" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Traveler Workload
              </h2>
            </div>
            <p className="mt-0.5 text-xs text-slate-500">
              Gear and activity responsibilities split across your group.
            </p>
          </div>

          <div className="divide-y divide-slate-100">
            {friends.map((friend) => {
              const entry = workload.find((w) => w.friendId === friend.id);
              const total = entry?.total ?? 0;
              const pending = entry?.pending ?? 0;
              const done = total - pending;
              const pct = total > 0 ? Math.round((done / total) * 100) : 0;

              return (
                <div key={friend.id} className="px-5 py-3.5 space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="font-medium text-slate-900 truncate">
                      {friend.name}
                    </span>
                    <span className="font-mono text-xs text-slate-600 tabular-nums shrink-0">
                      {total === 0 ? '0 items' : `${done}/${total} ready`}
                    </span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                    <div
                      className={`h-full rounded-full transition-all duration-200 ${
                        total > 0 && pending === 0 ? 'bg-emerald-600' : 'bg-blue-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}

            <div className="flex items-center justify-between gap-2 bg-slate-50/70 px-5 py-3 text-xs">
              <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                <ClipboardList className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Unassigned tasks</span>
              </span>
              <span
                className={`font-mono font-semibold tabular-nums ${
                  unassignedItems.filter((i) => !i.completed).length > 0
                    ? 'text-amber-700'
                    : 'text-slate-600'
                }`}
              >
                {unassignedItems.filter((i) => !i.completed).length} pending
              </span>
            </div>
          </div>
        </section>

        <section className="rounded-xl border border-slate-200 bg-white p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
            <CheckCircle2
              className={`h-4 w-4 ${
                stats.total > 0 && stats.pending === 0
                  ? 'text-emerald-600'
                  : 'text-blue-700'
              }`}
              aria-hidden="true"
            />
            <span>Readiness Summary</span>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 tabular-nums">
            {stats.total === 0
              ? 'Add shared gear or reservation tasks on the left to coordinate packing responsibilities before departure.'
              : stats.pending === 0
                ? `All ${stats.total} packing and prep items are checked off.`
                : `${stats.completed} of ${stats.total} tasks complete (${stats.percentComplete}%). ${stats.pending} ${stats.pending === 1 ? 'item' : 'items'} still to pack or confirm.`}
          </p>
        </section>
      </aside>
    </div>
  );
}
