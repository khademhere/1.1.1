import {
  BedDouble,
  CalendarDays,
  CalendarPlus,
  Camera,
  CarFront,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Flag,
  MapPin,
  Navigation,
  Pencil,
  Plus,
  Printer,
  ReceiptText,
  Search,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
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
import {
  formatMinorUnits,
  formatMinorUnitsInput,
  parseAmountToMinorUnits,
} from '../utils/currency';
import {
  collectKnownCityPresets,
  formatMilestoneTimeRange,
  getMilestoneCityKey,
  getMilestoneCityLabel,
  hasMilestoneCoordinates,
} from '../utils/itinerary';
import { CATEGORY_LABELS } from '../utils/settlement';
import {
  buildIcsFilename,
  buildItineraryIcs,
  downloadIcsFile,
} from '../utils/icsExport';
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
  isLocked?: boolean;
  focusDate?: string | null;
  onClearFocusDate?: () => void;
  onAddMilestone: (milestone: Omit<TripMilestone, 'id'>) => void;
  onUpdateMilestone: (milestone: TripMilestone) => void;
  onDeleteMilestone: (milestoneId: string) => void;
  onLogMilestoneAsExpense: (milestone: TripMilestone) => void;
  onViewCityOnMap?: (cityKey: string) => void;
  onAddMemoryPhoto: (photo: Omit<TripMemoryPhoto, 'id' | 'createdAt'>) => void;
  onDeleteMemoryPhoto: (photoId: string) => void;
  onEditExpense: (expense: Expense) => void;
  onOpenAddExpense: () => void;
  onOpenPocketSheet?: () => void;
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
  isLocked = false,
  focusDate = null,
  onClearFocusDate,
  onAddMilestone,
  onUpdateMilestone,
  onDeleteMilestone,
  onLogMilestoneAsExpense,
  onViewCityOnMap,
  onAddMemoryPhoto,
  onDeleteMemoryPhoto,
  onEditExpense,
  onOpenAddExpense,
  onOpenPocketSheet,
}: TripTimelineViewProps) {
  const [activeOnly, setActiveOnly] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [icsExported, setIcsExported] = useState(false);
  const [photoDraftTarget, setPhotoDraftTarget] =
    useState<MemoryPhotoDraftTarget | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<TripMemoryPhoto | null>(null);

  const [showAddForm, setShowAddForm] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [msDate, setMsDate] = useState(tripStartDate);
  const [msTime, setMsTime] = useState('');
  const [msEndTime, setMsEndTime] = useState('');
  const [msTitle, setMsTitle] = useState('');
  const [msKind, setMsKind] = useState<TripMilestoneKind>('activity');
  const [msLocation, setMsLocation] = useState('');
  const [msCity, setMsCity] = useState('');
  const [msLat, setMsLat] = useState<number | undefined>(undefined);
  const [msLng, setMsLng] = useState<number | undefined>(undefined);
  const [msPlannedCost, setMsPlannedCost] = useState('');
  const [msNotes, setMsNotes] = useState('');
  const [msError, setMsError] = useState<string | null>(null);

  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const expenseMap = useMemo(() => {
    const map = new Map<string, Expense>();
    for (const exp of trip.expenses) {
      map.set(exp.id, exp);
    }
    return map;
  }, [trip.expenses]);

  const cityPresets = useMemo(
    () => collectKnownCityPresets(trip.expenses, trip.milestones ?? []),
    [trip.expenses, trip.milestones],
  );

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

  useEffect(() => {
    if (!focusDate) return;
    setActiveOnly(false);
    setSearchQuery('');
    const el = document.querySelector(`[data-testid="timeline-day-${focusDate}"]`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    onClearFocusDate?.();
  }, [focusDate, onClearFocusDate]);

  const resetForm = (targetDate = tripStartDate) => {
    setEditingId(null);
    setMsDate(targetDate);
    setMsTime('');
    setMsEndTime('');
    setMsTitle('');
    setMsKind('activity');
    setMsLocation('');
    setMsCity('');
    setMsLat(undefined);
    setMsLng(undefined);
    setMsPlannedCost('');
    setMsNotes('');
    setMsError(null);
  };

  const openAddForDate = (dateIso: string) => {
    if (isLocked) return;
    resetForm(dateIso);
    setShowAddForm(true);
  };

  const openEditMilestone = (ms: TripMilestone) => {
    if (isLocked) return;
    setEditingId(ms.id);
    setMsDate(ms.date);
    setMsTime(ms.time ?? '');
    setMsEndTime(ms.endTime ?? '');
    setMsTitle(ms.title);
    setMsKind(ms.kind);
    setMsLocation(ms.location ?? '');
    setMsCity(ms.city ?? getMilestoneCityLabel(ms) ?? '');
    setMsLat(ms.lat);
    setMsLng(ms.lng);
    setMsPlannedCost(
      ms.plannedAmountMinor
        ? formatMinorUnitsInput(ms.plannedAmountMinor, currency)
        : '',
    );
    setMsNotes(ms.notes ?? '');
    setMsError(null);
    setShowAddForm(true);
  };

  const applyCityPreset = (key: string) => {
    const preset = cityPresets.find((c) => c.key === key);
    if (!preset) return;
    setMsCity(preset.label);
    if (!msLocation.trim()) {
      setMsLocation(preset.label);
    }
    setMsLat(preset.lat);
    setMsLng(preset.lng);
  };

  const openPhotoForDayOrMilestone = (dateIso: string, milestoneId?: string) => {
    if (isLocked) return;
    setPhotoDraftTarget({
      date: dateIso,
      milestoneId,
      requestKey: Date.now() + Math.random(),
    });
  };

  const handleSaveMilestone = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    const cleanTitle = msTitle.trim();
    if (!cleanTitle) {
      setMsError('Enter a schedule item title.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(msDate)) {
      setMsError('Select a valid calendar date.');
      return;
    }

    let plannedAmountMinor: number | undefined;
    if (msPlannedCost.trim()) {
      const parsed = parseAmountToMinorUnits(msPlannedCost.trim(), currency);
      if (parsed === null || parsed <= 0) {
        setMsError('Enter a valid positive planned cost or leave it blank.');
        return;
      }
      plannedAmountMinor = parsed;
    }

    if (msTime && msEndTime && msEndTime < msTime) {
      setMsError('End time must be after the start time.');
      return;
    }

    const existing = editingId
      ? (trip.milestones ?? []).find((m) => m.id === editingId)
      : undefined;

    const payload: Omit<TripMilestone, 'id'> = {
      date: msDate,
      time: msTime.trim() || undefined,
      endTime: msEndTime.trim() || undefined,
      title: cleanTitle,
      kind: msKind,
      location: msLocation.trim() || undefined,
      city: msCity.trim() || undefined,
      lat: msLat,
      lng: msLng,
      plannedAmountMinor,
      notes: msNotes.trim() || undefined,
      linkedExpenseId: existing?.linkedExpenseId,
    };

    if (editingId) {
      onUpdateMilestone({ id: editingId, ...payload });
    } else {
      onAddMilestone(payload);
    }

    resetForm(tripStartDate);
    setShowAddForm(false);
  };

  const totalVarianceMinor = summary.totalPlannedMinor - summary.totalSpendMinor;

  return (
    <section
      id="timeline"
      aria-labelledby="timeline-heading"
      data-testid="trip-timeline-view"
      className="space-y-4"
    >
      {/* Top Itinerary Controls & Budget Comparison Card */}
      <div className="rounded-xl border border-slate-200 bg-white p-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              id="timeline-heading"
              className="font-display text-lg font-semibold text-slate-900"
            >
              Day-by-Day Itinerary Planner
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
              {summary.activeDays} active {summary.activeDays === 1 ? 'day' : 'days'} ·{' '}
              {summary.milestoneCount} planned{' '}
              {summary.milestoneCount === 1 ? 'stop' : 'stops'} ·{' '}
              {summary.expenseCount} logged{' '}
              {summary.expenseCount === 1 ? 'expense' : 'expenses'} ·{' '}
              {summary.photoCount} {summary.photoCount === 1 ? 'photo' : 'photos'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div
              role="group"
              aria-label="Itinerary day filter"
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

            <div className="relative w-full sm:w-56">
              <label htmlFor="timeline-search" className="sr-only">
                Search itinerary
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
                placeholder="Search stops, cities, notes..."
                className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                const ics = buildItineraryIcs(trip, tripStartDate, tripEndDate);
                downloadIcsFile(ics, buildIcsFilename(trip.tripName));
                setIcsExported(true);
                window.setTimeout(() => setIcsExported(false), 2200);
              }}
              data-testid="export-itinerary-ics-button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              {icsExported ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  <span className="text-emerald-700">Exported .ics</span>
                </>
              ) : (
                <>
                  <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Export .ics</span>
                </>
              )}
            </button>

            {onOpenPocketSheet && (
              <button
                type="button"
                onClick={onOpenPocketSheet}
                data-testid="open-pocket-sheet-button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pocket Sheet</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (showAddForm && !editingId) {
                  setShowAddForm(false);
                } else {
                  openAddForDate(tripStartDate);
                }
              }}
              disabled={isLocked}
              aria-expanded={showAddForm}
              data-testid="toggle-add-milestone"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Plus className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Add Plan Item</span>
            </button>
          </div>
        </div>

        {/* Planned vs Actual Budget Summary Strip */}
        <div className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 sm:grid-cols-4">
          <div className="bg-slate-50/60 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Planned Stops Total</p>
            <p
              data-testid="itinerary-planned-total"
              className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums"
            >
              {formatMinorUnits(summary.totalPlannedMinor, currency)}
            </p>
          </div>
          <div className="bg-slate-50/60 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Actual Logged Spend</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {formatMinorUnits(summary.totalSpendMinor, currency)}
            </p>
          </div>
          <div className="bg-slate-50/60 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Plan vs. Actual</p>
            <p
              className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                summary.totalPlannedMinor === 0
                  ? 'text-slate-500'
                  : totalVarianceMinor >= 0
                    ? 'text-emerald-700'
                    : 'text-amber-700'
              }`}
            >
              {summary.totalPlannedMinor === 0
                ? '—'
                : totalVarianceMinor >= 0
                  ? `${formatMinorUnits(totalVarianceMinor, currency)} under`
                  : `${formatMinorUnits(Math.abs(totalVarianceMinor), currency)} over`}
            </p>
          </div>
          <div className="bg-slate-50/60 px-3.5 py-2.5">
            <p className="text-[11px] font-medium text-slate-500">Daily Budget Target</p>
            <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
              {summary.dailyBudgetTargetMinor !== null
                ? `${formatMinorUnits(summary.dailyBudgetTargetMinor, currency)} / day`
                : 'No limit set'}
            </p>
          </div>
        </div>

        {/* Inline Add / Edit Itinerary Form */}
        {showAddForm && !isLocked && (
          <form
            onSubmit={handleSaveMilestone}
            data-testid="add-milestone-form"
            className="mt-4 rounded-xl border border-slate-200 bg-slate-50/75 p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-slate-900">
                {editingId ? 'Edit Itinerary Item' : 'Add Itinerary Stop or Milestone'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  resetForm(tripStartDate);
                  setShowAddForm(false);
                }}
                aria-label="Close itinerary form"
                className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2">
                <label
                  htmlFor="milestone-title"
                  className="block text-xs font-medium text-slate-700"
                >
                  Title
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
                  Start <span className="font-normal text-slate-400">(opt.)</span>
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
                  htmlFor="milestone-end-time"
                  className="block text-xs font-medium text-slate-700"
                >
                  End <span className="font-normal text-slate-400">(opt.)</span>
                </label>
                <input
                  id="milestone-end-time"
                  type="time"
                  value={msEndTime}
                  onChange={(e) => setMsEndTime(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-kind"
                  className="block text-xs font-medium text-slate-700"
                >
                  Type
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

            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-6">
              <div className="lg:col-span-2">
                <label
                  htmlFor="milestone-location"
                  className="block text-xs font-medium text-slate-700"
                >
                  Place / Address <span className="font-normal text-slate-400">(opt.)</span>
                </label>
                <input
                  id="milestone-location"
                  type="text"
                  value={msLocation}
                  onChange={(e) => setMsLocation(e.target.value)}
                  placeholder="e.g. Kiyomizu-dera, Kyoto"
                  maxLength={80}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-city"
                  className="block text-xs font-medium text-slate-700"
                >
                  City <span className="font-normal text-slate-400">(for map)</span>
                </label>
                <input
                  id="milestone-city"
                  type="text"
                  value={msCity}
                  onChange={(e) => setMsCity(e.target.value)}
                  placeholder="e.g. Kyoto"
                  maxLength={60}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="milestone-planned-cost"
                  className="block text-xs font-medium text-slate-700"
                >
                  Est. Cost ({currency})
                </label>
                <input
                  id="milestone-planned-cost"
                  type="text"
                  inputMode="decimal"
                  value={msPlannedCost}
                  onChange={(e) => {
                    setMsPlannedCost(e.target.value);
                    if (msError) setMsError(null);
                  }}
                  placeholder="0.00"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div className="lg:col-span-2">
                <label
                  htmlFor="milestone-notes"
                  className="block text-xs font-medium text-slate-700"
                >
                  Notes / Booking Ref <span className="font-normal text-slate-400">(opt.)</span>
                </label>
                <input
                  id="milestone-notes"
                  type="text"
                  value={msNotes}
                  onChange={(e) => setMsNotes(e.target.value)}
                  placeholder="e.g. Confirmation #8921 · Meet at east gate"
                  maxLength={240}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-1">
              <div className="flex flex-wrap items-center gap-1.5">
                {cityPresets.length > 0 && (
                  <>
                    <span className="text-[11px] font-medium text-slate-500">
                      Pin city:
                    </span>
                    {cityPresets.map((preset) => {
                      const active =
                        msCity.trim().toLowerCase() === preset.key &&
                        msLat !== undefined;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => applyCityPreset(preset.key)}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium transition-colors ${
                            active
                              ? 'border-blue-600 bg-blue-50 text-blue-800'
                              : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          <MapPin className="h-2.5 w-2.5" aria-hidden="true" />
                          <span>{preset.label}</span>
                        </button>
                      );
                    })}
                  </>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    resetForm(tripStartDate);
                    setShowAddForm(false);
                  }}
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
                  <span>{editingId ? 'Save Changes' : 'Save Plan Item'}</span>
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

      {/* Day-by-Day Itinerary Cards */}
      {visibleDays.length === 0 ? (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-12 text-center">
          <CalendarDays className="mx-auto h-7 w-7 text-slate-400" aria-hidden="true" />
          <p className="mt-2.5 text-sm font-medium text-slate-800">
            No itinerary days match your filter.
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

            const dayTarget = day.dailyBudgetTargetMinor;
            const dayBudgetPct =
              dayTarget && dayTarget > 0
                ? Math.min(100, Math.round((day.dailySpendMinor / dayTarget) * 100))
                : null;
            const dayOverBudget =
              dayTarget !== null && day.dailySpendMinor > dayTarget;

            const dayCities = Array.from(
              new Map(
                day.milestones
                  .map((m) => {
                    const key = getMilestoneCityKey(m);
                    const label = getMilestoneCityLabel(m);
                    return key && label ? [key, label] : null;
                  })
                  .filter((pair): pair is [string, string] => pair !== null),
              ).entries(),
            );

            return (
              <article
                key={day.date}
                data-testid={`timeline-day-${day.date}`}
                className="overflow-hidden rounded-xl border border-slate-200 bg-white scroll-mt-20"
              >
                {/* Chronological Day Header with Budget vs Actual */}
                <div className="border-b border-slate-200 bg-slate-50/70 px-5 py-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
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
                      {dayCities.length > 0 && onViewCityOnMap && (
                        <div className="flex items-center gap-1 ml-1">
                          {dayCities.map(([key, label]) => (
                            <button
                              key={key}
                              type="button"
                              onClick={() => onViewCityOnMap(key)}
                              className="inline-flex items-center gap-0.5 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50"
                            >
                              <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{label}</span>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500 tabular-nums">
                      {day.dailyPlannedMinor > 0 && (
                        <span>
                          Plan{' '}
                          <span className="font-mono font-medium text-slate-700">
                            {formatMinorUnits(day.dailyPlannedMinor, currency)}
                          </span>
                        </span>
                      )}
                      <span>
                        Actual{' '}
                        <span
                          className={`font-mono text-sm font-semibold ${
                            dayOverBudget ? 'text-amber-700' : 'text-slate-900'
                          }`}
                        >
                          {formatMinorUnits(day.dailySpendMinor, currency)}
                        </span>
                      </span>
                      {dayTarget !== null && (
                        <span className="text-[11px] text-slate-400">
                          / {formatMinorUnits(dayTarget, currency)} target
                        </span>
                      )}
                    </div>
                  </div>

                  {dayBudgetPct !== null && (day.dailySpendMinor > 0 || day.dailyPlannedMinor > 0) && (
                    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-slate-200/80">
                      <div
                        className={`h-full rounded-full transition-all ${
                          dayOverBudget
                            ? 'bg-amber-600'
                            : dayBudgetPct >= 80
                              ? 'bg-blue-600'
                              : 'bg-emerald-600'
                        }`}
                        style={{ width: `${dayBudgetPct}%` }}
                      />
                    </div>
                  )}
                </div>

                {/* 3-Column Day Plan: Schedule & Stops | Logged Expenses | Activities */}
                <div className="grid grid-cols-1 divide-y divide-slate-200 lg:grid-cols-12 lg:divide-x lg:divide-y-0">
                  {/* Column 1: Scheduled Itinerary Stops & Milestones (Wider!) */}
                  <div
                    className="p-4 lg:col-span-5"
                    data-testid={`timeline-milestones-${day.date}`}
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Flag className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Schedule &amp; Stops</span>
                      </span>
                      <button
                        type="button"
                        onClick={() => openAddForDate(day.date)}
                        disabled={isLocked}
                        className="text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        + Add Stop
                      </button>
                    </div>

                    {day.milestones.length === 0 ? (
                      <p className="text-xs text-slate-400">
                        No stops scheduled for this day yet.
                      </p>
                    ) : (
                      <ul className="space-y-3">
                        {day.milestones.map((ms) => {
                          const timeRange = formatMilestoneTimeRange(ms);
                          const cityKey = getMilestoneCityKey(ms);
                          const linkedExp = ms.linkedExpenseId
                            ? expenseMap.get(ms.linkedExpenseId)
                            : undefined;

                          return (
                            <li
                              key={ms.id}
                              data-testid={`itinerary-item-${ms.id}`}
                              className="rounded-lg border border-slate-200/80 bg-slate-50/40 p-2.5 text-xs"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                    {timeRange && (
                                      <span className="inline-flex items-center gap-0.5 rounded bg-blue-50 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-blue-800 tabular-nums">
                                        <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                                        {timeRange}
                                      </span>
                                    )}
                                    <span className="font-semibold text-slate-900">
                                      {ms.title}
                                    </span>
                                  </div>

                                  <p className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                                    <span>{MILESTONE_KIND_LABELS[ms.kind]}</span>
                                    {ms.location && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="inline-flex items-center gap-0.5">
                                          <MapPin
                                            className={`h-3 w-3 ${hasMilestoneCoordinates(ms) ? 'text-blue-600' : 'text-slate-400'}`}
                                            aria-hidden="true"
                                          />
                                          <span>{ms.location}</span>
                                        </span>
                                      </>
                                    )}
                                    {ms.plannedAmountMinor && (
                                      <>
                                        <span aria-hidden="true">·</span>
                                        <span className="font-mono font-semibold text-slate-700 tabular-nums">
                                          Est. {formatMinorUnits(ms.plannedAmountMinor, currency)}
                                        </span>
                                      </>
                                    )}
                                  </p>

                                  {ms.notes && (
                                    <p className="mt-1 text-[11px] leading-relaxed text-slate-600">
                                      {ms.notes}
                                    </p>
                                  )}

                                  <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                    {cityKey && onViewCityOnMap && (
                                      <button
                                        type="button"
                                        onClick={() => onViewCityOnMap(cityKey)}
                                        className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-700 hover:border-blue-200 hover:bg-blue-50 hover:text-blue-800"
                                      >
                                        <Navigation className="h-2.5 w-2.5" aria-hidden="true" />
                                        <span>Map</span>
                                      </button>
                                    )}

                                    {linkedExp ? (
                                      <button
                                        type="button"
                                        onClick={() => onEditExpense(linkedExp)}
                                        disabled={isLocked}
                                        className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 disabled:opacity-60"
                                      >
                                        <CheckCircle2 className="h-2.5 w-2.5" aria-hidden="true" />
                                        <span className="font-mono tabular-nums">
                                          Logged {formatMinorUnits(linkedExp.amountMinor, currency)}
                                        </span>
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => onLogMilestoneAsExpense(ms)}
                                        disabled={isLocked}
                                        data-testid={`log-milestone-expense-${ms.id}`}
                                        className="inline-flex items-center gap-1 rounded border border-blue-200 bg-white px-2 py-0.5 text-[11px] font-medium text-blue-700 hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-40"
                                      >
                                        <ReceiptText className="h-2.5 w-2.5" aria-hidden="true" />
                                        <span>Log Expense</span>
                                      </button>
                                    )}
                                  </div>
                                </div>

                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    onClick={() => openEditMilestone(ms)}
                                    disabled={isLocked}
                                    aria-label={`Edit stop '${ms.title}'`}
                                    data-testid={`edit-milestone-${ms.id}`}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/70 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                                  >
                                    <Pencil className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => openPhotoForDayOrMilestone(ms.date, ms.id)}
                                    disabled={isLocked}
                                    aria-label={`Attach photo to '${ms.title}'`}
                                    title="Attach memory photo"
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-blue-50 hover:text-blue-700 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                                  >
                                    <Camera className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => onDeleteMilestone(ms.id)}
                                    disabled={isLocked}
                                    aria-label={`Delete stop '${ms.title}'`}
                                    className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                                  >
                                    <Trash2 className="h-3 w-3" aria-hidden="true" />
                                  </button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    )}
                  </div>

                  {/* Column 2: Daily Expenses & Settlements */}
                  <div
                    className="p-4 lg:col-span-4"
                    data-testid={`timeline-expenses-${day.date}`}
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Wallet className="h-3.5 w-3.5 text-slate-600" aria-hidden="true" />
                        <span>Expenses</span>
                      </span>
                      <button
                        type="button"
                        onClick={onOpenAddExpense}
                        disabled={isLocked}
                        className="text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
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
                                  disabled={isLocked}
                                  aria-label={`Edit '${exp.description}' from itinerary`}
                                  className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700 disabled:cursor-not-allowed disabled:opacity-35 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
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

                  {/* Column 3: Daily Activities Summary */}
                  <div
                    className="p-4 lg:col-span-3"
                    data-testid={`timeline-activities-${day.date}`}
                  >
                    <div className="mb-2.5 flex items-center justify-between">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                        <Compass className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                        <span>Highlights</span>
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
                </div>

                {/* Day Memory Photos Strip */}
                <div
                  data-testid={`timeline-photos-${day.date}`}
                  className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/40 px-4 py-2.5"
                >
                  <div className="flex flex-wrap items-center gap-2.5 min-w-0">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600">
                      <Camera className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      <span>Day Memories ({day.photos.length})</span>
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
                    disabled={isLocked}
                    data-testid={`add-day-photo-${day.date}`}
                    className="text-xs font-medium text-blue-700 hover:underline disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    + Photo
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Trip Photo Gallery (Day & Milestone Linked) */}
      <TimelinePhotoGallery
        photos={trip.memoryPhotos ?? []}
        milestones={trip.milestones ?? []}
        friends={friends}
        tripStartDate={tripStartDate}
        draftTarget={photoDraftTarget}
        lightboxPhoto={lightboxPhoto}
        onSelectLightboxPhoto={setLightboxPhoto}
        onAddPhoto={isLocked ? () => {} : onAddMemoryPhoto}
        onDeletePhoto={
          isLocked
            ? () => {}
            : (photoId) => {
                onDeleteMemoryPhoto(photoId);
                if (lightboxPhoto?.id === photoId) {
                  setLightboxPhoto(null);
                }
              }
        }
      />
    </section>
  );
}
