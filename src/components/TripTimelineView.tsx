import {
  BedDouble,
  CalendarDays,
  Camera,
  CarFront,
  CheckCircle2,
  Compass,
  Flag,
  MapPin,
  Pencil,
  Plus,
  Search,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  TripMemoryPhoto,
  TripMilestone,
  TripMilestoneKind,
  TripState,
} from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import { CATEGORY_LABELS } from '../utils/settlement';
import {
  MILESTONE_KIND_LABELS,
  buildTripTimelineDays,
  computeTimelineSummary,
  filterTimelineDays,
} from '../utils/timeline';
import {
  TimelinePhotoGallery,
  type MemoryPhotoDraftTarget,
} from './TimelinePhotoGallery';

interface TripTimelineViewProps {
  trip: TripState;
  tripStartDate: string;
  tripEndDate: string;
  friends: Friend[];
  currency: CurrencyCode;
  onAddMilestone: (milestone: Omit<TripMilestone, 'id'>) => void;
  onDeleteMilestone: (milestoneId: string) => void;
  onAddMemoryPhoto: (photo: Omit<TripMemoryPhoto, 'id' | 'createdAt'>) => void;
  onDeleteMemoryPhoto: (photoId: string) => void;
  onEditExpense: (expense: Expense) => void;
  onOpenAddExpense: () => void;
}

const EXPENSE_ICON_MAP: Record<ExpenseCategory, typeof BedDouble> = {
  lodging: BedDouble,
  meals: Utensils,
  transit: CarFront,
  other: Wallet,
};

export function TripTimelineView({
  trip,
  tripStartDate,
  tripEndDate,
  friends,
  currency,
  onAddMilestone,
  onDeleteMilestone,
  onAddMemoryPhoto,
  onDeleteMemoryPhoto,
  onEditExpense,
  onOpenAddExpense,
}: TripTimelineViewProps) {
  const [activeOnly, setActiveOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [photoDraftTarget, setPhotoDraftTarget] =
    useState<MemoryPhotoDraftTarget | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<TripMemoryPhoto | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [msDate, setMsDate] = useState(tripStartDate);
  const [msTime, setMsTime] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msKind, setMsKind] = useState<TripMilestoneKind>('activity');
  const [msLocation, setMsLocation] = useState('');
  const [msError, setMsError] = useState<string | null>(null);

  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const allDays = useMemo(
    () => buildTripTimelineDays(trip, tripStartDate, tripEndDate),
    [trip, tripStartDate, tripEndDate],
  );

  const summary = useMemo(() => computeTimelineSummary(allDays), [allDays]);

  const visibleDays = useMemo(
    () =>
      filterTimelineDays(allDays, {
        activeOnly,
        query: searchQuery,
      }),
    [allDays, activeOnly, searchQuery],
  );

  const openAddForDate = (dateIso: string) => {
    setMsDate(dateIso);
    setMsError(null);
    setShowAddForm(true);
  };

  const openPhotoForDayOrMilestone = (dateIso: string, milestoneId?: string) => {
    setPhotoDraftTarget({
      date: dateIso,
      milestoneId,
      requestKey: Date.now() + Math.random(),
    });
  };

  const handleCreateMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = msTitle.trim();
    if (!cleanTitle) {
      setMsError('Enter a milestone title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(msDate)) {
      setMsError('Select a valid calendar date.');
      return;
    }
    onAddMilestone({
      date: msDate,
      time: msTime.trim() || undefined,
      title: cleanTitle,
      kind: msKind,
      location: msLocation.trim() || undefined,
    });
    setMsTitle('');
    setMsTime('');
    setMsLocation('');
    setMsError(null);
    setShowAddForm(false);
  };

  return (
    <section
      id="timeline"
      aria-labelledby="timeline-heading"
      data-testid="trip-timeline-view"
      className="space-y-4"
    >
      {/* Top Timeline Controls Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              id="timeline-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Chronological Trip Timeline
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.activeDays} active {summary.activeDays === 1 ? 'day' : 'days'} ·{' '}
              {summary.activityCount}{' '}
              {summary.activityCount === 1 ? 'activity' : 'activities'} ·{' '}
              {summary.expenseCount}{' '}
              {summary.expenseCount === 1 ? 'expense' : 'expenses'} ·{' '}
              {summary.milestoneCount}{' '}
              {summary.milestoneCount === 1 ? 'milestone' : 'milestones'} ·{' '}
              {summary.photoCount}{' '}
              {summary.photoCount === 1 ? 'photo' : 'photos'} ·{' '}
              {formatMinorUnits(summary.totalSpendMinor, currency)}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Timeline day filter"
              className="inline-flex items-center gap-0.5 rounded-lg bg-slate-100 p-1"
            >
              <button
                type="button"
                onClick={() => setActiveOnly(true)}
                aria-pressed={activeOnly}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  activeOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Active Days
              </button>
              <button
                type="button"
                onClick={() => setActiveOnly(false)}
                aria-pressed={!activeOnly}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  !activeOnly
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                All {summary.totalDays} Days
              </button>
            </div>

            <div className="relative w-full sm:w-60">
              <label htmlFor="timeline-search" className="sr-only">
                Search timeline
              </label>
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="timeline-search"
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search timeline..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setMsDate(tripStartDate);
                setMsError(null);
                setShowAddForm((prev) => !prev);
              }}
              aria-expanded={showAddForm}
              data-testid="toggle-add-milestone"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Flag className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Add Milestone</span>
            </button>
          </div>
        </div>

        {/* Inline Add Milestone Form */}
        {showAddForm && (
          <form
            onSubmit={handleCreateMilestone}
            data-testid="add-milestone-form"
            className="mt-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                Schedule Trip Milestone
              </h3>
              <button
                type="button"
                onClick={() => setShowAddForm(false)}
                aria-label="Close milestone form"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-5">
              <div className="lg:col-span-2">
                <label
                  htmlFor="milestone-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Milestone Title
                </label>
                <input
                  id="milestone-title"
                  type="text"
                  value={msTitle}
                  onChange={(e) => {
                    setMsTitle(e.target.value);
                    if (msError) setMsError(null);
                  }}
                  placeholder="e.g. Fushimi Inari sunrise hike"
                  maxLength={80}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-date"
                  className="block text-xs font-medium text-slate-700"
                >
                  Date
                </label>
                <input
                  id="milestone-date"
                  type="date"
                  value={msDate}
                  onChange={(e) => setMsDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-time"
                  className="block text-xs font-medium text-slate-700"
                >
                  Time <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="milestone-time"
                  type="time"
                  value={msTime}
                  onChange={(e) => setMsTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-kind"
                  className="block text-xs font-medium text-slate-700"
                >
                  Category
                </label>
                <select
                  id="milestone-kind"
                  value={msKind}
                  onChange={(e) => setMsKind(e.target.value as TripMilestoneKind)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="activity">Activity</option>
                  <option value="departure">Transit &amp; Travel</option>
                  <option value="lodging">Check-In / Stay</option>
                  <option value="custom">Custom Milestone</option>
                </select>
              </div>
            </div>

            <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
              <div className="w-full sm:max-w-xs">
                <label
                  htmlFor="milestone-location"
                  className="block text-xs font-medium text-slate-700"
                >
                  Location <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <input
                  id="milestone-location"
                  type="text"
                  value={msLocation}
                  onChange={(e) => setMsLocation(e.target.value)}
                  placeholder="e.g. Kyoto Station"
                  maxLength={50}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-milestone-button"
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Milestone</span>
                </button>
              </div>
            </div>

            {msError && (
              <p role="alert" className="text-xs font-medium text-red-700">
                {msError}
              </p>
            )}
          </form>
        )}
      </div>

      {/* Trip Photo Gallery (Day & Milestone Linked) */}
      <TimelinePhotoGallery
        photos={trip.memoryPhotos ?? []}
        milestones={trip.milestones ?? []}
        friends={friends}
        tripStartDate={tripStartDate}
        draftTarget={photoDraftTarget}
        lightboxPhoto={lightboxPhoto}
        onSelectLightboxPhoto={setLightboxPhoto}
        onAddPhoto={onAddMemoryPhoto}
        onDeletePhoto={(photoId) => {
          onDeleteMemoryPhoto(photoId);
          if (lightboxPhoto?.id === photoId) {
            setLightboxPhoto(null);
          }
        }}
      />

      {/* Chronological Day-by-Day Side-by-Side Grid */}
      {visibleDays.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <CalendarDays className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No timeline days match your filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setActiveOnly(false);
              setSearchQuery('');
            }}
            className="mt-2 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Show all trip days
          </button>
        </div>
      ) : (
        <div className="space-y-4" data-testid="timeline-days">
          {visibleDays.map((day) => {
            const boundaryLabel =
              day.isTripBoundary === 'start'
                ? 'Trip Start'
                : day.isTripBoundary === 'end'
                  ? 'Trip End'
                  : day.isTripBoundary === 'both'
                    ? 'Single-Day Trip'
                    : null;

            return (
              <article
                key={day.date}
                data-testid={`timeline-day-${day.date}`}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white"
              >
                {/* Chronological Day Header */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm">
                    <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                      {day.dayNumber !== null ? `Day ${day.dayNumber}` : 'Outside Dates'}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">
                      ·
                    </span>
                    <h3 className="font-display font-semibold text-slate-900">
                      {day.formattedDate}
                    </h3>
                    {boundaryLabel && (
                      <>
                        <span aria-hidden="true" className="text-slate-300">
                          ·
                        </span>
                        <span className="text-xs font-medium text-slate-500">
                          {boundaryLabel}
                        </span>
                      </>
                    )}
                  </div>

                  <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
                    <span>
                      {day.activities.length}{' '}
                      {day.activities.length === 1 ? 'activity' : 'activities'} ·{' '}
                      {day.expenses.length}{' '}
                      {day.expenses.length === 1 ? 'expense' : 'expenses'} ·{' '}
                      {day.milestones.length}{' '}
                      {day.milestones.length === 1 ? 'milestone' : 'milestones'}
                    </span>
                    <span className="font-mono text-sm font-semibold text-slate-900">
                      {formatMinorUnits(day.dailySpendMinor, currency)}
                    </span>
                  </div>
                </div>

                {/* Side-by-Side 3-Column Comparison: Activities | Expenses | Milestones */}
                <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                  {/* Column 1: Daily Activities */}
                  <div className="p-4" data-testid={`timeline-activities-${day.date}`}>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Activities</span>
                      </span>
                      <span className="font-mono text-xs text-slate-400 tabular-nums">
                        {day.activities.length}
                      </span>
                    </div>

                    {day.activities.length === 0 ? (
                      <p className="text-xs text-slate-400">No activities logged.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {day.activities.map((act) => (
                          <li key={act.id} className="text-xs leading-snug">
                            <p className="font-medium text-slate-900">{act.title}</p>
                            <p className="mt-0.5 text-slate-500">
                              {act.time ? `${act.time} · ` : ''}
                              {act.subtitle}
                            </p>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Column 2: Daily Expenses & Settlements */}
                  <div className="p-4" data-testid={`timeline-expenses-${day.date}`}>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Wallet className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                        <span>Expenses</span>
                      </span>
                      <button
                        type="button"
                        onClick={onOpenAddExpense}
                        className="text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        + Log
                      </button>
                    </div>

                    {day.expenses.length === 0 && day.settlements.length === 0 ? (
                      <p className="text-xs text-slate-400">No expenses logged.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {day.expenses.map((exp) => {
                          const Icon = EXPENSE_ICON_MAP[exp.category];
                          const payer = friendMap.get(exp.paidById) ?? 'Unknown';
                          return (
                            <li
                              key={exp.id}
                              className="flex items-start justify-between gap-2 text-xs"
                            >
                              <div className="flex min-w-0 items-start gap-2">
                                <Icon
                                  className="mt-0.5 h-3.5 w-3.5 shrink-0 text-slate-400"
                                  aria-hidden="true"
                                />
                                <div className="min-w-0">
                                  <p className="truncate font-medium text-slate-900">
                                    {exp.description}
                                  </p>
                                  <p className="mt-0.5 text-slate-500">
                                    {CATEGORY_LABELS[exp.category]} · Paid by {payer}
                                  </p>
                                </div>
                              </div>

                              <div className="flex items-center gap-1 shrink-0">
                                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                                  {formatMinorUnits(exp.amountMinor, currency)}
                                </span>
                                <button
                                  type="button"
                                  onClick={() => onEditExpense(exp)}
                                  aria-label={`Edit '${exp.description}' from timeline`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                                >
                                  <Pencil className="h-3 w-3" aria-hidden="true" />
                                </button>
                              </div>
                            </li>
                          );
                        })}

                        {day.settlements.map((s) => (
                          <li
                            key={s.id}
                            className="flex items-center justify-between gap-2 text-xs text-emerald-700"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0 truncate font-medium">
                              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                              <span className="truncate">{s.description}</span>
                            </span>
                            <span className="font-mono font-semibold tabular-nums shrink-0">
                              {formatMinorUnits(s.amountMinor, currency)}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>

                  {/* Column 3: Daily Milestones */}
                  <div className="p-4" data-testid={`timeline-milestones-${day.date}`}>
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Flag className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                        <span>Milestones</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddForDate(day.date)}
                        className="text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        + Add
                      </button>
                    </div>

                    {day.milestones.length === 0 ? (
                      <p className="text-xs text-slate-400">No milestones scheduled.</p>
                    ) : (
                      <ul className="space-y-2.5">
                        {day.milestones.map((ms) => (
                          <li
                            key={ms.id}
                            className="flex items-start justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-medium text-slate-900">
                                {ms.time && (
                                  <span className="mr-1.5 font-mono text-slate-500 tabular-nums">
                                    {ms.time}
                                  </span>
                                )}
                                <span>{ms.title}</span>
                              </p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-slate-500">
                                <span>{MILESTONE_KIND_LABELS[ms.kind]}</span>
                                {ms.location && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="inline-flex items-center gap-0.5">
                                      <MapPin className="h-3 w-3 text-slate-400" aria-hidden="true" />
                                      <span>{ms.location}</span>
                                    </span>
                                  </>
                                )}
                              </p>
                            </div>

                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => openPhotoForDayOrMilestone(ms.date, ms.id)}
                                aria-label={`Attach photo to milestone '${ms.title}'`}
                                title="Attach memory photo to this milestone"
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                              >
                                <Camera className="h-3 w-3" aria-hidden="true" />
                              </button>
                              <button
                                type="button"
                                onClick={() => onDeleteMilestone(ms.id)}
                                aria-label={`Delete milestone '${ms.title}'`}
                                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                              >
                                <Trash2 className="h-3 w-3" aria-hidden="true" />
                              </button>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </div>

                {/* Day Memory Photos Strip */}
                <div
                  data-testid={`timeline-photos-${day.date}`}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Camera className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>
                        Day Memories ({day.photos.length})
                      </span>
                    </span>

                    {day.photos.length > 0 && (
                      <div className="flex flex-wrap items-center gap-2">
                        {day.photos.map((photo) => (
                          <button
                            key={photo.id}
                            type="button"
                            onClick={() => setLightboxPhoto(photo)}
                            aria-label={`Open day memory '${photo.caption}'`}
                            title={photo.caption}
                            className="h-10 w-12 overflow-hidden rounded-md border border-slate-200 bg-white transition-shadow hover:ring-2 hover:ring-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <img
                              src={photo.photoDataUrl}
                              alt={photo.caption}
                              referrerPolicy="no-referrer"
                              className="h-full w-full object-cover"
                            />
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={() => openPhotoForDayOrMilestone(day.date)}
                    data-testid={`add-day-photo-${day.date}`}
                    className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    + Photo
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
