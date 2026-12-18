import { onAuthStateChanged, type User } from 'firebase/auth';
import { CalendarRange, CheckSquare, LayoutGrid, Vote } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { BalancesPanel } from './components/BalancesPanel';
import { CloudShareModal } from './components/CloudShareModal';
import { CurrencyConverterModal } from './components/CurrencyConverterModal';
import { ExpenseModal } from './components/ExpenseModal';
import { PackingWorkspace } from './components/PackingWorkspace';
import { PdfExportModal } from './components/PdfExportModal';
import { ReceiptsSection } from './components/ReceiptsSection';
import { RecurringExpensesPanel } from './components/RecurringExpensesPanel';
import {
  SettlementPaymentModal,
  buildTargetFromTransfer,
  type SettlementConfirmPayload,
  type SettlementModalTarget,
} from './components/SettlementPaymentModal';
import { TopBar, type WorkspaceView } from './components/TopBar';
import { TransfersPanel } from './components/TransfersPanel';
import { TravelerSpotlightPanel } from './components/TravelerSpotlightPanel';
import { TripHeader } from './components/TripHeader';
import { TripManagerModal } from './components/TripManagerModal';
import { TripPollsPanel } from './components/TripPollsPanel';
import { TripTimelineView } from './components/TripTimelineView';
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
  syncCloudPhotoAdd,
  syncCloudPhotoDelete,
  syncCloudTripMetadata,
  upsertUserProfile,
  type CloudTripSummary,
} from './services/cloudTrips';
import type {
  ChecklistCategory,
  ChecklistItem,
  CurrencyCode,
  Expense,
  PollCategory,
  RecurrenceFrequency,
  RecurringExpense,
  Transfer,
  TripLibraryEntry,
  TripLibraryState,
  TripMemoryPhoto,
  TripMilestone,
  TripPoll,
  TripState,
} from './types/trip';
import {
  computeChecklistStats,
  unassignDeletedFriendFromChecklist,
} from './utils/checklist';
import { sanitizeBudgetLimitMinor } from './utils/budget';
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
  computeTripSpendMinor,
  type DailySpendBaseline,
} from './utils/settlement';
import { buildSettlementDescription } from './utils/settlementProof';
import { collectTripTags, normalizeTagList } from './utils/tags';
import { parseInviteInput } from './utils/cloudInvite';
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

interface StoredDailySnapshot {
  currentDate: string;
  currentTotalMinor: number;
  previousBaseline: DailySpendBaseline | null;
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
  const [modalOpen, setModalOpen] = useState(false);
  const [tripManagerOpen, setTripManagerOpen] = useState(false);
  const [cloudSyncOpen, setCloudSyncOpen] = useState(false);
  const [converterOpen, setConverterOpen] = useState(false);
  const [pdfModalOpen, setPdfModalOpen] = useState(false);
  const [autoStartCamera, setAutoStartCamera] = useState(false);
  const [initialSchedule, setInitialSchedule] = useState<'once' | RecurrenceFrequency>('once');
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [editingRecurring, setEditingRecurring] = useState<RecurringExpense | null>(null);
  const [settlementModalTarget, setSettlementModalTarget] =
    useState<SettlementModalTarget | null>(null);

  const [authReady, setAuthReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [cloudTrips, setCloudTrips] = useState<CloudTripSummary[]>([]);
  const [pendingInviteRaw, setPendingInviteRaw] = useState<string | null>(null);
  const [selectedFriendId, setSelectedFriendId] = useState<string>('');

  const todayStr = getLocalDateString();
  const [previousBaseline] = useState<DailySpendBaseline | null>(() =>
    loadPreviousDayBaseline(todayStr),
  );

  const activeCloudTripId =
    authReady && user && activeTripEntry.syncMode === 'cloud'
      ? activeTripEntry.cloudTripId ?? null
      : null;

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

  const balances = useMemo(
    () => computePersonBalances(trip.friends, trip.expenses),
    [trip.friends, trip.expenses],
  );

  const transfers = useMemo(
    () => computeMinimumTransfers(balances),
    [balances],
  );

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

  const summaryText = useMemo(
    () => buildSettlementSummaryText(trip, balances, transfers),
    [trip, balances, transfers],
  );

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
    setEditingExpense(null);
    setEditingRecurring(null);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleOpenAddRecurring = () => {
    setEditingExpense(null);
    setEditingRecurring(null);
    setInitialSchedule('weekly');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleOpenScanExpense = () => {
    setEditingExpense(null);
    setEditingRecurring(null);
    setInitialSchedule('once');
    setAutoStartCamera(true);
    setModalOpen(true);
  };

  const handleEditRecurring = (rule: RecurringExpense) => {
    setEditingExpense(null);
    setEditingRecurring(rule);
    setInitialSchedule(rule.frequency);
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    if (expense.recurringId) {
      const parentRule = recurringExpenses.find((r) => r.id === expense.recurringId);
      if (parentRule) {
        handleEditRecurring(parentRule);
        return;
      }
    }
    setEditingRecurring(null);
    setEditingExpense(expense);
    setInitialSchedule('once');
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleSaveExpense = (
    expenseData: Omit<Expense, 'id'>,
    existingId?: string,
  ) => {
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

    setTrip((prev) => ({
      ...prev,
      expenses: existingId
        ? prev.expenses.map((exp) => (exp.id === existingId ? savedExpense : exp))
        : [savedExpense, ...prev.expenses],
    }));

    if (activeCloudTripId && user) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        savedExpense,
        !existingId,
      ).catch((err) => console.error('Failed to sync expense save:', err));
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
        return {
          ...prev,
          recurringExpenses: nextRules,
          expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
        };
      });
      return;
    }

    setTrip((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((exp) => exp.id !== expenseId),
    }));

    if (activeCloudTripId) {
      void syncCloudExpenseDelete(activeCloudTripId, expenseId).catch((err) =>
        console.error('Failed to sync expense delete:', err),
      );
    }
  };

  const handleAddFriend = (rawName: string): { ok: boolean; error?: string } => {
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
    setTripAndSyncMeta((prev) => ({
      ...prev,
      friends: [...prev.friends, { id, name }],
    }));
    return { ok: true };
  };

  const handleRemoveFriend = (friendId: string) => {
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
      return {
        ...prev,
        friends: nextFriends,
        recurringExpenses: nextRules,
        checklist: unassignDeletedFriendFromChecklist(prev.checklist ?? [], friendId),
        memoryPhotos: unassignDeletedFriendFromPhotos(
          prev.memoryPhotos ?? [],
          friendId,
        ),
        polls: pruneDeletedFriendFromPolls(prev.polls ?? [], friendId),
        expenses: syncRecurringExpenses(prev.expenses, nextRules, start, end),
      };
    });
  };

  const handleMarkPaid = (transfer: Transfer) => {
    setSettlementModalTarget(buildTargetFromTransfer(transfer, getLocalDateString()));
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

      setTrip((prev) => ({
        ...prev,
        expenses: prev.expenses.map((exp) =>
          exp.id === target.expenseId && updatedSettlement ? updatedSettlement : exp,
        ),
      }));

      if (activeCloudTripId && user && updatedSettlement) {
        void syncCloudExpenseSave(
          activeCloudTripId,
          user.uid,
          updatedSettlement,
          false,
        ).catch((err) => console.error('Failed to sync settlement proof:', err));
      }
      setSettlementModalTarget(null);
      return;
    }

    const id = `settle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newSettlement: Expense = {
      id,
      description: buildSettlementDescription(
        target.fromName,
        target.toName,
        payload.method,
      ),
      amountMinor: target.amountMinor,
      category: 'other',
      paidById: target.fromId,
      participantIds: [target.toId],
      splitMode: 'equal',
      date: payload.date,
      isSettlement: true,
      settlementMethod: payload.method,
      settlementReference: payload.referenceId,
      settlementNote: payload.note,
      photoDataUrl: payload.photoDataUrl,
      authorUid: user?.uid,
    };
    setTrip((prev) => ({
      ...prev,
      expenses: [newSettlement, ...prev.expenses],
    }));
    if (activeCloudTripId && user) {
      void syncCloudExpenseSave(
        activeCloudTripId,
        user.uid,
        newSettlement,
        true,
      ).catch((err) => console.error('Failed to sync settlement creation:', err));
    }
    setSettlementModalTarget(null);
  };

  const handleAddChecklistItem = (input: {
    title: string;
    category: ChecklistCategory;
    assignedToId?: string;
  }) => {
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
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).map((item) =>
        item.id === itemId ? { ...item, completed: !item.completed } : item,
      ),
    }));
  };

  const handleAssignChecklistItem = (itemId: string, assignedToId?: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).map((item) =>
        item.id === itemId ? { ...item, assignedToId } : item,
      ),
    }));
  };

  const handleDeleteChecklistItem = (itemId: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).filter((item) => item.id !== itemId),
    }));
  };

  const handleClearCompletedChecklist = () => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      checklist: (prev.checklist ?? []).filter((item) => !item.completed),
    }));
  };

  const handleAddMilestone = (input: Omit<TripMilestone, 'id'>) => {
    const newMilestone: TripMilestone = {
      ...input,
      id: `ms-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    };
    setTripAndSyncMeta((prev) => ({
      ...prev,
      milestones: [...(prev.milestones ?? []), newMilestone],
    }));
  };

  const handleDeleteMilestone = (milestoneId: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      milestones: (prev.milestones ?? []).filter((m) => m.id !== milestoneId),
      memoryPhotos: pruneDeletedMilestoneFromPhotos(
        prev.memoryPhotos ?? [],
        milestoneId,
      ),
    }));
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
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: [newPoll, ...(prev.polls ?? [])],
    }));
  };

  const handleTogglePollVote = (
    pollId: string,
    optionId: string,
    voterId: string,
  ) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).map((poll) =>
        poll.id === pollId ? togglePollVote(poll, optionId, voterId) : poll,
      ),
    }));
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
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).map((poll) =>
        poll.id === pollId ? { ...poll, closed: !poll.closed } : poll,
      ),
    }));
  };

  const handleDeletePoll = (pollId: string) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      polls: (prev.polls ?? []).filter((poll) => poll.id !== pollId),
    }));
  };

  const handleUpdateTripName = (tripName: string) => {
    setTripAndSyncMeta((prev) => ({ ...prev, tripName }));
  };

  const handleUpdateTripDates = (startDate: string, endDate: string) => {
    if (!isValidTripDate(startDate) || !isValidTripDate(endDate) || endDate < startDate) {
      return;
    }
    setTripAndSyncMeta((prev) => ({
      ...prev,
      startDate,
      endDate,
      expenses: syncRecurringExpenses(
        prev.expenses,
        prev.recurringExpenses ?? [],
        startDate,
        endDate,
      ),
    }));
  };

  const handleUpdateBudgetLimit = (limitMinor?: number) => {
    setTripAndSyncMeta((prev) => ({
      ...prev,
      budgetLimitMinor: sanitizeBudgetLimitMinor(limitMinor),
    }));
  };

  const handleChangeCurrency = (currency: CurrencyCode) => {
    setTripAndSyncMeta((prev) => ({ ...prev, currency }));
  };

  const clearActiveModals = () => {
    setModalOpen(false);
    setAutoStartCamera(false);
    setEditingExpense(null);
    setEditingRecurring(null);
    setSettlementModalTarget(null);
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

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col print:block print:min-h-0 print:bg-white">
      <div className="print:hidden">
        <TopBar
          activeView={activeView}
          onSelectView={setActiveView}
          onOpenAddExpense={handleOpenAddExpense}
          disabledAdd={trip.friends.length === 0}
        />
      </div>

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8 print:hidden">
        <TripHeader
          tripName={trip.tripName}
          currency={trip.currency}
          startDate={tripDates.startDate}
          endDate={tripDates.endDate}
          budgetLimitMinor={trip.budgetLimitMinor}
          friendCount={trip.friends.length}
          receiptCount={tripReceiptCount}
          totalSpendMinor={totalSpendMinor}
          spendingTrend={spendingTrend}
          transferCount={transfers.length}
          trips={library.trips}
          activeTripId={library.activeTripId}
          isCloudSynced={
            activeTripEntry.syncMode === 'cloud' && Boolean(activeTripEntry.cloudTripId)
          }
          isSignedIn={Boolean(user)}
          onSwitchTrip={handleSwitchTrip}
          onOpenTripManager={() => setTripManagerOpen(true)}
          onOpenCloudSync={() => setCloudSyncOpen(true)}
          onUpdateTripName={handleUpdateTripName}
          onUpdateTripDates={handleUpdateTripDates}
          onUpdateBudgetLimit={handleUpdateBudgetLimit}
          onChangeCurrency={handleChangeCurrency}
          onOpenConverter={() => setConverterOpen(true)}
        />

        {/* Workspace View Switcher Tabs */}
        <div className="mt-6 flex items-center justify-between gap-4 border-b border-slate-200 pb-3">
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
              <span>Trip Timeline</span>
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
          </div>
        </div>

        {activeView === 'timeline' ? (
          <div className="mt-5">
            <TripTimelineView
              trip={trip}
              tripStartDate={tripDates.startDate}
              tripEndDate={tripDates.endDate}
              friends={trip.friends}
              currency={trip.currency}
              onAddMilestone={handleAddMilestone}
              onDeleteMilestone={handleDeleteMilestone}
              onAddMemoryPhoto={handleAddMemoryPhoto}
              onDeleteMemoryPhoto={handleDeleteMemoryPhoto}
              onEditExpense={handleEditExpense}
              onOpenAddExpense={handleOpenAddExpense}
            />
          </div>
        ) : activeView === 'packing' ? (
          <div className="mt-5">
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
          <div className="mt-5">
            <TripPollsPanel
              polls={trip.polls ?? []}
              friends={trip.friends}
              onCreatePoll={handleCreatePoll}
              onToggleVote={handleTogglePollVote}
              onAddOption={handleAddPollOption}
              onRemoveOption={handleRemovePollOption}
              onToggleClosed={handleTogglePollClosed}
              onDeletePoll={handleDeletePoll}
            />
          </div>
        ) : (
          <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-7">
              <ReceiptsSection
                expenses={trip.expenses}
                friends={trip.friends}
                currency={trip.currency}
                tripStartDate={tripDates.startDate}
                tripEndDate={tripDates.endDate}
                categoryBreakdown={categoryBreakdown}
                onOpenAddExpense={handleOpenAddExpense}
                onOpenScanExpense={handleOpenScanExpense}
                onEditExpense={handleEditExpense}
                onDeleteExpense={handleDeleteExpense}
                onUpdateExpenseTags={handleUpdateExpenseTags}
                onAddComment={handleAddComment}
                onDeleteComment={handleDeleteComment}
                onEditSettlementProof={handleEditSettlementProof}
                onExportCsv={handleExportCsv}
                onOpenExportPdf={() => setPdfModalOpen(true)}
              />
            </div>

            <div className="space-y-6 lg:col-span-5">
              <TransfersPanel
                transfers={transfers}
                hasExpenses={tripReceiptCount > 0}
                currency={trip.currency}
                summaryText={summaryText}
                onMarkPaid={handleMarkPaid}
              />

              <BalancesPanel
                balances={balances}
                currency={trip.currency}
                selectedFriendId={effectiveSelectedFriendId}
                onSelectFriend={setSelectedFriendId}
                onAddFriend={handleAddFriend}
                onRemoveFriend={handleRemoveFriend}
              />

              <TravelerSpotlightPanel
                summary={travelerSummary}
                selectedFriendId={effectiveSelectedFriendId}
                onSelectFriend={setSelectedFriendId}
                currency={trip.currency}
              />

              <RecurringExpensesPanel
                recurringExpenses={recurringExpenses}
                friends={trip.friends}
                currency={trip.currency}
                tripStartDate={tripDates.startDate}
                tripEndDate={tripDates.endDate}
                onOpenAddRecurring={handleOpenAddRecurring}
                onEditRecurring={handleEditRecurring}
                onToggleRecurring={handleToggleRecurring}
                onDeleteRecurring={handleDeleteRecurring}
                onRestoreSkipped={handleRestoreSkippedRecurring}
              />
            </div>
          </div>
        )}
      </main>

      <TripManagerModal
        isOpen={tripManagerOpen}
        library={library}
        onClose={() => setTripManagerOpen(false)}
        onSwitchTrip={handleSwitchTrip}
        onCreateTrip={handleCreateTrip}
        onAddSampleTrip={handleAddSampleTrip}
        onDuplicateTrip={handleDuplicateTrip}
        onDeleteTrip={handleDeleteTrip}
        onImportTrips={handleImportTrips}
      />

      <CloudShareModal
        isOpen={cloudSyncOpen}
        user={user}
        authReady={authReady}
        activeEntry={activeTripEntry}
        cloudTrips={cloudTrips}
        pendingInviteRaw={pendingInviteRaw}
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
        tripStartDate={tripDates.startDate}
        tripEndDate={tripDates.endDate}
        friends={trip.friends}
        currency={trip.currency}
        availableTags={availableTags}
        autoStartCamera={autoStartCamera}
        onClose={() => {
          setModalOpen(false);
          setAutoStartCamera(false);
          setEditingExpense(null);
          setEditingRecurring(null);
        }}
        onSave={handleSaveExpense}
        onSaveRecurring={handleSaveRecurring}
      />

      <CurrencyConverterModal
        isOpen={converterOpen}
        tripCurrency={trip.currency}
        onClose={() => setConverterOpen(false)}
      />

      <SettlementPaymentModal
        target={settlementModalTarget}
        tripName={trip.tripName}
        currency={trip.currency}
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
    </div>
  );
}
