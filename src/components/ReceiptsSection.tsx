import {
  AlertTriangle,
  BedDouble,
  Camera,
  CarFront,
  Check,
  CheckSquare,
  Copy,
  Download,
  FilePlus2,
  FileSpreadsheet,
  FileText,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  Receipt,
  Repeat,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Square,
  Tag,
  Trash2,
  Utensils,
  Wallet,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CategorySummary,
  CurrencyCode,
  CustomCategory,
  Expense,
  ExpenseCategory,
  Friend,
} from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  CATEGORY_LABELS,
  computeExpenseShares,
  filterTripExpenses,
  formatExpensePayersLabel,
  getSignedExpenseAmountMinor,
  isMultiPayerExpense,
} from '../utils/settlement';
import {
  DEFAULT_TAG_SUGGESTIONS,
  addTagToList,
  computeTagBreakdown,
  normalizeTagList,
  removeTagFromList,
} from '../utils/tags';
import { formatItemizedSummary } from '../utils/itemizedSplit';
import {
  formatPercentageSummary,
  formatWeightedSummary,
} from '../utils/weightedSplit';
import {
  RECEIPT_SORT_LABELS,
  sortTripExpenses,
  type ReceiptSortOption,
} from '../utils/receiptSorting';
import { buildProofDownloadFilename } from '../utils/settlementProof';
import {
  computeCityTotals,
  formatExpenseLocationBadge,
  getExpenseCityKey,
  matchesExpenseCity,
} from '../utils/expenseLocation';
import { resolveExpenseCategoryDisplay } from '../utils/customCategories';
import { isPartialSettlementNote } from '../utils/partialSettlement';
import { analyzeExpenseAlerts } from '../utils/receiptAlerts';
import {
  CUSTOM_CATEGORY_COLOR_CLASSES,
  CustomCategoryGlyph,
} from './CustomCategoryIcon';
import { CategoryDonutChart } from './CategoryDonutChart';
import { DailySpendBarChart } from './DailySpendBarChart';
import { ReceiptCommentsThread } from './ReceiptCommentsThread';

interface ReceiptsSectionProps {
  expenses: Expense[];
  friends: Friend[];
  myFriendId?: string | null;
  currency: CurrencyCode;
  tripStartDate: string;
  tripEndDate: string;
  categoryBreakdown: CategorySummary[];
  onOpenAddExpense: () => void;
  onOpenScanExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  onDeleteExpense: (expenseId: string) => void;
  onDuplicateExpense?: (expense: Expense) => void;
  onBulkTagExpenses?: (expenseIds: string[], tag: string) => void;
  onBulkDeleteExpenses?: (expenseIds: string[]) => void;
  onUpdateExpenseTags?: (expenseId: string, tags: string[]) => void;
  onAddComment: (expenseId: string, authorId: string, body: string) => void;
  onDeleteComment: (expenseId: string, commentId: string) => void;
  onEditSettlementProof?: (settlement: Expense) => void;
  onExportCsv: () => void;
  onOpenImportCsv?: () => void;
  onOpenExportPdf: () => void;
  cityFilter?: string | null;
  onCityFilterChange?: (cityKey: string | null) => void;
  onViewCityOnMap?: (cityKey: string) => void;
  dismissedAlertIds?: string[];
  onDismissAlert?: (alertId: string) => void;
  customCategories?: CustomCategory[];
  onOpenCustomCategories?: () => void;
  isLocked?: boolean;
}

const CATEGORY_ICON_MAP: Record<ExpenseCategory, typeof BedDouble> = {
  lodging: BedDouble,
  meals: Utensils,
  transit: CarFront,
  other: Wallet,
};

export function ReceiptsSection({
  expenses,
  friends,
  myFriendId,
  currency,
  tripStartDate,
  tripEndDate,
  categoryBreakdown,
  onOpenAddExpense,
  onOpenScanExpense,
  onEditExpense,
  onDeleteExpense,
  onDuplicateExpense,
  onBulkTagExpenses,
  onBulkDeleteExpenses,
  onUpdateExpenseTags,
  onAddComment,
  onDeleteComment,
  onEditSettlementProof,
  onExportCsv,
  onOpenImportCsv,
  onOpenExportPdf,
  cityFilter: controlledCityFilter,
  onCityFilterChange,
  onViewCityOnMap,
  dismissedAlertIds = [],
  onDismissAlert,
  customCategories = [],
  onOpenCustomCategories,
  isLocked = false,
}: ReceiptsSectionProps) {
  const [categoryFilter, setCategoryFilter] = useState<'all' | ExpenseCategory>('all');
  const [customCategoryFilter, setCustomCategoryFilter] = useState<string | null>(null);
  const [tagFilter, setTagFilter] = useState<string | null>(null);
  const [internalCityFilter, setInternalCityFilter] = useState<string | null>(null);
  const [showFlaggedOnly, setShowFlaggedOnly] = useState(false);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [sortOption, setSortOption] = useState<ReceiptSortOption>('date-desc');
  const [bulkMode, setBulkMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Record<string, boolean>>({});
  const [bulkTagDraft, setBulkTagDraft] = useState('');
  const [exported, setExported] = useState(false);
  const [expandedCommentIds, setExpandedCommentIds] = useState<Record<string, boolean>>({});
  const [expandedItemizedIds, setExpandedItemizedIds] = useState<Record<string, boolean>>({});
  const [expandedTagEditorId, setExpandedTagEditorId] = useState<string | null>(null);
  const [inlineTagDraft, setInlineTagDraft] = useState('');
  const [previewPhotoExpense, setPreviewPhotoExpense] = useState<Expense | null>(null);

  const cityFilter =
    controlledCityFilter !== undefined ? controlledCityFilter : internalCityFilter;
  const setCityFilter = (next: string | null) => {
    if (onCityFilterChange) {
      onCityFilterChange(next);
    } else {
      setInternalCityFilter(next);
    }
  };

  const toggleCommentThread = (expenseId: string) => {
    setExpandedCommentIds((prev) => ({
      ...prev,
      [expenseId]: !prev[expenseId],
    }));
  };

  const toggleItemizedDetails = (expenseId: string) => {
    setExpandedItemizedIds((prev) => ({
      ...prev,
      [expenseId]: !prev[expenseId],
    }));
  };

  const toggleInlineTagEditor = (expenseId: string) => {
    setInlineTagDraft('');
    setExpandedTagEditorId((prev) => (prev === expenseId ? null : expenseId));
  };

  useEffect(() => {
    if (!previewPhotoExpense) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPreviewPhotoExpense(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [previewPhotoExpense]);

  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const friendOrderIds = useMemo(() => friends.map((f) => f.id), [friends]);

  const tripExpenses = useMemo(
    () =>
      expenses
        .filter((e) => !e.isSettlement)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses],
  );

  const settlements = useMemo(
    () =>
      expenses
        .filter((e) => e.isSettlement)
        .sort((a, b) => b.date.localeCompare(a.date)),
    [expenses],
  );

  const tagBreakdown = useMemo(
    () => computeTagBreakdown(tripExpenses),
    [tripExpenses],
  );

  const cityTotals = useMemo(
    () => computeCityTotals(tripExpenses),
    [tripExpenses],
  );

  const alertAnalysis = useMemo(
    () => analyzeExpenseAlerts(tripExpenses, currency, dismissedAlertIds),
    [tripExpenses, currency, dismissedAlertIds],
  );

  const activeCitySummary = useMemo(() => {
    if (!cityFilter) return null;
    return cityTotals.find((c) => c.key === cityFilter.toLowerCase()) ?? null;
  }, [cityFilter, cityTotals]);

  useEffect(() => {
    if (tripExpenses.length === 0) {
      setCategoryFilter('all');
      setCustomCategoryFilter(null);
      setTagFilter(null);
      setCityFilter(null);
      setShowFlaggedOnly(false);
      setSelectedDate(null);
      setSearchQuery('');
    }
  }, [tripExpenses.length]);

  useEffect(() => {
    if (
      cityFilter &&
      !cityTotals.some((c) => c.key === cityFilter.toLowerCase())
    ) {
      setCityFilter(null);
    }
  }, [cityFilter, cityTotals]);

  useEffect(() => {
    if (showFlaggedOnly && alertAnalysis.activeAlerts.length === 0) {
      setShowFlaggedOnly(false);
    }
  }, [showFlaggedOnly, alertAnalysis.activeAlerts.length]);

  useEffect(() => {
    if (
      tagFilter &&
      !tagBreakdown.some(
        (item) => item.tag.toLowerCase() === tagFilter.toLowerCase(),
      )
    ) {
      setTagFilter(null);
    }
  }, [tagFilter, tagBreakdown]);

  useEffect(() => {
    if (selectedDate && !tripExpenses.some((e) => e.date === selectedDate)) {
      setSelectedDate(null);
    }
  }, [selectedDate, tripExpenses]);

  const tagScopedExpenses = useMemo(() => {
    if (!tagFilter) return tripExpenses;
    const key = tagFilter.toLowerCase();
    return tripExpenses.filter((exp) =>
      (exp.tags ?? []).some((t) => t.toLowerCase() === key),
    );
  }, [tripExpenses, tagFilter]);

  const activeTagSummary = useMemo(() => {
    if (!tagFilter) return null;
    const key = tagFilter.toLowerCase();
    return tagBreakdown.find((item) => item.tag.toLowerCase() === key) ?? null;
  }, [tagFilter, tagBreakdown]);

  const filteredExpenses = useMemo(() => {
    const base = filterTripExpenses(
      tripExpenses,
      friends,
      categoryFilter,
      searchQuery,
      tagFilter,
    );
    const customCatScoped = customCategoryFilter
      ? base.filter((exp) => exp.customCategoryId === customCategoryFilter)
      : base;
    const cityScoped = cityFilter
      ? customCatScoped.filter((exp) => matchesExpenseCity(exp, cityFilter))
      : customCatScoped;
    const dateScoped = selectedDate
      ? cityScoped.filter((exp) => exp.date === selectedDate)
      : cityScoped;
    const alertScoped = showFlaggedOnly
      ? dateScoped.filter((exp) => alertAnalysis.alertsByExpenseId.has(exp.id))
      : dateScoped;
    return sortTripExpenses(alertScoped, sortOption, friendMap);
  }, [
    tripExpenses,
    friends,
    categoryFilter,
    customCategoryFilter,
    searchQuery,
    tagFilter,
    cityFilter,
    selectedDate,
    showFlaggedOnly,
    alertAnalysis.alertsByExpenseId,
    sortOption,
    friendMap,
  ]);

  const selectableVisible = useMemo(
    () => filteredExpenses.filter((e) => !e.recurringId),
    [filteredExpenses],
  );

  const selectedExpenseList = useMemo(
    () => tripExpenses.filter((e) => !e.recurringId && selectedIds[e.id]),
    [tripExpenses, selectedIds],
  );

  const selectedTotalMinor = useMemo(
    () =>
      selectedExpenseList.reduce(
        (sum, e) => sum + getSignedExpenseAmountMinor(e),
        0,
      ),
    [selectedExpenseList],
  );

  const allVisibleSelected =
    selectableVisible.length > 0 &&
    selectableVisible.every((e) => Boolean(selectedIds[e.id]));

  const toggleSelectReceipt = (expenseId: string) => {
    setSelectedIds((prev) => ({
      ...prev,
      [expenseId]: !prev[expenseId],
    }));
  };

  const toggleSelectAllVisible = () => {
    if (allVisibleSelected) {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const e of selectableVisible) {
          delete next[e.id];
        }
        return next;
      });
    } else {
      setSelectedIds((prev) => {
        const next = { ...prev };
        for (const e of selectableVisible) {
          next[e.id] = true;
        }
        return next;
      });
    }
  };

  const clearBulkSelection = () => {
    setSelectedIds({});
    setBulkTagDraft('');
    setBulkMode(false);
  };

  useEffect(() => {
    if (tripExpenses.length === 0) {
      clearBulkSelection();
    }
  }, [tripExpenses.length]);

  const totalTripSpend = useMemo(
    () =>
      tripExpenses.reduce((sum, e) => sum + getSignedExpenseAmountMinor(e), 0),
    [tripExpenses],
  );

  const formatParticipantSummary = (exp: Expense): string => {
    const count = exp.participantIds.length;
    if (count === friends.length && friends.length > 0) {
      return `All ${count} friends`;
    }
    const names = exp.participantIds
      .map((id) => friendMap.get(id))
      .filter((name): name is string => Boolean(name));
    if (names.length <= 3) {
      return names.join(', ');
    }
    return `${names.slice(0, 2).join(', ')} +${names.length - 2} more`;
  };

  const formatPerShareSummary = (exp: Expense): string => {
    if (exp.splitMode === 'itemized') {
      return formatItemizedSummary(exp.lineItems, exp.taxMinor, exp.tipMinor);
    }
    if (exp.splitMode === 'weighted') {
      return formatWeightedSummary(exp.participantIds, exp.splitWeights, friendMap);
    }
    if (exp.splitMode === 'percentage') {
      return formatPercentageSummary(
        exp.participantIds,
        exp.splitPercentages,
        friendMap,
      );
    }
    if (exp.splitMode === 'custom') {
      return 'Custom split';
    }
    const shares = computeExpenseShares(exp, friendOrderIds);
    const values = Object.values(shares);
    if (values.length === 0) return '';
    return `${formatMinorUnits(values[0], currency)}/ea`;
  };

  return (
    <section id="receipts" className="scroll-mt-20 space-y-4">
      {/* Tag Filter Bar above the Shared Receipts card */}
      {tripExpenses.length > 0 && tagBreakdown.length > 0 && (
        <div
          className="rounded-xl border border-slate-200 bg-white px-4 py-3"
          data-testid="tag-filter-bar"
        >
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="Filter receipts by tag"
            >
              <span className="mr-1 inline-flex items-center gap-1.5 text-xs font-semibold text-slate-600">
                <Tag className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                <span>Tags</span>
              </span>
              <button
                type="button"
                onClick={() => setTagFilter(null)}
                aria-pressed={tagFilter === null}
                className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  tagFilter === null
                    ? 'bg-slate-900 text-white'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                }`}
              >
                <span>All</span>
                <span
                  className={`tabular-nums ${
                    tagFilter === null ? 'text-slate-300' : 'text-slate-400'
                  }`}
                >
                  {tripExpenses.length}
                </span>
              </button>
              {tagBreakdown.map((item) => {
                const isActive =
                  tagFilter !== null &&
                  tagFilter.toLowerCase() === item.tag.toLowerCase();
                return (
                  <button
                    key={item.tag}
                    type="button"
                    onClick={() => setTagFilter(isActive ? null : item.tag)}
                    aria-pressed={isActive}
                    className={`inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      isActive
                        ? 'bg-blue-700 text-white'
                        : 'bg-slate-100 text-slate-700 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    <span>#{item.tag}</span>
                    <span
                      className={`tabular-nums ${
                        isActive ? 'text-blue-100' : 'text-slate-500'
                      }`}
                    >
                      {item.count}
                    </span>
                  </button>
                );
              })}
            </div>

            {activeTagSummary && (
              <div
                className="flex items-center gap-2.5 text-xs text-slate-600 tabular-nums shrink-0"
                data-testid="active-tag-summary"
              >
                <span>
                  #{activeTagSummary.tag}:{' '}
                  <span className="font-mono font-semibold text-slate-900">
                    {formatMinorUnits(activeTagSummary.totalMinor, currency)}
                  </span>{' '}
                  ({activeTagSummary.count}{' '}
                  {activeTagSummary.count === 1 ? 'receipt' : 'receipts'})
                </span>
                <button
                  type="button"
                  onClick={() => setTagFilter(null)}
                  aria-label={`Clear tag filter '${activeTagSummary.tag}'`}
                  className="inline-flex items-center gap-0.5 rounded font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <span>Clear</span>
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="rounded-xl border border-slate-200 bg-white">
        {/* Header & Category Breakdown */}
        <div className="border-b border-slate-200 p-5">
          <div className="flex flex-col gap-3">
            <div className="min-w-0">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Shared Receipts
              </h2>
              <p className="mt-0.5 text-sm text-slate-500">
                Use Edit on any receipt to adjust participants, payer, or split.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {onOpenCustomCategories && (
                <button
                  type="button"
                  onClick={onOpenCustomCategories}
                  data-testid="open-custom-categories-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Categories</span>
                </button>
              )}
              {onOpenImportCsv && (
                <button
                  type="button"
                  onClick={onOpenImportCsv}
                  disabled={isLocked || friends.length === 0}
                  data-testid="open-csv-import-button"
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <FileSpreadsheet className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                  <span>Import CSV</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => {
                  onExportCsv();
                  setExported(true);
                  setTimeout(() => setExported(false), 2000);
                }}
                disabled={expenses.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                {exported ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span className="text-emerald-700">Exported</span>
                  </>
                ) : (
                  <>
                    <Download className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>Export CSV</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={onOpenExportPdf}
                data-testid="export-pdf-button"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                onClick={onOpenScanExpense}
                disabled={isLocked || friends.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Camera className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Scan Receipt</span>
              </button>

              <button
                type="button"
                onClick={onOpenAddExpense}
                disabled={isLocked || friends.length === 0}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>New Receipt</span>
              </button>
            </div>
          </div>

          {/* Category Donut Chart & Breakdown (only shown when spend > 0) */}
          {totalTripSpend > 0 && (
            <>
              <CategoryDonutChart
                categoryBreakdown={categoryBreakdown}
                totalSpendMinor={totalTripSpend}
                currency={currency}
                activeCategory={categoryFilter}
                onSelectCategory={setCategoryFilter}
              />

              <DailySpendBarChart
                expenses={tagScopedExpenses}
                currency={currency}
                tripStartDate={tripStartDate}
                tripEndDate={tripEndDate}
                activeCategory={categoryFilter}
                activeDate={selectedDate}
                onSelectDate={setSelectedDate}
              />
            </>
          )}

          {/* Filter & Search Toolbar (only shown when receipts exist) */}
          {tripExpenses.length > 0 && (
            <div className="mt-4 flex flex-col gap-2.5">
              <div
                className="inline-flex w-fit max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1"
                role="group"
                aria-label="Filter receipts by category"
              >
                {(['all', 'lodging', 'meals', 'transit', 'other'] as const).map((cat) => {
                  const active = categoryFilter === cat && !customCategoryFilter;
                  const label = cat === 'all' ? 'All' : CATEGORY_LABELS[cat];
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategoryFilter(cat);
                        setCustomCategoryFilter(null);
                      }}
                      aria-pressed={active}
                      className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {customCategories.length > 0 && (
                <div
                  className="flex flex-wrap items-center gap-1.5"
                  role="group"
                  aria-label="Filter receipts by custom category"
                  data-testid="custom-category-filter-bar"
                >
                  {customCategories.map((cc) => {
                    const active = customCategoryFilter === cc.id;
                    const colorClasses = CUSTOM_CATEGORY_COLOR_CLASSES[cc.color];
                    const count = tripExpenses.filter((e) => e.customCategoryId === cc.id).length;
                    return (
                      <button
                        key={cc.id}
                        type="button"
                        aria-pressed={active}
                        data-testid={`filter-custom-cat-${cc.id}`}
                        onClick={() => {
                          setCustomCategoryFilter(active ? null : cc.id);
                          setCategoryFilter('all');
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          active
                            ? `${colorClasses.badge} ring-1 ${colorClasses.activeRing}`
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <CustomCategoryGlyph icon={cc.icon} className="h-3 w-3" />
                        <span>{cc.name}</span>
                        {count > 0 && (
                          <span className="font-mono text-[10px] opacity-75 tabular-nums">
                            {count}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 sm:flex-nowrap">
                <div className="relative min-w-0 flex-1 basis-48 sm:basis-auto">
                  <label htmlFor="receipt-search" className="sr-only">
                    Search receipts
                  </label>
                  <Search
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="receipt-search"
                    type="search"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Search receipts or #tags..."
                    className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                </div>

                {cityTotals.length > 0 && (
                  <>
                    <label htmlFor="receipt-city-filter" className="sr-only">
                      Filter receipts by city
                    </label>
                    <select
                      id="receipt-city-filter"
                      data-testid="receipt-city-filter"
                      value={cityFilter ?? ''}
                      onChange={(e) => setCityFilter(e.target.value || null)}
                      className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    >
                      <option value="">All cities</option>
                      {cityTotals.map((city) => (
                        <option key={city.key} value={city.key}>
                          {city.label} ({city.count})
                        </option>
                      ))}
                    </select>
                  </>
                )}

                <label htmlFor="receipt-sort" className="sr-only">
                  Sort receipts
                </label>
                <select
                  id="receipt-sort"
                  data-testid="receipt-sort-select"
                  value={sortOption}
                  onChange={(e) => setSortOption(e.target.value as ReceiptSortOption)}
                  className="shrink-0 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:border-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {(Object.keys(RECEIPT_SORT_LABELS) as ReceiptSortOption[]).map((opt) => (
                    <option key={opt} value={opt}>
                      {RECEIPT_SORT_LABELS[opt]}
                    </option>
                  ))}
                </select>

                {(onBulkTagExpenses || onBulkDeleteExpenses) && (
                  <button
                    type="button"
                    onClick={() => {
                      if (bulkMode) {
                        clearBulkSelection();
                      } else {
                        setBulkMode(true);
                      }
                    }}
                    aria-pressed={bulkMode}
                    data-testid="toggle-bulk-select"
                    className={`inline-flex shrink-0 items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      bulkMode
                        ? 'border-blue-200 bg-blue-50 text-blue-800'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                    }`}
                  >
                    <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{bulkMode ? 'Done' : 'Select'}</span>
                  </button>
                )}
              </div>

              {/* Active City Filter Summary */}
              {activeCitySummary && (
                <div
                  data-testid="active-city-summary"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-blue-200 bg-blue-50/60 px-3 py-2 text-xs text-blue-900"
                >
                  <div className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                    <span>
                      Showing <strong>{activeCitySummary.label}</strong>:{' '}
                      <span className="font-mono font-semibold tabular-nums">
                        {formatMinorUnits(activeCitySummary.totalMinor, currency)}
                      </span>{' '}
                      ({activeCitySummary.count}{' '}
                      {activeCitySummary.count === 1 ? 'receipt' : 'receipts'})
                    </span>
                  </div>
                  <div className="flex items-center gap-3 shrink-0">
                    {onViewCityOnMap && (
                      <button
                        type="button"
                        onClick={() => onViewCityOnMap(activeCitySummary.key)}
                        className="font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                      >
                        View on Map
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setCityFilter(null)}
                      className="inline-flex items-center gap-0.5 font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      <span>Clear</span>
                      <X className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              )}

              {/* Duplicate & Unusually Large Expense Alerts Strip */}
              {alertAnalysis.activeAlerts.length > 0 && (
                <div
                  role="status"
                  data-testid="expense-alerts-banner"
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/90 px-3 py-2 text-xs text-amber-950"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <AlertTriangle
                      className="h-3.5 w-3.5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <span className="font-medium">
                      {[
                        alertAnalysis.duplicateCount > 0
                          ? `${alertAnalysis.duplicateCount} possible ${alertAnalysis.duplicateCount === 1 ? 'duplicate' : 'duplicates'}`
                          : '',
                        alertAnalysis.largeCount > 0
                          ? `${alertAnalysis.largeCount} unusually large`
                          : '',
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setShowFlaggedOnly((prev) => !prev)}
                      data-testid="toggle-flagged-filter"
                      className="font-semibold text-amber-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded"
                    >
                      {showFlaggedOnly ? 'Show all' : 'Review flagged'}
                    </button>
                    {onDismissAlert && (
                      <button
                        type="button"
                        onClick={() => {
                          for (const a of alertAnalysis.activeAlerts) {
                            onDismissAlert(a.id);
                          }
                          setShowFlaggedOnly(false);
                        }}
                        data-testid="dismiss-all-alerts"
                        className="text-amber-800/80 hover:text-amber-950 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-600 rounded"
                      >
                        Dismiss
                      </button>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Inline Bulk Selection Bar */}
          {bulkMode && selectableVisible.length > 0 && (
            <div
              data-testid="bulk-action-bar"
              className="mt-3 flex flex-col gap-2.5 rounded-lg border border-blue-200 bg-blue-50/50 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <button
                  type="button"
                  onClick={toggleSelectAllVisible}
                  data-testid="bulk-select-all"
                  className="inline-flex items-center gap-1.5 font-medium text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                >
                  {allVisibleSelected ? (
                    <CheckSquare className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <Square className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  <span>{allVisibleSelected ? 'Clear all' : `Select all (${selectableVisible.length})`}</span>
                </button>
                <span aria-hidden="true" className="text-blue-200">
                  |
                </span>
                <span className="font-mono text-slate-700 tabular-nums">
                  <strong className="text-slate-900">{selectedExpenseList.length}</strong> selected
                  {selectedExpenseList.length > 0 && (
                    <span> · {formatMinorUnits(selectedTotalMinor, currency)}</span>
                  )}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {onBulkTagExpenses && (
                  <form
                    onSubmit={(e) => {
                      e.preventDefault();
                      const tag = bulkTagDraft.trim();
                      if (!tag || selectedExpenseList.length === 0) return;
                      onBulkTagExpenses(
                        selectedExpenseList.map((item) => item.id),
                        tag,
                      );
                      setBulkTagDraft('');
                    }}
                    className="flex items-center gap-1.5"
                  >
                    <input
                      type="text"
                      value={bulkTagDraft}
                      onChange={(e) => setBulkTagDraft(e.target.value)}
                      placeholder="Add #tag..."
                      maxLength={32}
                      data-testid="bulk-tag-input"
                      aria-label="Tag to apply to selected receipts"
                      className="w-28 rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="submit"
                      disabled={selectedExpenseList.length === 0 || !bulkTagDraft.trim()}
                      data-testid="bulk-tag-apply"
                      className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                    >
                      Tag
                    </button>
                  </form>
                )}

                {onBulkDeleteExpenses && (
                  <button
                    type="button"
                    disabled={selectedExpenseList.length === 0}
                    data-testid="bulk-delete-button"
                    onClick={() => {
                      if (selectedExpenseList.length === 0) return;
                      onBulkDeleteExpenses(selectedExpenseList.map((item) => item.id));
                      clearBulkSelection();
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-red-700 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Receipts List */}
        {tripExpenses.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-14 text-center">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl border border-slate-200 bg-slate-50 text-slate-500">
              <Receipt className="h-5 w-5" aria-hidden="true" />
            </div>
            <h3 className="mt-3 font-display text-base font-semibold text-slate-900">
              No shared receipts yet
            </h3>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Add your first lodging, meal, or transit receipt to calculate per-person balances and the minimum transfers needed to settle up.
            </p>
            <button
              type="button"
              onClick={onOpenAddExpense}
              disabled={friends.length === 0}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-blue-700 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-800 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-2"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
              <span>Add First Expense</span>
            </button>
          </div>
        ) : filteredExpenses.length === 0 ? (
          <div className="px-6 py-10 text-center">
            <p className="text-sm font-medium text-slate-700">No receipts match your filter.</p>
            <button
              type="button"
              onClick={() => {
                setCategoryFilter('all');
                setCustomCategoryFilter(null);
                setTagFilter(null);
                setCityFilter(null);
                setShowFlaggedOnly(false);
                setSelectedDate(null);
                setSearchQuery('');
              }}
              className="mt-2 text-sm font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
            >
              Clear filters
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-slate-100" data-testid="receipts-list">
            {filteredExpenses.map((exp) => {
              const Icon = CATEGORY_ICON_MAP[exp.category];
              const resolvedCat = resolveExpenseCategoryDisplay(exp, customCategories);
              const customColorClasses = resolvedCat.custom
                ? CUSTOM_CATEGORY_COLOR_CLASSES[resolvedCat.custom.color]
                : null;
              const payerLabel = formatExpensePayersLabel(
                exp,
                friendMap,
                myFriendId,
                currency,
              );
              const commentCount = exp.comments?.length ?? 0;
              const isThreadOpen = Boolean(expandedCommentIds[exp.id]);
              return (
                <li
                  key={exp.id}
                  className="group px-5 py-4 transition-colors hover:bg-slate-50/70"
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      {bulkMode && !exp.recurringId && (
                        <button
                          type="button"
                          onClick={() => toggleSelectReceipt(exp.id)}
                          aria-pressed={Boolean(selectedIds[exp.id])}
                          aria-label={`Select '${exp.description}'`}
                          data-testid={`select-receipt-${exp.id}`}
                          className={`mt-2 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded border transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                            selectedIds[exp.id]
                              ? 'border-blue-700 bg-blue-700 text-white'
                              : 'border-slate-300 bg-white text-transparent hover:border-blue-500'
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      )}
                      {exp.photoDataUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewPhotoExpense(exp)}
                          aria-label={`View photo for '${exp.description}'`}
                          title="View attached photo"
                          className="mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition-shadow hover:ring-2 hover:ring-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <img
                            src={exp.photoDataUrl}
                            alt={`Item photo for ${exp.description}`}
                            referrerPolicy="no-referrer"
                            className="h-full w-full object-cover"
                          />
                        </button>
                      ) : resolvedCat.custom && customColorClasses ? (
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${customColorClasses.softBg} ${customColorClasses.iconText}`}
                        >
                          <CustomCategoryGlyph icon={resolvedCat.custom.icon} className="h-4 w-4" />
                        </div>
                      ) : (
                        <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-slate-600">
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-900">{exp.description}</p>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                          {resolvedCat.custom && customColorClasses ? (
                            <span
                              className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-medium leading-none ${customColorClasses.badge}`}
                            >
                              {resolvedCat.label}
                            </span>
                          ) : (
                            <span>{resolvedCat.label}</span>
                          )}
                          {exp.recurringFrequency && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex items-center gap-1 font-medium text-blue-700 tabular-nums">
                                <Repeat className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>
                                  {exp.recurringFrequency === 'weekly'
                                    ? 'Weekly'
                                    : 'Monthly'}
                                  {exp.recurringOccurrence &&
                                  exp.recurringTotal &&
                                  exp.recurringTotal > 1
                                    ? ` ${exp.recurringOccurrence}/${exp.recurringTotal}`
                                    : ''}
                                </span>
                              </span>
                            </>
                          )}
                          {exp.isRefund && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span
                                data-testid={`refund-badge-${exp.id}`}
                                className="inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"
                              >
                                <RotateCcw className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                                <span>Refund</span>
                              </span>
                            </>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{exp.isRefund ? `Refunded to ${payerLabel}` : `Paid by ${payerLabel}`}</span>
                          {isMultiPayerExpense(exp) && (
                            <span
                              data-testid={`multi-payer-badge-${exp.id}`}
                              className="inline-flex items-center rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold text-indigo-700"
                            >
                              Split paid
                            </span>
                          )}
                          <span aria-hidden="true">·</span>
                          <span>{formatParticipantSummary(exp)}</span>
                          {exp.originalCurrency &&
                            exp.originalAmountMinor !== undefined &&
                            exp.originalCurrency !== currency && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-mono tabular-nums">
                                  Orig{' '}
                                  {formatMinorUnits(
                                    exp.originalAmountMinor,
                                    exp.originalCurrency,
                                  )}{' '}
                                  {exp.originalCurrency}
                                </span>
                              </>
                            )}
                          <span aria-hidden="true">·</span>
                          <span>{exp.date}</span>
                          {(() => {
                            const locBadge = formatExpenseLocationBadge(exp.location);
                            const locCityKey = getExpenseCityKey(exp.location);
                            if (!locBadge) return null;
                            const isActiveCity =
                              cityFilter !== null &&
                              locCityKey !== null &&
                              cityFilter.toLowerCase() === locCityKey;
                            return (
                              <>
                                <span aria-hidden="true">·</span>
                                <button
                                  type="button"
                                  onClick={() =>
                                    locCityKey &&
                                    setCityFilter(isActiveCity ? null : locCityKey)
                                  }
                                  title={exp.location?.label}
                                  aria-label={`Filter by city '${locBadge}'`}
                                  data-testid={`receipt-location-${exp.id}`}
                                  className={`inline-flex items-center gap-0.5 transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                                    isActiveCity
                                      ? 'font-semibold text-blue-700'
                                      : 'font-medium text-slate-600 hover:text-blue-700'
                                  }`}
                                >
                                  <MapPin className="h-3 w-3 shrink-0 text-slate-400" aria-hidden="true" />
                                  <span>{locBadge}</span>
                                </button>
                              </>
                            );
                          })()}
                          {exp.tags && exp.tags.length > 0 && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="inline-flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
                                {exp.tags.map((tag, idx) => {
                                  const isActive =
                                    tagFilter !== null &&
                                    tagFilter.toLowerCase() === tag.toLowerCase();
                                  return (
                                    <span key={tag} className="inline-flex items-center gap-1.5">
                                      {idx > 0 && (
                                        <span aria-hidden="true" className="text-slate-300">
                                          /
                                        </span>
                                      )}
                                      <button
                                        type="button"
                                        onClick={() => setTagFilter(isActive ? null : tag)}
                                        aria-label={`Filter by tag '${tag}'`}
                                        className={`transition-colors hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded ${
                                          isActive
                                            ? 'font-semibold text-blue-700'
                                            : 'font-medium text-slate-600 hover:text-blue-700'
                                        }`}
                                      >
                                        #{tag}
                                      </button>
                                    </span>
                                  );
                                })}
                              </span>
                            </>
                          )}
                          {onUpdateExpenseTags && (
                            <>
                              <span aria-hidden="true">·</span>
                              <button
                                type="button"
                                onClick={() => toggleInlineTagEditor(exp.id)}
                                aria-expanded={expandedTagEditorId === exp.id}
                                aria-label={`Edit tags on '${exp.description}'`}
                                data-testid={`quick-tag-toggle-${exp.id}`}
                                className="font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                              >
                                {expandedTagEditorId === exp.id ? 'Done tags' : '+ tag'}
                              </button>
                            </>
                          )}
                        </div>
                        {(() => {
                          const rowAlerts = alertAnalysis.alertsByExpenseId.get(exp.id);
                          if (!rowAlerts || rowAlerts.length === 0) return null;
                          return (
                            <div
                              data-testid={`receipt-alerts-${exp.id}`}
                              className="mt-1.5 space-y-1"
                            >
                              {rowAlerts.map((alert) => (
                                <div
                                  key={alert.id}
                                  className="inline-flex flex-wrap items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] text-amber-900 mr-1.5"
                                >
                                  <AlertTriangle
                                    className="h-3 w-3 shrink-0 text-amber-700"
                                    aria-hidden="true"
                                  />
                                  <span className="font-semibold">{alert.title}:</span>
                                  <span>{alert.detail}</span>
                                  {onDismissAlert && (
                                    <button
                                      type="button"
                                      onClick={() => onDismissAlert(alert.id)}
                                      aria-label={`Dismiss alert on '${exp.description}'`}
                                      className="ml-0.5 font-medium text-amber-800 underline hover:text-amber-950 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-amber-600 rounded"
                                    >
                                      Dismiss
                                    </button>
                                  )}
                                </div>
                              ))}
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-4 sm:justify-end shrink-0">
                      <div className="text-left sm:text-right">
                        <p
                          className={`font-mono text-sm font-semibold tabular-nums ${
                            exp.isRefund ? 'text-emerald-700' : 'text-slate-900'
                          }`}
                        >
                          {exp.isRefund ? '-' : ''}
                          {formatMinorUnits(exp.amountMinor, currency)}
                        </p>
                        {exp.splitMode === 'itemized' &&
                        exp.lineItems &&
                        exp.lineItems.length > 0 ? (
                          <button
                            type="button"
                            onClick={() => toggleItemizedDetails(exp.id)}
                            aria-expanded={Boolean(expandedItemizedIds[exp.id])}
                            data-testid={`toggle-itemized-${exp.id}`}
                            className="font-mono text-xs text-blue-700 hover:underline tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                          >
                            {formatPerShareSummary(exp)}
                          </button>
                        ) : (
                          <p className="font-mono text-xs text-slate-500 tabular-nums">
                            {formatPerShareSummary(exp)}
                          </p>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => toggleCommentThread(exp.id)}
                          aria-expanded={isThreadOpen}
                          aria-label={
                            commentCount > 0
                              ? `Discuss '${exp.description}' (${commentCount} ${commentCount === 1 ? 'note' : 'notes'})`
                              : `Add note on '${exp.description}'`
                          }
                          title={
                            commentCount > 0
                              ? `Notes & comments (${commentCount})`
                              : 'Add note or comment'
                          }
                          className={`inline-flex h-8 items-center justify-center gap-1 rounded-lg px-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                            isThreadOpen
                              ? 'bg-blue-50 text-blue-700'
                              : commentCount > 0
                                ? 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                                : 'text-slate-400 hover:bg-slate-200/70 hover:text-slate-700'
                          }`}
                        >
                          <MessageSquare className="h-3.5 w-3.5" aria-hidden="true" />
                          {commentCount > 0 && (
                            <span className="tabular-nums">{commentCount}</span>
                          )}
                        </button>
                        {onDuplicateExpense && !exp.recurringId && (
                          <button
                            type="button"
                            onClick={() => onDuplicateExpense(exp)}
                            aria-label={`Duplicate '${exp.description}'`}
                            title="Duplicate receipt"
                            data-testid={`duplicate-receipt-${exp.id}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                          >
                            <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onEditExpense(exp)}
                          aria-label={
                            exp.recurringId
                              ? `Edit recurring '${exp.description}'`
                              : `Edit '${exp.description}'`
                          }
                          title={
                            exp.recurringId
                              ? 'Edit recurring expense rule'
                              : 'Edit receipt'
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200/70 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Pencil className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteExpense(exp.id)}
                          aria-label={
                            exp.recurringId
                              ? `Skip '${exp.description}' on ${exp.date}`
                              : `Delete '${exp.description}'`
                          }
                          title={
                            exp.recurringId
                              ? 'Skip this occurrence'
                              : 'Delete receipt'
                          }
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>
                  </div>

                  {exp.splitMode === 'itemized' &&
                    exp.lineItems &&
                    exp.lineItems.length > 0 &&
                    expandedItemizedIds[exp.id] && (
                      <div
                        data-testid={`itemized-details-${exp.id}`}
                        className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2 text-xs"
                      >
                        <div className="flex items-center justify-between font-medium text-slate-700">
                          <span>Itemized Receipt Breakdown</span>
                          <span className="font-mono text-slate-500 tabular-nums">
                            {exp.originalCurrency ?? currency}
                          </span>
                        </div>
                        <ul className="divide-y divide-slate-200/70">
                          {exp.lineItems.map((item) => {
                            const itemCurrency = exp.originalCurrency ?? currency;
                            const names = item.participantIds
                              .map((id) => friendMap.get(id))
                              .filter((n): n is string => Boolean(n));
                            return (
                              <li
                                key={item.id}
                                className="flex items-center justify-between gap-3 py-1.5"
                              >
                                <div className="min-w-0">
                                  <span className="font-medium text-slate-800">
                                    {item.label}
                                  </span>
                                  <span className="ml-2 text-slate-500">
                                    ({names.join(', ')})
                                  </span>
                                </div>
                                <span className="font-mono font-medium text-slate-900 tabular-nums shrink-0">
                                  {formatMinorUnits(item.amountMinor, itemCurrency)}
                                </span>
                              </li>
                            );
                          })}
                        </ul>
                        {((exp.taxMinor ?? 0) > 0 || (exp.tipMinor ?? 0) > 0) && (
                          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-2 text-slate-600 font-mono tabular-nums">
                            <span>
                              Tax:{' '}
                              {formatMinorUnits(
                                exp.taxMinor ?? 0,
                                exp.originalCurrency ?? currency,
                              )}{' '}
                              · Tip:{' '}
                              {formatMinorUnits(
                                exp.tipMinor ?? 0,
                                exp.originalCurrency ?? currency,
                              )}
                            </span>
                            <span>Proportional to item shares</span>
                          </div>
                        )}
                      </div>
                    )}

                  {onUpdateExpenseTags && expandedTagEditorId === exp.id && (
                    <div
                      data-testid={`inline-tag-editor-${exp.id}`}
                      className="mt-3 rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
                    >
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!inlineTagDraft.trim()) return;
                          onUpdateExpenseTags(
                            exp.id,
                            addTagToList(exp.tags, inlineTagDraft),
                          );
                          setInlineTagDraft('');
                        }}
                        className="flex items-center gap-2"
                      >
                        <label htmlFor={`inline-tag-input-${exp.id}`} className="sr-only">
                          Add custom tag to {exp.description}
                        </label>
                        <input
                          id={`inline-tag-input-${exp.id}`}
                          type="text"
                          value={inlineTagDraft}
                          onChange={(e) => setInlineTagDraft(e.target.value)}
                          placeholder="Add custom label (e.g. #group-dinner, #ski-pass)"
                          maxLength={60}
                          className="flex-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                        />
                        <button
                          type="submit"
                          disabled={!inlineTagDraft.trim()}
                          data-testid={`inline-tag-submit-${exp.id}`}
                          className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <Plus className="h-3 w-3" aria-hidden="true" />
                          <span>Add Tag</span>
                        </button>
                      </form>

                      {(exp.tags?.length ?? 0) > 0 && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-xs text-slate-500">Current:</span>
                          {normalizeTagList(exp.tags).map((tag) => (
                            <button
                              key={tag}
                              type="button"
                              onClick={() =>
                                onUpdateExpenseTags(
                                  exp.id,
                                  removeTagFromList(exp.tags, tag),
                                )
                              }
                              aria-label={`Remove tag '${tag}' from '${exp.description}'`}
                              className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50 px-2 py-0.5 text-xs font-medium text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            >
                              <span>#{tag}</span>
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          ))}
                        </div>
                      )}

                      {(() => {
                        const currentKeys = new Set(
                          (exp.tags ?? []).map((t) => t.toLowerCase()),
                        );
                        const suggestions = normalizeTagList([
                          ...tagBreakdown.map((item) => item.tag),
                          ...DEFAULT_TAG_SUGGESTIONS,
                        ])
                          .filter((t) => !currentKeys.has(t.toLowerCase()))
                          .slice(0, 5);
                        if (suggestions.length === 0) return null;
                        return (
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="text-slate-400">Quick add:</span>
                            {suggestions.map((suggestion) => (
                              <button
                                key={suggestion}
                                type="button"
                                onClick={() =>
                                  onUpdateExpenseTags(
                                    exp.id,
                                    addTagToList(exp.tags, suggestion),
                                  )
                                }
                                className="rounded-md border border-slate-200 bg-white px-2 py-0.5 text-xs font-medium text-slate-600 hover:border-slate-300 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                              >
                                + #{suggestion}
                              </button>
                            ))}
                          </div>
                        );
                      })()}
                    </div>
                  )}

                  {isThreadOpen && (
                    <ReceiptCommentsThread
                      expense={exp}
                      friends={friends}
                      myFriendId={myFriendId}
                      onAddComment={onAddComment}
                      onDeleteComment={onDeleteComment}
                      onClose={() => toggleCommentThread(exp.id)}
                    />
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Recorded Settlements sub-section (only rendered when settlements exist) */}
      {settlements.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white">
          <div className="border-b border-slate-200 px-5 py-3.5">
            <h3 className="font-display text-sm font-semibold text-slate-900">
              Recorded Settlements ({settlements.length})
            </h3>
          </div>
          <ul className="divide-y divide-slate-100" data-testid="settlements-history">
            {settlements.map((s) => {
              const payer = friendMap.get(s.paidById) ?? 'Unknown';
              const recipient = friendMap.get(s.participantIds[0]) ?? 'Unknown';
              return (
                <li
                  key={s.id}
                  className="flex flex-col gap-2.5 px-5 py-3 text-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 items-start gap-3">
                    {s.photoDataUrl && (
                      <button
                        type="button"
                        onClick={() => setPreviewPhotoExpense(s)}
                        aria-label={`View payment proof for '${payer} paid ${recipient}'`}
                        title="View payment proof"
                        data-testid="settlement-proof-thumbnail"
                        className="mt-0.5 h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-slate-50 transition-shadow hover:ring-2 hover:ring-blue-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <img
                          src={s.photoDataUrl}
                          alt={`Payment proof for ${payer} paid ${recipient}`}
                          referrerPolicy="no-referrer"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    )}

                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-800">
                        {payer}
                        {s.paidById === myFriendId ? ' (You)' : ''} paid {recipient}
                        {s.participantIds[0] === myFriendId ? ' (You)' : ''}
                      </p>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-slate-500">
                        {isPartialSettlementNote(s.settlementNote) ? (
                          <span className="inline-flex items-center rounded border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-800">
                            Partial
                          </span>
                        ) : (
                          <span>Settled</span>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{s.date}</span>
                        {s.settlementMethod && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{s.settlementMethod}</span>
                          </>
                        )}
                        {s.settlementReference && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">
                              Ref {s.settlementReference}
                            </span>
                          </>
                        )}
                        {s.settlementNote && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="truncate max-w-[14rem]">{s.settlementNote}</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-2 sm:justify-end sm:gap-3 shrink-0">
                    <span className="font-mono font-semibold text-emerald-700 tabular-nums">
                      {formatMinorUnits(s.amountMinor, currency)}
                    </span>
                    <div className="flex items-center gap-1">
                      {onEditSettlementProof && (
                        <button
                          type="button"
                          onClick={() => onEditSettlementProof(s)}
                          aria-label={
                            s.photoDataUrl
                              ? `Update payment proof for '${payer} paid ${recipient}'`
                              : `Attach or generate proof for '${payer} paid ${recipient}'`
                          }
                          title={
                            s.photoDataUrl
                              ? 'Update payment proof'
                              : 'Attach or generate payment proof'
                          }
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                        >
                          <FilePlus2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                          <span>{s.photoDataUrl ? 'Proof' : 'Add Proof'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onDeleteExpense(s.id)}
                        aria-label={`Undo settlement '${payer} paid ${recipient}'`}
                        title="Undo settlement"
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      )}

      {previewPhotoExpense?.photoDataUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) setPreviewPhotoExpense(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-photo-dialog-title"
            data-testid="receipt-photo-lightbox"
            className="w-full max-w-lg overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <h3
                  id="receipt-photo-dialog-title"
                  className="truncate font-display text-base font-semibold text-slate-900"
                >
                  {previewPhotoExpense.description}
                </h3>
                <p className="text-xs text-slate-500 tabular-nums">
                  {previewPhotoExpense.isSettlement
                    ? [
                        'Settlement Proof',
                        previewPhotoExpense.date,
                        previewPhotoExpense.settlementMethod,
                        previewPhotoExpense.settlementReference,
                        formatMinorUnits(previewPhotoExpense.amountMinor, currency),
                      ]
                        .filter(Boolean)
                        .join(' · ')
                    : `${CATEGORY_LABELS[previewPhotoExpense.category]} · ${previewPhotoExpense.date} · ${formatMinorUnits(previewPhotoExpense.amountMinor, currency)}`}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={previewPhotoExpense.photoDataUrl}
                  download={
                    previewPhotoExpense.isSettlement
                      ? buildProofDownloadFilename(
                          friendMap.get(previewPhotoExpense.paidById) ?? 'payer',
                          friendMap.get(previewPhotoExpense.participantIds[0]) ?? 'recipient',
                          previewPhotoExpense.date,
                        )
                      : `receipt-${previewPhotoExpense.date}.jpg`
                  }
                  aria-label="Download image"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPhotoExpense(null)}
                  aria-label="Close photo preview"
                  className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>
            <div className="bg-slate-950/5 p-4 flex items-center justify-center">
              <img
                src={previewPhotoExpense.photoDataUrl}
                alt={`Full photo for ${previewPhotoExpense.description}`}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto rounded-lg border border-slate-200 object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
