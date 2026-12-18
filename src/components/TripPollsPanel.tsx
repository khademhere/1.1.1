import {
  Calendar,
  Check,
  CheckCircle2,
  Compass,
  Lock,
  Plus,
  Trash2,
  Unlock,
  Utensils,
  Vote,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { Friend, PollCategory, TripPoll } from '../types/trip';
import {
  POLL_CATEGORY_LABELS,
  POLL_CATEGORY_OPTIONS,
  computePollResults,
  computePollsSummary,
  filterPolls,
  validateNewPollInput,
  validateNewPollOption,
} from '../utils/polls';

interface TripPollsPanelProps {
  polls: TripPoll[];
  friends: Friend[];
  myFriendId?: string | null;
  onCreatePoll: (input: {
    question: string;
    category: PollCategory;
    allowMultiple: boolean;
    createdById?: string;
    options: { label: string; detail?: string }[];
  }) => void;
  onToggleVote: (pollId: string, optionId: string, voterId: string) => void;
  onAddOption: (pollId: string, label: string, detail?: string) => void;
  onRemoveOption: (pollId: string, optionId: string) => void;
  onToggleClosed: (pollId: string) => void;
  onDeletePoll: (pollId: string) => void;
}

const CATEGORY_ICON_MAP: Record<PollCategory, typeof Compass> = {
  activity: Compass,
  restaurant: Utensils,
  dates: Calendar,
};

interface DraftOptionRow {
  key: string;
  label: string;
  detail: string;
}

function makeDraftOptionRows(): DraftOptionRow[] {
  return [
    { key: 'draft-1', label: '', detail: '' },
    { key: 'draft-2', label: '', detail: '' },
  ];
}

export function TripPollsPanel({
  polls,
  friends,
  myFriendId,
  onCreatePoll,
  onToggleVote,
  onAddOption,
  onRemoveOption,
  onToggleClosed,
  onDeletePoll,
}: TripPollsPanelProps) {
  const [activeVoterId, setActiveVoterId] = useState<string>(() =>
    myFriendId && friends.some((f) => f.id === myFriendId)
      ? myFriendId
      : (friends[0]?.id ?? ''),
  );
  const [categoryFilter, setCategoryFilter] = useState<'all' | PollCategory>(
    'all',
  );
  const [statusFilter, setStatusFilter] = useState<
    'all' | 'open' | 'closed' | 'needs-vote'
  >('all');

  // New Poll inline form state
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [newQuestion, setNewQuestion] = useState('');
  const [newCategory, setNewCategory] = useState<PollCategory>('activity');
  const [newAllowMultiple, setNewAllowMultiple] = useState(false);
  const [draftOptions, setDraftOptions] = useState<DraftOptionRow[]>(
    makeDraftOptionRows,
  );
  const [createError, setCreateError] = useState<string | null>(null);

  // Per-poll inline "Add Option" state
  const [addingOptionPollId, setAddingOptionPollId] = useState<string | null>(
    null,
  );
  const [extraOptionLabel, setExtraOptionLabel] = useState('');
  const [extraOptionDetail, setExtraOptionDetail] = useState('');
  const [extraOptionError, setExtraOptionError] = useState<string | null>(null);

  useEffect(() => {
    if (myFriendId && friends.some((f) => f.id === myFriendId)) {
      setActiveVoterId(myFriendId);
    }
  }, [myFriendId, friends]);

  useEffect(() => {
    if (friends.length === 0) {
      setActiveVoterId('');
      return;
    }
    if (!friends.some((f) => f.id === activeVoterId)) {
      setActiveVoterId(
        myFriendId && friends.some((f) => f.id === myFriendId)
          ? myFriendId
          : friends[0].id,
      );
    }
  }, [friends, activeVoterId, myFriendId]);

  const validFriendIds = useMemo(
    () => new Set(friends.map((f) => f.id)),
    [friends],
  );

  const friendNameMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const activeVoterName = activeVoterId
    ? friendNameMap.get(activeVoterId) ?? 'Traveler'
    : 'Traveler';

  const summary = useMemo(
    () => computePollsSummary(polls, activeVoterId || undefined),
    [polls, activeVoterId],
  );

  const visiblePolls = useMemo(
    () =>
      filterPolls(polls, {
        category: categoryFilter,
        status: statusFilter,
        activeVoterId: activeVoterId || undefined,
      }),
    [polls, categoryFilter, statusFilter, activeVoterId],
  );

  const activeCategoryMeta =
    POLL_CATEGORY_OPTIONS.find((opt) => opt.id === newCategory) ??
    POLL_CATEGORY_OPTIONS[0];

  const handleOpenCreate = () => {
    setCreateError(null);
    setShowCreateForm(true);
  };

  const handleAddDraftRow = () => {
    if (draftOptions.length >= 6) return;
    setDraftOptions((prev) => [
      ...prev,
      {
        key: `draft-${Date.now()}-${prev.length + 1}`,
        label: '',
        detail: '',
      },
    ]);
  };

  const handleRemoveDraftRow = (key: string) => {
    if (draftOptions.length <= 2) return;
    setDraftOptions((prev) => prev.filter((row) => row.key !== key));
  };

  const handleUpdateDraftRow = (
    key: string,
    field: 'label' | 'detail',
    value: string,
  ) => {
    setDraftOptions((prev) =>
      prev.map((row) => (row.key === key ? { ...row, [field]: value } : row)),
    );
    if (createError) setCreateError(null);
  };

  const handleSubmitNewPoll = (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateNewPollInput(newQuestion, draftOptions);
    if (!validation.ok) {
      setCreateError(validation.error);
      return;
    }

    onCreatePoll({
      question: validation.question,
      category: newCategory,
      allowMultiple: newAllowMultiple,
      createdById: activeVoterId || undefined,
      options: validation.options,
    });

    setNewQuestion('');
    setNewAllowMultiple(false);
    setDraftOptions(makeDraftOptionRows());
    setCreateError(null);
    setShowCreateForm(false);
  };

  const handleOpenExtraOption = (pollId: string) => {
    setAddingOptionPollId(pollId);
    setExtraOptionLabel('');
    setExtraOptionDetail('');
    setExtraOptionError(null);
  };

  const handleSubmitExtraOption = (e: React.FormEvent, poll: TripPoll) => {
    e.preventDefault();
    const check = validateNewPollOption(poll, extraOptionLabel);
    if (!check.ok) {
      setExtraOptionError(check.error);
      return;
    }
    onAddOption(poll.id, check.label, extraOptionDetail.trim() || undefined);
    setAddingOptionPollId(null);
    setExtraOptionLabel('');
    setExtraOptionDetail('');
    setExtraOptionError(null);
  };

  return (
    <section
      id="polls"
      aria-labelledby="polls-heading"
      data-testid="trip-polls-panel"
      className="space-y-4"
    >
      {/* Header & Controls Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              id="polls-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Group Trip Polls
            </h2>
            <p
              className="mt-0.5 text-xs text-slate-500 tabular-nums"
              data-testid="polls-summary-label"
            >
              {summary.total === 0
                ? 'Vote together on activities, restaurants, or trip dates.'
                : `${summary.openCount} open · ${summary.closedCount} closed${
                    activeVoterId
                      ? ` · ${summary.awaitingVoterCount} awaiting ${activeVoterName}’s vote`
                      : ''
                  }`}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Active Voter Switcher */}
            {friends.length > 0 && (
              <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-2.5 py-1">
                <label
                  htmlFor="poll-active-voter"
                  className="text-xs font-medium text-slate-600 whitespace-nowrap"
                >
                  Voting as
                </label>
                <select
                  id="poll-active-voter"
                  data-testid="poll-active-voter"
                  value={activeVoterId}
                  onChange={(e) => setActiveVoterId(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-slate-900 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.id === myFriendId ? ' (You)' : ''}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <button
              type="button"
              onClick={() =>
                showCreateForm ? setShowCreateForm(false) : handleOpenCreate()
              }
              aria-expanded={showCreateForm}
              data-testid="toggle-create-poll"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>New Poll</span>
            </button>
          </div>
        </div>

        {/* Category & Status Filter Bar */}
        {polls.length > 0 && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3.5">
            <div
              role="group"
              aria-label="Filter polls by topic"
              className="inline-flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setCategoryFilter('all')}
                aria-pressed={categoryFilter === 'all'}
                className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  categoryFilter === 'all'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All Topics ({summary.total})
              </button>
              {POLL_CATEGORY_OPTIONS.map((cat) => {
                const active = categoryFilter === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => setCategoryFilter(cat.id)}
                    aria-pressed={active}
                    className={`rounded-md px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 sm:px-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      active
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {cat.filterLabel} ({summary.byCategory[cat.id]})
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="poll-status-filter" className="sr-only">
                Filter polls by status
              </label>
              <select
                id="poll-status-filter"
                data-testid="poll-status-filter"
                value={statusFilter}
                onChange={(e) =>
                  setStatusFilter(
                    e.target.value as 'all' | 'open' | 'closed' | 'needs-vote',
                  )
                }
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="all">All Status</option>
                <option value="open">Open Only</option>
                {activeVoterId && (
                  <option value="needs-vote">
                    Needs {activeVoterName}’s Vote
                  </option>
                )}
                <option value="closed">Closed</option>
              </select>
            </div>
          </div>
        )}

        {/* Inline New Poll Form */}
        {showCreateForm && (
          <form
            onSubmit={handleSubmitNewPoll}
            data-testid="create-poll-form"
            className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3.5"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Create Group Poll
              </h3>
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                aria-label="Close new poll form"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label
                  htmlFor="poll-question-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Poll Question
                </label>
                <input
                  id="poll-question-input"
                  type="text"
                  value={newQuestion}
                  onChange={(e) => {
                    setNewQuestion(e.target.value);
                    if (createError) setCreateError(null);
                  }}
                  placeholder={activeCategoryMeta.questionPlaceholder}
                  maxLength={120}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="poll-category-select"
                  className="block text-xs font-medium text-slate-700"
                >
                  Topic
                </label>
                <select
                  id="poll-category-select"
                  value={newCategory}
                  onChange={(e) =>
                    setNewCategory(e.target.value as PollCategory)
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="activity">Activity</option>
                  <option value="restaurant">Restaurant</option>
                  <option value="dates">Dates</option>
                </select>
              </div>

              <div className="sm:col-span-3">
                <label
                  htmlFor="poll-voting-mode"
                  className="block text-xs font-medium text-slate-700"
                >
                  Vote Rule
                </label>
                <select
                  id="poll-voting-mode"
                  value={newAllowMultiple ? 'multi' : 'single'}
                  onChange={(e) =>
                    setNewAllowMultiple(e.target.value === 'multi')
                  }
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="single">Single choice</option>
                  <option value="multi">Allow multiple</option>
                </select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-700">
                  Options (min 2, max 6)
                </span>
                {draftOptions.length < 6 && (
                  <button
                    type="button"
                    onClick={handleAddDraftRow}
                    data-testid="add-draft-poll-option"
                    className="text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    + Add choice
                  </button>
                )}
              </div>

              <div className="space-y-2">
                {draftOptions.map((row, idx) => (
                  <div
                    key={row.key}
                    className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_0.85fr_auto]"
                  >
                    <div>
                      <label
                        htmlFor={`draft-opt-label-${row.key}`}
                        className="sr-only"
                      >
                        Option {idx + 1} title
                      </label>
                      <input
                        id={`draft-opt-label-${row.key}`}
                        type="text"
                        value={row.label}
                        onChange={(e) =>
                          handleUpdateDraftRow(row.key, 'label', e.target.value)
                        }
                        placeholder={
                          idx === 0
                            ? activeCategoryMeta.optionPlaceholder
                            : `Option ${idx + 1}`
                        }
                        maxLength={90}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor={`draft-opt-detail-${row.key}`}
                        className="sr-only"
                      >
                        Option {idx + 1} note
                      </label>
                      <input
                        id={`draft-opt-detail-${row.key}`}
                        type="text"
                        value={row.detail}
                        onChange={(e) =>
                          handleUpdateDraftRow(row.key, 'detail', e.target.value)
                        }
                        placeholder="Optional note (time, price, neighborhood)"
                        maxLength={70}
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    {draftOptions.length > 2 ? (
                      <button
                        type="button"
                        onClick={() => handleRemoveDraftRow(row.key)}
                        aria-label={`Remove option ${idx + 1}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    ) : (
                      <div className="hidden sm:block sm:w-8" aria-hidden="true" />
                    )}
                  </div>
                ))}
              </div>
            </div>

            {createError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {createError}
              </p>
            )}

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setShowCreateForm(false)}
                className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="save-poll-button"
                className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Launch Poll</span>
              </button>
            </div>
          </form>
        )}
      </div>

      {/* Empty States or Poll Cards Grid */}
      {friends.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
          <Vote className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            Add at least one traveler to start group voting
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Add trip members in the Balances panel on Ledger &amp; Splits to cast votes.
          </p>
        </div>
      ) : polls.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <Vote className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No group polls yet
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Create a poll so everyone can vote on excursions, dinner spots, or travel dates.
          </p>
          <button
            type="button"
            onClick={handleOpenCreate}
            className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <Plus className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Create First Poll</span>
          </button>
        </div>
      ) : visiblePolls.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center">
          <p className="text-sm font-medium text-slate-800">
            No polls match this filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setCategoryFilter('all');
              setStatusFilter('all');
            }}
            className="mt-2 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Reset poll filters
          </button>
        </div>
      ) : (
        <div
          className="grid grid-cols-1 gap-4 lg:grid-cols-2"
          data-testid="polls-grid"
        >
          {visiblePolls.map((poll) => {
            const CategoryIcon = CATEGORY_ICON_MAP[poll.category];
            const results = computePollResults(poll, validFriendIds);
            const createdByName = poll.createdById
              ? friendNameMap.get(poll.createdById)
              : undefined;
            const activeVoterVoted =
              Boolean(activeVoterId) &&
              results.uniqueVoterIds.includes(activeVoterId);
            const isAddingExtra = addingOptionPollId === poll.id;

            return (
              <article
                key={poll.id}
                data-testid={`poll-card-${poll.id}`}
                className="flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-5"
              >
                <div>
                  {/* Quiet Metadata Kicker (Zero-Pill Rule) */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-500">
                      <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                        <CategoryIcon
                          className="h-3.5 w-3.5 text-blue-700"
                          aria-hidden="true"
                        />
                        <span>{POLL_CATEGORY_LABELS[poll.category]}</span>
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      <span>
                        {poll.allowMultiple ? 'Multi-select' : 'Single choice'}
                      </span>
                      <span aria-hidden="true" className="text-slate-300">
                        ·
                      </span>
                      {poll.closed ? (
                        <span className="inline-flex items-center gap-1 font-medium text-slate-700">
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Closed</span>
                        </span>
                      ) : activeVoterId && !activeVoterVoted ? (
                        <span className="font-medium text-amber-700">
                          Needs {activeVoterName}’s vote
                        </span>
                      ) : (
                        <span className="font-medium text-emerald-700">Open</span>
                      )}
                      {createdByName && (
                        <>
                          <span aria-hidden="true" className="text-slate-300">
                            ·
                          </span>
                          <span>
                            By {createdByName}
                            {poll.createdById === myFriendId ? ' (You)' : ''}
                          </span>
                        </>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onDeletePoll(poll.id)}
                      aria-label={`Delete poll '${poll.question}'`}
                      title="Delete poll"
                      className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  {/* Poll Question */}
                  <h3 className="mt-2 font-display text-base font-semibold leading-snug text-slate-900">
                    {poll.question}
                  </h3>

                  {/* Poll Options */}
                  <div className="mt-4 space-y-2.5">
                    {results.options.map((entry) => {
                      const opt = entry.option;
                      const votedByActive =
                        Boolean(activeVoterId) &&
                        opt.voterIds.includes(activeVoterId);
                      const voterNames = opt.voterIds
                        .map((id) => {
                          const name = friendNameMap.get(id);
                          if (!name) return undefined;
                          return id === myFriendId ? `${name} (You)` : name;
                        })
                        .filter((n): n is string => Boolean(n));

                      const outcomeLabel = entry.isLeading
                        ? poll.closed
                          ? results.isTie
                            ? 'Tied Winner'
                            : 'Winner'
                          : results.isTie
                            ? 'Tied'
                            : 'Leading'
                        : null;

                      const barTone =
                        poll.closed && entry.isLeading
                          ? 'bg-emerald-100/80'
                          : votedByActive
                            ? 'bg-blue-100/80'
                            : entry.isLeading
                              ? 'bg-blue-50/90'
                              : 'bg-slate-100/90';

                      return (
                        <div key={opt.id} className="space-y-1">
                          <div className="flex items-stretch gap-1.5">
                            <button
                              type="button"
                              disabled={poll.closed || !activeVoterId}
                              onClick={() =>
                                onToggleVote(poll.id, opt.id, activeVoterId)
                              }
                              aria-pressed={votedByActive}
                              aria-label={
                                poll.closed
                                  ? `${opt.label}, ${entry.votes} votes (poll closed)`
                                  : votedByActive
                                    ? `Remove ${activeVoterName}'s vote for '${opt.label}'`
                                    : `Vote as ${activeVoterName} for '${opt.label}'`
                              }
                              data-testid={`poll-option-${poll.id}-${opt.id}`}
                              className={`relative flex-1 overflow-hidden rounded-lg border text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                                votedByActive
                                  ? 'border-blue-600 bg-white'
                                  : poll.closed && entry.isLeading
                                    ? 'border-emerald-500 bg-white'
                                    : 'border-slate-200 bg-white hover:border-slate-300'
                              } ${
                                poll.closed
                                  ? 'cursor-default'
                                  : 'cursor-pointer'
                              }`}
                            >
                              {/* Proportional Vote Bar */}
                              <div
                                aria-hidden="true"
                                className={`pointer-events-none absolute inset-y-0 left-0 transition-all duration-200 ${barTone}`}
                                style={{ width: `${entry.percentOfVoters}%` }}
                              />

                              <div className="relative z-10 flex items-center justify-between gap-3 px-3 py-2.5">
                                <div className="flex min-w-0 items-start gap-2.5">
                                  <span
                                    aria-hidden="true"
                                    className={`mt-0.5 inline-flex h-4 w-4 shrink-0 items-center justify-center rounded ${
                                      poll.allowMultiple ? 'rounded' : 'rounded-full'
                                    } border ${
                                      votedByActive
                                        ? 'border-blue-700 bg-blue-700 text-white'
                                        : 'border-slate-300 bg-white text-transparent'
                                    }`}
                                  >
                                    <Check className="h-2.5 w-2.5" />
                                  </span>

                                  <div className="min-w-0">
                                    <p className="text-sm font-medium leading-snug text-slate-900">
                                      {opt.label}
                                    </p>
                                    {opt.detail && (
                                      <p className="mt-0.5 text-xs text-slate-500">
                                        {opt.detail}
                                      </p>
                                    )}
                                  </div>
                                </div>

                                <div className="flex flex-col items-end shrink-0 tabular-nums">
                                  <span className="font-mono text-xs font-semibold text-slate-900">
                                    {entry.votes}{' '}
                                    {entry.votes === 1 ? 'vote' : 'votes'} ·{' '}
                                    {entry.percentOfVoters}%
                                  </span>
                                  {outcomeLabel && (
                                    <span
                                      className={`mt-0.5 inline-flex items-center gap-1 text-[11px] font-semibold ${
                                        poll.closed
                                          ? 'text-emerald-700'
                                          : 'text-blue-700'
                                      }`}
                                    >
                                      {poll.closed && (
                                        <CheckCircle2
                                          className="h-3 w-3"
                                          aria-hidden="true"
                                        />
                                      )}
                                      <span>{outcomeLabel}</span>
                                    </span>
                                  )}
                                </div>
                              </div>
                            </button>

                            {!poll.closed && poll.options.length > 2 && (
                              <button
                                type="button"
                                onClick={() => onRemoveOption(poll.id, opt.id)}
                                aria-label={`Remove option '${opt.label}'`}
                                title="Remove option"
                                className="inline-flex w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                              >
                                <X className="h-3.5 w-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>

                          {voterNames.length > 0 && (
                            <p className="px-1 text-xs text-slate-500">
                              Voted: {voterNames.join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {/* Inline Add Option to Existing Open Poll */}
                  {!poll.closed && isAddingExtra && (
                    <form
                      onSubmit={(e) => handleSubmitExtraOption(e, poll)}
                      data-testid={`extra-option-form-${poll.id}`}
                      className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2"
                    >
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <div>
                          <label
                            htmlFor={`extra-opt-label-${poll.id}`}
                            className="sr-only"
                          >
                            New poll option
                          </label>
                          <input
                            id={`extra-opt-label-${poll.id}`}
                            type="text"
                            value={extraOptionLabel}
                            onChange={(e) => {
                              setExtraOptionLabel(e.target.value);
                              if (extraOptionError) setExtraOptionError(null);
                            }}
                            placeholder="Suggest another option..."
                            maxLength={90}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>
                        <div>
                          <label
                            htmlFor={`extra-opt-detail-${poll.id}`}
                            className="sr-only"
                          >
                            Optional note
                          </label>
                          <input
                            id={`extra-opt-detail-${poll.id}`}
                            type="text"
                            value={extraOptionDetail}
                            onChange={(e) => setExtraOptionDetail(e.target.value)}
                            placeholder="Optional note"
                            maxLength={70}
                            className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>
                      </div>

                      {extraOptionError && (
                        <p role="alert" className="text-xs font-medium text-red-700">
                          {extraOptionError}
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setAddingOptionPollId(null)}
                          className="rounded-md px-2.5 py-1 text-xs font-medium text-slate-600 hover:bg-slate-200/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          Cancel
                        </button>
                        <button
                          type="submit"
                          data-testid={`submit-extra-option-${poll.id}`}
                          className="rounded-md bg-blue-700 px-3 py-1 text-xs font-medium text-white hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          Add Option
                        </button>
                      </div>
                    </form>
                  )}
                </div>

                {/* Card Footer: Participation & Actions */}
                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs text-slate-500">
                  <span className="font-mono tabular-nums">
                    {results.participationCount} of {results.memberCount} voted (
                    {results.participationPercent}%)
                  </span>

                  <div className="flex items-center gap-2">
                    {!poll.closed && !isAddingExtra && poll.options.length < 8 && (
                      <button
                        type="button"
                        onClick={() => handleOpenExtraOption(poll.id)}
                        data-testid={`open-extra-option-${poll.id}`}
                        className="rounded-md px-2 py-1 text-xs font-medium text-blue-700 hover:bg-blue-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        + Add Option
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onToggleClosed(poll.id)}
                      data-testid={`toggle-close-poll-${poll.id}`}
                      className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      {poll.closed ? (
                        <>
                          <Unlock className="h-3 w-3" aria-hidden="true" />
                          <span>Reopen</span>
                        </>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" aria-hidden="true" />
                          <span>Close Poll</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
