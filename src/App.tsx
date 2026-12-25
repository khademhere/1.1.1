import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  Banknote,
  CalendarRange,
  CheckSquare,
  History,
  Images,
  LayoutGrid,
  MapPin,
  Vote,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityFeedPanel, RecentActivityPreview } from './components/ActivityFeedPanel';
import { BalancesPanel } from './components/BalancesPanel';
import { CashPoolModal } from './components/CashPoolModal';
import { CloudShareModal } from './components/CloudShareModal';
import { CommandPalette } from './components/CommandPalette';
import { CsvImportModal } from './components/CsvImportModal';
import {
  CurrencyConverterModal,
  type CurrencyConverterTab,
} from './components/CurrencyConverterModal';
import {
  type FxVolatilityReport,
  analyzeFxVolatility,
  fetchHistoricalRateSeries,
  inferVolatilityTargetCurrency,
} from './utils/fxVolatility';
import { CustomCategoriesModal } from './components/CustomCategoriesModal';
import { ExpenseModal } from './components/ExpenseModal';
import { LedgerInsightsDrawer } from './components/LedgerInsightsDrawer';
import { OfflineBanner } from './components/OfflineBanner';
import { PackingWorkspace } from './components/PackingWorkspace';
import { PaymentQrModal } from './components/PaymentQrModal';
import { PdfExportModal } from './components/PdfExportModal';
import { PhotoGalleryModal } from './components/PhotoGalleryModal';
import { PocketSheetModal } from './components/PocketSheetModal';
import { PreLockAuditModal } from './components/PreLockAuditModal';
import { QuickExpenseBar } from './components/QuickExpenseBar';
import { ReceiptsSection } from './components/ReceiptsSection';
import { TimezoneClockWidget } from './components/TimezoneClockWidget';
import {
  SettlementPaymentModal,
  buildTargetFromTransfer,
  type SettlementConfirmPayload,
  type SettlementModalTarget,
} from './components/SettlementPaymentModal';
import { ShortcutsModal } from './components/ShortcutsModal';
import { TopBar, type WorkspaceView } from './components/TopBar';
import { TransfersPanel } from './components/TransfersPanel';
import { TripHeader } from './components/TripHeader';
import {
  TripManagerModal,
  type TripManagerTab,
} from './components/TripManagerModal';
import { TripMapView } from './components/TripMapView';
import { TripPollsPanel } from './components/TripPollsPanel';
import { TravelerStatementModal } from './components/TravelerStatementModal';
import { TripRecapModal } from './components/TripRecapModal';
import { TripTimelineView } from './components/TripTimelineView';
import { UndoToast } from './components/UndoToast';
import { createDemoTrip } from './data/demoTrip';
import { auth } from './firebase';
import {
  joinCloudTripByInvite,
  leaveOrDeleteCloudTrip,
  publishLocalTripToCloud,
  rotateCloudInviteCode,
  signInWithGoogle,
  signOutUser,
  subscribeToCloudTripDetail,
  subscribeToUserCloudTrips,
  syncCloudExpenseDelete,
  syncCloudExpenseSave,
  syncCloudExpensesBulkAdd,
  syncCloudPhotoAdd,
  syncCloudPhotoDelete,
  syncCloudTripLockState,
  syncCloudTripMetadata,
  upsertUserProfile,
  type CloudTripSummary,
} from './services/cloudTrips';
import type {
  CashPoolEntry,
  ChecklistCategory,
  ChecklistItem,
  CurrencyCode,
  CustomCategory,
  Expense,
  FriendPaymentHandles,
  PollCategory,
  RecurrenceFrequency,
  RecurringExpense,
  SplitPreset,
  Transfer,
  TripActivityEntry,
  TripActivityKind,
  TripLibraryEntry,
  TripLibraryState,
  TripMemoryPhoto,
  TripMilestone,
  TripPoll,
  TripState,
  TripUndoPayload,
} from './types/trip';
import {
  appendActivityEntry,
  claimTravelerProfile,
  createActivityEntry,
  markActivityUndone,
  pruneDeletedFriendFromMemberProfiles,
  resolveActorLabel,
  sanitizeExpenseForUndoSnapshot,
} from './utils/activityLog';
import {
  computeChecklistStats,
  unassignDeletedFriendFromChecklist,
} from './utils/checklist';
import { sanitizeBudgetLimitMinor, sanitizeCategoryBudgets } from './utils/budget';
import {
  computeCashPoolSummary,
  normalizeCashPoolEntries,
} from './utils/cashPool';
import {
  foldCashPoolIntoBalances,
  pickDefaultCashPoolCustodian,
} from './utils/cashPoolReconciliation';
import { buildUnifiedPhotoGallery } from './utils/photoGallery';
import {
  detectLocalTimezone,
  guessDestinationTimezone,
  isValidIanaTimezone,
} from './utils/timezoneClock';
import {
  buildPreLockAuditReport,
  type TripAuditIssue,
} from './utils/tripAudit';
import {
  isCommandPaletteShortcut,
  type CommandItem,
} from './utils/commandPalette';
import { formatMinorUnits, getCurrencyConfig } from './utils/currency';
import { normalizeCustomCategories } from './utils/customCategories';
import { buildPartialSettlementNote } from './utils/partialSettlement';
import {
  applyThemeClass,
  getSystemPrefersDark,
  loadThemePreference,
  resolveIsDark,
  saveThemePreference,
  toggleThemePreference,
  type ThemePreference,
} from './utils/theme';
import { mapMilestoneKindToExpenseCategory } from './utils/itinerary';
import {
  normalizeMemoryPhotos,
  pruneDeletedMilestoneFromPhotos,
  unassignDeletedFriendFromPhotos,
} from './utils/memoryPhotos';
import {
  addOptionToPoll,
  normalizePolls,
  pruneDeletedFriendFromPolls,
  removeOptionFromPoll,
  togglePollVote,
} from './utils/polls';
import {
  addExpenseComment,
  deleteExpenseComment,
} from './utils/comments';
import { buildCsvFilename, buildExpensesCsv } from './utils/csv';
import type { ParsedQuickExpense } from './utils/quickExpense';
import { buildDuplicatedExpenseData } from './utils/receiptSorting';
import {
  normalizeSplitPresets,
  shouldIgnoreKeyboardShortcut,
} from './utils/splitPresets';
import {
  deriveDefaultTripDates,
  isValidTripDate,
  syncRecurringExpenses,
} from './utils/recurring';
import {
  buildSettlementSummaryText,
  computeCategoryBreakdown,
  computeMinimumTransfers,
  computePersonBalances,
  computeSpendingTrend,
  computeTripRefundTotalMinor,
  computeTripSpendMinor,
  formatExpensePayersLabel,
  getSignedExpenseAmountMinor,
  type DailySpendBaseline,
} from './utils/settlement';
import {
  buildIcsFilename,
  buildItineraryIcs,
  downloadIcsFile,
} from './utils/icsExport';
import { buildSettlementDescription } from './utils/settlementProof';
import { addTagToList, collectTripTags, normalizeTagList } from './utils/tags';
import { parseInviteInput } from './utils/cloudInvite';
import { computeRawPairwiseIous } from './utils/rawIous';
import {
  formatStayRangeLabel,
  normalizeFriendStayDates,
} from './utils/stayProration';
import { sanitizeTravelerBudgetCapMinor } from './utils/travelerBudget';
import { buildTravelerStatementData } from './utils/travelerStatementPng';
import { computeTravelerSpendStats } from './utils/travelerStats';
import {
  LEGACY_TRIP_STORAGE_KEY,
  LIBRARY_STORAGE_KEY,
  addTripToLibrary,
  createInitialLibrary,
  createNewTripState,
  deleteTripFromLibrary,
  duplicateTripInLibrary,
  getActiveTripEntry,
  importTripsIntoLibrary,
  normalizeTripState,
  switchActiveTrip,
  updateActiveTrip,
  type CreateTripInput,
} from './utils/tripLibrary';

const DAILY_SNAPSHOT_KEY = 'wayfare-split:daily-snapshot-v1';
const LOCAL_IDENTITY_KEY = 'wayfare-split:local-identity-v1';

interface StoredDailySnapshot {
  currentDate: string;
  currentTotalMinor: number;
  previousBaseline: DailySpendBaseline | null;
}

function loadLocalClaimedFriends(): Record<string, string> {
  try {
    const raw = window.localStorage.getItem(LOCAL_IDENTITY_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const clean: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof k === 'string' && typeof v === 'string' && k && v) {
        clean[k] = v;
      }
    }
    return clean;
  } catch {
    return {};
  }
}

function getLocalDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function loadPreviousDayBaseline(todayStr: string): DailySpendBaseline | null {
  try {
    const raw = window.localStorage.getItem(DAILY_SNAPSHOT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredDailySnapshot;
    if (!parsed || typeof parsed.currentDate !== 'string') return null;

    if (parsed.currentDate < todayStr) {
      return {
        date: parsed.currentDate,
        totalMinor: parsed.currentTotalMinor,
      };
    }
    return parsed.previousBaseline ?? null;
  } catch {
    return null;
  }
}

function loadInitialLibrary(): TripLibraryState {
  try {
    const rawLibrary = window.localStorage.getItem(LIBRARY_STORAGE_KEY);
    const rawLegacy = window.localStorage.getItem(LEGACY_TRIP_STORAGE_KEY);
    return createInitialLibrary(rawLegacy, rawLibrary, getLocalDateString());
  } catch {
    return createInitialLibrary(null, null, getLocalDateString());
  }
}

export default function App() {
  const [library, setLibrary] = useState<TripLibraryState>(loadInitialLibrary);
  const activeTripEntry = useMemo(() => getActiveTripEntry(library), [library]);
  const trip = activeTripEntry.trip;

  const setTrip = (updater: TripState | ((prev: TripState) => TripState)) => {
    setLibrary((prevLib) =>
      updateActiveTrip(prevLib, (prevTrip) =>
        typeof updater === 'function' ? updater(prevTrip) : updater,
      ),
    );
  };

  const [activeView, setActiveView] = useState<WorkspaceView>('ledger');
  const [ledgerCityFilter, setLedgerCityFilter] = useState<string | null>(null);
  const [mapInitialCity, setMapInitialCity] = useState<string | null>(null);
  const [focusItineraryDate, setFocusItineraryDate] = useState<string | null>(null);
  const [dismissedAlertsMap, setDismissedAlertsMap] = useState<Record<string, string[]>>(() => {
    try {
      const raw = window.localStorage.getItem('wayfare-split:dismissed-alerts-v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string[]>)
        : {};
    } catch {
      return {};
    }
  });
  const [modalOpen, setModalOpen] = useState(false);
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [tripManagerOpen, setTripManagerOpen] = useState(false);
  const [tripManagerInitialTab, setTripManagerInitialTab] =
    useState<TripManagerTab>('trips');
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [customCategoriesOpen, setCustomCategoriesOpen] = useState(false);
  const [cashPoolOpen, setCashPoolOpen] = useState(false);
  const [photoGalleryOpen, setPhotoGalleryOpen] = useState(false);
  const [pocketSheetOpen, setPocketSheetOpen] = useState(false);
  const [preLockAuditOpen, setPreLockAuditOpen] = useState(false);
  const [includeCashPoolByTrip, setIncludeCashPoolByTrip] = useState<Record<string, boolean>>(() => {
    try {
      const raw = window.localStorage.getItem('wayfare-split:pool-reconcile-v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, boolean>)
        : {};
    } catch {
      return {};
    }
  });
  const [custodianByTrip, setCustodianByTrip] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('wayfare-split:pool-custodian-v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  });
  const [homeTz, setHomeTz] = useState<string>(() => {
    try {
      const saved = window.localStorage.getItem('wayfare-split:home-tz-v1');
      if (saved && isValidIanaTimezone(saved)) return saved;
    } catch {
      // ignore
    }
    return detectLocalTimezone();
  });
  const [destTzByTrip, setDestTzByTrip] = useState<Record<string, string>>(() => {
    try {
      const raw = window.localStorage.getItem('wayfare-split:dest-tz-v1');
      if (!raw) return {};
      const parsed = JSON.parse(raw) as unknown;
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
        ? (parsed as Record<string, string>)
        : {};
    } catch {
      return {};
    }
  });
  const [use24HourClock, setUse24HourClock] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('wayfare-split:clock-24h-v1') === 'true';
    } catch {
      return false;
    }
  });
  const [themePreference, setThemePreference] = useState<ThemePreference>(loadThemePreference);
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(getSystemPrefersDark);
  const isDark = resolveIsDark(themePreference, systemPrefersDark);

  useEffect(() => {
    applyThemeClass(isDark);
  }, [isDark]);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (event: MediaQueryListEvent) => setSystemPrefersDark(event.matches);
    setSystemPrefersDark(mq.matches);
    if (typeof mq.addEventListener === 'function') {
      mq.addEventListener('change', onChange);
      return () => mq.removeEventListener('change', onChange);
    }
    return undefined;
  }, []);

  const handleToggleTheme = () => {
    const next = toggleThemePreference(themePreference, systemPrefersDark);
    setThemePreference(next);
    saveThemePreference(next);
  };

  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);
  const [converterOpen, setConverterOpen] = useState(false);
  const [converterTab, setConverterTab] = useState<CurrencyConverterTab>('converter');
  const [fxVolatilityReport, setFxVolatilityReport] = useState<FxVolatilityReport | null>(
    null,
  );
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [recapOpen, setRecapOpen] = useState(false);
  const [statementFriendId, setStatementFriendId] = useState<string | null>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [autoStartCamera, setAutoStartCamera] = useState(false);
  const [initialSchedule, setInitialSchedule] = useState<'once' | RecurrenceFrequency>('once');
  const pendingMilestoneIdRef = useRef<string | null>(null);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpense | null>(null);
  const [quickDraft, setQuickDraft] = useState<ParsedQuickExpense | null>(null);
  const [settlementModalTarget, setSettlementModalTarget] =
    useState<SettlementModalTarget | null>(null);
  const [payQrTransfer, setPayQrTransfer] = useState<Transfer | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudTrips, setCloudTrips] = useState<CloudTripSummary[]>([]);
  const [pendingInviteRaw, setPendingInviteRaw] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string>('');
  const [localClaimedFriends, setLocalClaimedFriends] = useState<Record<string, string>>(
    loadLocalClaimedFriends,
  );
  const [lastUndoableEntry, setLastUndoableEntry] = useState<TripActivityEntry | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const todayStr = getLocalDateString();
  const [previousBaseline] = useState<DailySpendBaseline | null>(() =>
    loadPreviousDayBaseline(todayStr),
  );

  const activeCloudTripId =
    authReady && user && activeTripEntry.syncMode === 'cloud'
      ? activeTripEntry.cloudTripId ?? null
      : null;

  const isTripLocked = Boolean(trip.isLocked);
  const canUnlockTrip =
    !activeCloudTripId || activeTripEntry.ownerUid === user?.uid;

  const myFriendId = useMemo(() => {
    const candidate = user
      ? trip.memberProfiles?.[user.uid]
      : localClaimedFriends[activeTripEntry.id];
    return candidate && trip.friends.some((f) => f.id === candidate) ? candidate : null;
  }, [user, trip.memberProfiles, trip.friends, localClaimedFriends, activeTripEntry.id]);

  useEffect(() => {
    if (myFriendId) {
      setSelectedFriendId(myFriendId);
    }
  }, [myFriendId]);

  useEffect(() => {
    try {
      window.localStorage.setItem(
        LOCAL_IDENTITY_KEY,
        JSON.stringify(localClaimedFriends),
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [localClaimedFriends]);

  const dismissUndoToast = useCallback(() => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setLastUndoableEntry(null);
  }, []);

  const showUndoToast = useCallback((entry: TripActivityEntry) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    setLastUndoableEntry(entry);
    toastTimerRef.current = window.setTimeout(() => {
      setLastUndoableEntry(null);
      toastTimerRef.current = null;
    }, 8000);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const buildActivityAppend = useCallback(
    (
      baseTrip: TripState,
      input: {
        kind: TripActivityKind;
        summary: string;
        detail?: string;
        undoPayload?: TripUndoPayload;
        actorFriendIdOverride?: string;
        actorNameOverride?: string;
      },
    ): { entry: TripActivityEntry; activityLog: TripActivityEntry[] } => {
      const actor = resolveActorLabel(
        baseTrip,
        user?.uid,
        user?.displayName,
        localClaimedFriends[activeTripEntry.id],
      );
      const entry = createActivityEntry({
        kind: input.kind,
        actorUid: user?.uid,
        actorFriendId: input.actorFriendIdOverride ?? actor.actorFriendId,
        actorName: input.actorNameOverride ?? actor.actorName,
        summary: input.summary,
        detail: input.detail,
        undoPayload: input.undoPayload,
      });
      return {
        entry,
        activityLog: appendActivityEntry(baseTrip.activityLog, entry),
      };
    },
    [user, localClaimedFriends, activeTripEntry.id],
  );

  const syncMetadataForCloud = useCallback(
    (nextTrip: TripState) => {
      if (!activeCloudTripId) return;
      void syncCloudTripMetadata(activeCloudTripId, nextTrip).catch((err) => {
        console.error('Failed to sync cloud trip metadata:', err);
      });
    },
    [activeCloudTripId],
  );

  const setTripAndSyncMeta = useCallback(
    (updater: (prev: TripState) => TripState) => {
      const nextTrip = updater(trip);
      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      if (activeCloudTripId) {
        syncMetadataForCloud(nextTrip);
      }
    },
    [trip, activeCloudTripId, syncMetadataForCloud],
  );

  // Detect shared invite link query params (?join=...&code=...) on mount
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const search = window.location.search;
    if (!search) return;
    const parsed = parseInviteInput(search);
    if (parsed) {
      setPendingInviteRaw(search);
      setCloudSyncOpen(true);
      const cleanUrl = `${window.location.pathname}${window.location.hash}`;
      window.history.replaceState({}, '', cleanUrl);
    }
  }, []);

  // Firebase Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      setAuthReady(true);
      if (firebaseUser) {
        void upsertUserProfile(firebaseUser).catch((err) => {
          console.error('Failed to upsert user profile:', err);
        });
      } else {
        setCloudTrips([]);
      }
    });
    return () => unsub();
  }, []);

  // Subscribe to cloud trip summaries for authenticated user
  useEffect(() => {
    if (!authReady || !user) return;
    const unsub = subscribeToUserCloudTrips(
      user.uid,
      (summaries) => {
        setCloudTrips(summaries);
        setLibrary((prevLib) => {
          const summaryMap = new Map(summaries.map((s) => [s.cloudTripId, s]));
          const existingCloudIds = new Set<string>();
          const nextTrips = prevLib.trips
            .filter((entry) => {
              if (entry.syncMode !== 'cloud' || !entry.cloudTripId) {
                return true;
              }
              return summaryMap.has(entry.cloudTripId);
            })
            .map((entry) => {
              if (entry.syncMode !== 'cloud' || !entry.cloudTripId) {
                return entry;
              }
              const summary = summaryMap.get(entry.cloudTripId)!;
              existingCloudIds.add(entry.cloudTripId);
              const manualExpenses = entry.trip.expenses.filter((e) => !e.recurringId);
              const start = summary.tripMeta.startDate ?? todayStr;
              const end = summary.tripMeta.endDate ?? start;
              return {
                ...entry,
                updatedAt: summary.updatedAtIso,
                inviteCode: summary.inviteCode,
                ownerUid: summary.ownerUid,
                memberUids: summary.memberUids,
                lastSyncedAt: new Date().toISOString(),
                trip: normalizeTripState(
                  {
                    ...summary.tripMeta,
                    expenses: syncRecurringExpenses(
                      manualExpenses,
                      summary.tripMeta.recurringExpenses ?? [],
                      start,
                      end,
                    ),
                    memoryPhotos: entry.trip.memoryPhotos ?? [],
                  },
                  todayStr,
                ),
              };
            });

          for (const summary of summaries) {
            if (!existingCloudIds.has(summary.cloudTripId)) {
              nextTrips.unshift({
                id: summary.cloudTripId,
                updatedAt: summary.updatedAtIso,
                syncMode: 'cloud',
                cloudTripId: summary.cloudTripId,
                inviteCode: summary.inviteCode,
                ownerUid: summary.ownerUid,
                memberUids: summary.memberUids,
                lastSyncedAt: new Date().toISOString(),
                trip: normalizeTripState(summary.tripMeta, todayStr),
              });
            }
          }

          if (nextTrips.length === 0) return prevLib;
          const nextActiveId = nextTrips.some((t) => t.id === prevLib.activeTripId)
            ? prevLib.activeTripId
            : nextTrips[0].id;

          return {
            ...prevLib,
            activeTripId: nextActiveId,
            trips: nextTrips,
          };
        });
      },
      (err) => {
        console.error('Cloud trips subscription error:', err);
      },
    );
    return () => unsub();
  }, [authReady, user, todayStr]);

  // Subscribe to subcollections (expenses + photos) for the active cloud trip
  const subscribedCloudTripId =
    authReady && user && activeTripEntry.syncMode === 'cloud'
      ? activeTripEntry.cloudTripId ?? null
      : null;

  useEffect(() => {
    if (!subscribedCloudTripId) return;
    const unsub = subscribeToCloudTripDetail(
      subscribedCloudTripId,
      ({ manualExpenses, photos }) => {
        setLibrary((prevLib) => ({
          ...prevLib,
          trips: prevLib.trips.map((entry) => {
            if (entry.cloudTripId !== subscribedCloudTripId) return entry;
            const start = entry.trip.startDate ?? todayStr;
            const end = entry.trip.endDate ?? start;
            const mergedExpenses = syncRecurringExpenses(
              manualExpenses,
              entry.trip.recurringExpenses ?? [],
              start,
              end,
            );
            return {
              ...entry,
              lastSyncedAt: new Date().toISOString(),
              trip: {
                ...entry.trip,
                expenses: mergedExpenses,
                memoryPhotos: normalizeMemoryPhotos(photos),
              },
            };
          }),
        }));
      },
      (err) => {
        console.error('Cloud trip detail subscription error:', err);
      },
    );
    return () => unsub();
  }, [subscribedCloudTripId, todayStr]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LIBRARY_STORAGE_KEY, JSON.stringify(library));
    } catch {
      // Ignore storage quota errors
    }
  }, [library]);

  const totalSpendMinor = useMemo(
    () => computeTripSpendMinor(trip.expenses),
    [trip.expenses],
  );

  const refundTotalMinor = useMemo(
    () => computeTripRefundTotalMinor(trip.expenses),
    [trip.expenses],
  );

  useEffect(() => {
    try {
      const snapshot: StoredDailySnapshot = {
        currentDate: todayStr,
        currentTotalMinor: totalSpendMinor,
        previousBaseline,
      };
      window.localStorage.setItem(DAILY_SNAPSHOT_KEY, JSON.stringify(snapshot));
    } catch {
      // Ignore storage quota errors
    }
  }, [todayStr, totalSpendMinor, previousBaseline]);

  const spendingTrend = useMemo(
    () => computeSpendingTrend(trip.expenses, todayStr, previousBaseline),
    [trip.expenses, todayStr, previousBaseline],
  );

  const cashPoolSummary = useMemo(
    () => computeCashPoolSummary(trip.cashPoolEntries ?? [], trip.friends),
    [trip.cashPoolEntries, trip.friends],
  );

  const includeCashPoolInSettlement = Boolean(
    cashPoolSummary.entryCount > 0 && includeCashPoolByTrip[activeTripEntry.id],
  );

  const effectiveCashPoolCustodianId = useMemo(() => {
    const saved = custodianByTrip[activeTripEntry.id];
    if (saved && trip.friends.some((f) => f.id === saved)) return saved;
    return pickDefaultCashPoolCustodian(cashPoolSummary, trip.friends);
  }, [custodianByTrip, activeTripEntry.id, trip.friends, cashPoolSummary]);

  const balances = useMemo(
    () => computePersonBalances(trip.friends, trip.expenses),
    [trip.friends, trip.expenses],
  );

  const poolReconciliation = useMemo(
    () =>
      includeCashPoolInSettlement
        ? foldCashPoolIntoBalances(
            balances,
            cashPoolSummary,
            effectiveCashPoolCustodianId,
          )
        : null,
    [
      includeCashPoolInSettlement,
      balances,
      cashPoolSummary,
      effectiveCashPoolCustodianId,
    ],
  );

  const effectiveBalances = poolReconciliation
    ? poolReconciliation.adjustedBalances
    : balances;

  const transfers = useMemo(
    () => computeMinimumTransfers(effectiveBalances),
    [effectiveBalances],
  );

  const rawIous = useMemo(
    () => computeRawPairwiseIous(trip.friends, trip.expenses),
    [trip.friends, trip.expenses],
  );

  const preLockAuditReport = useMemo(
    () => buildPreLockAuditReport(trip, transfers, cashPoolSummary),
    [trip, transfers, cashPoolSummary],
  );

  const activeDestTz = useMemo(() => {
    const saved = destTzByTrip[activeTripEntry.id];
    if (saved && isValidIanaTimezone(saved)) return saved;
    return guessDestinationTimezone(trip);
  }, [destTzByTrip, activeTripEntry.id, trip]);

  const handleToggleIncludeCashPool = (next: boolean) => {
    setIncludeCashPoolByTrip((prev) => {
      const updated = { ...prev, [activeTripEntry.id]: next };
      try {
        window.localStorage.setItem(
          'wayfare-split:pool-reconcile-v1',
          JSON.stringify(updated),
        );
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleChangeCashPoolCustodian = (friendId: string) => {
    setCustodianByTrip((prev) => {
      const updated = { ...prev, [activeTripEntry.id]: friendId };
      try {
        window.localStorage.setItem(
          'wayfare-split:pool-custodian-v1',
          JSON.stringify(updated),
        );
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleChangeHomeTz = (tz: string) => {
    setHomeTz(tz);
    try {
      window.localStorage.setItem('wayfare-split:home-tz-v1', tz);
    } catch {
      // ignore
    }
  };

  const handleChangeDestTz = (tz: string) => {
    setDestTzByTrip((prev) => {
      const updated = { ...prev, [activeTripEntry.id]: tz };
      try {
        window.localStorage.setItem('wayfare-split:dest-tz-v1', JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleToggle24HourClock = () => {
    setUse24HourClock((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('wayfare-split:clock-24h-v1', String(next));
      } catch {
        // ignore
      }
      return next;
    });
  };

  const categoryBreakdown = useMemo(
    () => computeCategoryBreakdown(trip.expenses),
    [trip.expenses],
  );

  const effectiveSelectedFriendId = useMemo(() => {
    if (trip.friends.some((f) => f.id === selectedFriendId)) {
      return selectedFriendId;
    }
    return trip.friends[0]?.id ?? '';
  }, [trip.friends, selectedFriendId]);

  const travelerSummary = useMemo(
    () => computeTravelerSpendStats(trip.friends, trip.expenses, balances),
    [trip.friends, trip.expenses, balances],
  );

  const tripReceiptCount = useMemo(
    () => trip.expenses.filter((e) => !e.isSettlement).length,
    [trip.expenses],
  );

  const summaryText = useMemo(() => {
    const base = buildSettlementSummaryText(trip, effectiveBalances, transfers);
    if (!includeCashPoolInSettlement || !poolReconciliation) return base;
    const envelopeLine = `Includes cash pool reconciliation (envelope balance ${formatMinorUnits(
      poolReconciliation.envelopeBalanceMinor,
      trip.currency,
    )} held by ${poolReconciliation.custodianName}).`;
    return `${base}\n\n${envelopeLine}`;
  }, [trip, effectiveBalances, transfers, includeCashPoolInSettlement, poolReconciliation]);

  const tripDates = useMemo(() => {
    const fallback = deriveDefaultTripDates(trip.expenses, todayStr);
    const start = isValidTripDate(trip.startDate) ? trip.startDate : fallback.startDate;
    const end =
      isValidTripDate(trip.endDate) && trip.endDate >= start
        ? trip.endDate
        : fallback.endDate >= start
          ? fallback.endDate
          : start;
    return { startDate: start, endDate: end };
  }, [trip.startDate, trip.endDate, trip.expenses, todayStr]);

  const activeStatement = useMemo(
    () =>
      statementFriendId
        ? buildTravelerStatementData({
            tripName: trip.tripName,
            tripStartDate: tripDates.startDate,
            tripEndDate: tripDates.endDate,
            currency: trip.currency,
            friends: trip.friends,
            expenses: trip.expenses,
            transfers,
            friendId: statementFriendId,
          })
        : null,
    [statementFriendId, trip, tripDates.startDate, tripDates.endDate, transfers],
  );

  const defaultFxQuoteCurrency = useMemo(
    () => inferVolatilityTargetCurrency(trip),
    [trip],
  );

  const fxSettlementDate = useMemo(() => {
    if (trip.lockedAt && /^\d{4}-\d{2}-\d{2}/.test(trip.lockedAt)) {
      const lockDay = trip.lockedAt.slice(0, 10);
      return lockDay >= tripDates.startDate ? lockDay : tripDates.endDate;
    }
    return tripDates.endDate;
  }, [trip.lockedAt, tripDates.startDate, tripDates.endDate]);

  useEffect(() => {
    const controller = new AbortController();
    let active = true;

    fetchHistoricalRateSeries(
      trip.currency,
      defaultFxQuoteCurrency,
      tripDates.startDate,
      fxSettlementDate,
      { signal: controller.signal, todayIso: todayStr },
    )
      .then((series) => {
        if (!active) return;
        const nextReport = analyzeFxVolatility(series, {
          totalTripSpendMinor: totalSpendMinor,
          baseCurrencyCode: trip.currency,
          requestedStartDate: tripDates.startDate,
          requestedEndDate: fxSettlementDate,
        });
        setFxVolatilityReport(nextReport);
      })
      .catch(() => {
        // Silently skip background badge when offline or rate lookup fails
      });

    return () => {
      active = false;
      controller.abort();
    };
  }, [
    trip.currency,
    defaultFxQuoteCurrency,
    tripDates.startDate,
    fxSettlementDate,
    totalSpendMinor,
    todayStr,
  ]);

  const recurringExpenses = trip.recurringExpenses ?? [];

  const checklistStats = useMemo(
    () => computeChecklistStats(trip.checklist ?? []),
    [trip.checklist],
  );

  const availableTags = useMemo(
    () => collectTripTags(trip.expenses, recurringExpenses),
    [trip.expenses, recurringExpenses],
  );

  const handleOpenAddExpense = () => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    setEditingExpense(null);
    setEditingRecurring(null);
    setQuickDraft(null);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleOpenAddRecurring = () => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    setEditingExpense(null);
    setEditingRecurring(null);
    setQuickDraft(null);
    setInitialSchedule('weekly');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleOpenScanExpense = () => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    setEditingExpense(null);
    setEditingRecurring(null);
    setQuickDraft(null);
    setInitialSchedule('once');
    setAutoStartCamera(true);
    setModalOpen(true);
  };

  const handleReviewQuickDraft = (draft: ParsedQuickExpense) => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    setEditingExpense(null);
    setEditingRecurring(null);
    setQuickDraft(draft);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleEditRecurring = (rule: RecurringExpense) => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    setEditingExpense(null);
    setQuickDraft(null);
    setEditingRecurring(rule);
    setInitialSchedule(rule.frequency);
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    if (isTripLocked) return;
    pendingMilestoneIdRef.current = null;
    if (expense.recurringId) {
      const parentRule = recurringExpenses.find((r) => r.id === expense.recurringId);
      if (parentRule) {
        handleEditRecurring(parentRule);
        return;
      }
    }
    setEditingRecurring(null);
    setQuickDraft(null);
    setEditingExpense(expense);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleSaveExpense = (
    expenseData: Omit<Expense, 'id'>,
    existingId?: string,
  ) => {
    if (isTripLocked) return;
    const id = existingId ?? `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const prevMatch = existingId
      ? trip.expenses.find((exp) => exp.id === existingId)
      : undefined;
    const savedExpense: Expense = existingId
      ? {
          ...expenseData,
          id: existingId,
          comments: prevMatch?.comments,
          authorUid: prevMatch?.authorUid ?? user?.uid,
        }
      : {
          ...expenseData,
          id,
          authorUid: user?.uid,
        };

    const payerLabel = formatExpensePayersLabel(
      savedExpense,
      new Map(trip.friends.map((f) => [f.id, f.name])),
      null,
      trip.currency,
    );
    const amountLabel = formatMinorUnits(savedExpense.amountMinor, trip.currency);
    const isRefundEntry = Boolean(savedExpense.isRefund);
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: existingId && prevMatch ? 'expense-edited' : 'expense-added',
      summary:
        existingId && prevMatch
          ? isRefundEntry
            ? `Edited refund "${savedExpense.description}"`
            : `Edited receipt "${savedExpense.description}"`
          : isRefundEntry
            ? `Logged refund "${savedExpense.description}"`
            : `Added receipt "${savedExpense.description}"`,
      detail: isRefundEntry
        ? `-${amountLabel} · Refunded to ${payerLabel}`
        : `${amountLabel} · Paid by ${payerLabel}`,
      undoPayload:
        existingId && prevMatch
          ? {
              kind: 'revert-edited-expense',
              previousExpense: sanitizeExpenseForUndoSnapshot(prevMatch),
              currentExpenseId: savedExpense.id,
            }
          : {
              kind: 'remove-added-expense',
              expenseId: savedExpense.id,
            },
    });

    const linkedMilestoneId = !existingId ? pendingMilestoneIdRef.current : null;
    pendingMilestoneIdRef.current = null;

    const nextTrip: TripState = {
      ...trip,
      expenses: existingId
        ? trip.expenses.map((exp) => (exp.id === existingId ? savedExpense : exp))
        : [savedExpense, ...trip.expenses],
      milestones: linkedMilestoneId
        ? (trip.milestones ?? []).map((m) =>
            m.id === linkedMilestoneId ? { ...m, linkedExpenseId: savedExpense.id } : m,
          )
        : trip.milestones,
      activityLog,
    };

    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);

    if (activeCloudTripId && user) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        savedExpense,
        !existingId,
      ).catch((err) => console.error('Failed to sync expense save:', err));
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleAddComment = (expenseId: string, authorId: string, body: string) => {
    const author = trip.friends.find((f) => f.id === authorId);
    if (!author) return;
    const nextExpenses = addExpenseComment(trip.expenses, expenseId, author, body);
    const updatedExpense = nextExpenses.find((e) => e.id === expenseId && !e.recurringId);
    setTrip((prev) => ({
      ...prev,
      expenses: addExpenseComment(prev.expenses, expenseId, author, body),
    }));

    if (activeCloudTripId && user && updatedExpense) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        updatedExpense,
        false,
      ).catch((err) => console.error('Failed to sync comment add:', err));
    }
  };

  const handleDeleteComment = (expenseId: string, commentId: string) => {
    const nextExpenses = deleteExpenseComment(trip.expenses, expenseId, commentId);
    const updatedExpense = nextExpenses.find((e) => e.id === expenseId && !e.recurringId);
    setTrip((prev) => ({
      ...prev,
      expenses: deleteExpenseComment(prev.expenses, expenseId, commentId),
    }));

    if (activeCloudTripId && user && updatedExpense) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        updatedExpense,
        false,
      ).catch((err) => console.error('Failed to sync comment delete:', err));
    }
  };

  const handleUpdateExpenseTags = (expenseId: string, nextTags: string[]) => {
    const cleaned = normalizeTagList(nextTags);
    const normalizedProp = cleaned.length > 0 ? cleaned : undefined;
    const target = trip.expenses.find((exp) => exp.id === expenseId);

    if (target?.recurringId) {
      setTripAndSyncMeta((prev) => {
        const nextRules = (prev.recurringExpenses ?? []).map((r) =>
          r.id === target.recurringId ? { ...r, tags: normalizedProp } : r,
        );
        const start = prev.startDate ?? tripDates.startDate;
        const end = prev.endDate ?? tripDates.endDate;
        return {
          ...prev,
          recurringExpenses: nextRules,
          expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
        };
      });
      return;
    }

    const updatedExpense = target ? { ...target, tags: normalizedProp } : undefined;
    setTrip((prev) => ({
      ...prev,
      expenses: prev.expenses.map((exp) =>
        exp.id === expenseId ? { ...exp, tags: normalizedProp } : exp,
      ),
    }));

    if (activeCloudTripId && user && updatedExpense) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        updatedExpense,
        false,
      ).catch((err) => console.error('Failed to sync tags update:', err));
    }
  };

  const handleSaveRecurring = (
    ruleData: Omit<RecurringExpense, 'id'>,
    existingId?: string,
  ) => {
    const newId =
      existingId ?? `rec-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTripAndSyncMeta((prev) => {
      const currentRules = prev.recurringExpenses ?? [];
      const nextRules = existingId
        ? currentRules.map((r) =>
            r.id === existingId
              ? {
                  ...ruleData,
                  id: existingId,
                  excludedDates: r.excludedDates,
                }
              : r,
          )
        : [
            {
              ...ruleData,
              id: newId,
            },
            ...currentRules,
          ];

      const start = prev.startDate ?? tripDates.startDate;
      const end = prev.endDate ?? tripDates.endDate;
      return {
        ...prev,
        startDate: start,
        endDate: end,
        recurringExpenses: nextRules,
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
      };
    });
  };

  const handleToggleRecurring = (ruleId: string) => {
    setTripAndSyncMeta((prev) => {
      const nextRules = (prev.recurringExpenses ?? []).map((r) =>
        r.id === ruleId ? { ...r, active: !r.active } : r,
      );
      const start = prev.startDate ?? tripDates.startDate;
      const end = prev.endDate ?? tripDates.endDate;
      return {
        ...prev,
        recurringExpenses: nextRules,
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
      };
    });
  };

  const handleDeleteRecurring = (ruleId: string) => {
    setTripAndSyncMeta((prev) => {
      const nextRules = (prev.recurringExpenses ?? []).filter((r) => r.id !== ruleId);
      const start = prev.startDate ?? tripDates.startDate;
      const end = prev.endDate ?? tripDates.endDate;
      return {
        ...prev,
        recurringExpenses: nextRules,
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
      };
    });
  };

  const handleRestoreSkippedRecurring = (ruleId: string) => {
    setTripAndSyncMeta((prev) => {
      const nextRules = (prev.recurringExpenses ?? []).map((r) =>
        r.id === ruleId ? { ...r, excludedDates: undefined } : r,
      );
      const start = prev.startDate ?? tripDates.startDate;
      const end = prev.endDate ?? tripDates.endDate;
      return {
        ...prev,
        recurringExpenses: nextRules,
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
      };
    });
  };

  const handleDeleteExpense = (expenseId: string) => {
    if (isTripLocked) return;
    const target = trip.expenses.find((exp) => exp.id === expenseId);
    if (target?.recurringId) {
      setTripAndSyncMeta((prev) => {
        const nextRules = (prev.recurringExpenses ?? []).map((r) => {
          if (r.id !== target.recurringId) return r;
          const nextExcluded = Array.from(
            new Set([...(r.excludedDates ?? []), target.date]),
          ).sort();
          return { ...r, excludedDates: nextExcluded };
        });
        const start = prev.startDate ?? tripDates.startDate;
        const end = prev.endDate ?? tripDates.endDate;
        const { activityLog } = buildActivityAppend(prev, {
          kind: 'expense-deleted',
          summary: `Skipped recurring "${target.description}"`,
          detail: target.date,
        });
        return {
          ...prev,
          recurringExpenses: nextRules,
          expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
          activityLog,
        };
      });
      return;
    }

    if (!target) return;

    const isSettlement = Boolean(target.isSettlement);
    const isRefundTarget = Boolean(target.isRefund);
    const targetAmountLabel = isRefundTarget
      ? `-${formatMinorUnits(target.amountMinor, trip.currency)}`
      : formatMinorUnits(target.amountMinor, trip.currency);
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: isSettlement ? 'settlement-deleted' : 'expense-deleted',
      summary: isSettlement
        ? `Removed settlement "${target.description}"`
        : isRefundTarget
          ? `Deleted refund "${target.description}"`
          : `Deleted receipt "${target.description}"`,
      detail: `${targetAmountLabel} · ${target.date}`,
      undoPayload: {
        kind: 'restore-deleted-expense',
        expense: sanitizeExpenseForUndoSnapshot(target),
      },
    });

    const nextTrip: TripState = {
      ...trip,
      expenses: trip.expenses.filter((exp) => exp.id !== expenseId),
      activityLog,
    };

    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);

    if (activeCloudTripId) {
      void syncCloudExpenseDelete(activeCloudTripId, expenseId).catch((err) =>
        console.error('Failed to sync expense delete:', err),
      );
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleDuplicateExpense = (expense: Expense) => {
    if (expense.isSettlement || expense.recurringId) return;
    handleSaveExpense(buildDuplicatedExpenseData(expense, todayStr));
  };

  const handleBulkTagExpenses = (expenseIds: string[], rawTag: string) => {
    const idSet = new Set(expenseIds);
    const updatedExpenses: Expense[] = [];
    const nextExpenses = trip.expenses.map((exp) => {
      if (!idSet.has(exp.id) || exp.isSettlement || exp.recurringId) return exp;
      const merged = addTagToList(exp.tags, rawTag);
      const nextExp: Expense = {
        ...exp,
        tags: merged.length > 0 ? merged : undefined,
      };
      updatedExpenses.push(nextExp);
      return nextExp;
    });

    if (updatedExpenses.length === 0) return;

    const { activityLog } = buildActivityAppend(trip, {
      kind: 'expense-edited',
      summary: `Tagged ${updatedExpenses.length} ${updatedExpenses.length === 1 ? 'receipt' : 'receipts'} with #${rawTag.trim().replace(/^#+/, '')}`,
    });

    const nextTrip: TripState = {
      ...trip,
      expenses: nextExpenses,
      activityLog,
    };

    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));

    if (activeCloudTripId && user) {
      for (const exp of updatedExpenses) {
        void syncCloudExpenseSave(activeCloudTripId, user.uid, exp, false).catch((err) =>
          console.error('Failed to sync bulk tag update:', err),
        );
      }
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleBulkDeleteExpenses = (expenseIds: string[]) => {
    const idSet = new Set(expenseIds);
    const targets = trip.expenses.filter(
      (exp) => idSet.has(exp.id) && !exp.isSettlement && !exp.recurringId,
    );
    if (targets.length === 0) return;

    const singleTarget = targets.length === 1 ? targets[0] : null;
    const bulkTotalMinor = targets.reduce(
      (sum, item) => sum + getSignedExpenseAmountMinor(item),
      0,
    );
    const bulkTotalLabel =
      bulkTotalMinor < 0
        ? `-${formatMinorUnits(Math.abs(bulkTotalMinor), trip.currency)}`
        : formatMinorUnits(bulkTotalMinor, trip.currency);
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'expense-deleted',
      summary: singleTarget
        ? singleTarget.isRefund
          ? `Deleted refund "${singleTarget.description}"`
          : `Deleted receipt "${singleTarget.description}"`
        : `Deleted ${targets.length} receipts`,
      detail: `${bulkTotalLabel} total`,
      undoPayload: singleTarget
        ? {
            kind: 'restore-deleted-expense',
            expense: sanitizeExpenseForUndoSnapshot(singleTarget),
          }
        : undefined,
    });

    const removedIds = new Set(targets.map((t) => t.id));
    const nextTrip: TripState = {
      ...trip,
      expenses: trip.expenses.filter((exp) => !removedIds.has(exp.id)),
      activityLog,
    };

    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (singleTarget) {
      showUndoToast(entry);
    }

    if (activeCloudTripId) {
      for (const item of targets) {
        void syncCloudExpenseDelete(activeCloudTripId, item.id).catch((err) =>
          console.error('Failed to sync bulk expense delete:', err),
        );
      }
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleClaimFriend = (
    friendId: string,
  ): { ok: boolean; error?: string } => {
    const targetFriend = friendId
      ? trip.friends.find((f) => f.id === friendId)
      : undefined;

    if (user) {
      const result = claimTravelerProfile(
        trip.memberProfiles,
        trip.friends,
        user.uid,
        friendId,
      );
      if (!result.ok) {
        return { ok: false, error: result.error };
      }

      setTripAndSyncMeta((prev) => {
        if (!targetFriend) {
          return {
            ...prev,
            memberProfiles: result.memberProfiles,
          };
        }
        const { activityLog } = buildActivityAppend(prev, {
          kind: 'traveler-claimed',
          actorFriendIdOverride: targetFriend.id,
          actorNameOverride: targetFriend.name,
          summary: `${targetFriend.name} claimed their traveler profile`,
          detail: user.email ?? undefined,
        });
        return {
          ...prev,
          memberProfiles: result.memberProfiles,
          activityLog,
        };
      });
      return { ok: true };
    }

    if (friendId && !targetFriend) {
      return { ok: false, error: 'Selected traveler does not exist on this trip.' };
    }

    setLocalClaimedFriends((prev) => {
      const next = { ...prev };
      if (friendId) {
        next[activeTripEntry.id] = friendId;
      } else {
        delete next[activeTripEntry.id];
      }
      return next;
    });

    if (targetFriend) {
      setTripAndSyncMeta((prev) => {
        const { activityLog } = buildActivityAppend(prev, {
          kind: 'traveler-claimed',
          actorFriendIdOverride: targetFriend.id,
          actorNameOverride: targetFriend.name,
          summary: `${targetFriend.name} selected as your profile`,
        });
        return {
          ...prev,
          activityLog,
        };
      });
    }

    return { ok: true };
  };

  const handleAddFriend = (rawName: string): { ok: boolean; error?: string } => {
    if (isTripLocked) {
      return { ok: false, error: 'Unlock the trip before adding travelers.' };
    }
    const name = rawName.trim();
    if (!name) {
      return { ok: false, error: 'Please enter a name.' };
    }
    const exists = trip.friends.some(
      (f) => f.name.toLowerCase() === name.toLowerCase(),
    );
    if (exists) {
      return { ok: false, error: `${name} is already on this trip.` };
    }
    const id = `f-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTripAndSyncMeta((prev) => {
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'traveler-added',
        summary: `Added traveler ${name}`,
      });
      return {
        ...prev,
        friends: [...prev.friends, { id, name }],
        activityLog,
      };
    });
    return { ok: true };
  };

  const handleRemoveFriend = (friendId: string) => {
    const removedName =
      trip.friends.find((f) => f.id === friendId)?.name ?? 'Traveler';
    setLocalClaimedFriends((prev) => {
      if (prev[activeTripEntry.id] !== friendId) return prev;
      const next = { ...prev };
      delete next[activeTripEntry.id];
      return next;
    });
    setTripAndSyncMeta((prev) => {
      const nextFriends = prev.friends.filter((f) => f.id !== friendId);
      const nextRules = (prev.recurringExpenses ?? [])
        .filter((r) => r.paidById !== friendId)
        .map((r) => ({
          ...r,
          participantIds: r.participantIds.filter((id) => id !== friendId),
        }))
        .filter((r) => r.participantIds.length > 0);
      const start = prev.startDate ?? tripDates.startDate;
      const end = prev.endDate ?? tripDates.endDate;
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'trip-updated',
        summary: `Removed traveler ${removedName}`,
      });
      return {
        ...prev,
        friends: nextFriends,
        memberProfiles: pruneDeletedFriendFromMemberProfiles(
          prev.memberProfiles,
          friendId,
        ),
        recurringExpenses: nextRules,
        checklist: unassignDeletedFriendFromChecklist(prev.checklist ?? [], friendId),
        memoryPhotos: unassignDeletedFriendFromPhotos(
          prev.memoryPhotos ?? [],
          friendId,
        ),
        polls: pruneDeletedFriendFromPolls(prev.polls ?? [], friendId),
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
        activityLog,
      };
    });
  };

  const handleUpdateFriendPaymentHandles = (
    friendId: string,
    paymentHandles: FriendPaymentHandles | undefined,
  ) => {
    const targetName =
      trip.friends.find((f) => f.id === friendId)?.name ?? 'Traveler';
    setTripAndSyncMeta((prev) => {
      const nextFriends = prev.friends.map((f) => {
        if (f.id !== friendId) return f;
        if (paymentHandles) {
          return { ...f, paymentHandles };
        }
        const { paymentHandles: _omit, ...rest } = f;
        return rest;
      });
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'trip-updated',
        summary: paymentHandles
          ? `Updated payment handles for ${targetName}`
          : `Cleared payment handles for ${targetName}`,
      });
      return {
        ...prev,
        friends: nextFriends,
        activityLog,
      };
    });
  };

  const handleUpdateFriendBudgetCap = (
    friendId: string,
    budgetCapMinor: number | undefined,
  ) => {
    if (isTripLocked) return;
    const sanitized = sanitizeTravelerBudgetCapMinor(budgetCapMinor);
    const targetName =
      trip.friends.find((f) => f.id === friendId)?.name ?? 'Traveler';
    setTripAndSyncMeta((prev) => {
      const nextFriends = prev.friends.map((f) => {
        if (f.id !== friendId) return f;
        if (sanitized !== undefined) {
          return { ...f, budgetCapMinor: sanitized };
        }
        const { budgetCapMinor: _omit, ...rest } = f;
        return rest;
      });
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'trip-updated',
        summary:
          sanitized !== undefined
            ? `Set personal budget cap for ${targetName} (${formatMinorUnits(sanitized, prev.currency)})`
            : `Removed personal budget cap for ${targetName}`,
      });
      return {
        ...prev,
        friends: nextFriends,
        activityLog,
      };
    });
  };

  const handleUpdateFriendStayDates = (
    friendId: string,
    dates: { arrivalDate?: string; departureDate?: string },
  ) => {
    if (isTripLocked) return;
    const normalized = normalizeFriendStayDates(dates.arrivalDate, dates.departureDate);
    const targetName =
      trip.friends.find((f) => f.id === friendId)?.name ?? 'Traveler';
    setTripAndSyncMeta((prev) => {
      const nextFriends = prev.friends.map((f) => {
        if (f.id !== friendId) return f;
        const { arrivalDate: _a, departureDate: _d, ...rest } = f;
        return {
          ...rest,
          ...(normalized.arrivalDate ? { arrivalDate: normalized.arrivalDate } : {}),
          ...(normalized.departureDate ? { departureDate: normalized.departureDate } : {}),
        };
      });
      const label = formatStayRangeLabel(
        normalized,
        tripDates.startDate,
        tripDates.endDate,
      );
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'trip-updated',
        summary: label
          ? `Updated stay dates for ${targetName} (${label})`
          : `Reset ${targetName}'s stay dates to full trip`,
      });
      return {
        ...prev,
        friends: nextFriends,
        activityLog,
      };
    });
  };

  const handleMarkPaid = (transfer: Transfer, preferredMethod?: string) => {
    if (isTripLocked) return;
    const target = buildTargetFromTransfer(transfer, getLocalDateString());
    if (preferredMethod) {
      target.initialMethod = preferredMethod;
    }
    setSettlementModalTarget(target);
  };

  const handleEditSettlementProof = (settlement: Expense) => {
    const payerName =
      trip.friends.find((f) => f.id === settlement.paidById)?.name ?? 'Traveler';
    const recipientId = settlement.participantIds[0] ?? '';
    const recipientName =
      trip.friends.find((f) => f.id === recipientId)?.name ?? 'Recipient';
    setSettlementModalTarget({
      mode: 'edit-proof',
      expenseId: settlement.id,
      fromId: settlement.paidById,
      fromName: payerName,
      toId: recipientId,
      toName: recipientName,
      amountMinor: settlement.amountMinor,
      initialDate: settlement.date,
      initialMethod: settlement.settlementMethod,
      initialReferenceId: settlement.settlementReference,
      initialNote: settlement.settlementNote,
      initialPhotoDataUrl: settlement.photoDataUrl,
    });
  };

  const handleConfirmSettlementPayment = (
    target: SettlementModalTarget,
    payload: SettlementConfirmPayload,
  ) => {
    if (target.mode === 'edit-proof' && target.expenseId) {
      const existingSettlement = trip.expenses.find((exp) => exp.id === target.expenseId);
      const updatedSettlement = existingSettlement
        ? {
            ...existingSettlement,
            description: buildSettlementDescription(
              target.fromName,
              target.toName,
              payload.method,
            ),
            settlementMethod: payload.method,
            settlementReference: payload.referenceId,
            settlementNote: payload.note,
            photoDataUrl: payload.photoDataUrl,
          }
        : undefined;

      const { entry, activityLog } = buildActivityAppend(trip, {
        kind: 'settlement-recorded',
        summary: `Updated settlement proof (${target.fromName} → ${target.toName})`,
        detail: payload.method,
        undoPayload: existingSettlement
          ? {
              kind: 'revert-edited-expense',
              previousExpense: sanitizeExpenseForUndoSnapshot(existingSettlement),
              currentExpenseId: existingSettlement.id,
            }
          : undefined,
      });

      const nextTrip: TripState = {
        ...trip,
        expenses: trip.expenses.map((exp) =>
          exp.id === target.expenseId && updatedSettlement ? updatedSettlement : exp,
        ),
        activityLog,
      };

      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      if (entry.undoPayload) {
        showUndoToast(entry);
      }

      if (activeCloudTripId && user && updatedSettlement) {
        void syncCloudExpenseSave(
          activeCloudTripId,
          user.uid,
          updatedSettlement,
          false,
        ).catch((err) => console.error('Failed to sync settlement proof:', err));
        syncMetadataForCloud(nextTrip);
      }
      setSettlementModalTarget(null);
      return;
    }

    const paidMinor =
      payload.paidAmountMinor > 0 && payload.paidAmountMinor <= target.amountMinor
        ? Math.round(payload.paidAmountMinor)
        : target.amountMinor;
    const isPartial = paidMinor < target.amountMinor;
    const remainingMinor = Math.max(0, target.amountMinor - paidMinor);
    const settlementNote = buildPartialSettlementNote(
      payload.note,
      paidMinor,
      target.amountMinor,
      trip.currency,
    );

    const id = `settle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newSettlement: Expense = {
      id,
      description: buildSettlementDescription(
        target.fromName,
        target.toName,
        payload.method,
      ),
      amountMinor: paidMinor,
      category: 'other',
      paidById: target.fromId,
      participantIds: [target.toId],
      splitMode: 'equal',
      date: payload.date,
      isSettlement: true,
      settlementMethod: payload.method,
      settlementReference: payload.referenceId,
      settlementNote,
      photoDataUrl: payload.photoDataUrl,
      authorUid: user?.uid,
    };

    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'settlement-recorded',
      summary: isPartial
        ? `${target.fromName} paid ${formatMinorUnits(
            paidMinor,
            trip.currency,
          )} toward ${target.toName} (${formatMinorUnits(
            remainingMinor,
            trip.currency,
          )} left)`
        : `${target.fromName} settled ${formatMinorUnits(
            paidMinor,
            trip.currency,
          )} to ${target.toName}`,
      detail: payload.method,
      undoPayload: {
        kind: 'remove-added-expense',
        expenseId: newSettlement.id,
      },
    });

    const nextTrip: TripState = {
      ...trip,
      expenses: [newSettlement, ...trip.expenses],
      activityLog,
    };

    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);

    if (activeCloudTripId && user) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        newSettlement,
        true,
      ).catch((err) => console.error('Failed to sync settlement creation:', err));
      syncMetadataForCloud(nextTrip);
    }
    setSettlementModalTarget(null);
  };

  const handleSaveCustomCategory = (category: CustomCategory, existingId?: string) => {
    if (isTripLocked) return;
    const current = normalizeCustomCategories(trip.customCategories);
    const nextCategories = existingId
      ? current.map((c) => (c.id === existingId ? category : c))
      : normalizeCustomCategories([...current, category]);
    const nextTrip: TripState = {
      ...trip,
      customCategories: nextCategories,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId && user) {
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleDeleteCustomCategory = (categoryId: string) => {
    if (isTripLocked) return;
    const current = normalizeCustomCategories(trip.customCategories);
    const nextCategories = current.filter((c) => c.id !== categoryId);
    const affectedExpenses: Expense[] = [];
    const nextExpenses = trip.expenses.map((exp) => {
      if (exp.customCategoryId !== categoryId) return exp;
      const updated = { ...exp, customCategoryId: undefined };
      affectedExpenses.push(updated);
      return updated;
    });
    const nextTrip: TripState = {
      ...trip,
      customCategories: nextCategories.length > 0 ? nextCategories : undefined,
      expenses: nextExpenses,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId && user) {
      syncMetadataForCloud(nextTrip);
      for (const updated of affectedExpenses) {
        if (!updated.recurringId) {
          void syncCloudExpenseSave(activeCloudTripId, user.uid, updated, false).catch((err) =>
            console.error('Failed to clear deleted custom category on expense:', err),
          );
        }
      }
    }
  };

  const unifiedPhotoCount = useMemo(
    () =>
      buildUnifiedPhotoGallery(
        trip.expenses,
        trip.memoryPhotos ?? [],
        trip.friends,
        trip.currency,
      ).length,
    [trip.expenses, trip.memoryPhotos, trip.friends, trip.currency],
  );

  const handleAddCashPoolEntry = (
    input: Omit<CashPoolEntry, 'id' | 'createdAt'>,
  ) => {
    if (isTripLocked) return;
    const nowIso = new Date().toISOString();
    const newEntry: CashPoolEntry = {
      ...input,
      id: `pool-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      createdAt: nowIso,
    };
    const validFriendIds = new Set(trip.friends.map((f) => f.id));
    const nextEntries = normalizeCashPoolEntries(
      [newEntry, ...(trip.cashPoolEntries ?? [])],
      validFriendIds,
      todayStr,
    );
    const nextTrip: TripState = {
      ...trip,
      cashPoolEntries: nextEntries.length > 0 ? nextEntries : undefined,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId && user) {
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleDeleteCashPoolEntry = (entryId: string) => {
    if (isTripLocked) return;
    const nextEntries = (trip.cashPoolEntries ?? []).filter(
      (entry) => entry.id !== entryId,
    );
    const nextTrip: TripState = {
      ...trip,
      cashPoolEntries: nextEntries.length > 0 ? nextEntries : undefined,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId && user) {
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleAddChecklistItem = (input: {
    title: string;
    category: ChecklistCategory;
    assignedToId?: string;
  }) => {
    if (isTripLocked) return;
    const newItem: ChecklistItem = {
      id: `chk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: input.title,
      category: input.category,
      assignedToId: input.assignedToId,
      completed: false,
      createdAt: new Date().toISOString(),
    };
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: [newItem, ...(prev.checklist ?? [])],
    }));
  };

  const handleToggleChecklistItem = (itemId: string) => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item,
      ),
    }));
  };

  const handleAssignChecklistItem = (itemId: string, assignedToId?: string) => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).map((item) =>
        item.id === itemId ? { ...item, assignedToId } : item,
      ),
    }));
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).filter((item) => item.id !== itemId),
    }));
  };

  const handleClearCompletedChecklist = () => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).filter((item) => !item.completed),
    }));
  };

  const handleAddMilestone = (input: Omit<TripMilestone, 'id'>) => {
    if (isTripLocked) return;
    const newMilestone: TripMilestone = {
      ...input,
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setTripAndSyncMeta((prev) => ({
      ...prev,
      milestones: [...(prev.milestones ?? []), newMilestone],
    }));
  };

  const handleUpdateMilestone = (updated: TripMilestone) => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      milestones: (prev.milestones ?? []).map((m) =>
        m.id === updated.id ? updated : m,
      ),
    }));
  };

  const handleDeleteMilestone = (milestoneId: string) => {
    if (isTripLocked) return;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      milestones: (prev.milestones ?? []).filter((m) => m.id !== milestoneId),
      memoryPhotos: pruneDeletedMilestoneFromPhotos(
        prev.memoryPhotos ?? [],
        milestoneId,
      ),
    }));
  };

  const handleLogMilestoneAsExpense = (ms: TripMilestone) => {
    if (isTripLocked || trip.friends.length === 0) return;
    const { decimals } = getCurrencyConfig(trip.currency);
    const scale = decimals === 0 ? 1 : 100;
    const amountMinor = ms.plannedAmountMinor ?? 0;
    const defaultPayerId = myFriendId ?? trip.friends[0].id;
    pendingMilestoneIdRef.current = ms.id;
    setEditingExpense(null);
    setEditingRecurring(null);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setQuickDraft({
      description: ms.title,
      amount: amountMinor > 0 ? amountMinor / scale : 0,
      amountMinor,
      currency: trip.currency,
      category: mapMilestoneKindToExpenseCategory(ms.kind),
      date: ms.date,
      paidById: defaultPayerId,
      participantIds: trip.friends.map((f) => f.id),
      splitMode: 'equal',
    });
    setModalOpen(true);
  };

  const handleBulkImportExpenses = (importedExpenses: Expense[]) => {
    if (isTripLocked || importedExpenses.length === 0) return;
    const totalImportedMinor = importedExpenses.reduce(
      (sum, e) => sum + e.amountMinor,
      0,
    );
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'expense-added',
      summary: `Imported ${importedExpenses.length} ${importedExpenses.length === 1 ? 'receipt' : 'receipts'} from CSV`,
      detail: formatMinorUnits(totalImportedMinor, trip.currency),
    });
    const nextTrip: TripState = {
      ...trip,
      expenses: [...importedExpenses, ...trip.expenses],
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);

    if (activeCloudTripId && user) {
      void syncCloudExpensesBulkAdd(
        activeCloudTripId,
        user.uid,
        importedExpenses,
      ).catch((err) => console.error('Failed to sync CSV import:', err));
      syncMetadataForCloud(nextTrip);
    }
  };

  const handleLockTrip = () => {
    if (isTripLocked) return;
    const lockedAt = new Date().toISOString();
    const actorName =
      (myFriendId && trip.friends.find((f) => f.id === myFriendId)?.name) ||
      user?.displayName ||
      'Traveler';
    const { activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: 'Locked trip (read-only)',
      detail:
        transfers.length === 0
          ? 'All balances settled'
          : `${transfers.length} unsettled ${transfers.length === 1 ? 'transfer' : 'transfers'} remaining`,
    });
    const nextTrip: TripState = {
      ...trip,
      isLocked: true,
      lockedAt,
      lockedByUid: user?.uid,
      lockedByName: actorName,
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId) {
      void syncCloudTripLockState(activeCloudTripId, {
        isLocked: true,
        lockedAt,
        lockedByUid: user?.uid,
        lockedByName: actorName,
        activityLog,
      }).catch((err) => console.error('Failed to lock cloud trip:', err));
    }
  };

  const handleUnlockTrip = () => {
    if (!isTripLocked || !canUnlockTrip) return;
    const { activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: 'Unlocked trip for editing',
    });
    const nextTrip: TripState = {
      ...trip,
      isLocked: false,
      lockedAt: undefined,
      lockedByUid: undefined,
      lockedByName: undefined,
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    if (activeCloudTripId) {
      void syncCloudTripLockState(activeCloudTripId, {
        isLocked: false,
        activityLog,
      }).catch((err) => console.error('Failed to unlock cloud trip:', err));
    }
  };

  const handleAddMemoryPhoto = (
    input: Omit<TripMemoryPhoto, 'id' | 'createdAt'>,
  ) => {
    const newPhoto: TripMemoryPhoto = {
      ...input,
      id: `mem-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      uploadedByUid: user?.uid,
      createdAt: new Date().toISOString(),
    };
    setTrip((prev) => ({
      ...prev,
      memoryPhotos: [...(prev.memoryPhotos ?? []), newPhoto],
    }));
    if (activeCloudTripId && user) {
      void syncCloudPhotoAdd(activeCloudTripId, user.uid, newPhoto).catch((err) =>
        console.error('Failed to sync memory photo:', err),
      );
    }
  };

  const handleDeleteMemoryPhoto = (photoId: string) => {
    setTrip((prev) => ({
      ...prev,
      memoryPhotos: (prev.memoryPhotos ?? []).filter((p) => p.id !== photoId),
    }));
    if (activeCloudTripId) {
      void syncCloudPhotoDelete(activeCloudTripId, photoId).catch((err) =>
        console.error('Failed to delete cloud memory photo:', err),
      );
    }
  };

  const handleCreatePoll = (input: {
    question: string;
    category: PollCategory;
    allowMultiple: boolean;
    createdById?: string;
    options: { label: string; detail?: string }[];
  }) => {
    const baseStamp = Date.now();
    const newPoll: TripPoll = {
      id: `poll-${baseStamp}-${Math.random().toString(36).slice(2, 6)}`,
      question: input.question,
      category: input.category,
      allowMultiple: input.allowMultiple,
      closed: false,
      createdById: input.createdById,
      createdAt: new Date().toISOString(),
      options: input.options.map((opt, idx) => ({
        id: `opt-${baseStamp}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
        label: opt.label,
        detail: opt.detail,
        voterIds: [],
      })),
    };
    setTripAndSyncMeta((prev) => {
      const creatorName = input.createdById
        ? prev.friends.find((f) => f.id === input.createdById)?.name
        : undefined;
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'poll-created',
        actorFriendIdOverride: input.createdById,
        actorNameOverride: creatorName,
        summary: `Created poll "${newPoll.question}"`,
      });
      return {
        ...prev,
        polls: [newPoll, ...(prev.polls ?? [])],
        activityLog,
      };
    });
  };

  const handleTogglePollVote = (
    pollId: string,
    optionId: string,
    voterId: string,
  ) => {
    setTripAndSyncMeta((prev) => {
      const targetPoll = (prev.polls ?? []).find((p) => p.id === pollId);
      const targetOption = targetPoll?.options.find((o) => o.id === optionId);
      const voterName = prev.friends.find((f) => f.id === voterId)?.name;
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'poll-voted',
        actorFriendIdOverride: voterId,
        actorNameOverride: voterName,
        summary: targetPoll
          ? `Voted on "${targetPoll.question}"`
          : 'Updated poll vote',
        detail: targetOption?.label,
      });
      return {
        ...prev,
        polls: (prev.polls ?? []).map((poll) =>
          poll.id === pollId ? togglePollVote(poll, optionId, voterId) : poll,
        ),
        activityLog,
      };
    });
  };

  const handleAddPollOption = (
    pollId: string,
    label: string,
    detail?: string,
  ) => {
    const optionId = `opt-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).map((poll) =>
        poll.id === pollId
          ? addOptionToPoll(poll, optionId, label, detail)
          : poll,
      ),
    }));
  };

  const handleRemovePollOption = (pollId: string, optionId: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).map((poll) =>
        poll.id === pollId ? removeOptionFromPoll(poll, optionId) : poll,
      ),
    }));
  };

  const handleTogglePollClosed = (pollId: string) => {
    setTripAndSyncMeta((prev) => {
      const targetPoll = (prev.polls ?? []).find((p) => p.id === pollId);
      const { activityLog } = buildActivityAppend(prev, {
        kind: 'poll-closed',
        summary: targetPoll
          ? `${targetPoll.closed ? 'Reopened' : 'Closed'} poll "${targetPoll.question}"`
          : 'Updated poll status',
      });
      return {
        ...prev,
        polls: (prev.polls ?? []).map((poll) =>
          poll.id === pollId ? { ...poll, closed: !poll.closed } : poll,
        ),
        activityLog,
      };
    });
  };

  const handleDeletePoll = (pollId: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).filter((poll) => poll.id !== pollId),
    }));
  };

  const buildTripSnapshotPayload = (prev: TripState): TripUndoPayload => ({
    kind: 'restore-trip-snapshot',
    previousMeta: {
      tripName: prev.tripName,
      currency: prev.currency,
      startDate: prev.startDate,
      endDate: prev.endDate,
      budgetLimitMinor: prev.budgetLimitMinor,
      categoryBudgets: prev.categoryBudgets,
    },
  });

  const handleUpdateTripName = (tripName: string) => {
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: `Renamed trip to "${tripName}"`,
      undoPayload: buildTripSnapshotPayload(trip),
    });
    const nextTrip: TripState = { ...trip, tripName, activityLog };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);
    syncMetadataForCloud(nextTrip);
  };

  const handleUpdateTripDates = (startDate: string, endDate: string) => {
    if (!isValidTripDate(startDate) || !isValidTripDate(endDate) || endDate < startDate) {
      return;
    }
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: `Updated trip dates (${startDate} – ${endDate})`,
      undoPayload: buildTripSnapshotPayload(trip),
    });
    const nextTrip: TripState = {
      ...trip,
      startDate,
      endDate,
      expenses: syncRecurringExpenses(
        trip.expenses,
        trip.recurringExpenses ?? [],
        startDate,
        endDate,
      ),
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);
    syncMetadataForCloud(nextTrip);
  };

  const handleUpdateBudgetLimit = (
    limitMinor?: number,
    nextCategoryBudgets?: Partial<Record<Expense['category'], number>>,
  ) => {
    const sanitized = sanitizeBudgetLimitMinor(limitMinor);
    const sanitizedCategories = sanitizeCategoryBudgets(nextCategoryBudgets);
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: sanitized
        ? `Set budget target to ${formatMinorUnits(sanitized, trip.currency)}`
        : sanitizedCategories
          ? 'Updated category budget caps'
          : 'Cleared trip budget targets',
      undoPayload: buildTripSnapshotPayload(trip),
    });
    const nextTrip: TripState = {
      ...trip,
      budgetLimitMinor: sanitized,
      categoryBudgets: sanitizedCategories,
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);
    syncMetadataForCloud(nextTrip);
  };

  const handleChangeCurrency = (currency: CurrencyCode) => {
    const { entry, activityLog } = buildActivityAppend(trip, {
      kind: 'trip-updated',
      summary: `Changed trip currency to ${currency}`,
      undoPayload: buildTripSnapshotPayload(trip),
    });
    const nextTrip: TripState = {
      ...trip,
      currency,
      activityLog,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    showUndoToast(entry);
    syncMetadataForCloud(nextTrip);
  };

  const handleSaveSplitPreset = (presetInput: Omit<SplitPreset, 'id'>) => {
    const newPreset: SplitPreset = {
      ...presetInput,
      id: `preset-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    };
    const nextPresets = normalizeSplitPresets(
      [newPreset, ...(trip.splitPresets ?? [])],
      trip.friends,
    );
    const nextTrip: TripState = {
      ...trip,
      splitPresets: nextPresets,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    syncMetadataForCloud(nextTrip);
  };

  const handleDeleteSplitPreset = (presetId: string) => {
    const nextPresets = (trip.splitPresets ?? []).filter((p) => p.id !== presetId);
    const nextTrip: TripState = {
      ...trip,
      splitPresets: nextPresets,
    };
    setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
    syncMetadataForCloud(nextTrip);
  };

  useEffect(() => {
    const anyModalOpen =
      modalOpen ||
      csvImportOpen ||
      tripManagerOpen ||
      commandPaletteOpen ||
      cloudSyncOpen ||
      converterOpen ||
      pdfModalOpen ||
      recapOpen ||
      shortcutsOpen ||
      Boolean(payQrTransfer) ||
      Boolean(settlementModalTarget);

    const handleKeyDown = (e: KeyboardEvent) => {
      if (isCommandPaletteShortcut(e)) {
        e.preventDefault();
        setCommandPaletteOpen((prev) => !prev);
        return;
      }
      if (anyModalOpen) return;
      if (shouldIgnoreKeyboardShortcut(e, e.target)) return;

      const key = e.key;
      if (key === '?') {
        e.preventDefault();
        setShortcutsOpen(true);
        return;
      }
      if (key === '/') {
        e.preventDefault();
        setActiveView('ledger');
        setTimeout(() => {
          document.getElementById('receipt-search')?.focus();
        }, 40);
        return;
      }
      const lower = key.toLowerCase();
      if (lower === 'n' && !isTripLocked && trip.friends.length > 0) {
        e.preventDefault();
        setAutoStartCamera(false);
        setEditingExpense(null);
        setEditingRecurring(null);
        setQuickDraft(null);
        setInitialSchedule('once');
        setModalOpen(true);
        return;
      }
      if (lower === 's' && !isTripLocked && trip.friends.length > 0) {
        e.preventDefault();
        setEditingExpense(null);
        setEditingRecurring(null);
        setQuickDraft(null);
        setInitialSchedule('once');
        setAutoStartCamera(true);
        setModalOpen(true);
        return;
      }
      if (lower === 'q' && !isTripLocked) {
        e.preventDefault();
        setActiveView('ledger');
        setTimeout(() => {
          const el = document.querySelector<HTMLInputElement>(
            '[data-testid="quick-expense-input"]',
          );
          el?.focus();
        }, 40);
        return;
      }
      if (lower === 'r') {
        e.preventDefault();
        setRecapOpen(true);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    modalOpen,
    csvImportOpen,
    tripManagerOpen,
    commandPaletteOpen,
    cloudSyncOpen,
    converterOpen,
    pdfModalOpen,
    recapOpen,
    shortcutsOpen,
    payQrTransfer,
    settlementModalTarget,
    isTripLocked,
    trip.friends.length,
  ]);

  const handleUndoActivity = (activityId: string) => {
    if (isTripLocked) return;
    const entry = (trip.activityLog ?? []).find((item) => item.id === activityId);
    if (!entry || !entry.undoPayload || entry.undoneAt) return;

    const payload = entry.undoPayload;
    const nextActivityLog = markActivityUndone(trip.activityLog, activityId);

    if (payload.kind === 'restore-deleted-expense') {
      const restoredExpense: Expense = {
        ...payload.expense,
        authorUid:
          activeCloudTripId && user ? user.uid : payload.expense.authorUid,
      };
      const alreadyExists = trip.expenses.some((e) => e.id === restoredExpense.id);
      const nextTrip: TripState = {
        ...trip,
        expenses: alreadyExists
          ? trip.expenses
          : [restoredExpense, ...trip.expenses],
        activityLog: nextActivityLog,
      };
      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      if (activeCloudTripId && user) {
        if (!alreadyExists) {
          void syncCloudExpenseSave(
            activeCloudTripId,
            user.uid,
            restoredExpense,
            true,
          ).catch((err) => console.error('Failed to undo deleted expense:', err));
        }
        syncMetadataForCloud(nextTrip);
      }
    } else if (payload.kind === 'revert-edited-expense') {
      const currentMatch = trip.expenses.find(
        (e) => e.id === payload.currentExpenseId,
      );
      const revertedExpense: Expense = {
        ...payload.previousExpense,
        authorUid:
          currentMatch?.authorUid ??
          payload.previousExpense.authorUid ??
          user?.uid,
        comments: payload.previousExpense.comments ?? currentMatch?.comments,
      };
      const nextTrip: TripState = {
        ...trip,
        expenses: currentMatch
          ? trip.expenses.map((e) =>
              e.id === revertedExpense.id ? revertedExpense : e,
            )
          : [revertedExpense, ...trip.expenses],
        activityLog: nextActivityLog,
      };
      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      if (activeCloudTripId && user) {
        void syncCloudExpenseSave(
          activeCloudTripId,
          user.uid,
          revertedExpense,
          !currentMatch,
        ).catch((err) => console.error('Failed to undo expense edit:', err));
        syncMetadataForCloud(nextTrip);
      }
    } else if (payload.kind === 'remove-added-expense') {
      const nextTrip: TripState = {
        ...trip,
        expenses: trip.expenses.filter((e) => e.id !== payload.expenseId),
        activityLog: nextActivityLog,
      };
      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      if (activeCloudTripId) {
        void syncCloudExpenseDelete(activeCloudTripId, payload.expenseId).catch(
          (err) => console.error('Failed to undo added expense:', err),
        );
        syncMetadataForCloud(nextTrip);
      }
    } else if (payload.kind === 'restore-trip-snapshot') {
      const prevMeta = payload.previousMeta;
      const nextStart = prevMeta.startDate ?? tripDates.startDate;
      const nextEnd = prevMeta.endDate ?? tripDates.endDate;
      const nextTrip: TripState = {
        ...trip,
        tripName: prevMeta.tripName,
        currency: prevMeta.currency,
        startDate: prevMeta.startDate,
        endDate: prevMeta.endDate,
        budgetLimitMinor: prevMeta.budgetLimitMinor,
        categoryBudgets: prevMeta.categoryBudgets,
        expenses: syncRecurringExpenses(
          trip.expenses,
          trip.recurringExpenses ?? [],
          nextStart,
          nextEnd,
        ),
        activityLog: nextActivityLog,
      };
      setLibrary((prevLib) => updateActiveTrip(prevLib, () => nextTrip));
      syncMetadataForCloud(nextTrip);
    }

    if (lastUndoableEntry?.id === activityId) {
      dismissUndoToast();
    }
  };

  const clearActiveModals = () => {
    setModalOpen(false);
    setCsvImportOpen(false);
    setCommandPaletteOpen(false);
    setAutoStartCamera(false);
    setEditingExpense(null);
    setEditingRecurring(null);
    setQuickDraft(null);
    setSettlementModalTarget(null);
    setPayQrTransfer(null);
    setPdfModalOpen(false);
  };

  const handleSwitchTrip = (tripId: string) => {
    clearActiveModals();
    setLibrary((prev) => switchActiveTrip(prev, tripId));
  };

  const handleCreateTrip = (input: CreateTripInput) => {
    clearActiveModals();
    const newTrip = createNewTripState(input, todayStr);
    setLibrary((prev) => addTripToLibrary(prev, newTrip).library);
    setActiveView('ledger');
  };

  const handleCreateFromTemplate = (templateTrip: TripState) => {
    clearActiveModals();
    setLibrary((prev) => addTripToLibrary(prev, templateTrip).library);
    setActiveView('ledger');
  };

  const openTripManagerTab = (tab: TripManagerTab) => {
    setTripManagerInitialTab(tab);
    setTripManagerOpen(true);
  };

  const handleAddSampleTrip = () => {
    clearActiveModals();
    setLibrary((prev) => addTripToLibrary(prev, createDemoTrip()).library);
    setActiveView('ledger');
  };

  const handleDuplicateTrip = (tripId: string) => {
    clearActiveModals();
    setLibrary((prev) => duplicateTripInLibrary(prev, tripId)?.library ?? prev);
  };

  const handleDeleteTrip = (tripId: string) => {
    clearActiveModals();
    const target = library.trips.find((t) => t.id === tripId);
    if (target?.syncMode === 'cloud' && target.cloudTripId && user) {
      void leaveOrDeleteCloudTrip(user, target).catch((err) =>
        console.error('Failed to leave/delete cloud trip:', err),
      );
    }
    setLibrary((prev) => deleteTripFromLibrary(prev, tripId));
  };

  const handleImportTrips = (importedTrips: TripState[]) => {
    clearActiveModals();
    setLibrary((prev) => importTripsIntoLibrary(prev, importedTrips).library);
  };

  // Cloud Sync & Invite modal actions
  const handleSignIn = async () => {
    await signInWithGoogle();
  };

  const handleSignOut = async () => {
    await signOutUser();
  };

  const handlePublishActiveTrip = async () => {
    if (!user) throw new Error('Sign in with Google first.');
    const cloudEntry = await publishLocalTripToCloud(user, activeTripEntry);
    setLibrary((prev) => {
      const filtered = prev.trips.filter(
        (t) => t.id !== activeTripEntry.id && t.cloudTripId !== cloudEntry.cloudTripId,
      );
      return {
        ...prev,
        activeTripId: cloudEntry.id,
        trips: [cloudEntry, ...filtered],
      };
    });
  };

  const handleRotateInvite = async (entry: TripLibraryEntry) => {
    if (!user || !entry.cloudTripId) return;
    const nextCode = await rotateCloudInviteCode(
      entry.cloudTripId,
      user.uid,
      entry.trip.tripName,
      entry.inviteCode,
    );
    setLibrary((prev) => ({
      ...prev,
      trips: prev.trips.map((t) =>
        t.id === entry.id ? { ...t, inviteCode: nextCode } : t,
      ),
    }));
  };

  const handleJoinByInvite = async (rawInput: string) => {
    if (!user) throw new Error('Sign in with Google to join a shared trip.');
    const { tripId } = await joinCloudTripByInvite(user, rawInput);
    setPendingInviteRaw(null);
    setLibrary((prev) => {
      const existing = prev.trips.find((t) => t.cloudTripId === tripId);
      if (existing) {
        return switchActiveTrip(prev, existing.id);
      }
      return prev;
    });
  };

  const handleOpenCloudTrip = (cloudTripId: string) => {
    clearActiveModals();
    setLibrary((prev) => {
      const match = prev.trips.find(
        (t) => t.cloudTripId === cloudTripId || t.id === cloudTripId,
      );
      return match ? switchActiveTrip(prev, match.id) : prev;
    });
  };

  const handleLeaveOrDeleteCloudTrip = async (entry: TripLibraryEntry) => {
    if (!user) return;
    await leaveOrDeleteCloudTrip(user, entry);
    setLibrary((prev) => deleteTripFromLibrary(prev, entry.id));
  };

  const handleExportCsv = () => {
    const csv = buildExpensesCsv(trip);
    const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildCsvFilename(trip.tripName);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const commandItems: CommandItem[] = [
    {
      id: 'nav-ledger',
      category: 'Navigate',
      label: 'Ledger & Splits',
      subtitle: 'Receipts, balances, and minimum transfers',
      keywords: ['home', 'expenses', 'balances', 'settle'],
      onSelect: () => setActiveView('ledger'),
    },
    {
      id: 'nav-map',
      category: 'Navigate',
      label: 'Trip Map',
      subtitle: 'Pinned receipts, itinerary stops, and route',
      keywords: ['geo', 'leaflet', 'pins', 'cities'],
      onSelect: () => setActiveView('map'),
    },
    {
      id: 'nav-itinerary',
      category: 'Navigate',
      label: 'Itinerary Planner',
      subtitle: 'Day-by-day schedule, budgets, and photos',
      keywords: ['timeline', 'days', 'stops', 'schedule'],
      onSelect: () => setActiveView('timeline'),
    },
    {
      id: 'nav-packing',
      category: 'Navigate',
      label: 'Packing & Prep',
      subtitle: 'Shared packing list and assignments',
      keywords: ['checklist', 'todo'],
      onSelect: () => setActiveView('packing'),
    },
    {
      id: 'nav-polls',
      category: 'Navigate',
      label: 'Group Polls',
      subtitle: 'Vote on restaurants, activities, and dates',
      keywords: ['vote', 'decide'],
      onSelect: () => setActiveView('polls'),
    },
    {
      id: 'nav-activity',
      category: 'Navigate',
      label: 'Activity Feed',
      subtitle: 'Recent trip edits and undo history',
      keywords: ['log', 'history', 'undo'],
      onSelect: () => setActiveView('activity'),
    },
    {
      id: 'act-add-expense',
      category: 'Actions',
      label: 'Add Expense',
      subtitle: 'Log a new shared receipt',
      shortcut: 'N',
      keywords: ['new', 'receipt', 'split'],
      disabled: isTripLocked || trip.friends.length === 0,
      onSelect: handleOpenAddExpense,
    },
    {
      id: 'act-scan-receipt',
      category: 'Actions',
      label: 'Scan Receipt Photo',
      subtitle: 'Auto-extract items, currency, and location',
      shortcut: 'S',
      keywords: ['camera', 'ocr', 'ai'],
      disabled: isTripLocked || trip.friends.length === 0,
      onSelect: handleOpenScanExpense,
    },
    {
      id: 'act-import-csv',
      category: 'Actions',
      label: 'Import Bank or Card CSV',
      subtitle: 'Bulk import statement rows with duplicate checks',
      keywords: ['upload', 'bulk', 'statement'],
      disabled: isTripLocked || trip.friends.length === 0,
      onSelect: () => setCsvImportOpen(true),
    },
    {
      id: 'act-cross-trip',
      category: 'Actions',
      label: 'Who Owes Me Dashboard',
      subtitle: 'Consolidated net balances across all trips',
      keywords: ['cross-trip', 'owes', 'owed', 'balances'],
      onSelect: () => openTripManagerTab('balances'),
    },
    {
      id: 'act-yearly-spend',
      category: 'Actions',
      label: 'Yearly Spend Summary',
      subtitle: 'Monthly spending chart across all saved trips',
      keywords: ['yearly', 'annual', 'chart', 'summary', 'cross-trip', 'spend'],
      onSelect: () => openTripManagerTab('yearly'),
    },
    {
      id: 'act-templates',
      category: 'Actions',
      label: 'New Trip from Template',
      subtitle: 'Road Trip, Beach Villa, City Break, or Ski Weekend',
      keywords: ['starter', 'preset', 'create'],
      onSelect: () => openTripManagerTab('templates'),
    },
    {
      id: 'act-fx',
      category: 'Actions',
      label: 'FX Currency Converter',
      subtitle: 'Convert amounts with live rates',
      keywords: ['exchange', 'rate', 'currency'],
      onSelect: () => {
        setConverterTab('converter');
        setConverterOpen(true);
      },
    },
    {
      id: 'act-fx-volatility',
      category: 'Actions',
      label: 'FX Volatility Alert',
      subtitle: fxVolatilityReport
        ? fxVolatilityReport.headline
        : 'Compare booking vs settlement exchange rates',
      keywords: ['fx', 'volatility', 'shift', 'drift', 'booking', 'settlement', 'rate'],
      onSelect: () => {
        setConverterTab('volatility');
        setConverterOpen(true);
      },
    },
    {
      id: 'act-recap',
      category: 'Actions',
      label: 'Trip Wrap-Up Recap Card',
      subtitle: 'Shareable highlights and final balances',
      shortcut: 'R',
      keywords: ['summary', 'share'],
      onSelect: () => setRecapOpen(true),
    },
    {
      id: 'act-export-csv',
      category: 'Actions',
      label: 'Export Ledger CSV',
      subtitle: 'Download current trip receipts as spreadsheet',
      keywords: ['download', 'spreadsheet'],
      disabled: trip.expenses.length === 0,
      onSelect: handleExportCsv,
    },
    {
      id: 'act-export-pdf',
      category: 'Actions',
      label: 'Export Trip PDF Report',
      subtitle: 'Print-ready balances, transfers, and receipts',
      keywords: ['print', 'report'],
      onSelect: () => setPdfModalOpen(true),
    },
    {
      id: 'act-cloud',
      category: 'Actions',
      label: 'Cloud Sync & Sharing',
      subtitle: 'Sign in, publish, or join a shared trip',
      keywords: ['firebase', 'invite', 'share'],
      onSelect: () => setCloudSyncOpen(true),
    },
    {
      id: 'act-custom-categories',
      category: 'Actions',
      label: 'Manage Custom Categories',
      subtitle: 'Add icon-and-color labels for receipts',
      keywords: ['category', 'icons', 'colors', 'labels'],
      onSelect: () => setCustomCategoriesOpen(true),
    },
    {
      id: 'act-cash-pool',
      category: 'Actions',
      label: 'Shared Cash Pool (Kitty)',
      subtitle:
        cashPoolSummary.entryCount > 0
          ? `Balance ${formatMinorUnits(cashPoolSummary.balanceRemainingMinor, trip.currency)} · ${cashPoolSummary.entryCount} entries`
          : 'Track pooled cash deposits and drawdowns',
      keywords: ['cash', 'pool', 'kitty', 'deposit', 'drawdown', 'refund'],
      onSelect: () => setCashPoolOpen(true),
    },
    {
      id: 'act-photo-gallery',
      category: 'Actions',
      label: 'Trip Photo Gallery',
      subtitle: `${unifiedPhotoCount} ${unifiedPhotoCount === 1 ? 'photo' : 'photos'} across receipts, proofs, and memories`,
      keywords: ['gallery', 'photos', 'receipts', 'memories', 'proofs'],
      onSelect: () => setPhotoGalleryOpen(true),
    },
    {
      id: 'act-pocket-sheet',
      category: 'Actions',
      label: 'Printable Pocket Itinerary',
      subtitle: 'Open compact booking sheet and schedule for printing',
      keywords: ['print', 'pocket', 'itinerary', 'booking', 'sheet', 'pdf'],
      onSelect: () => setPocketSheetOpen(true),
    },
    {
      id: 'act-export-ics',
      category: 'Actions',
      label: 'Export Itinerary (.ics)',
      subtitle: 'Download stops and times for Apple, Google, or Outlook Calendar',
      keywords: ['ics', 'calendar', 'export', 'itinerary', 'apple', 'google', 'outlook'],
      onSelect: () => {
        const ics = buildItineraryIcs(trip, tripDates.startDate, tripDates.endDate);
        downloadIcsFile(ics, buildIcsFilename(trip.tripName));
      },
    },
    {
      id: 'act-pre-lock-audit',
      category: 'Actions',
      label: 'Pre-Lock Trip Audit',
      subtitle:
        preLockAuditReport.totalIssueCount > 0
          ? `${preLockAuditReport.totalIssueCount} ${preLockAuditReport.totalIssueCount === 1 ? 'item' : 'items'} to review before locking`
          : 'All checks clear — ready to lock trip',
      keywords: ['audit', 'lock', 'duplicate', 'unsplit', 'check', 'verify'],
      onSelect: () => setPreLockAuditOpen(true),
    },
    {
      id: 'act-toggle-theme',
      category: 'Actions',
      label: isDark ? 'Switch to Light Mode' : 'Switch to Dark Mode',
      subtitle: isDark
        ? 'Bright daytime theme for daylight viewing'
        : 'Low-glare dark theme for flights and night use',
      keywords: ['dark', 'light', 'theme', 'night', 'flight'],
      onSelect: handleToggleTheme,
    },
    ...library.trips.map<CommandItem>((entry) => ({
      id: `trip-${entry.id}`,
      category: 'Trips',
      label: entry.trip.tripName,
      subtitle:
        entry.id === library.activeTripId
          ? `Active trip · ${entry.trip.currency}`
          : `Switch trip · ${entry.trip.currency}`,
      keywords: [entry.trip.currency, entry.trip.isLocked ? 'locked' : 'open'],
      onSelect: () => handleSwitchTrip(entry.id),
    })),
    ...trip.expenses
      .filter((exp) => !exp.isSettlement && !exp.recurringId)
      .slice(0, 12)
      .map<CommandItem>((exp) => ({
        id: `receipt-${exp.id}`,
        category: 'Receipts',
        label: exp.description,
        subtitle: `${formatMinorUnits(exp.amountMinor, trip.currency)} · ${exp.date}`,
        keywords: [exp.category, exp.location?.city ?? ''],
        onSelect: () => {
          setActiveView('ledger');
          if (!isTripLocked) {
            handleEditExpense(exp);
          }
        },
      })),
    ...(trip.milestones ?? []).slice(0, 10).map<CommandItem>((ms) => ({
      id: `stop-${ms.id}`,
      category: 'Itinerary',
      label: ms.title,
      subtitle: `${ms.date}${ms.location ? ` · ${ms.location}` : ''}`,
      keywords: [ms.city ?? '', ms.kind],
      onSelect: () => {
        setFocusItineraryDate(ms.date);
        setActiveView('timeline');
      },
    })),
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col print:block print:min-h-0 print:bg-white">
      <div className="print:hidden">
        <TopBar
          activeView={activeView}
          onSelectView={setActiveView}
          onOpenAddExpense={handleOpenAddExpense}
          onOpenCommandPalette={() => setCommandPaletteOpen(true)}
          onOpenShortcuts={() => setShortcutsOpen(true)}
          isDark={isDark}
          onToggleTheme={handleToggleTheme}
          disabledAdd={isTripLocked || trip.friends.length === 0}
        />
      </div>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 print:hidden">
        <TripHeader
          tripName={trip.tripName}
          currency={trip.currency}
          startDate={tripDates.startDate}
          endDate={tripDates.endDate}
          budgetLimitMinor={trip.budgetLimitMinor}
          categoryBudgets={trip.categoryBudgets}
          categoryBreakdown={categoryBreakdown}
          todayIso={todayStr}
          friendCount={trip.friends.length}
          friends={trip.friends}
          myFriendId={myFriendId}
          currentUserUid={user?.uid}
          memberProfiles={trip.memberProfiles}
          receiptCount={tripReceiptCount}
          totalSpendMinor={totalSpendMinor}
          refundTotalMinor={refundTotalMinor}
          spendingTrend={spendingTrend}
          transferCount={transfers.length}
          trips={library.trips}
          activeTripId={library.activeTripId}
          isCloudSynced={
            activeTripEntry.syncMode === 'cloud' && Boolean(activeTripEntry.cloudTripId)
          }
          isSignedIn={Boolean(user)}
          onClaimFriend={handleClaimFriend}
          onSwitchTrip={handleSwitchTrip}
          onOpenTripManager={() => openTripManagerTab('trips')}
          onOpenCloudSync={() => setCloudSyncOpen(true)}
          onUpdateTripName={handleUpdateTripName}
          onUpdateTripDates={handleUpdateTripDates}
          onUpdateBudgetLimit={handleUpdateBudgetLimit}
          onChangeCurrency={handleChangeCurrency}
          onOpenConverter={() => {
            setConverterTab('converter');
            setConverterOpen(true);
          }}
          onOpenVolatility={() => {
            setConverterTab('volatility');
            setConverterOpen(true);
          }}
          fxVolatilityReport={fxVolatilityReport}
          onOpenRecap={() => setRecapOpen(true)}
          isLocked={isTripLocked}
          lockedAt={trip.lockedAt}
          lockedByName={trip.lockedByName}
          canUnlockTrip={canUnlockTrip}
          onLockTrip={handleLockTrip}
          onOpenPreLockAudit={() => setPreLockAuditOpen(true)}
          onUnlockTrip={handleUnlockTrip}
        />

        {/* Workspace View Switcher Tabs */}
        <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-3">
          <div
            role="tablist"
            aria-label="Trip workspace view"
            className="flex max-w-full flex-wrap items-center gap-1 rounded-lg bg-slate-200/70 p-1 sm:inline-flex"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'ledger'}
              data-testid="view-tab-ledger"
              onClick={() => setActiveView('ledger')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'ledger'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <LayoutGrid className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Ledger &amp; Splits</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'map'}
              data-testid="view-tab-map"
              onClick={() => setActiveView('map')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'map'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapPin className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Trip Map</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'timeline'}
              data-testid="view-tab-timeline"
              onClick={() => setActiveView('timeline')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'timeline'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CalendarRange className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Itinerary</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'packing'}
              data-testid="view-tab-packing"
              onClick={() => setActiveView('packing')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'packing'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <CheckSquare className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span className="tabular-nums">
                Packing &amp; Prep
                {checklistStats.pending > 0 ? ` (${checklistStats.pending})` : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'polls'}
              data-testid="view-tab-polls"
              onClick={() => setActiveView('polls')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'polls'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Vote className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span className="tabular-nums">
                Group Polls
                {(trip.polls?.length ?? 0) > 0 ? ` (${trip.polls?.length})` : ''}
              </span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={activeView === 'activity'}
              data-testid="view-tab-activity"
              onClick={() => setActiveView('activity')}
              className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 sm:px-3.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeView === 'activity'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <History className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span className="tabular-nums">
                Activity
                {(trip.activityLog?.length ?? 0) > 0
                  ? ` (${trip.activityLog?.length})`
                  : ''}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <TimezoneClockWidget
              homeTz={homeTz}
              destTz={activeDestTz}
              use24Hour={use24HourClock}
              onChangeHomeTz={handleChangeHomeTz}
              onChangeDestTz={handleChangeDestTz}
              onToggle24Hour={handleToggle24HourClock}
            />

            <button
              type="button"
              data-testid="open-cash-pool-button"
              onClick={() => setCashPoolOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Banknote className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
              <span>Cash Pool</span>
              {cashPoolSummary.entryCount > 0 && (
                <span
                  className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
                    cashPoolSummary.isOverdrawn
                      ? 'bg-amber-100 text-amber-800'
                      : 'bg-emerald-50 text-emerald-700'
                  }`}
                >
                  {formatMinorUnits(cashPoolSummary.balanceRemainingMinor, trip.currency)}
                </span>
              )}
            </button>

            <button
              type="button"
              data-testid="open-photo-gallery-button"
              onClick={() => setPhotoGalleryOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Images className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
              <span>Photos</span>
              {unifiedPhotoCount > 0 && (
                <span className="rounded bg-slate-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-slate-700 tabular-nums">
                  {unifiedPhotoCount}
                </span>
              )}
            </button>
          </div>
        </div>

        {activeView === 'map' ? (
          <div className="mt-5">
            <TripMapView
              expenses={trip.expenses}
              milestones={trip.milestones ?? []}
              friends={trip.friends}
              myFriendId={myFriendId}
              currency={trip.currency}
              isLocked={isTripLocked}
              initialCityFilter={mapInitialCity}
              onClearInitialCity={() => setMapInitialCity(null)}
              onEditExpense={handleEditExpense}
              onOpenAddExpense={handleOpenAddExpense}
              onFilterCityInLedger={(cityKey) => {
                setLedgerCityFilter(cityKey);
                setActiveView('ledger');
              }}
              onOpenItineraryDay={(dateIso) => {
                setFocusItineraryDate(dateIso);
                setActiveView('timeline');
              }}
            />
          </div>
        ) : activeView === 'timeline' ? (
          <div className="mt-5">
            <TripTimelineView
              trip={trip}
              tripStartDate={tripDates.startDate}
              tripEndDate={tripDates.endDate}
              friends={trip.friends}
              currency={trip.currency}
              isLocked={isTripLocked}
              focusDate={focusItineraryDate}
              onClearFocusDate={() => setFocusItineraryDate(null)}
              onAddMilestone={handleAddMilestone}
              onUpdateMilestone={handleUpdateMilestone}
              onDeleteMilestone={handleDeleteMilestone}
              onLogMilestoneAsExpense={handleLogMilestoneAsExpense}
              onViewCityOnMap={(cityKey) => {
                setMapInitialCity(cityKey);
                setActiveView('map');
              }}
              onAddMemoryPhoto={handleAddMemoryPhoto}
              onDeleteMemoryPhoto={handleDeleteMemoryPhoto}
              onEditExpense={handleEditExpense}
              onOpenAddExpense={handleOpenAddExpense}
              onOpenPocketSheet={() => setPocketSheetOpen(true)}
            />
          </div>
        ) : activeView === 'packing' ? (
          <div className={`mt-5 ${isTripLocked ? 'pointer-events-none opacity-65' : ''}`}>
            <PackingWorkspace
              items={trip.checklist ?? []}
              friends={trip.friends}
              onAddItem={handleAddChecklistItem}
              onToggleItem={handleToggleChecklistItem}
              onAssignItem={handleAssignChecklistItem}
              onDeleteItem={handleDeleteChecklistItem}
              onClearCompleted={handleClearCompletedChecklist}
            />
          </div>
        ) : activeView === 'polls' ? (
          <div className={`mt-5 ${isTripLocked ? 'pointer-events-none opacity-65' : ''}`}>
            <TripPollsPanel
              polls={trip.polls ?? []}
              friends={trip.friends}
              myFriendId={myFriendId}
              onCreatePoll={handleCreatePoll}
              onToggleVote={handleTogglePollVote}
              onAddOption={handleAddPollOption}
              onRemoveOption={handleRemovePollOption}
              onToggleClosed={handleTogglePollClosed}
              onDeletePoll={handleDeletePoll}
            />
          </div>
        ) : activeView === 'activity' ? (
          <div className="mt-5">
            <ActivityFeedPanel
              entries={trip.activityLog ?? []}
              myFriendId={myFriendId}
              myUid={user?.uid}
              onUndo={isTripLocked ? undefined : handleUndoActivity}
            />
          </div>
        ) : (
          <div className="mt-5 space-y-5">
            {!isTripLocked && (
              <QuickExpenseBar
                friends={trip.friends}
                myFriendId={myFriendId}
                currency={trip.currency}
                todayIso={todayStr}
                onQuickAdd={(expenseData) => handleSaveExpense(expenseData)}
                onReviewDraft={handleReviewQuickDraft}
              />
            )}

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
              <div className="lg:col-span-7">
                <ReceiptsSection
                  expenses={trip.expenses}
                  friends={trip.friends}
                  myFriendId={myFriendId}
                  currency={trip.currency}
                  tripStartDate={tripDates.startDate}
                  tripEndDate={tripDates.endDate}
                  categoryBreakdown={categoryBreakdown}
                  onOpenAddExpense={handleOpenAddExpense}
                  onOpenScanExpense={handleOpenScanExpense}
                  onEditExpense={handleEditExpense}
                  onDeleteExpense={handleDeleteExpense}
                  onDuplicateExpense={handleDuplicateExpense}
                  onBulkTagExpenses={handleBulkTagExpenses}
                  onBulkDeleteExpenses={handleBulkDeleteExpenses}
                  onUpdateExpenseTags={handleUpdateExpenseTags}
                  onAddComment={handleAddComment}
                  onDeleteComment={handleDeleteComment}
                  onEditSettlementProof={handleEditSettlementProof}
                  onExportCsv={handleExportCsv}
                  onOpenImportCsv={() => setCsvImportOpen(true)}
                  onOpenExportPdf={() => setPdfModalOpen(true)}
                  customCategories={trip.customCategories ?? []}
                  onOpenCustomCategories={() => setCustomCategoriesOpen(true)}
                  isLocked={isTripLocked}
                  cityFilter={ledgerCityFilter}
                  onCityFilterChange={setLedgerCityFilter}
                  onViewCityOnMap={(cityKey) => {
                    setMapInitialCity(cityKey);
                    setActiveView('map');
                  }}
                  dismissedAlertIds={dismissedAlertsMap[activeTripEntry.id] ?? []}
                  onDismissAlert={(alertId) => {
                    setDismissedAlertsMap((prev) => {
                      const current = prev[activeTripEntry.id] ?? [];
                      if (current.includes(alertId)) return prev;
                      const next = {
                        ...prev,
                        [activeTripEntry.id]: [...current, alertId].slice(-100),
                      };
                      try {
                        window.localStorage.setItem(
                          'wayfare-split:dismissed-alerts-v1',
                          JSON.stringify(next),
                        );
                      } catch {
                        // Ignore storage quota errors
                      }
                      return next;
                    });
                  }}
                />
              </div>

              <div className="space-y-6 lg:col-span-5">
                <TransfersPanel
                  transfers={transfers}
                  rawIous={rawIous}
                  friends={trip.friends}
                  tripName={trip.tripName}
                  hasExpenses={tripReceiptCount > 0}
                  currency={trip.currency}
                  summaryText={summaryText}
                  isLocked={isTripLocked}
                  onMarkPaid={handleMarkPaid}
                  onOpenPayQr={setPayQrTransfer}
                  cashPoolEntryCount={cashPoolSummary.entryCount}
                  cashPoolBalanceMinor={cashPoolSummary.balanceRemainingMinor}
                  includeCashPool={includeCashPoolInSettlement}
                  onToggleIncludeCashPool={handleToggleIncludeCashPool}
                  cashPoolCustodianId={effectiveCashPoolCustodianId}
                  onChangeCashPoolCustodian={handleChangeCashPoolCustodian}
                />

                <BalancesPanel
                  balances={balances}
                  friends={trip.friends}
                  currency={trip.currency}
                  selectedFriendId={effectiveSelectedFriendId}
                  myFriendId={myFriendId}
                  currentUserUid={user?.uid}
                  memberProfiles={trip.memberProfiles}
                  isLocked={isTripLocked}
                  onSelectFriend={setSelectedFriendId}
                  onClaimFriend={handleClaimFriend}
                  onUpdateFriendHandles={handleUpdateFriendPaymentHandles}
                  onAddFriend={handleAddFriend}
                  onRemoveFriend={handleRemoveFriend}
                />

                <LedgerInsightsDrawer
                  summary={travelerSummary}
                  selectedFriendId={effectiveSelectedFriendId}
                  myFriendId={myFriendId}
                  onSelectFriend={setSelectedFriendId}
                  recurringExpenses={recurringExpenses}
                  friends={trip.friends}
                  currency={trip.currency}
                  tripStartDate={tripDates.startDate}
                  tripEndDate={tripDates.endDate}
                  isLocked={isTripLocked}
                  onUpdateFriendBudgetCap={handleUpdateFriendBudgetCap}
                  onUpdateFriendStayDates={handleUpdateFriendStayDates}
                  onOpenStatement={setStatementFriendId}
                  onOpenAddRecurring={handleOpenAddRecurring}
                  onEditRecurring={handleEditRecurring}
                  onToggleRecurring={handleToggleRecurring}
                  onDeleteRecurring={handleDeleteRecurring}
                  onRestoreSkipped={handleRestoreSkippedRecurring}
                />

                <RecentActivityPreview
                  entries={trip.activityLog ?? []}
                  myFriendId={myFriendId}
                  myUid={user?.uid}
                  onUndo={isTripLocked ? undefined : handleUndoActivity}
                  onViewAll={() => setActiveView('activity')}
                />
              </div>
            </div>
          </div>
        )}
      </main>

      <TripManagerModal
        isOpen={tripManagerOpen}
        initialTab={tripManagerInitialTab}
        library={library}
        currentUserUid={user?.uid}
        onClose={() => setTripManagerOpen(false)}
        onSwitchTrip={handleSwitchTrip}
        onCreateTrip={handleCreateTrip}
        onCreateFromTemplate={handleCreateFromTemplate}
        onAddSampleTrip={handleAddSampleTrip}
        onDuplicateTrip={handleDuplicateTrip}
        onDeleteTrip={handleDeleteTrip}
        onImportTrips={handleImportTrips}
      />

      <CommandPalette
        isOpen={commandPaletteOpen}
        items={commandItems}
        onClose={() => setCommandPaletteOpen(false)}
      />

      <CloudShareModal
        isOpen={cloudSyncOpen}
        user={user}
        authReady={authReady}
        activeEntry={activeTripEntry}
        cloudTrips={cloudTrips}
        pendingInviteRaw={pendingInviteRaw}
        myFriendId={myFriendId}
        onClaimFriend={handleClaimFriend}
        onClose={() => setCloudSyncOpen(false)}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onPublishActiveTrip={handlePublishActiveTrip}
        onRotateInvite={handleRotateInvite}
        onJoinByInvite={handleJoinByInvite}
        onOpenCloudTrip={handleOpenCloudTrip}
        onLeaveOrDeleteCloudTrip={handleLeaveOrDeleteCloudTrip}
        onDismissPendingInvite={() => setPendingInviteRaw(null)}
      />

      <ExpenseModal
        isOpen={modalOpen}
        editingExpense={editingExpense}
        editingRecurring={editingRecurring}
        initialSchedule={initialSchedule}
        initialDraft={quickDraft}
        tripStartDate={tripDates.startDate}
        tripEndDate={tripDates.endDate}
        friends={trip.friends}
        myFriendId={myFriendId}
        currency={trip.currency}
        availableTags={availableTags}
        splitPresets={trip.splitPresets ?? []}
        customCategories={trip.customCategories ?? []}
        onManageCustomCategories={() => setCustomCategoriesOpen(true)}
        existingExpenses={trip.expenses}
        autoStartCamera={autoStartCamera}
        onClose={() => {
          setModalOpen(false);
          setAutoStartCamera(false);
          setEditingExpense(null);
          setEditingRecurring(null);
          setQuickDraft(null);
        }}
        onSave={handleSaveExpense}
        onSaveRecurring={handleSaveRecurring}
        onSaveSplitPreset={handleSaveSplitPreset}
        onDeleteSplitPreset={handleDeleteSplitPreset}
      />

      <CustomCategoriesModal
        isOpen={customCategoriesOpen}
        categories={trip.customCategories ?? []}
        isLocked={isTripLocked}
        onClose={() => setCustomCategoriesOpen(false)}
        onSaveCategory={handleSaveCustomCategory}
        onDeleteCategory={handleDeleteCustomCategory}
      />

      <CsvImportModal
        isOpen={csvImportOpen}
        onClose={() => setCsvImportOpen(false)}
        friends={trip.friends}
        defaultPayerId={myFriendId ?? trip.friends[0]?.id ?? ''}
        currency={trip.currency}
        existingExpenses={trip.expenses}
        isLocked={isTripLocked}
        onImportExpenses={handleBulkImportExpenses}
      />

      <CurrencyConverterModal
        isOpen={converterOpen}
        tripCurrency={trip.currency}
        initialTab={converterTab}
        defaultQuoteCurrency={defaultFxQuoteCurrency}
        bookingDate={tripDates.startDate}
        settlementDate={fxSettlementDate}
        totalTripSpendMinor={totalSpendMinor}
        expenses={trip.expenses}
        todayIso={todayStr}
        onVolatilityReportChange={setFxVolatilityReport}
        onClose={() => setConverterOpen(false)}
      />

      <PaymentQrModal
        transfer={payQrTransfer}
        recipient={
          payQrTransfer
            ? trip.friends.find((f) => f.id === payQrTransfer.toId) ?? null
            : null
        }
        tripName={trip.tripName}
        currency={trip.currency}
        onClose={() => setPayQrTransfer(null)}
        onMarkPaid={(tx, preferredMethod) => {
          setPayQrTransfer(null);
          handleMarkPaid(tx, preferredMethod);
        }}
      />

      <SettlementPaymentModal
        target={settlementModalTarget}
        tripName={trip.tripName}
        currency={trip.currency}
        recipientHandles={
          settlementModalTarget
            ? trip.friends.find((f) => f.id === settlementModalTarget.toId)
                ?.paymentHandles
            : undefined
        }
        onOpenPayQr={
          settlementModalTarget
            ? () => {
                const tx: Transfer = {
                  id: `qr-${settlementModalTarget.fromId}-${settlementModalTarget.toId}`,
                  fromId: settlementModalTarget.fromId,
                  fromName: settlementModalTarget.fromName,
                  toId: settlementModalTarget.toId,
                  toName: settlementModalTarget.toName,
                  amountMinor: settlementModalTarget.amountMinor,
                };
                setSettlementModalTarget(null);
                setPayQrTransfer(tx);
              }
            : undefined
        }
        onClose={() => setSettlementModalTarget(null)}
        onConfirm={handleConfirmSettlementPayment}
      />

      <PdfExportModal
        isOpen={pdfModalOpen}
        trip={trip}
        balances={balances}
        transfers={transfers}
        categoryBreakdown={categoryBreakdown}
        onClose={() => setPdfModalOpen(false)}
      />

      <CashPoolModal
        isOpen={cashPoolOpen}
        onClose={() => setCashPoolOpen(false)}
        entries={trip.cashPoolEntries ?? []}
        friends={trip.friends}
        currency={trip.currency}
        defaultDate={todayStr}
        isLocked={isTripLocked}
        onAddEntry={handleAddCashPoolEntry}
        onDeleteEntry={handleDeleteCashPoolEntry}
      />

      <PhotoGalleryModal
        isOpen={photoGalleryOpen}
        onClose={() => setPhotoGalleryOpen(false)}
        expenses={trip.expenses}
        memoryPhotos={trip.memoryPhotos ?? []}
        friends={trip.friends}
        currency={trip.currency}
        tripName={trip.tripName}
      />

      <PocketSheetModal
        isOpen={pocketSheetOpen}
        onClose={() => setPocketSheetOpen(false)}
        trip={trip}
        hasCashPool={cashPoolSummary.entryCount > 0}
        cashPoolBalanceMinor={cashPoolSummary.balanceRemainingMinor}
      />

      <PreLockAuditModal
        isOpen={preLockAuditOpen}
        tripName={trip.tripName}
        report={preLockAuditReport}
        onClose={() => setPreLockAuditOpen(false)}
        onConfirmLock={() => {
          setPreLockAuditOpen(false);
          handleLockTrip();
        }}
        onJumpToIssue={(issue: TripAuditIssue) => {
          setPreLockAuditOpen(false);
          if (issue.actionTarget === 'cash-pool') {
            setCashPoolOpen(true);
          } else if (issue.actionTarget === 'settle-up') {
            setActiveView('ledger');
            window.setTimeout(() => {
              document.getElementById('settle-up')?.scrollIntoView({ behavior: 'smooth' });
            }, 60);
          } else if (issue.actionTarget === 'edit-expense' && issue.expenseId) {
            const target = trip.expenses.find((e) => e.id === issue.expenseId);
            if (target) {
              setActiveView('ledger');
              handleEditExpense(target);
            }
          }
        }}
      />

      <TripRecapModal
        isOpen={recapOpen}
        trip={trip}
        onClose={() => setRecapOpen(false)}
      />

      <TravelerStatementModal
        statement={activeStatement}
        onClose={() => setStatementFriendId(null)}
      />

      <ShortcutsModal
        isOpen={shortcutsOpen}
        onClose={() => setShortcutsOpen(false)}
      />

      <OfflineBanner />

      <UndoToast
        entry={lastUndoableEntry}
        onUndo={handleUndoActivity}
        onDismiss={dismissUndoToast}
      />
    </div>
  );
}
