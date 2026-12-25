import {
  AlertTriangle,
  BookmarkPlus,
  CalendarDays,
  LocateFixed,
  MapPin,
  Plus,
  RefreshCw,
  Repeat,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CurrencyCode,
  CustomCategory,
  Expense,
  ExpenseCategory,
  ExpenseLocation,
  Friend,
  ReceiptLineItem,
  RecurrenceFrequency,
  RecurringExpense,
  SplitMode,
  SplitPreset,
} from '../types/trip';
import {
  CURRENCIES,
  formatMinorUnits,
  formatMinorUnitsInput,
  getCurrencyConfig,
  parseAmountToMinorUnits,
  parseNonNegativeMinorUnits,
} from '../utils/currency';
import {
  convertAmountToBaseMinor,
  fetchSuggestedExchangeRate,
  formatExchangeRate,
  parseExchangeRate,
  type ExchangeRateSuggestion,
} from '../utils/exchangeRate';
import { computeItemizedSplit } from '../utils/itemizedSplit';
import {
  computeNightsBetween,
  computeStayNightWeights,
  formatStayRangeLabel,
} from '../utils/stayProration';
import {
  computePercentageShares,
  computeWeightedShares,
  distributeEvenPercentages,
  parseSplitPercentage,
  parseSplitWeight,
} from '../utils/weightedSplit';
import {
  formatExtractedAmountInput,
  type ScannedReceiptData,
} from '../utils/receiptScan';
import {
  convertRawAmountByRate,
  inferCountryFromCoordinates,
  type ResolvedCurrencyLocation,
} from '../utils/receiptGeo';
import {
  buildLocationFromScan,
  sanitizeExpenseLocation,
} from '../utils/expenseLocation';
import { checkDraftExpenseAlerts } from '../utils/receiptAlerts';
import {
  computeTripDurationDays,
  formatShortIsoDate,
  formatTripDateRange,
  previewRecurringSchedule,
} from '../utils/recurring';
import {
  CATEGORY_LABELS,
  CATEGORY_ORDER,
  distributeEvenPayerShares,
  getPrimaryPayerId,
  isMultiPayerExpense,
  normalizePaidBySharesMinor,
} from '../utils/settlement';
import {
  DEFAULT_TAG_SUGGESTIONS,
  normalizeTagList,
  parseCommaSeparatedTags,
} from '../utils/tags';
import { isValidExpensePhotoDataUrl } from '../utils/expensePhoto';
import type { ParsedQuickExpense } from '../utils/quickExpense';
import {
  MAX_SPLIT_PRESETS,
  buildAppliedPresetDraft,
  formatSplitPresetSummary,
  sanitizePresetName,
} from '../utils/splitPresets';
import {
  CUSTOM_CATEGORY_COLOR_CLASSES,
  CustomCategoryGlyph,
} from './CustomCategoryIcon';
import { ExpensePhotoPicker } from './ExpensePhotoPicker';
import { ReceiptScannerPanel } from './ReceiptScannerPanel';
import { TipTaxCalculatorPanel } from './TipTaxCalculatorPanel';

type ExpenseSchedule = 'once' | RecurrenceFrequency;

interface DraftLineItem {
  id: string;
  label: string;
  amountInput: string;
  participantIds: string[];
}

interface ExpenseModalProps {
  isOpen: boolean;
  editingExpense: Expense | null;
  editingRecurring?: RecurringExpense | null;
  initialSchedule?: ExpenseSchedule;
  initialDraft?: ParsedQuickExpense | null;
  tripStartDate: string;
  tripEndDate: string;
  friends: Friend[];
  myFriendId?: string | null;
  currency: CurrencyCode;
  availableTags?: string[];
  splitPresets?: SplitPreset[];
  customCategories?: CustomCategory[];
  onManageCustomCategories?: () => void;
  existingExpenses?: Expense[];
  autoStartCamera?: boolean;
  onClose: () => void;
  onSave: (expenseData: Omit<Expense, 'id'>, existingId?: string) => void;
  onSaveRecurring: (
    ruleData: Omit<RecurringExpense, 'id'>,
    existingId?: string,
  ) => void;
  onSaveSplitPreset?: (preset: Omit<SplitPreset, 'id'>) => void;
  onDeleteSplitPreset?: (presetId: string) => void;
}

export function ExpenseModal({
  isOpen,
  editingExpense,
  editingRecurring = null,
  initialSchedule = 'once',
  initialDraft = null,
  tripStartDate,
  tripEndDate,
  friends,
  myFriendId,
  currency,
  availableTags = [],
  splitPresets = [],
  customCategories = [],
  onManageCustomCategories,
  existingExpenses = [],
  autoStartCamera = false,
  onClose,
  onSave,
  onSaveRecurring,
  onSaveSplitPreset,
  onDeleteSplitPreset,
}: ExpenseModalProps) {
  const baseCurrencyConfig = getCurrencyConfig(currency);

  const [schedule, setSchedule] = useState<ExpenseSchedule>('once');
  const [isRefund, setIsRefund] = useState(false);
  const [description, setDescription] = useState('');
  const [receiptCurrency, setReceiptCurrency] = useState<CurrencyCode>(currency);
  const [amountInput, setAmountInput] = useState('');
  const [rateInput, setRateInput] = useState('');
  const [suggestedRate, setSuggestedRate] = useState<ExchangeRateSuggestion | null>(null);
  const [rateLoading, setRateLoading] = useState(false);
  const [rateError, setRateError] = useState<string | null>(null);
  const [rateRefreshTick, setRateRefreshTick] = useState(0);
  const [preserveEditRate, setPreserveEditRate] = useState(false);

  const [category, setCategory] = useState<ExpenseCategory>('meals');
  const [customCategoryId, setCustomCategoryId] = useState<string | undefined>(undefined);
  const [paidById, setPaidById] = useState('');
  const [payerMode, setPayerMode] = useState<'single' | 'multiple'>('single');
  const [payerInputs, setPayerInputs] = useState<Record<string, string>>({});
  const [date, setDate] = useState('');
  const [participantIds, setParticipantIds] = useState<string[]>([]);
  const [splitMode, setSplitMode] = useState<SplitMode>('equal');
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [weightInputs, setWeightInputs] = useState<Record<string, string>>({});
  const [stayStartInput, setStayStartInput] = useState(tripStartDate);
  const [stayEndInput, setStayEndInput] = useState(tripEndDate);
  const [prorateNotice, setProrateNotice] = useState<string | null>(null);
  const [percentageInputs, setPercentageInputs] = useState<Record<string, string>>({});
  const [lineItemDrafts, setLineItemDrafts] = useState<DraftLineItem[]>([]);
  const [taxInput, setTaxInput] = useState('');
  const [tipInput, setTipInput] = useState('');
  const [tags, setTags] = useState<string[]>([]);
  const [tagInput, setTagInput] = useState('');
  const [photoDataUrl, setPhotoDataUrl] = useState<string | undefined>(undefined);
  const [savedLocation, setSavedLocation] = useState<ExpenseLocation | undefined>(
    undefined,
  );
  const [locationInput, setLocationInput] = useState('');
  const [locatingField, setLocatingField] = useState(false);
  const [locationFieldError, setLocationFieldError] = useState<string | null>(null);
  const [showSavePreset, setShowSavePreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');
  const [presetNotice, setPresetNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const receiptCurrencyConfig = getCurrencyConfig(receiptCurrency);
  const isForeignCurrency = receiptCurrency !== currency;
  const isRecurring = schedule !== 'once';

  useEffect(() => {
    if (!isOpen) return;

    const source = editingRecurring ?? editingExpense;

    if (source) {
      setSchedule(editingRecurring ? editingRecurring.frequency : 'once');
      setIsRefund(Boolean(!editingRecurring && editingExpense?.isRefund));
      setDescription(source.description);
      const hasOriginalForeign =
        source.originalCurrency &&
        source.originalCurrency !== currency &&
        source.originalAmountMinor !== undefined &&
        source.exchangeRate !== undefined;

      const sourceCurrency =
        hasOriginalForeign && source.originalCurrency ? source.originalCurrency : currency;

      if (
        hasOriginalForeign &&
        source.originalCurrency &&
        source.originalAmountMinor !== undefined
      ) {
        setReceiptCurrency(source.originalCurrency);
        setAmountInput(
          formatMinorUnitsInput(
            source.originalAmountMinor,
            source.originalCurrency,
          ),
        );
        setRateInput(formatExchangeRate(source.exchangeRate ?? 1));
        setPreserveEditRate(true);
      } else {
        setReceiptCurrency(currency);
        setAmountInput(formatMinorUnitsInput(source.amountMinor, currency));
        setRateInput('');
        setPreserveEditRate(false);
      }

      setCategory(source.category);
      setCustomCategoryId(editingExpense?.customCategoryId);
      setPaidById(source.paidById);
      const sourceIsMultiPayer = isMultiPayerExpense(source);
      setPayerMode(sourceIsMultiPayer ? 'multiple' : 'single');
      const initialPayerInputs: Record<string, string> = {};
      for (const f of friends) {
        const paidVal = sourceIsMultiPayer
          ? (source.paidBySharesMinor?.[f.id] ?? 0)
          : f.id === source.paidById
            ? source.amountMinor
            : 0;
        initialPayerInputs[f.id] =
          paidVal > 0 ? formatMinorUnitsInput(paidVal, currency) : '';
      }
      setPayerInputs(initialPayerInputs);
      setDate(
        editingRecurring
          ? editingRecurring.startDate ?? tripStartDate
          : editingExpense?.date ?? tripStartDate,
      );
      setParticipantIds(source.participantIds);
      setSplitMode(
        editingRecurring && source.splitMode === 'itemized' ? 'equal' : source.splitMode,
      );

      const initialCustom: Record<string, string> = {};
      const initialWeights: Record<string, string> = {};
      const initialPercentages: Record<string, string> = {};
      const fallbackEvenPct = distributeEvenPercentages(source.participantIds);
      for (const f of friends) {
        const val = source.customSharesMinor?.[f.id];
        initialCustom[f.id] =
          val !== undefined
            ? formatMinorUnitsInput(val, currency)
            : baseCurrencyConfig.decimals === 0
              ? '0'
              : '0.00';
        const w = source.splitWeights?.[f.id];
        initialWeights[f.id] = w !== undefined ? String(w) : '1';
        const pct = source.splitPercentages?.[f.id] ?? fallbackEvenPct[f.id];
        initialPercentages[f.id] = pct !== undefined ? String(pct) : '0';
      }
      setCustomInputs(initialCustom);
      setWeightInputs(initialWeights);
      setPercentageInputs(initialPercentages);

      if (editingExpense?.lineItems && editingExpense.lineItems.length > 0) {
        setLineItemDrafts(
          editingExpense.lineItems.map((item) => ({
            id: item.id,
            label: item.label,
            amountInput: formatMinorUnitsInput(item.amountMinor, sourceCurrency),
            participantIds: item.participantIds,
          })),
        );
        setTaxInput(
          editingExpense.taxMinor
            ? formatMinorUnitsInput(editingExpense.taxMinor, sourceCurrency)
            : '',
        );
        setTipInput(
          editingExpense.tipMinor
            ? formatMinorUnitsInput(editingExpense.tipMinor, sourceCurrency)
            : '',
        );
      } else {
        setLineItemDrafts([
          {
            id: `li-${Date.now().toString(36)}-1`,
            label: '',
            amountInput: '',
            participantIds: friends.map((f) => f.id),
          },
        ]);
        setTaxInput('');
        setTipInput('');
      }

      setTags(normalizeTagList(source.tags));
      setPhotoDataUrl(
        isValidExpensePhotoDataUrl(source.photoDataUrl)
          ? source.photoDataUrl
          : undefined,
      );
      setSavedLocation(editingExpense?.location);
      setLocationInput(editingExpense?.location?.label ?? '');
      setLocationFieldError(null);
    } else if (initialDraft) {
      const sameCurrency = initialDraft.currency === currency;
      const validParticipants = initialDraft.participantIds.filter((id) =>
        friends.some((f) => f.id === id),
      );
      const nextParticipants =
        validParticipants.length > 0 ? validParticipants : friends.map((f) => f.id);
      const validPayerId = friends.some((f) => f.id === initialDraft.paidById)
        ? initialDraft.paidById
        : (friends[0]?.id ?? '');
      const hasMultiPayer =
        sameCurrency &&
        Boolean(
          initialDraft.paidBySharesMinor &&
            Object.keys(initialDraft.paidBySharesMinor).length >= 2,
        );

      setSchedule('once');
      setIsRefund(false);
      setDescription(initialDraft.description);
      setReceiptCurrency(initialDraft.currency);
      setAmountInput(
        formatMinorUnitsInput(initialDraft.amountMinor, initialDraft.currency),
      );
      setRateInput('');
      setPreserveEditRate(false);
      setCategory(initialDraft.category);
      setCustomCategoryId(undefined);
      setPaidById(validPayerId);
      setPayerMode(hasMultiPayer ? 'multiple' : 'single');
      const draftPayerInputs: Record<string, string> = {};
      if (hasMultiPayer && initialDraft.paidBySharesMinor) {
        for (const f of friends) {
          const val = initialDraft.paidBySharesMinor[f.id] ?? 0;
          draftPayerInputs[f.id] =
            val > 0 ? formatMinorUnitsInput(val, currency) : '';
        }
      }
      setPayerInputs(draftPayerInputs);
      setDate(initialDraft.date || new Date().toISOString().slice(0, 10));
      setParticipantIds(nextParticipants);
      const nextSplitMode =
        !sameCurrency && initialDraft.splitMode === 'custom'
          ? 'equal'
          : initialDraft.splitMode;
      setSplitMode(nextSplitMode);

      const draftCustom: Record<string, string> = {};
      const draftWeights: Record<string, string> = {};
      const draftPercentages: Record<string, string> = {};
      const evenPct = distributeEvenPercentages(nextParticipants);
      for (const f of friends) {
        const customVal = sameCurrency
          ? initialDraft.customSharesMinor?.[f.id]
          : undefined;
        draftCustom[f.id] =
          customVal !== undefined
            ? formatMinorUnitsInput(customVal, currency)
            : baseCurrencyConfig.decimals === 0
              ? '0'
              : '0.00';
        const w = initialDraft.splitWeights?.[f.id];
        draftWeights[f.id] = w !== undefined ? String(w) : '1';
        const pct = initialDraft.splitPercentages?.[f.id] ?? evenPct[f.id];
        draftPercentages[f.id] = pct !== undefined ? String(pct) : '0';
      }
      setCustomInputs(draftCustom);
      setWeightInputs(draftWeights);
      setPercentageInputs(draftPercentages);
      setLineItemDrafts([
        {
          id: `li-${Date.now().toString(36)}-1`,
          label: '',
          amountInput: '',
          participantIds: friends.map((f) => f.id),
        },
      ]);
      setTaxInput('');
      setTipInput('');
      setTags(normalizeTagList(initialDraft.tags));
      setPhotoDataUrl(undefined);
    } else {
      const today = new Date().toISOString().slice(0, 10);
      setSchedule(initialSchedule);
      setIsRefund(false);
      setDescription('');
      setReceiptCurrency(currency);
      setAmountInput('');
      setRateInput('');
      setPreserveEditRate(false);
      setCategory(initialSchedule === 'once' ? 'meals' : 'other');
      setCustomCategoryId(undefined);
      const preferredPayerId =
        myFriendId && friends.some((f) => f.id === myFriendId)
          ? myFriendId
          : (friends[0]?.id ?? '');
      setPaidById(preferredPayerId);
      setPayerMode('single');
      setPayerInputs({});
      setDate(initialSchedule === 'once' ? today : tripStartDate);
      setParticipantIds(friends.map((f) => f.id));
      setSplitMode('equal');
      const blankCustom: Record<string, string> = {};
      const blankWeights: Record<string, string> = {};
      const blankPercentages: Record<string, string> = {};
      const evenPct = distributeEvenPercentages(friends.map((f) => f.id));
      for (const f of friends) {
        blankCustom[f.id] = baseCurrencyConfig.decimals === 0 ? '0' : '0.00';
        blankWeights[f.id] = '1';
        blankPercentages[f.id] = String(evenPct[f.id] ?? 0);
      }
      setCustomInputs(blankCustom);
      setWeightInputs(blankWeights);
      setPercentageInputs(blankPercentages);
      setLineItemDrafts([
        {
          id: `li-${Date.now().toString(36)}-1`,
          label: '',
          amountInput: '',
          participantIds: friends.map((f) => f.id),
        },
      ]);
      setTaxInput('');
      setTipInput('');
      setTags([]);
      setPhotoDataUrl(undefined);
      setSavedLocation(undefined);
      setLocationInput('');
      setLocationFieldError(null);
    }
    setTagInput('');
    setSuggestedRate(null);
    setRateError(null);
    setError(null);
  }, [
    isOpen,
    editingExpense,
    editingRecurring,
    initialSchedule,
    initialDraft,
    tripStartDate,
    friends,
    myFriendId,
    currency,
    baseCurrencyConfig.decimals,
  ]);

  // Fetch live exchange rate suggestion whenever a foreign currency is chosen
  useEffect(() => {
    if (!isOpen || receiptCurrency === currency) {
      setRateLoading(false);
      setRateError(null);
      setSuggestedRate(null);
      return;
    }

    const controller = new AbortController();
    setRateLoading(true);
    setRateError(null);

    fetchSuggestedExchangeRate(receiptCurrency, currency, {
      signal: controller.signal,
    })
      .then((suggestion) => {
        setSuggestedRate(suggestion);
        if (!preserveEditRate || rateRefreshTick > 0) {
          setRateInput(formatExchangeRate(suggestion.rate));
        }
        setRateLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setRateLoading(false);
        setRateError(
          err instanceof Error
            ? `${err.message} You can still enter a rate manually.`
            : 'Could not fetch live exchange rate. Enter a rate manually.',
        );
      });

    return () => controller.abort();
  }, [isOpen, receiptCurrency, currency, rateRefreshTick, preserveEditRate]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const parsedExchangeRate = useMemo(
    () => (isForeignCurrency ? parseExchangeRate(rateInput) : 1),
    [isForeignCurrency, rateInput],
  );

  const parsedTotalMinor = useMemo(() => {
    if (!isForeignCurrency) {
      return parseAmountToMinorUnits(amountInput, currency);
    }
    if (!parsedExchangeRate) return null;
    return convertAmountToBaseMinor(
      amountInput,
      receiptCurrency,
      currency,
      parsedExchangeRate,
    );
  }, [isForeignCurrency, amountInput, currency, receiptCurrency, parsedExchangeRate]);

  const perPersonPreview = useMemo(() => {
    if (!parsedTotalMinor || participantIds.length === 0) return null;
    return Math.round(parsedTotalMinor / participantIds.length);
  }, [parsedTotalMinor, participantIds.length]);

  const parsedTaxMinor = useMemo(() => {
    if (!taxInput.trim()) return 0;
    return parseNonNegativeMinorUnits(taxInput, receiptCurrency);
  }, [taxInput, receiptCurrency]);

  const parsedTipMinor = useMemo(() => {
    if (!tipInput.trim()) return 0;
    return parseNonNegativeMinorUnits(tipInput, receiptCurrency);
  }, [tipInput, receiptCurrency]);

  const parsedLineItems = useMemo<ReceiptLineItem[]>(() => {
    return lineItemDrafts.map((draft) => {
      const parsedAmount = parseNonNegativeMinorUnits(
        draft.amountInput,
        receiptCurrency,
      );
      return {
        id: draft.id,
        label: draft.label.trim(),
        amountMinor: parsedAmount ?? 0,
        participantIds: draft.participantIds,
      };
    });
  }, [lineItemDrafts, receiptCurrency]);

  const itemizedComputation = useMemo(
    () =>
      computeItemizedSplit({
        lineItems: parsedLineItems,
        taxMinor: parsedTaxMinor ?? 0,
        tipMinor: parsedTipMinor ?? 0,
        friendOrderIds: friends.map((f) => f.id),
        receiptCurrency,
        baseCurrency: currency,
        exchangeRate: parsedExchangeRate ?? undefined,
      }),
    [
      parsedLineItems,
      parsedTaxMinor,
      parsedTipMinor,
      friends,
      receiptCurrency,
      currency,
      parsedExchangeRate,
    ],
  );

  useEffect(() => {
    if (!isOpen || splitMode !== 'itemized') return;
    if (itemizedComputation.totalReceiptMinor > 0) {
      setAmountInput(
        formatMinorUnitsInput(
          itemizedComputation.totalReceiptMinor,
          receiptCurrency,
        ),
      );
    } else {
      setAmountInput('');
    }
  }, [isOpen, splitMode, itemizedComputation.totalReceiptMinor, receiptCurrency]);

  const customSumMinor = useMemo(() => {
    let sum = 0;
    for (const id of participantIds) {
      const parsed = parseNonNegativeMinorUnits(customInputs[id] ?? '', currency);
      if (parsed === null) return null;
      sum += parsed;
    }
    return sum;
  }, [participantIds, customInputs, currency]);

  const multiPayerSummary = useMemo(() => {
    const shares: Record<string, number> = {};
    let sum = 0;
    let invalid = false;
    let positiveCount = 0;
    for (const f of friends) {
      const raw = (payerInputs[f.id] ?? '').trim();
      if (!raw) continue;
      const parsed = parseNonNegativeMinorUnits(raw, currency);
      if (parsed === null) {
        invalid = true;
        continue;
      }
      if (parsed > 0) {
        shares[f.id] = parsed;
        sum += parsed;
        positiveCount += 1;
      }
    }
    return { shares, sum, invalid, positiveCount };
  }, [friends, payerInputs, currency]);

  const parsedWeightsMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of participantIds) {
      const parsed = parseSplitWeight(weightInputs[id] ?? '');
      if (parsed === null) return null;
      map[id] = parsed;
    }
    return map;
  }, [participantIds, weightInputs]);

  const weightedPreviewShares = useMemo(() => {
    if (!parsedTotalMinor || !parsedWeightsMap) return null;
    return computeWeightedShares(
      parsedTotalMinor,
      participantIds,
      parsedWeightsMap,
      friends.map((f) => f.id),
    );
  }, [parsedTotalMinor, parsedWeightsMap, participantIds, friends]);

  const totalWeightValue = useMemo(() => {
    if (!parsedWeightsMap) return null;
    return Object.values(parsedWeightsMap).reduce((acc, v) => acc + v, 0);
  }, [parsedWeightsMap]);

  const parsedPercentagesMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const id of participantIds) {
      const parsed = parseSplitPercentage(percentageInputs[id] ?? '');
      if (parsed === null) return null;
      map[id] = parsed;
    }
    return map;
  }, [participantIds, percentageInputs]);

  const percentageSum = useMemo(() => {
    if (!parsedPercentagesMap) return null;
    const sum = Object.values(parsedPercentagesMap).reduce((acc, v) => acc + v, 0);
    return Math.round(sum * 100) / 100;
  }, [parsedPercentagesMap]);

  const percentagePreviewShares = useMemo(() => {
    if (!parsedTotalMinor || !parsedPercentagesMap) return null;
    return computePercentageShares(
      parsedTotalMinor,
      participantIds,
      parsedPercentagesMap,
      friends.map((f) => f.id),
    );
  }, [parsedTotalMinor, parsedPercentagesMap, participantIds, friends]);

  const recurringPreview = useMemo(() => {
    if (schedule === 'once') return null;
    return previewRecurringSchedule(
      schedule,
      parsedTotalMinor ?? 0,
      tripStartDate,
      tripEndDate,
      date || tripStartDate,
      editingRecurring?.excludedDates,
    );
  }, [
    schedule,
    parsedTotalMinor,
    tripStartDate,
    tripEndDate,
    date,
    editingRecurring?.excludedDates,
  ]);

  const tripDurationDays = useMemo(
    () => computeTripDurationDays(tripStartDate, tripEndDate),
    [tripStartDate, tripEndDate],
  );

  const quickTagSuggestions = useMemo(() => {
    const selectedKeys = new Set(tags.map((t) => t.toLowerCase()));
    const merged = normalizeTagList([...availableTags, ...DEFAULT_TAG_SUGGESTIONS]);
    return merged.filter((t) => !selectedKeys.has(t.toLowerCase())).slice(0, 6);
  }, [availableTags, tags]);

  const draftAlerts = useMemo(() => {
    if (!isOpen || isRecurring || !parsedTotalMinor) return [];
    return checkDraftExpenseAlerts(
      {
        description,
        amountMinor: parsedTotalMinor,
        category,
        date: date || new Date().toISOString().slice(0, 10),
        paidById,
      },
      existingExpenses,
      currency,
      editingExpense?.id,
    );
  }, [
    isOpen,
    isRecurring,
    parsedTotalMinor,
    description,
    category,
    date,
    paidById,
    existingExpenses,
    currency,
    editingExpense?.id,
  ]);

  if (!isOpen) return null;

  const commitPendingTagInput = () => {
    const parsed = parseCommaSeparatedTags(tagInput);
    if (parsed.length === 0) return;
    setTags((prev) => normalizeTagList([...prev, ...parsed]));
    setTagInput('');
  };

  const handleAddTag = (rawTag: string) => {
    const parsed = parseCommaSeparatedTags(rawTag);
    if (parsed.length === 0) return;
    setTags((prev) => normalizeTagList([...prev, ...parsed]));
  };

  const handleRemoveTag = (tagToRemove: string) => {
    const target = tagToRemove.toLowerCase();
    setTags((prev) => prev.filter((t) => t.toLowerCase() !== target));
  };

  const toggleParticipant = (id: string) => {
    setParticipantIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
    if (error) setError(null);
  };

  const handleReceiptCurrencyChange = (nextCurrency: CurrencyCode) => {
    setPreserveEditRate(false);
    setReceiptCurrency(nextCurrency);
    if (nextCurrency === currency) {
      setRateInput('');
      setRateError(null);
      setSuggestedRate(null);
    }
    if (error) setError(null);
  };

  const handleScannedReceipt = (
    data: ScannedReceiptData,
    resolved?: ResolvedCurrencyLocation,
  ) => {
    const resolvedLedger = resolved?.ledgerCurrency ?? data.currency;
    const targetCurrency = resolvedLedger ?? receiptCurrency;
    if (data.merchant) {
      setDescription(data.merchant);
    }
    if (resolvedLedger && resolvedLedger !== receiptCurrency) {
      handleReceiptCurrencyChange(resolvedLedger);
    }
    if (data.date) {
      setDate(data.date);
    }
    if (data.category) {
      setCategory(data.category);
    }
    const scanLoc = buildLocationFromScan(resolved, data.detectedLocation);
    if (scanLoc) {
      setSavedLocation(scanLoc);
      setLocationInput(scanLoc.label);
      setLocationFieldError(null);
    }

    const hasScannedItems =
      schedule === 'once' && Array.isArray(data.lineItems) && data.lineItems.length > 0;

    if (hasScannedItems && data.lineItems) {
      const allFriendIds = friends.map((f) => f.id);
      const stamp = Date.now().toString(36);
      setSplitMode('itemized');
      setLineItemDrafts(
        data.lineItems.map((item, idx) => ({
          id: `li-scan-${stamp}-${idx}`,
          label: item.label,
          amountInput: formatExtractedAmountInput(item.amount, targetCurrency),
          participantIds: allFriendIds,
        })),
      );
      setTaxInput(
        data.taxAmount && data.taxAmount > 0
          ? formatExtractedAmountInput(data.taxAmount, targetCurrency)
          : '',
      );
      setTipInput(
        data.tipAmount && data.tipAmount > 0
          ? formatExtractedAmountInput(data.tipAmount, targetCurrency)
          : '',
      );
    } else if (data.totalAmount !== null) {
      setAmountInput(formatExtractedAmountInput(data.totalAmount, targetCurrency));
    }

    if (error) setError(null);
  };

  const handleApplyWorldConversion = (payload: {
    sourceCurrencyCode: string;
    rate: number;
    extracted: ScannedReceiptData;
  }) => {
    const { rate, extracted } = payload;
    handleReceiptCurrencyChange(currency);

    const hasScannedItems =
      schedule === 'once' &&
      Array.isArray(extracted.lineItems) &&
      extracted.lineItems.length > 0;

    if (hasScannedItems && extracted.lineItems) {
      const allFriendIds = friends.map((f) => f.id);
      const stamp = Date.now().toString(36);
      setSplitMode('itemized');
      setLineItemDrafts(
        extracted.lineItems.map((item, idx) => ({
          id: `li-fx-${stamp}-${idx}`,
          label: item.label,
          amountInput: formatExtractedAmountInput(
            convertRawAmountByRate(item.amount, rate, currency),
            currency,
          ),
          participantIds: allFriendIds,
        })),
      );
      setTaxInput(
        extracted.taxAmount && extracted.taxAmount > 0
          ? formatExtractedAmountInput(
              convertRawAmountByRate(extracted.taxAmount, rate, currency),
              currency,
            )
          : '',
      );
      setTipInput(
        extracted.tipAmount && extracted.tipAmount > 0
          ? formatExtractedAmountInput(
              convertRawAmountByRate(extracted.tipAmount, rate, currency),
              currency,
            )
          : '',
      );
    } else if (extracted.totalAmount !== null) {
      setAmountInput(
        formatExtractedAmountInput(
          convertRawAmountByRate(extracted.totalAmount, rate, currency),
          currency,
        ),
      );
    }

    if (error) setError(null);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedDesc = description.trim();
    if (!trimmedDesc) {
      setError('Please enter a receipt description.');
      return;
    }

    const foreignAmountMinor = parseAmountToMinorUnits(amountInput, receiptCurrency);
    if (!foreignAmountMinor) {
      setError('Please enter an amount greater than 0.');
      return;
    }

    if (isForeignCurrency && !parsedExchangeRate) {
      setError(`Please enter a valid exchange rate from ${receiptCurrency} to ${currency}.`);
      return;
    }

    const amountMinor = parsedTotalMinor;
    if (!amountMinor) {
      setError('Converted amount must be greater than 0.');
      return;
    }

    let effectivePaidById = paidById;
    let finalPaidBySharesMinor: Record<string, number> | undefined;

    if (payerMode === 'multiple') {
      if (multiPayerSummary.invalid) {
        setError('Enter valid non-negative amounts for each payer.');
        return;
      }
      if (multiPayerSummary.positiveCount === 0) {
        setError('Enter how much at least one traveler paid.');
        return;
      }
      if (multiPayerSummary.sum !== amountMinor) {
        setError(
          `Paid amounts sum to ${formatMinorUnits(multiPayerSummary.sum, currency)}, which must equal ${formatMinorUnits(amountMinor, currency)}.`,
        );
        return;
      }
      effectivePaidById = getPrimaryPayerId(
        multiPayerSummary.shares,
        friends[0]?.id ?? paidById,
      );
      finalPaidBySharesMinor = normalizePaidBySharesMinor(
        multiPayerSummary.shares,
        amountMinor,
      );
    } else if (!paidById || !friends.some((f) => f.id === paidById)) {
      setError('Please select who paid for this receipt.');
      return;
    }

    let finalParticipantIds = participantIds;
    let customSharesMinor: Record<string, number> | undefined;
    let splitWeights: Record<string, number> | undefined;
    let splitPercentages: Record<string, number> | undefined;
    let finalLineItems: ReceiptLineItem[] | undefined;
    let finalTaxMinor: number | undefined;
    let finalTipMinor: number | undefined;

    if (splitMode === 'itemized') {
      if (parsedTaxMinor === null || parsedTipMinor === null) {
        setError('Enter valid non-negative amounts for tax and tip.');
        return;
      }

      const validItems: ReceiptLineItem[] = [];
      for (const draft of lineItemDrafts) {
        const label = draft.label.trim();
        const hasAmount = draft.amountInput.trim().length > 0;
        if (!label && !hasAmount) continue;

        const parsedAmount = parseAmountToMinorUnits(
          draft.amountInput,
          receiptCurrency,
        );
        if (!label) {
          setError('Enter an item name for every line item.');
          return;
        }
        if (!parsedAmount) {
          setError(`Enter a positive price for "${label}".`);
          return;
        }
        if (draft.participantIds.length === 0) {
          setError(`Select at least one person for "${label}".`);
          return;
        }
        validItems.push({
          id: draft.id,
          label,
          amountMinor: parsedAmount,
          participantIds: draft.participantIds,
        });
      }

      if (validItems.length === 0) {
        setError('Add at least one itemized receipt item with an amount.');
        return;
      }

      finalParticipantIds = itemizedComputation.participantIds;
      customSharesMinor = itemizedComputation.perPersonBaseSharesMinor;
      finalLineItems = validItems;
      finalTaxMinor = parsedTaxMinor > 0 ? parsedTaxMinor : undefined;
      finalTipMinor = parsedTipMinor > 0 ? parsedTipMinor : undefined;
    } else {
      if (!isRefund) {
        if (parsedTaxMinor && parsedTaxMinor > 0) finalTaxMinor = parsedTaxMinor;
        if (parsedTipMinor && parsedTipMinor > 0) finalTipMinor = parsedTipMinor;
      }
      if (participantIds.length === 0) {
        setError('Select at least one participant to split this expense.');
        return;
      }

      if (splitMode === 'weighted') {
        if (!parsedWeightsMap) {
          setError('Enter positive share weights (e.g. 1, 1.5, 2) for all selected participants.');
          return;
        }
        const computed = computeWeightedShares(
          amountMinor,
          participantIds,
          parsedWeightsMap,
          friends.map((f) => f.id),
        );
        if (!computed) {
          setError('Could not calculate weighted split. Check all weights are greater than 0.');
          return;
        }
        splitWeights = parsedWeightsMap;
        customSharesMinor = computed;
      } else if (splitMode === 'percentage') {
        if (!parsedPercentagesMap || percentageSum === null) {
          setError('Enter valid percentages (0–100%) for all selected participants.');
          return;
        }
        const computed = computePercentageShares(
          amountMinor,
          participantIds,
          parsedPercentagesMap,
          friends.map((f) => f.id),
        );
        if (!computed) {
          setError(
            `Percentages currently total ${percentageSum.toFixed(2)}% and must equal 100%.`,
          );
          return;
        }
        splitPercentages = parsedPercentagesMap;
        customSharesMinor = computed;
      } else if (splitMode === 'custom') {
        customSharesMinor = {};
        let runningSum = 0;
        for (const id of participantIds) {
          const share = parseNonNegativeMinorUnits(customInputs[id] ?? '', currency);
          if (share === null) {
            setError('Please enter valid numbers for all custom shares.');
            return;
          }
          customSharesMinor[id] = share;
          runningSum += share;
        }
        if (runningSum !== amountMinor) {
          setError(
            `Custom shares sum to ${formatMinorUnits(runningSum, currency)}, which must equal ${formatMinorUnits(amountMinor, currency)}.`,
          );
          return;
        }
      }
    }

    const finalTags = normalizeTagList([
      ...tags,
      ...parseCommaSeparatedTags(tagInput),
    ]);

    if (schedule !== 'once') {
      const customStart =
        date && date > tripStartDate ? date : undefined;
      onSaveRecurring(
        {
          description: trimmedDesc,
          amountMinor,
          category,
          frequency: schedule,
          paidById: effectivePaidById,
          paidBySharesMinor: finalPaidBySharesMinor,
          participantIds: finalParticipantIds,
          splitMode: splitMode === 'itemized' ? 'equal' : splitMode,
          customSharesMinor,
          splitWeights,
          splitPercentages,
          startDate: customStart,
          active: editingRecurring ? editingRecurring.active : true,
          originalCurrency: isForeignCurrency ? receiptCurrency : undefined,
          originalAmountMinor: isForeignCurrency ? foreignAmountMinor : undefined,
          exchangeRate:
            isForeignCurrency && parsedExchangeRate ? parsedExchangeRate : undefined,
          tags: finalTags.length > 0 ? finalTags : undefined,
          photoDataUrl,
        },
        editingRecurring?.id,
      );
      onClose();
      return;
    }

    const trimmedLoc = locationInput.trim();
    const finalLocation = trimmedLoc
      ? sanitizeExpenseLocation({
          ...savedLocation,
          label: trimmedLoc,
          city:
            savedLocation?.city &&
            savedLocation.label.toLowerCase() === trimmedLoc.toLowerCase()
              ? savedLocation.city
              : undefined,
          source: savedLocation?.source ?? 'manual',
        })
      : undefined;

    onSave(
      {
        description: trimmedDesc,
        amountMinor,
        category,
        customCategoryId:
          customCategoryId && customCategories.some((c) => c.id === customCategoryId)
            ? customCategoryId
            : undefined,
        paidById: effectivePaidById,
        paidBySharesMinor: finalPaidBySharesMinor,
        participantIds: finalParticipantIds,
        splitMode,
        customSharesMinor,
        splitWeights,
        splitPercentages,
        lineItems: finalLineItems,
        taxMinor: finalTaxMinor,
        tipMinor: finalTipMinor,
        date: date || new Date().toISOString().slice(0, 10),
        isRefund: isRefund && !isRecurring ? true : undefined,
        originalCurrency: isForeignCurrency ? receiptCurrency : undefined,
        originalAmountMinor: isForeignCurrency ? foreignAmountMinor : undefined,
        exchangeRate:
          isForeignCurrency && parsedExchangeRate ? parsedExchangeRate : undefined,
        tags: finalTags.length > 0 ? finalTags : undefined,
        photoDataUrl,
        location: finalLocation,
      },
      editingExpense?.id,
    );
    onClose();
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
        aria-labelledby="expense-modal-title"
        className={`w-full ${splitMode === 'itemized' ? 'max-w-2xl' : 'max-w-lg'} max-h-[90vh] overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-xl`}
      >
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-200 bg-white px-5 py-4">
          <h2 id="expense-modal-title" className="font-display text-lg font-semibold text-slate-900">
            {editingRecurring
              ? 'Edit Recurring Expense'
              : editingExpense
                ? editingExpense.isRefund
                  ? 'Edit Refund / Credit'
                  : 'Edit Receipt'
                : isRecurring
                  ? 'Add Recurring Expense'
                  : isRefund
                    ? 'Log Refund / Credit'
                    : 'Add Shared Receipt'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {!editingExpense && !editingRecurring && !isRecurring && !isRefund && (
            <ReceiptScannerPanel
              isModalOpen={isOpen}
              autoStartCamera={autoStartCamera}
              fallbackCurrency={receiptCurrency}
              tripCurrency={currency}
              onExtracted={handleScannedReceipt}
              onApplyWorldConversion={handleApplyWorldConversion}
              onPhotoCaptured={(capturedUrl) => {
                if (isValidExpensePhotoDataUrl(capturedUrl)) {
                  setPhotoDataUrl(capturedUrl);
                }
              }}
            />
          )}

          {/* Entry type toggle: Expense vs Refund / Credit */}
          {!editingRecurring && !isRecurring && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <div className="text-xs">
                <span className="font-medium text-slate-700">Entry Type</span>
                {isRefund && (
                  <p className="text-[11px] text-emerald-700">
                    Reduces net trip spend &amp; credits participants back.
                  </p>
                )}
              </div>
              <div
                role="group"
                aria-label="Entry type"
                className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs"
              >
                <button
                  type="button"
                  data-testid="entry-type-expense"
                  aria-pressed={!isRefund}
                  onClick={() => setIsRefund(false)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    !isRefund
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Expense
                </button>
                <button
                  type="button"
                  data-testid="entry-type-refund"
                  aria-pressed={isRefund}
                  onClick={() => setIsRefund(true)}
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    isRefund
                      ? 'bg-emerald-600 text-white shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Refund / Credit
                </button>
              </div>
            </div>
          )}

          {/* Schedule selector (One-time vs Weekly / Monthly recurring) */}
          {!editingExpense && !isRefund && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-medium text-slate-700">Schedule</span>
              <div
                role="group"
                aria-label="Expense schedule"
                className="inline-flex rounded-lg bg-slate-100 p-0.5 text-xs"
              >
                {(
                  editingRecurring
                    ? (['weekly', 'monthly'] as const)
                    : (['once', 'weekly', 'monthly'] as const)
                ).map((mode) => {
                  const active = schedule === mode;
                  const label =
                    mode === 'once'
                      ? 'One-time'
                      : mode === 'weekly'
                        ? 'Weekly'
                        : 'Monthly';
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        setSchedule(mode);
                        if (mode !== 'once') {
                          if (splitMode === 'itemized') setSplitMode('equal');
                          if (!editingRecurring) {
                            setDate(tripStartDate);
                          }
                        } else if (mode === 'once' && !editingExpense) {
                          setDate(new Date().toISOString().slice(0, 10));
                        }
                        if (error) setError(null);
                      }}
                      className={`rounded-md px-3 py-1 font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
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
            </div>
          )}

          {/* Description */}
          <div>
            <label htmlFor="expense-description" className="block text-xs font-medium text-slate-700">
              {isRecurring ? 'Recurring expense name' : 'Receipt description'}
            </label>
            <input
              id="expense-description"
              type="text"
              value={description}
              onChange={(e) => {
                setDescription(e.target.value);
                if (error) setError(null);
              }}
              placeholder={
                isRecurring
                  ? 'e.g. Car rental fee, Pocket Wi-Fi, Travel eSIM plan'
                  : 'e.g. Shinkansen tickets, Mountain Airbnb, Ramen dinner'
              }
              maxLength={80}
              autoFocus
              className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
            />
          </div>

          {/* Saved Location (optional, for Trip Map & City Filter) */}
          {!isRecurring && (
            <div>
              <div className="flex items-center justify-between gap-2">
                <label
                  htmlFor="expense-location"
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700"
                >
                  <MapPin className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  <span>Location (optional)</span>
                </label>
                <div className="flex items-center gap-2">
                  {savedLocation?.lat !== undefined && savedLocation?.lng !== undefined && (
                    <span className="font-mono text-[11px] text-emerald-700 tabular-nums">
                      Pinned {savedLocation.lat.toFixed(2)}, {savedLocation.lng.toFixed(2)}
                    </span>
                  )}
                  <button
                    type="button"
                    disabled={locatingField}
                    data-testid="expense-use-gps"
                    onClick={() => {
                      setLocationFieldError(null);
                      if (typeof navigator === 'undefined' || !navigator.geolocation) {
                        setLocationFieldError('Location services are unavailable in this browser.');
                        return;
                      }
                      setLocatingField(true);
                      navigator.geolocation.getCurrentPosition(
                        (pos) => {
                          setLocatingField(false);
                          const lat = pos.coords.latitude;
                          const lng = pos.coords.longitude;
                          const country = inferCountryFromCoordinates(lat, lng);
                          const fallbackLabel = country
                            ? `${country.name}`
                            : `${lat.toFixed(3)}, ${lng.toFixed(3)}`;
                          const nextLabel = locationInput.trim() || fallbackLabel;
                          setSavedLocation(
                            sanitizeExpenseLocation({
                              label: nextLabel,
                              country: country?.name,
                              countryCode: country?.code,
                              lat,
                              lng,
                              source: 'device',
                            }),
                          );
                          if (!locationInput.trim()) {
                            setLocationInput(nextLabel);
                          }
                        },
                        () => {
                          setLocatingField(false);
                          setLocationFieldError('Could not read device location.');
                        },
                        { enableHighAccuracy: false, timeout: 8000, maximumAge: 120000 },
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-0.5 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <LocateFixed className="h-3 w-3 text-blue-700" aria-hidden="true" />
                    <span>{locatingField ? 'Locating...' : 'Pin GPS'}</span>
                  </button>
                </div>
              </div>
              <div className="relative mt-1">
                <input
                  id="expense-location"
                  data-testid="expense-location-input"
                  type="text"
                  value={locationInput}
                  onChange={(e) => {
                    setLocationInput(e.target.value);
                    if (!e.target.value.trim()) {
                      setSavedLocation(undefined);
                    }
                  }}
                  placeholder="e.g. Gion, Kyoto or Bangkok"
                  maxLength={100}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
                {locationInput && (
                  <button
                    type="button"
                    aria-label="Clear location"
                    onClick={() => {
                      setLocationInput('');
                      setSavedLocation(undefined);
                      setLocationFieldError(null);
                    }}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                )}
              </div>
              {locationFieldError && (
                <p className="mt-1 text-[11px] text-amber-800">{locationFieldError}</p>
              )}
            </div>
          )}

          {/* Amount, Receipt Currency & Date */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-12">
            <div className="sm:col-span-5">
              <label htmlFor="expense-amount" className="block text-xs font-medium text-slate-700">
                {isRecurring
                  ? `Per ${schedule === 'weekly' ? 'week' : 'month'} (${receiptCurrency})`
                  : splitMode === 'itemized'
                    ? `Itemized total (${receiptCurrency})`
                    : `Total amount (${receiptCurrency})`}
              </label>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
                  {receiptCurrencyConfig.symbol}
                </span>
                <input
                  id="expense-amount"
                  type="text"
                  inputMode="decimal"
                  readOnly={splitMode === 'itemized'}
                  value={amountInput}
                  onChange={(e) => {
                    if (splitMode === 'itemized') return;
                    setAmountInput(e.target.value);
                    if (error) setError(null);
                  }}
                  placeholder={receiptCurrencyConfig.decimals === 0 ? '4500' : '45.00'}
                  className={`w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 ${
                    splitMode === 'itemized' ? 'bg-slate-50 text-slate-700' : 'bg-white'
                  }`}
                />
              </div>
            </div>

            <div className="sm:col-span-3">
              <label htmlFor="expense-currency" className="block text-xs font-medium text-slate-700">
                Receipt currency
              </label>
              <select
                id="expense-currency"
                value={receiptCurrency}
                onChange={(e) =>
                  handleReceiptCurrencyChange(e.target.value as CurrencyCode)
                }
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                {Object.values(CURRENCIES).map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code}
                  </option>
                ))}
              </select>
            </div>

            <div className="sm:col-span-4">
              <label htmlFor="expense-date" className="block text-xs font-medium text-slate-700">
                {isRecurring ? 'Starts on' : 'Date'}
              </label>
              <input
                id="expense-date"
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Built-in Tip & Tax Calculator (non-itemized regular expenses) */}
          {!isRecurring && !isRefund && splitMode !== 'itemized' && (
            <TipTaxCalculatorPanel
              currency={receiptCurrency}
              currentAmountInput={amountInput}
              participantCount={participantIds.length}
              onApply={({ totalAmountInput, taxMinor, tipMinor }) => {
                setAmountInput(totalAmountInput);
                setTaxInput(
                  taxMinor > 0
                    ? formatMinorUnitsInput(taxMinor, receiptCurrency)
                    : '',
                );
                setTipInput(
                  tipMinor > 0
                    ? formatMinorUnitsInput(tipMinor, receiptCurrency)
                    : '',
                );
                if (error) setError(null);
              }}
            />
          )}

          {/* Live Recurring Schedule Preview */}
          {isRecurring && recurringPreview && (
            <div
              data-testid="recurring-schedule-preview"
              className="rounded-lg border border-slate-200 bg-slate-50/80 px-3 py-2.5 text-xs space-y-1"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-slate-800">
                  <Repeat className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                  <span className="tabular-nums">
                    Auto-adds {recurringPreview.count} {schedule}{' '}
                    {recurringPreview.count === 1 ? 'charge' : 'charges'} across{' '}
                    {tripDurationDays} trip {tripDurationDays === 1 ? 'day' : 'days'}
                  </span>
                </span>
                {parsedTotalMinor !== null && (
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {formatMinorUnits(recurringPreview.totalMinor, currency)} total
                  </span>
                )}
              </div>
              {recurringPreview.count > 0 ? (
                <p className="text-slate-500 tabular-nums">
                  Trip window: {formatTripDateRange(tripStartDate, tripEndDate)} · Dates:{' '}
                  {recurringPreview.dates
                    .slice(0, 4)
                    .map((d) => formatShortIsoDate(d))
                    .join(', ')}
                  {recurringPreview.dates.length > 4
                    ? ` +${recurringPreview.dates.length - 4} more`
                    : ''}
                </p>
              ) : (
                <p className="font-medium text-amber-700">
                  Start date falls after trip end ({formatShortIsoDate(tripEndDate, true)}) — 0 charges will be added until dates overlap.
                </p>
              )}
            </div>
          )}

          {/* Foreign Currency Conversion Helper */}
          {isForeignCurrency && (
            <div
              data-testid="currency-conversion-helper"
              className="rounded-lg border border-blue-200 bg-blue-50/40 p-3 space-y-2"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-medium text-slate-800">
                  Convert {receiptCurrency} to trip currency ({currency})
                </span>
                {rateLoading ? (
                  <span className="text-slate-500">Fetching live rate...</span>
                ) : suggestedRate ? (
                  <span className="text-slate-500 tabular-nums">
                    Suggested: 1 {receiptCurrency} ={' '}
                    <span className="font-mono font-medium text-slate-700">
                      {formatExchangeRate(suggestedRate.rate)}
                    </span>{' '}
                    {currency} ({suggestedRate.date})
                  </span>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-1.5">
                  <label
                    htmlFor="expense-exchange-rate"
                    className="text-xs text-slate-600 whitespace-nowrap"
                  >
                    1 {receiptCurrency} =
                  </label>
                  <input
                    id="expense-exchange-rate"
                    type="text"
                    inputMode="decimal"
                    value={rateInput}
                    onChange={(e) => {
                      setRateInput(e.target.value);
                      if (error) setError(null);
                    }}
                    placeholder="0.0000"
                    className="w-28 rounded-md border border-slate-300 bg-white px-2.5 py-1 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  />
                  <span className="text-xs font-medium text-slate-700">{currency}</span>

                  <button
                    type="button"
                    onClick={() => {
                      setPreserveEditRate(false);
                      setRateRefreshTick((n) => n + 1);
                    }}
                    disabled={rateLoading}
                    aria-label="Refresh suggested exchange rate"
                    className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${rateLoading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                  </button>

                  {suggestedRate &&
                    rateInput !== formatExchangeRate(suggestedRate.rate) && (
                      <button
                        type="button"
                        onClick={() =>
                          setRateInput(formatExchangeRate(suggestedRate.rate))
                        }
                        className="text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        Use suggested
                      </button>
                    )}
                </div>

                <div className="text-xs text-slate-700 tabular-nums">
                  Converted:{' '}
                  <span
                    data-testid="converted-amount-preview"
                    className="font-mono font-semibold text-slate-900"
                  >
                    {parsedTotalMinor !== null
                      ? formatMinorUnits(parsedTotalMinor, currency)
                      : '—'}
                  </span>
                </div>
              </div>

              {rateError && (
                <p role="alert" className="text-xs font-medium text-red-700">
                  {rateError}
                </p>
              )}
            </div>
          )}

          {/* Category & Paid By */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="block text-xs font-medium text-slate-700">Category</span>
                {!isRecurring && onManageCustomCategories && (
                  <button
                    type="button"
                    onClick={onManageCustomCategories}
                    className="text-[11px] font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                  >
                    Manage
                  </button>
                )}
              </div>
              <div
                className="mt-1 grid grid-cols-2 gap-1 rounded-lg bg-slate-100 p-1"
                role="group"
                aria-label="Expense category"
              >
                {CATEGORY_ORDER.map((cat) => {
                  const active = category === cat && !customCategoryId;
                  return (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setCategory(cat);
                        setCustomCategoryId(undefined);
                      }}
                      aria-pressed={active}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                        active
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {CATEGORY_LABELS[cat]}
                    </button>
                  );
                })}
              </div>
              {!isRecurring && customCategories.length > 0 && (
                <div
                  className="mt-2 flex flex-wrap gap-1.5"
                  role="group"
                  aria-label="Custom expense categories"
                >
                  {customCategories.map((cc) => {
                    const active = customCategoryId === cc.id;
                    const colorClasses = CUSTOM_CATEGORY_COLOR_CLASSES[cc.color];
                    return (
                      <button
                        key={cc.id}
                        type="button"
                        data-testid={`expense-custom-cat-${cc.id}`}
                        aria-pressed={active}
                        onClick={() => {
                          if (active) {
                            setCustomCategoryId(undefined);
                          } else {
                            setCustomCategoryId(cc.id);
                            setCategory(cc.baseCategory);
                          }
                        }}
                        className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-medium transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          active
                            ? `${colorClasses.badge} ring-1 ${colorClasses.activeRing}`
                            : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50 hover:text-slate-900'
                        }`}
                      >
                        <CustomCategoryGlyph icon={cc.icon} className="h-3 w-3" />
                        <span>{cc.name}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between gap-2">
                <label htmlFor="expense-payer" className="block text-xs font-medium text-slate-700">
                  {isRefund ? 'Received back by' : 'Paid by'}
                </label>
                {friends.length > 1 && (
                  <div
                    role="group"
                    aria-label="Number of payers"
                    className="inline-flex rounded-md bg-slate-100 p-0.5 text-[11px]"
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setPayerMode('single');
                        if (error) setError(null);
                      }}
                      aria-pressed={payerMode === 'single'}
                      data-testid="payer-mode-single"
                      className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                        payerMode === 'single'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Single
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPayerMode('multiple');
                        const hasAny = Object.values(payerInputs).some(
                          (v) => v.trim().length > 0 && Number(v) > 0,
                        );
                        if (!hasAny && parsedTotalMinor && parsedTotalMinor > 0) {
                          const targetIds =
                            participantIds.length >= 2
                              ? participantIds
                              : friends.map((f) => f.id);
                          const even = distributeEvenPayerShares(parsedTotalMinor, targetIds);
                          const next: Record<string, string> = {};
                          for (const [id, amt] of Object.entries(even)) {
                            next[id] = formatMinorUnitsInput(amt, currency);
                          }
                          setPayerInputs(next);
                        }
                        if (error) setError(null);
                      }}
                      aria-pressed={payerMode === 'multiple'}
                      data-testid="payer-mode-multiple"
                      className={`rounded px-2 py-0.5 font-medium transition-colors whitespace-nowrap ${
                        payerMode === 'multiple'
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      Multiple
                    </button>
                  </div>
                )}
              </div>

              {payerMode === 'single' ? (
                <select
                  id="expense-payer"
                  value={paidById}
                  onChange={(e) => setPaidById(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  {friends.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.name}
                      {f.id === myFriendId ? ' (You)' : ''}
                    </option>
                  ))}
                </select>
              ) : (
                <p className="mt-1.5 text-xs text-slate-500">
                  Enter each payer&apos;s contribution in {currency} below.
                </p>
              )}
            </div>
          </div>

          {/* Multi-Payer Contribution Inputs */}
          {payerMode === 'multiple' && (
            <div
              data-testid="multi-payer-panel"
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-3 space-y-2.5"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-slate-800">
                  Who paid how much? ({currency})
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      if (!parsedTotalMinor || parsedTotalMinor <= 0) return;
                      const targetIds =
                        participantIds.length >= 2
                          ? participantIds
                          : friends.map((f) => f.id);
                      const even = distributeEvenPayerShares(parsedTotalMinor, targetIds);
                      const next: Record<string, string> = {};
                      for (const [id, amt] of Object.entries(even)) {
                        next[id] = formatMinorUnitsInput(amt, currency);
                      }
                      setPayerInputs(next);
                      if (error) setError(null);
                    }}
                    disabled={!parsedTotalMinor}
                    className="font-medium text-blue-700 hover:underline disabled:opacity-40 whitespace-nowrap"
                  >
                    Split paid evenly
                  </button>
                  <span className="text-slate-300" aria-hidden="true">
                    /
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setPayerInputs({});
                      if (error) setError(null);
                    }}
                    className="font-medium text-slate-600 hover:text-slate-900 hover:underline whitespace-nowrap"
                  >
                    Clear
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {friends.map((f) => {
                  const currentPaid = multiPayerSummary.shares[f.id] ?? 0;
                  const remainingToFill =
                    parsedTotalMinor !== null && !multiPayerSummary.invalid
                      ? parsedTotalMinor - multiPayerSummary.sum
                      : 0;
                  const canFill = remainingToFill > 0;
                  return (
                    <div
                      key={f.id}
                      className="flex items-center justify-between gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1.5"
                    >
                      <label
                        htmlFor={`payer-share-${f.id}`}
                        className="min-w-0 truncate text-xs font-medium text-slate-800"
                      >
                        {f.name}
                        {f.id === myFriendId ? ' (You)' : ''}
                      </label>
                      <div className="flex items-center gap-1 shrink-0">
                        {canFill && (
                          <button
                            type="button"
                            data-testid={`payer-fill-remaining-${f.id}`}
                            onClick={() => {
                              const nextVal = currentPaid + remainingToFill;
                              setPayerInputs((prev) => ({
                                ...prev,
                                [f.id]: formatMinorUnitsInput(nextVal, currency),
                              }));
                              if (error) setError(null);
                            }}
                            title={`Add remaining ${formatMinorUnits(remainingToFill, currency)} to ${f.name}`}
                            className="rounded px-1.5 py-0.5 text-[10px] font-semibold text-blue-700 hover:bg-blue-50 transition-colors whitespace-nowrap"
                          >
                            Fill
                          </button>
                        )}
                        <div className="relative w-24 shrink-0">
                          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-mono text-[11px] text-slate-400">
                            {baseCurrencyConfig.symbol}
                          </span>
                          <input
                            id={`payer-share-${f.id}`}
                            data-testid={`payer-share-input-${f.id}`}
                            type="text"
                            inputMode="decimal"
                            value={payerInputs[f.id] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setPayerInputs((prev) => ({
                                ...prev,
                                [f.id]: val,
                              }));
                              if (error) setError(null);
                            }}
                            placeholder={baseCurrencyConfig.decimals === 0 ? '0' : '0.00'}
                            className="w-full rounded border border-slate-200 bg-white py-1 pl-6 pr-2 text-right font-mono text-xs text-slate-900 placeholder:text-slate-300 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {multiPayerSummary.sum > 0 && parsedTotalMinor !== null && parsedTotalMinor > 0 && (
                <div className="space-y-1" aria-label="Payer contribution breakdown">
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-slate-200/80">
                    {friends.map((f, idx) => {
                      const amt = multiPayerSummary.shares[f.id] ?? 0;
                      if (amt <= 0) return null;
                      const pct = (amt / Math.max(parsedTotalMinor, multiPayerSummary.sum)) * 100;
                      const palette = [
                        'bg-blue-600',
                        'bg-indigo-500',
                        'bg-emerald-600',
                        'bg-amber-500',
                        'bg-rose-500',
                        'bg-cyan-600',
                      ];
                      return (
                        <div
                          key={f.id}
                          style={{ width: `${pct}%` }}
                          className={`h-full transition-all duration-150 ${palette[idx % palette.length]}`}
                          title={`${f.name}: ${formatMinorUnits(amt, currency)} (${Math.round((amt / parsedTotalMinor) * 100)}%)`}
                        />
                      );
                    })}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10.5px] text-slate-500 tabular-nums">
                    {friends.map((f, idx) => {
                      const amt = multiPayerSummary.shares[f.id] ?? 0;
                      if (amt <= 0) return null;
                      const dots = [
                        'bg-blue-600',
                        'bg-indigo-500',
                        'bg-emerald-600',
                        'bg-amber-500',
                        'bg-rose-500',
                        'bg-cyan-600',
                      ];
                      return (
                        <span key={f.id} className="inline-flex items-center gap-1 whitespace-nowrap">
                          <span className={`h-1.5 w-1.5 rounded-full ${dots[idx % dots.length]}`} aria-hidden="true" />
                          <span className="font-medium text-slate-700">{f.name}</span>
                          <span className="font-mono">{Math.round((amt / parsedTotalMinor) * 100)}%</span>
                        </span>
                      );
                    })}
                  </div>
                </div>
              )}

              {parsedTotalMinor !== null && (
                <p
                  data-testid="multi-payer-sum-status"
                  className="text-xs text-slate-600 tabular-nums"
                >
                  Paid total:{' '}
                  <span
                    className={`font-mono font-semibold ${
                      !multiPayerSummary.invalid &&
                      multiPayerSummary.sum === parsedTotalMinor
                        ? 'text-emerald-700'
                        : 'text-amber-700'
                    }`}
                  >
                    {formatMinorUnits(multiPayerSummary.sum, currency)}
                  </span>{' '}
                  of {formatMinorUnits(parsedTotalMinor, currency)}
                  {!multiPayerSummary.invalid &&
                    multiPayerSummary.sum !== parsedTotalMinor && (
                      <span className="ml-1 text-slate-500">
                        (
                        {multiPayerSummary.sum < parsedTotalMinor
                          ? `${formatMinorUnits(parsedTotalMinor - multiPayerSummary.sum, currency)} remaining`
                          : `${formatMinorUnits(multiPayerSummary.sum - parsedTotalMinor, currency)} over`}
                        )
                      </span>
                    )}
                </p>
              )}
            </div>
          )}

          {/* Custom Labels / Expense Tags */}
          <div>
            <div className="flex items-center justify-between gap-2">
              <label htmlFor="expense-tags-input" className="block text-xs font-medium text-slate-700">
                Custom labels / tags <span className="font-normal text-slate-400">(optional)</span>
              </label>
              {tags.length > 0 && (
                <span className="text-xs text-slate-400 tabular-nums">
                  {tags.length} {tags.length === 1 ? 'tag' : 'tags'}
                </span>
              )}
            </div>

            <div className="mt-1 flex items-center gap-2">
              <div className="relative flex-1">
                <Tag
                  className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
                  aria-hidden="true"
                />
                <input
                  id="expense-tags-input"
                  type="text"
                  value={tagInput}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      commitPendingTagInput();
                    }
                  }}
                  placeholder="e.g. #group-dinner, #ski-pass"
                  maxLength={60}
                  className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
              <button
                type="button"
                onClick={commitPendingTagInput}
                disabled={!tagInput.trim()}
                data-testid="modal-add-tag-button"
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                <span>Add Tag</span>
              </button>
            </div>

            {tags.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5" data-testid="modal-selected-tags">
                {tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => handleRemoveTag(tag)}
                    aria-label={`Remove tag '${tag}'`}
                    className="inline-flex items-center gap-1 rounded-md border border-blue-200 bg-blue-50/70 px-2 py-1 text-xs font-medium text-blue-800 transition-colors hover:bg-blue-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <span>#{tag}</span>
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}

            {quickTagSuggestions.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="text-slate-400">Quick add:</span>
                {quickTagSuggestions.map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => handleAddTag(suggestion)}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600 transition-colors hover:border-slate-300 hover:bg-white hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    + #{suggestion}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Item / Receipt Photo */}
          <ExpensePhotoPicker
            isModalOpen={isOpen}
            photoDataUrl={photoDataUrl}
            onChange={setPhotoDataUrl}
          />

          {/* Participants & Split Mode */}
          <div className="border-t border-slate-200 pt-4">
            {/* Saved Split Presets */}
            {(splitPresets.length > 0 || onSaveSplitPreset) && (
              <div
                data-testid="split-presets-bar"
                className="mb-3 rounded-lg border border-slate-200 bg-slate-50/60 px-3 py-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 mr-1">
                      Presets
                    </span>
                    {splitPresets.length === 0 ? (
                      <span className="text-xs text-slate-400">
                        Save reusable splits for one-tap entry.
                      </span>
                    ) : (
                      splitPresets.map((preset) => (
                        <div
                          key={preset.id}
                          className="inline-flex items-center rounded-md border border-slate-200 bg-white text-xs text-slate-700"
                        >
                          <button
                            type="button"
                            data-testid={`apply-preset-${preset.id}`}
                            onClick={() => {
                              const draft = buildAppliedPresetDraft(preset, friends);
                              setParticipantIds(draft.participantIds);
                              setSplitMode(draft.splitMode);
                              setWeightInputs(draft.weightInputs);
                              setPercentageInputs(draft.percentageInputs);
                              if (draft.category) setCategory(draft.category);
                              setPresetNotice(`Applied "${preset.name}"`);
                              setError(null);
                              setTimeout(() => setPresetNotice(null), 2000);
                            }}
                            className="px-2 py-1 font-medium hover:bg-blue-50 hover:text-blue-700 rounded-l-md transition-colors whitespace-nowrap"
                            title={formatSplitPresetSummary(preset, friends)}
                          >
                            {preset.name}
                          </button>
                          {onDeleteSplitPreset && (
                            <button
                              type="button"
                              onClick={() => onDeleteSplitPreset(preset.id)}
                              aria-label={`Remove preset '${preset.name}'`}
                              data-testid={`delete-preset-${preset.id}`}
                              className="px-1 py-1 text-slate-400 hover:bg-red-50 hover:text-red-600 rounded-r-md border-l border-slate-100"
                            >
                              <X className="h-3 w-3" aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      ))
                    )}
                  </div>

                  {onSaveSplitPreset &&
                    splitPresets.length < MAX_SPLIT_PRESETS &&
                    (splitMode === 'equal' ||
                      splitMode === 'weighted' ||
                      splitMode === 'percentage') &&
                    participantIds.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          setShowSavePreset((prev) => !prev);
                          setPresetNameDraft('');
                        }}
                        data-testid="toggle-save-preset"
                        className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline whitespace-nowrap"
                      >
                        <BookmarkPlus className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{showSavePreset ? 'Cancel' : 'Save split'}</span>
                      </button>
                    )}
                </div>

                {showSavePreset && onSaveSplitPreset && (
                  <div className="mt-2 flex items-center gap-2 border-t border-slate-200/70 pt-2">
                    <input
                      type="text"
                      value={presetNameDraft}
                      onChange={(e) => setPresetNameDraft(e.target.value)}
                      placeholder="Preset name (e.g. Couples 2:1)"
                      maxLength={40}
                      data-testid="save-preset-name-input"
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const name = sanitizePresetName(presetNameDraft);
                          if (!name) return;
                          const weights: Record<string, number> = {};
                          const pcts: Record<string, number> = {};
                          if (splitMode === 'weighted') {
                            for (const pid of participantIds) {
                              weights[pid] = parseSplitWeight(weightInputs[pid] ?? '1') ?? 1;
                            }
                          }
                          if (splitMode === 'percentage') {
                            for (const pid of participantIds) {
                              pcts[pid] = parseSplitPercentage(percentageInputs[pid] ?? '0') ?? 0;
                            }
                          }
                          onSaveSplitPreset({
                            name,
                            participantIds,
                            splitMode:
                              splitMode === 'weighted' || splitMode === 'percentage'
                                ? splitMode
                                : 'equal',
                            ...(splitMode === 'weighted' ? { splitWeights: weights } : {}),
                            ...(splitMode === 'percentage' ? { splitPercentages: pcts } : {}),
                          });
                          setShowSavePreset(false);
                          setPresetNameDraft('');
                          setPresetNotice(`Saved "${name}"`);
                          setTimeout(() => setPresetNotice(null), 2000);
                        }
                      }}
                      className="min-w-0 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                    />
                    <button
                      type="button"
                      disabled={!sanitizePresetName(presetNameDraft)}
                      data-testid="save-preset-confirm"
                      onClick={() => {
                        const name = sanitizePresetName(presetNameDraft);
                        if (!name) return;
                        const weights: Record<string, number> = {};
                        const pcts: Record<string, number> = {};
                        if (splitMode === 'weighted') {
                          for (const pid of participantIds) {
                            weights[pid] = parseSplitWeight(weightInputs[pid] ?? '1') ?? 1;
                          }
                        }
                        if (splitMode === 'percentage') {
                          for (const pid of participantIds) {
                            pcts[pid] = parseSplitPercentage(percentageInputs[pid] ?? '0') ?? 0;
                          }
                        }
                        onSaveSplitPreset({
                          name,
                          participantIds,
                          splitMode:
                            splitMode === 'weighted' || splitMode === 'percentage'
                              ? splitMode
                              : 'equal',
                          ...(splitMode === 'weighted' ? { splitWeights: weights } : {}),
                          ...(splitMode === 'percentage' ? { splitPercentages: pcts } : {}),
                        });
                        setShowSavePreset(false);
                        setPresetNameDraft('');
                        setPresetNotice(`Saved "${name}"`);
                        setTimeout(() => setPresetNotice(null), 2000);
                      }}
                      className="rounded-md bg-blue-700 px-2.5 py-1 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap"
                    >
                      Save
                    </button>
                  </div>
                )}

                {presetNotice && (
                  <p className="mt-1.5 text-xs font-medium text-emerald-700" role="status">
                    {presetNotice}
                  </p>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-3">
                <span className="text-xs font-medium text-slate-700">
                  {splitMode === 'itemized'
                    ? `Itemized split (${itemizedComputation.participantIds.length}/${friends.length} involved)`
                    : `Who participated? (${participantIds.length}/${friends.length})`}
                </span>
                {splitMode !== 'itemized' && (
                  <div className="flex items-center gap-2 text-xs">
                    <button
                      type="button"
                      onClick={() => setParticipantIds(friends.map((f) => f.id))}
                      className="font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      Select all
                    </button>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <button
                      type="button"
                      onClick={() => setParticipantIds([])}
                      className="font-medium text-slate-600 hover:text-slate-900 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      None
                    </button>
                  </div>
                )}
              </div>

              <div className="inline-flex flex-wrap rounded-lg bg-slate-100 p-0.5 text-xs">
                <button
                  type="button"
                  onClick={() => setSplitMode('equal')}
                  aria-pressed={splitMode === 'equal'}
                  data-testid="split-mode-equal"
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    splitMode === 'equal'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('weighted')}
                  aria-pressed={splitMode === 'weighted'}
                  data-testid="split-mode-weighted"
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    splitMode === 'weighted'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Weighted
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSplitMode('percentage');
                    const hasAnyCustom = participantIds.some(
                      (id) => Number(percentageInputs[id] ?? 0) > 0,
                    );
                    if (!hasAnyCustom && participantIds.length > 0) {
                      const even = distributeEvenPercentages(participantIds);
                      const next: Record<string, string> = { ...percentageInputs };
                      for (const id of participantIds) {
                        next[id] = String(even[id] ?? 0);
                      }
                      setPercentageInputs(next);
                    }
                  }}
                  aria-pressed={splitMode === 'percentage'}
                  data-testid="split-mode-percentage"
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    splitMode === 'percentage'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  % Split
                </button>
                <button
                  type="button"
                  onClick={() => setSplitMode('custom')}
                  aria-pressed={splitMode === 'custom'}
                  data-testid="split-mode-custom"
                  className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                    splitMode === 'custom'
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Custom
                </button>
                {schedule === 'once' && (
                  <button
                    type="button"
                    onClick={() => setSplitMode('itemized')}
                    aria-pressed={splitMode === 'itemized'}
                    data-testid="split-mode-itemized"
                    className={`rounded-md px-2.5 py-1 font-medium transition-colors whitespace-nowrap ${
                      splitMode === 'itemized'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Itemized
                  </button>
                )}
              </div>
            </div>

            {splitMode === 'itemized' ? (
              <div className="mt-3 space-y-3" data-testid="itemized-split-panel">
                <div className="space-y-2">
                  {lineItemDrafts.map((item, idx) => {
                    const allSelected =
                      friends.length > 0 &&
                      friends.every((f) => item.participantIds.includes(f.id));
                    return (
                      <div
                        key={item.id}
                        data-testid={`itemized-line-item-row-${idx}`}
                        className="rounded-lg border border-slate-200 bg-slate-50/50 p-2.5 space-y-2"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <label htmlFor={`line-item-name-${item.id}`} className="sr-only">
                            Line item {idx + 1} name
                          </label>
                          <input
                            id={`line-item-name-${item.id}`}
                            data-testid={`line-item-name-${idx}`}
                            type="text"
                            value={item.label}
                            onChange={(e) => {
                              const value = e.target.value;
                              setLineItemDrafts((prev) =>
                                prev.map((row) =>
                                  row.id === item.id ? { ...row, label: value } : row,
                                ),
                              );
                              if (error) setError(null);
                            }}
                            placeholder={`Item ${idx + 1} (e.g. Ramen bowls)`}
                            maxLength={64}
                            className="min-w-[10rem] flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                          />

                          <div className="relative w-28 shrink-0">
                            <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                              {receiptCurrencyConfig.symbol}
                            </span>
                            <label htmlFor={`line-item-amount-${item.id}`} className="sr-only">
                              Line item {idx + 1} price
                            </label>
                            <input
                              id={`line-item-amount-${item.id}`}
                              data-testid={`line-item-amount-${idx}`}
                              type="text"
                              inputMode="decimal"
                              value={item.amountInput}
                              onChange={(e) => {
                                const value = e.target.value;
                                setLineItemDrafts((prev) =>
                                  prev.map((row) =>
                                    row.id === item.id
                                      ? { ...row, amountInput: value }
                                      : row,
                                  ),
                                );
                                if (error) setError(null);
                              }}
                              placeholder={
                                receiptCurrencyConfig.decimals === 0 ? '1800' : '18.00'
                              }
                              className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-7 pr-2 text-right font-mono text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                            />
                          </div>

                          {lineItemDrafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() =>
                                setLineItemDrafts((prev) =>
                                  prev.filter((row) => row.id !== item.id),
                                )
                              }
                              aria-label={`Remove line item ${idx + 1}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            </button>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <span className="text-slate-500 mr-0.5">Split between:</span>
                          <button
                            type="button"
                            onClick={() => {
                              const nextIds = allSelected
                                ? []
                                : friends.map((f) => f.id);
                              setLineItemDrafts((prev) =>
                                prev.map((row) =>
                                  row.id === item.id
                                    ? { ...row, participantIds: nextIds }
                                    : row,
                                ),
                              );
                            }}
                            aria-pressed={allSelected}
                            className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                              allSelected
                                ? 'border-slate-800 bg-slate-800 text-white'
                                : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            All
                          </button>
                          {friends.map((friend) => {
                            const selected = item.participantIds.includes(friend.id);
                            return (
                              <button
                                key={friend.id}
                                type="button"
                                data-testid={`line-item-${idx}-friend-${friend.id}`}
                                onClick={() => {
                                  const nextIds = selected
                                    ? item.participantIds.filter((id) => id !== friend.id)
                                    : [...item.participantIds, friend.id];
                                  setLineItemDrafts((prev) =>
                                    prev.map((row) =>
                                      row.id === item.id
                                        ? { ...row, participantIds: nextIds }
                                        : row,
                                    ),
                                  );
                                  if (error) setError(null);
                                }}
                                aria-pressed={selected}
                                className={`rounded-md border px-2 py-0.5 font-medium transition-colors ${
                                  selected
                                    ? 'border-blue-600 bg-blue-50 text-blue-800'
                                    : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                                }`}
                              >
                                {friend.name}
                                {friend.id === myFriendId ? ' (You)' : ''}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    data-testid="add-line-item-button"
                    onClick={() =>
                      setLineItemDrafts((prev) => [
                        ...prev,
                        {
                          id: `li-${Date.now().toString(36)}-${prev.length + 1}`,
                          label: '',
                          amountInput: '',
                          participantIds: friends.map((f) => f.id),
                        },
                      ])
                    }
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Plus className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
                    <span>Add Line Item</span>
                  </button>

                  <div className="flex flex-wrap items-center gap-3 text-xs">
                    <div className="flex items-center gap-1.5">
                      <label htmlFor="itemized-tax-input" className="font-medium text-slate-600">
                        Tax ({receiptCurrencyConfig.symbol.trim()})
                      </label>
                      <input
                        id="itemized-tax-input"
                        data-testid="itemized-tax-input"
                        type="text"
                        inputMode="decimal"
                        value={taxInput}
                        onChange={(e) => {
                          setTaxInput(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={receiptCurrencyConfig.decimals === 0 ? '0' : '0.00'}
                        className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>

                    <div className="flex items-center gap-1.5">
                      <label htmlFor="itemized-tip-input" className="font-medium text-slate-600">
                        Tip ({receiptCurrencyConfig.symbol.trim()})
                      </label>
                      <input
                        id="itemized-tip-input"
                        data-testid="itemized-tip-input"
                        type="text"
                        inputMode="decimal"
                        value={tipInput}
                        onChange={(e) => {
                          setTipInput(e.target.value);
                          if (error) setError(null);
                        }}
                        placeholder={receiptCurrencyConfig.decimals === 0 ? '0' : '0.00'}
                        className="w-20 rounded-md border border-slate-200 bg-white px-2 py-1 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                      />
                    </div>
                  </div>
                </div>

                {/* Live Proportional Summary */}
                <div className="rounded-lg border border-slate-200 bg-white p-3 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 tabular-nums border-b border-slate-100 pb-2">
                    <span>
                      Subtotal:{' '}
                      <span className="font-mono font-medium text-slate-900">
                        {formatMinorUnits(
                          itemizedComputation.subtotalReceiptMinor,
                          receiptCurrency,
                        )}
                      </span>{' '}
                      + Tax{' '}
                      <span className="font-mono font-medium text-slate-900">
                        {formatMinorUnits(
                          itemizedComputation.taxReceiptMinor,
                          receiptCurrency,
                        )}
                      </span>{' '}
                      + Tip{' '}
                      <span className="font-mono font-medium text-slate-900">
                        {formatMinorUnits(
                          itemizedComputation.tipReceiptMinor,
                          receiptCurrency,
                        )}
                      </span>
                    </span>
                    <span className="font-mono font-semibold text-slate-900">
                      Total:{' '}
                      {formatMinorUnits(
                        itemizedComputation.totalReceiptMinor,
                        receiptCurrency,
                      )}
                    </span>
                  </div>

                  {itemizedComputation.participantIds.length === 0 ? (
                    <p className="text-xs text-slate-500">
                      Enter at least one item price and assign participants to preview proportional shares.
                    </p>
                  ) : (
                    <div
                      data-testid="itemized-person-preview"
                      className="grid grid-cols-1 gap-1.5 sm:grid-cols-2"
                    >
                      {friends.map((friend) => {
                        const receiptTotal =
                          itemizedComputation.perPersonTotalReceiptMinor[friend.id] ?? 0;
                        const receiptSub =
                          itemizedComputation.perPersonSubtotalReceiptMinor[friend.id] ?? 0;
                        const receiptTax =
                          itemizedComputation.perPersonTaxReceiptMinor[friend.id] ?? 0;
                        const receiptTip =
                          itemizedComputation.perPersonTipReceiptMinor[friend.id] ?? 0;
                        const baseTotal =
                          itemizedComputation.perPersonBaseSharesMinor[friend.id] ?? 0;

                        if (receiptTotal === 0) return null;

                        return (
                          <div
                            key={friend.id}
                            className="flex items-center justify-between gap-2 rounded-md border border-slate-100 bg-slate-50/60 px-2.5 py-1.5 text-xs"
                          >
                            <div className="min-w-0">
                              <span className="font-medium text-slate-800">
                                {friend.name}
                                {friend.id === myFriendId ? ' (You)' : ''}
                              </span>
                              <span className="ml-1.5 text-[11px] text-slate-500 font-mono tabular-nums">
                                ({formatMinorUnits(receiptSub, receiptCurrency)} +{' '}
                                {formatMinorUnits(receiptTax + receiptTip, receiptCurrency)})
                              </span>
                            </div>
                            <span className="font-mono font-semibold text-slate-900 tabular-nums shrink-0">
                              {isForeignCurrency
                                ? formatMinorUnits(baseTotal, currency)
                                : formatMinorUnits(receiptTotal, receiptCurrency)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            ) : (
              <>
                {splitMode === 'weighted' && tripStartDate && tripEndDate && (
                  <div
                    data-testid="prorate-nights-bar"
                    className="mt-2 rounded-lg border border-blue-100 bg-blue-50/50 px-3 py-2 space-y-2 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 font-medium text-blue-900">
                        <CalendarDays className="h-3.5 w-3.5 text-blue-700 shrink-0" aria-hidden="true" />
                        <span>Prorate lodging by nights stayed</span>
                      </span>
                      <button
                        type="button"
                        data-testid="prorate-by-nights-button"
                        onClick={() => {
                          const start = stayStartInput || tripStartDate;
                          const end = stayEndInput || tripEndDate;
                          const result = computeStayNightWeights(friends, start, end);
                          if (result.includedParticipantIds.length === 0) {
                            setError('No travelers overlap those stay dates.');
                            return;
                          }
                          setParticipantIds(result.includedParticipantIds);
                          setWeightInputs((prev) => {
                            const next = { ...prev };
                            for (const id of result.includedParticipantIds) {
                              next[id] = String(result.weights[id]);
                            }
                            return next;
                          });
                          const summaryParts = result.includedParticipantIds.map((id) => {
                            const name = friends.find((f) => f.id === id)?.name ?? id;
                            return `${name} ${result.weights[id]}n`;
                          });
                          setProrateNotice(`Applied: ${summaryParts.join(' · ')}`);
                          if (error) setError(null);
                        }}
                        className="rounded-md bg-blue-700 px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-blue-800 whitespace-nowrap"
                      >
                        Apply Nights
                      </button>
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <label className="space-y-0.5 text-[10.5px] text-slate-600">
                        <span>Check-in</span>
                        <input
                          type="date"
                          data-testid="stay-prorate-checkin"
                          value={stayStartInput || tripStartDate}
                          onChange={(e) => {
                            setStayStartInput(e.target.value);
                            if (error) setError(null);
                          }}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </label>
                      <label className="space-y-0.5 text-[10.5px] text-slate-600">
                        <span>Check-out</span>
                        <input
                          type="date"
                          data-testid="stay-prorate-checkout"
                          value={stayEndInput || tripEndDate}
                          onChange={(e) => {
                            setStayEndInput(e.target.value);
                            if (error) setError(null);
                          }}
                          className="w-full rounded border border-slate-200 bg-white px-2 py-1 text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                        />
                      </label>
                    </div>
                    {(() => {
                      const start = stayStartInput || tripStartDate;
                      const end = stayEndInput || tripEndDate;
                      const nights = computeNightsBetween(start, end);
                      const hasCustom = friends.some((f) => f.arrivalDate || f.departureDate);
                      return (
                        <p className="text-[11px] text-slate-600 tabular-nums">
                          {prorateNotice ? (
                            <span
                              data-testid="prorate-applied-notice"
                              className="font-semibold text-emerald-700"
                            >
                              {prorateNotice}
                            </span>
                          ) : (
                            <>
                              {nights > 0
                                ? `${nights} ${nights === 1 ? 'night' : 'nights'} window`
                                : 'Select a check-out date after check-in'}
                              {hasCustom
                                ? ' · Uses each traveler’s saved stay dates.'
                                : ' · Tip: set arrival/departure dates in Spotlight to prorate uneven stays.'}
                            </>
                          )}
                        </p>
                      );
                    })()}
                  </div>
                )}

                {splitMode === 'percentage' && participantIds.length > 0 && (
                  <div className="mt-2 flex items-center justify-between gap-2 text-xs">
                    <span className="text-slate-500">
                      Assign exact percentage shares totaling 100%.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const even = distributeEvenPercentages(participantIds);
                        const next: Record<string, string> = { ...percentageInputs };
                        for (const id of participantIds) {
                          next[id] = String(even[id] ?? 0);
                        }
                        setPercentageInputs(next);
                        if (error) setError(null);
                      }}
                      className="font-medium text-blue-700 hover:underline whitespace-nowrap"
                    >
                      Distribute evenly
                    </button>
                  </div>
                )}

                <div
                  className={`mt-2.5 grid gap-2 max-h-56 overflow-y-auto pr-1 ${
                    splitMode === 'weighted' || splitMode === 'percentage'
                      ? 'grid-cols-1'
                      : 'grid-cols-1 sm:grid-cols-2'
                  }`}
                >
                  {friends.map((friend) => {
                    const checked = participantIds.includes(friend.id);
                    const weightedMinor = weightedPreviewShares?.[friend.id];
                    const pctMinor = percentagePreviewShares?.[friend.id];

                    return (
                      <div
                        key={friend.id}
                        className={`flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2 transition-colors ${
                          checked
                            ? 'border-blue-200 bg-blue-50/40'
                            : 'border-slate-200 bg-white'
                        }`}
                      >
                        <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5">
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleParticipant(friend.id)}
                            className="h-4 w-4 shrink-0 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                          />
                          <span className="flex min-w-0 flex-col">
                            <span className="truncate text-sm font-medium text-slate-800">
                              {friend.name}
                              {friend.id === myFriendId ? ' (You)' : ''}
                            </span>
                            {splitMode === 'weighted' &&
                              tripStartDate &&
                              tripEndDate &&
                              formatStayRangeLabel(friend, tripStartDate, tripEndDate) && (
                                <span className="truncate text-[10.5px] font-medium text-blue-700/80">
                                  {formatStayRangeLabel(friend, tripStartDate, tripEndDate)}
                                </span>
                              )}
                          </span>
                        </label>

                        {splitMode === 'weighted' && checked ? (
                          <div className="flex items-center gap-1.5 shrink-0">
                            <div className="hidden sm:flex items-center gap-1">
                              {['1', '1.5', '2', '3'].map((preset) => (
                                <button
                                  key={preset}
                                  type="button"
                                  onClick={() => {
                                    setWeightInputs((prev) => ({
                                      ...prev,
                                      [friend.id]: preset,
                                    }));
                                    if (error) setError(null);
                                  }}
                                  className={`rounded border px-1.5 py-0.5 font-mono text-[11px] font-medium transition-colors ${
                                    weightInputs[friend.id] === preset
                                      ? 'border-blue-600 bg-blue-700 text-white'
                                      : 'border-slate-200 bg-white text-slate-600 hover:text-slate-900'
                                  }`}
                                >
                                  {preset}x
                                </button>
                              ))}
                            </div>
                            <input
                              type="text"
                              inputMode="decimal"
                              data-testid={`weight-input-${friend.id}`}
                              aria-label={`Share weight for ${friend.name}`}
                              value={weightInputs[friend.id] ?? '1'}
                              onChange={(e) => {
                                setWeightInputs((prev) => ({
                                  ...prev,
                                  [friend.id]: e.target.value,
                                }));
                                if (error) setError(null);
                              }}
                              className="w-14 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                            />
                            <span className="w-16 text-right font-mono text-xs text-slate-600 tabular-nums">
                              {weightedMinor !== undefined
                                ? formatMinorUnits(weightedMinor, currency)
                                : '—'}
                            </span>
                          </div>
                        ) : splitMode === 'percentage' && checked ? (
                          <div className="flex items-center gap-2 shrink-0">
                            <div className="flex items-center gap-1">
                              <input
                                type="text"
                                inputMode="decimal"
                                data-testid={`percentage-input-${friend.id}`}
                                aria-label={`Percentage share for ${friend.name}`}
                                value={percentageInputs[friend.id] ?? '0'}
                                onChange={(e) => {
                                  setPercentageInputs((prev) => ({
                                    ...prev,
                                    [friend.id]: e.target.value,
                                  }));
                                  if (error) setError(null);
                                }}
                                className="w-16 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                              />
                              <span className="text-xs font-mono text-slate-500">%</span>
                            </div>
                            <span className="w-16 text-right font-mono text-xs text-slate-600 tabular-nums">
                              {pctMinor !== undefined
                                ? formatMinorUnits(pctMinor, currency)
                                : '—'}
                            </span>
                          </div>
                        ) : splitMode === 'custom' && checked ? (
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Custom share for ${friend.name}`}
                            value={customInputs[friend.id] ?? ''}
                            onChange={(e) => {
                              setCustomInputs((prev) => ({
                                ...prev,
                                [friend.id]: e.target.value,
                              }));
                              if (error) setError(null);
                            }}
                            className="w-20 rounded border border-slate-300 bg-white px-2 py-0.5 text-right font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none"
                          />
                        ) : (
                          <span className="font-mono text-xs text-slate-500 tabular-nums">
                            {checked && perPersonPreview !== null
                              ? formatMinorUnits(perPersonPreview, currency)
                              : '—'}
                          </span>
                        )}
                      </div>
                    );
                  })}
                </div>

                {splitMode === 'weighted' && totalWeightValue !== null && (
                  <p
                    data-testid="weighted-total-preview"
                    className="mt-2 text-xs text-slate-600 tabular-nums"
                  >
                    Total shares:{' '}
                    <span className="font-mono font-semibold text-slate-900">
                      {Number(totalWeightValue.toFixed(2))}x
                    </span>
                    {parsedTotalMinor !== null && (
                      <span className="text-slate-500">
                        {' '}
                        · Base 1x ≈{' '}
                        <span className="font-mono">
                          {formatMinorUnits(
                            Math.round(parsedTotalMinor / totalWeightValue),
                            currency,
                          )}
                        </span>
                      </span>
                    )}
                  </p>
                )}

                {splitMode === 'percentage' && percentageSum !== null && (
                  <p
                    data-testid="percentage-sum-preview"
                    className="mt-2 text-xs text-slate-600 tabular-nums"
                  >
                    Assigned percentage:{' '}
                    <span
                      className={`font-mono font-semibold ${
                        Math.abs(percentageSum - 100) <= 0.05
                          ? 'text-emerald-700'
                          : 'text-amber-700'
                      }`}
                    >
                      {percentageSum.toFixed(2)}%
                    </span>{' '}
                    of 100.00%
                  </p>
                )}

                {splitMode === 'custom' && parsedTotalMinor !== null && customSumMinor !== null && (
                  <p className="mt-2 text-xs text-slate-600 tabular-nums">
                    Custom sum ({currency}):{' '}
                    <span
                      className={`font-mono font-semibold ${
                        customSumMinor === parsedTotalMinor ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {formatMinorUnits(customSumMinor, currency)}
                    </span>{' '}
                    of {formatMinorUnits(parsedTotalMinor, currency)}
                  </p>
                )}
              </>
            )}
          </div>

          <div className="sticky bottom-0 z-10 -mx-5 -mb-5 space-y-2.5 border-t border-slate-200 bg-white/95 px-5 py-3.5 backdrop-blur-xs">
            {draftAlerts.length > 0 && (
              <div
                role="status"
                data-testid="expense-draft-alert-banner"
                className="space-y-1 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-950"
              >
                {draftAlerts.map((alert) => (
                  <div key={alert.id} className="flex items-start gap-2">
                    <AlertTriangle
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-700"
                      aria-hidden="true"
                    />
                    <span>
                      <strong className="font-semibold">{alert.title}:</strong>{' '}
                      {alert.detail}
                    </span>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
              >
                {error}
              </div>
            )}

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                data-testid="expense-submit-button"
                className={`rounded-lg px-4 py-2 text-sm font-medium text-white transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 ${
                  isRefund
                    ? 'bg-emerald-700 hover:bg-emerald-800 focus-visible:ring-emerald-600'
                    : 'bg-blue-700 hover:bg-blue-800 focus-visible:ring-blue-600'
                }`}
              >
                {editingRecurring
                  ? 'Save Recurring'
                  : isRecurring
                    ? 'Add Recurring'
                    : editingExpense
                      ? isRefund
                        ? 'Save Refund'
                        : 'Save Changes'
                      : isRefund
                        ? 'Log Refund'
                        : 'Add Receipt'}
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
}
