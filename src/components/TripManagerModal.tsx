import {
  BarChart3,
  Building2,
  Car,
  Check,
  Copy,
  Download,
  FolderPlus,
  Layers,
  MountainSnow,
  Plus,
  RotateCcw,
  Trash2,
  Umbrella,
  Upload,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type {
  CurrencyCode,
  TripLibraryEntry,
  TripLibraryState,
  TripState,
} from '../types/trip';
import {
  CURRENCIES,
  formatMinorUnits,
  parseAmountToMinorUnits,
} from '../utils/currency';
import { formatTripDateRange } from '../utils/recurring';
import { computeTripSpendMinor } from '../utils/settlement';
import {
  buildBackupFilename,
  buildLibraryBackupDocument,
  buildTripBackupDocument,
  getTodayIsoDate,
  parseBackupJson,
  type CreateTripInput,
} from '../utils/tripLibrary';
import {
  TRIP_STARTER_TEMPLATES,
  buildTripFromTemplate,
  type TripTemplateId,
} from '../utils/tripTemplates';
import { CrossTripBalancesPanel } from './CrossTripBalancesPanel';
import { YearlySpendPanel } from './YearlySpendPanel';

export type TripManagerTab = 'trips' | 'balances' | 'yearly' | 'templates' | 'new';

interface TripManagerModalProps {
  isOpen: boolean;
  initialTab?: TripManagerTab;
  library: TripLibraryState;
  currentUserUid?: string | null;
  onClose: () => void;
  onSwitchTrip: (tripId: string) => void;
  onCreateTrip: (input: CreateTripInput) => void;
  onCreateFromTemplate?: (trip: TripState) => void;
  onAddSampleTrip: () => void;
  onDuplicateTrip: (tripId: string) => void;
  onDeleteTrip: (tripId: string) => void;
  onImportTrips: (trips: ReturnType<typeof parseBackupJson> extends infer R ? R extends { ok: true; trips: infer T } ? T : never : never) => void;
}

function getTemplateIcon(id: TripTemplateId) {
  switch (id) {
    case 'road-trip':
      return Car;
    case 'beach-villa':
      return Umbrella;
    case 'city-break':
      return Building2;
    case 'ski-weekend':
      return MountainSnow;
  }
}

function downloadJsonFile(data: unknown, filename: string) {
  const json = JSON.stringify(data, null, 2);
  const blob = new Blob([json], { type: 'application/json;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function TripManagerModal({
  isOpen,
  initialTab = 'trips',
  library,
  currentUserUid = null,
  onClose,
  onSwitchTrip,
  onCreateTrip,
  onCreateFromTemplate,
  onAddSampleTrip,
  onDuplicateTrip,
  onDeleteTrip,
  onImportTrips,
}: TripManagerModalProps) {
  const [activeTab, setActiveTab] = useState<TripManagerTab>(initialTab);
  const [tripName, setTripName] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>('USD');
  const [startDate, setStartDate] = useState(getTodayIsoDate);
  const [endDate, setEndDate] = useState(getTodayIsoDate);
  const [budgetInput, setBudgetInput] = useState('');
  const [friendsInput, setFriendsInput] = useState('Maya, Liam, Priya');
  const [selectedTemplateId, setSelectedTemplateId] =
    useState<TripTemplateId>('road-trip');
  const [templateTripName, setTemplateTripName] = useState('');
  const [templateCurrency, setTemplateCurrency] = useState<CurrencyCode>('USD');
  const [templateStartDate, setTemplateStartDate] = useState(getTodayIsoDate);
  const [templateBudgetInput, setTemplateBudgetInput] = useState('');
  const [templateFriendsInput, setTemplateFriendsInput] = useState('Maya, Liam, Priya, Noah');
  const [formError, setFormError] = useState<string | null>(null);
  const [backupNotice, setBackupNotice] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const applyTemplateDefaults = (templateId: TripTemplateId, baseStart?: string) => {
    const tpl =
      TRIP_STARTER_TEMPLATES.find((t) => t.id === templateId) ??
      TRIP_STARTER_TEMPLATES[0];
    setSelectedTemplateId(tpl.id);
    setTemplateTripName(tpl.defaultTripName);
    setTemplateCurrency(tpl.defaultCurrency);
    setTemplateStartDate(baseStart ?? getTodayIsoDate());
    const divisor = CURRENCIES[tpl.defaultCurrency].decimals === 0 ? 1 : 100;
    setTemplateBudgetInput(String(tpl.defaultBudgetMinor / divisor));
    setTemplateFriendsInput(tpl.defaultFriends.join(', '));
    setFormError(null);
  };

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setFormError(null);
    setBackupNotice(null);
    const today = getTodayIsoDate();
    const weekLater = new Date(`${today}T00:00:00Z`);
    weekLater.setUTCDate(weekLater.getUTCDate() + 6);
    setStartDate(today);
    setEndDate(weekLater.toISOString().slice(0, 10));
    setTripName('');
    setBudgetInput('');
    applyTemplateDefaults('road-trip', today);
  }, [isOpen, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCreateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = tripName.trim();
    if (!trimmedName) {
      setFormError('Enter a name for the new trip.');
      return;
    }
    if (!startDate || !endDate || endDate < startDate) {
      setFormError('End date must be on or after the start date.');
      return;
    }

    const friendNames = friendsInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (friendNames.length === 0) {
      setFormError('Add at least one traveler name (comma-separated).');
      return;
    }

    let budgetLimitMinor: number | undefined;
    if (budgetInput.trim()) {
      const parsed = parseAmountToMinorUnits(budgetInput.trim(), currency);
      if (parsed === null) {
        setFormError('Enter a valid positive budget amount or leave blank.');
        return;
      }
      budgetLimitMinor = parsed;
    }

    onCreateTrip({
      tripName: trimmedName,
      currency,
      startDate,
      endDate,
      budgetLimitMinor,
      friendNames,
    });
    onClose();
  };

  const handleTemplateSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onCreateFromTemplate) return;
    const trimmedName = templateTripName.trim();
    if (!trimmedName) {
      setFormError('Enter a name for the trip.');
      return;
    }
    const friendNames = templateFriendsInput
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    if (friendNames.length === 0) {
      setFormError('Add at least one traveler name (comma-separated).');
      return;
    }

    let budgetLimitMinor: number | undefined;
    if (templateBudgetInput.trim()) {
      const parsed = parseAmountToMinorUnits(
        templateBudgetInput.trim(),
        templateCurrency,
      );
      if (parsed === null) {
        setFormError('Enter a valid positive budget amount or leave blank.');
        return;
      }
      budgetLimitMinor = parsed;
    }

    const builtTrip = buildTripFromTemplate(selectedTemplateId, {
      tripName: trimmedName,
      currency: templateCurrency,
      startDate: templateStartDate,
      friendNames,
      budgetLimitMinor,
    });
    onCreateFromTemplate(builtTrip);
    onClose();
  };

  const handleExportSingle = (entry: TripLibraryEntry) => {
    const doc = buildTripBackupDocument(entry);
    downloadJsonFile(doc, buildBackupFilename(entry.trip.tripName));
    setBackupNotice({
      kind: 'success',
      message: `Exported backup for "${entry.trip.tripName}".`,
    });
  };

  const handleExportLibrary = () => {
    const doc = buildLibraryBackupDocument(library);
    downloadJsonFile(doc, buildBackupFilename('wayfare-split-all-trips'));
    setBackupNotice({
      kind: 'success',
      message: `Exported all ${library.trips.length} saved trips.`,
    });
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const result = parseBackupJson(text);
      if (!result.ok) {
        setBackupNotice({ kind: 'error', message: result.error });
        return;
      }
      onImportTrips(result.trips);
      setBackupNotice({
        kind: 'success',
        message: `Imported ${result.trips.length} ${result.trips.length === 1 ? 'trip' : 'trips'} from ${file.name}.`,
      });
      setActiveTab('trips');
    } catch {
      setBackupNotice({
        kind: 'error',
        message: 'Could not read the selected backup file.',
      });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="trip-manager-title"
        data-testid="trip-manager-modal"
        className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-700">
              <Layers className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="trip-manager-title"
                className="font-display text-lg font-semibold text-slate-900"
              >
                Trips &amp; Backups
              </h2>
              <p className="text-xs text-slate-500">
                Switch trips, start a new itinerary, or export JSON backups.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close trips manager"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="border-b border-slate-200 bg-slate-50/60 px-5 py-2.5 flex flex-wrap items-center justify-between gap-2">
          <div
            role="tablist"
            aria-label="Trip manager sections"
            className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-0.5 text-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'trips'}
              data-testid="tab-saved-trips"
              onClick={() => setActiveTab('trips')}
              className={`rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'trips'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Saved Trips ({library.trips.length})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'balances'}
              data-testid="tab-cross-trip-balances"
              onClick={() => setActiveTab('balances')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'balances'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Wallet className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
              <span>Who Owes Me</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'yearly'}
              data-testid="tab-yearly-spend"
              onClick={() => setActiveTab('yearly')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'yearly'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <BarChart3 className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Yearly Spend</span>
            </button>
            {onCreateFromTemplate && (
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'templates'}
                data-testid="tab-trip-templates"
                onClick={() => setActiveTab('templates')}
                className={`rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                  activeTab === 'templates'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Templates ({TRIP_STARTER_TEMPLATES.length})
              </button>
            )}
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'new'}
              data-testid="tab-create-new-trip"
              onClick={() => setActiveTab('new')}
              className={`inline-flex items-center gap-1 rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap ${
                activeTab === 'new'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>New Trip</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={handleExportLibrary}
              data-testid="export-all-backups"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Export All (.json)</span>
            </button>

            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              onChange={handleImportFile}
              data-testid="import-backup-input"
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              data-testid="import-backup-button"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Upload className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Import Backup</span>
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {backupNotice && (
            <div
              role={backupNotice.kind === 'error' ? 'alert' : 'status'}
              data-testid="trip-backup-notice"
              className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                backupNotice.kind === 'error'
                  ? 'border-red-200 bg-red-50 text-red-800'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-800'
              }`}
            >
              {backupNotice.message}
            </div>
          )}

          {activeTab === 'trips' ? (
            <div className="space-y-3">
              <ul className="divide-y divide-slate-200 rounded-xl border border-slate-200 bg-white" data-testid="saved-trips-list">
                {library.trips.map((entry) => {
                  const isActive = entry.id === library.activeTripId;
                  const receiptCount = entry.trip.expenses.filter((e) => !e.isSettlement).length;
                  const totalSpend = computeTripSpendMinor(entry.trip.expenses);
                  const dateRange =
                    entry.trip.startDate && entry.trip.endDate
                      ? formatTripDateRange(entry.trip.startDate, entry.trip.endDate)
                      : 'Dates unset';

                  return (
                    <li
                      key={entry.id}
                      data-testid={`trip-library-item-${entry.id}`}
                      className={`flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between ${
                        isActive ? 'bg-blue-50/40' : ''
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-display text-sm font-semibold text-slate-900">
                            {entry.trip.tripName}
                          </p>
                          {isActive && (
                            <span className="inline-flex items-center gap-1 text-xs font-semibold text-blue-700">
                              <Check className="h-3.5 w-3.5" aria-hidden="true" />
                              <span>Active</span>
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                          {dateRange} · {entry.trip.friends.length}{' '}
                          {entry.trip.friends.length === 1 ? 'traveler' : 'travelers'} ·{' '}
                          {receiptCount} {receiptCount === 1 ? 'receipt' : 'receipts'} ·{' '}
                          <span className="font-mono font-medium text-slate-700">
                            {formatMinorUnits(totalSpend, entry.trip.currency)}
                          </span>
                          {entry.syncMode === 'cloud' && (
                            <span className="font-medium text-blue-700"> · Cloud Synced</span>
                          )}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {!isActive && (
                          <button
                            type="button"
                            onClick={() => {
                              onSwitchTrip(entry.id);
                              onClose();
                            }}
                            data-testid={`switch-trip-${entry.id}`}
                            className="rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            Open Trip
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onDuplicateTrip(entry.id)}
                          aria-label={`Duplicate '${entry.trip.tripName}'`}
                          title="Duplicate trip"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleExportSingle(entry)}
                          aria-label={`Export JSON backup for '${entry.trip.tripName}'`}
                          title="Export trip JSON"
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>Backup</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteTrip(entry.id)}
                          disabled={library.trips.length <= 1}
                          aria-label={`Delete '${entry.trip.tripName}'`}
                          title={
                            library.trips.length <= 1
                              ? 'Create or import another trip before deleting the last one'
                              : 'Delete trip'
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-white text-slate-400 transition-colors hover:border-red-200 hover:bg-red-50 hover:text-red-700 disabled:cursor-not-allowed disabled:opacity-40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => setActiveTab('new')}
                  data-testid="open-new-trip-form"
                  className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <FolderPlus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Create New Trip</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onAddSampleTrip();
                    onClose();
                  }}
                  data-testid="add-sample-trip-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <RotateCcw className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Add Kyoto Sample Trip</span>
                </button>
              </div>
            </div>
          ) : activeTab === 'balances' ? (
            <CrossTripBalancesPanel
              library={library}
              currentUserUid={currentUserUid}
              onOpenTrip={(tripId) => {
                onSwitchTrip(tripId);
                onClose();
              }}
            />
          ) : activeTab === 'yearly' ? (
            <YearlySpendPanel
              library={library}
              defaultCurrency={
                library.trips.find((t) => t.id === library.activeTripId)?.trip
                  .currency ?? 'USD'
              }
              onOpenTrip={(tripId) => {
                onSwitchTrip(tripId);
                onClose();
              }}
            />
          ) : activeTab === 'templates' && onCreateFromTemplate ? (
            <div className="space-y-4" data-testid="trip-templates-panel">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {TRIP_STARTER_TEMPLATES.map((tpl) => {
                  const Icon = getTemplateIcon(tpl.id);
                  const isSelected = selectedTemplateId === tpl.id;
                  return (
                    <button
                      key={tpl.id}
                      type="button"
                      onClick={() => applyTemplateDefaults(tpl.id, templateStartDate)}
                      data-testid={`template-card-${tpl.id}`}
                      className={`flex flex-col rounded-xl border p-4 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        isSelected
                          ? 'border-blue-600 bg-blue-50/40'
                          : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border ${
                            isSelected
                              ? 'border-blue-200 bg-white text-blue-700'
                              : 'border-slate-200 bg-slate-50 text-slate-600'
                          }`}
                        >
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <span className="font-mono text-[11px] font-medium text-slate-500 tabular-nums">
                          {tpl.durationDays} days ·{' '}
                          {formatMinorUnits(tpl.defaultBudgetMinor, tpl.defaultCurrency)}
                        </span>
                      </div>
                      <h3 className="mt-2.5 font-display text-sm font-semibold text-slate-900">
                        {tpl.name}
                      </h3>
                      <p className="mt-0.5 text-xs text-slate-500">{tpl.tagline}</p>
                      <p className="mt-2 text-[11px] text-slate-500 tabular-nums">
                        {tpl.milestones.length} stops · {tpl.checklist.length} prep items ·{' '}
                        {tpl.splitPresetSeeds.length} split presets
                      </p>
                    </button>
                  );
                })}
              </div>

              <form
                onSubmit={handleTemplateSubmit}
                data-testid="template-customize-form"
                className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4"
              >
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <label
                      htmlFor="tpl-trip-name"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Trip name
                    </label>
                    <input
                      id="tpl-trip-name"
                      type="text"
                      value={templateTripName}
                      onChange={(e) => {
                        setTemplateTripName(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      maxLength={64}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="tpl-trip-start"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Start date
                    </label>
                    <input
                      id="tpl-trip-start"
                      type="date"
                      value={templateStartDate}
                      onChange={(e) => setTemplateStartDate(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="tpl-trip-currency"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Currency
                    </label>
                    <select
                      id="tpl-trip-currency"
                      value={templateCurrency}
                      onChange={(e) =>
                        setTemplateCurrency(e.target.value as CurrencyCode)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="tpl-trip-budget"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Budget cap
                    </label>
                    <input
                      id="tpl-trip-budget"
                      type="text"
                      inputMode="decimal"
                      value={templateBudgetInput}
                      onChange={(e) => setTemplateBudgetInput(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 font-mono text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="tpl-trip-friends"
                      className="block text-xs font-medium text-slate-700"
                    >
                      Travelers
                    </label>
                    <input
                      id="tpl-trip-friends"
                      type="text"
                      value={templateFriendsInput}
                      onChange={(e) => {
                        setTemplateFriendsInput(e.target.value);
                        if (formError) setFormError(null);
                      }}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                  </div>
                </div>

                {formError && (
                  <p
                    role="alert"
                    className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
                  >
                    {formError}
                  </p>
                )}

                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setActiveTab('trips')}
                    className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    data-testid="create-from-template-submit"
                    className="rounded-lg bg-blue-700 px-4 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    Create from Template
                  </button>
                </div>
              </form>
            </div>
          ) : (
            <form onSubmit={handleCreateSubmit} className="space-y-4" data-testid="create-trip-form">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
                <div className="sm:col-span-8">
                  <label htmlFor="new-trip-name" className="block text-xs font-medium text-slate-700">
                    Trip name
                  </label>
                  <input
                    id="new-trip-name"
                    type="text"
                    value={tripName}
                    onChange={(e) => {
                      setTripName(e.target.value);
                      if (formError) setFormError(null);
                    }}
                    placeholder="e.g. Dolomites Ski Week"
                    maxLength={64}
                    autoFocus
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div className="sm:col-span-4">
                  <label htmlFor="new-trip-currency" className="block text-xs font-medium text-slate-700">
                    Base currency
                  </label>
                  <select
                    id="new-trip-currency"
                    value={currency}
                    onChange={(e) => setCurrency(e.target.value as CurrencyCode)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    {Object.values(CURRENCIES).map((c) => (
                      <option key={c.code} value={c.code}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="new-trip-start" className="block text-xs font-medium text-slate-700">
                    Start date
                  </label>
                  <input
                    id="new-trip-start"
                    type="date"
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="new-trip-end" className="block text-xs font-medium text-slate-700">
                    End date
                  </label>
                  <input
                    id="new-trip-end"
                    type="date"
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                <div>
                  <label htmlFor="new-trip-budget" className="block text-xs font-medium text-slate-700">
                    Budget cap <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="new-trip-budget"
                    type="text"
                    inputMode="decimal"
                    value={budgetInput}
                    onChange={(e) => setBudgetInput(e.target.value)}
                    placeholder={CURRENCIES[currency].decimals === 0 ? '250000' : '2400.00'}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="new-trip-friends" className="block text-xs font-medium text-slate-700">
                  Travelers <span className="font-normal text-slate-400">(comma-separated)</span>
                </label>
                <input
                  id="new-trip-friends"
                  type="text"
                  value={friendsInput}
                  onChange={(e) => {
                    setFriendsInput(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="Maya, Liam, Priya, Noah"
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              {formError && (
                <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 border-t border-slate-200 pt-3">
                <button
                  type="button"
                  onClick={() => setActiveTab('trips')}
                  className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Back
                </button>
                <button
                  type="submit"
                  data-testid="create-trip-submit"
                  className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-blue-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Create Trip
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
