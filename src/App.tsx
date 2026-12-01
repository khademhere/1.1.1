import { useEffect, useMemo, useState } from 'react';
import { BalancesPanel } from './components/BalancesPanel';
import { ExpenseModal } from './components/ExpenseModal';
import { ReceiptsSection } from './components/ReceiptsSection';
import { TopBar } from './components/TopBar';
import { TransfersPanel } from './components/TransfersPanel';
import { TripHeader } from './components/TripHeader';
import { createDemoTrip } from './data/demoTrip';
import type { CurrencyCode, Expense, Transfer, TripState } from './types/trip';
import { buildCsvFilename, buildExpensesCsv } from './utils/csv';
import {
  buildSettlementSummaryText,
  computeCategoryBreakdown,
  computeMinimumTransfers,
  computePersonBalances,
  computeSpendingTrend,
  computeTripSpendMinor,
  type DailySpendBaseline,
} from './utils/settlement';

const STORAGE_KEY = 'wayfare-split:trip-v1';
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

function loadInitialTrip(): TripState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as TripState;
      if (
        parsed &&
        typeof parsed.tripName === 'string' &&
        Array.isArray(parsed.friends) &&
        Array.isArray(parsed.expenses)
      ) {
        return parsed;
      }
    }
  } catch {
    // Fallback to demo trip if storage is unavailable or corrupted
  }
  return createDemoTrip();
}

export default function App() {
  const [trip, setTrip] = useState<TripState>(loadInitialTrip);
  const [modalOpen, setModalOpen] = useState(false);
  const [autoStartCamera, setAutoStartCamera] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const todayStr = getLocalDateString();
  const [previousBaseline] = useState<DailySpendBaseline | null>(() =>
    loadPreviousDayBaseline(todayStr),
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(trip));
    } catch {
      // Ignore storage quota errors
    }
  }, [trip]);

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

  const tripReceiptCount = useMemo(
    () => trip.expenses.filter((e) => !e.isSettlement).length,
    [trip.expenses],
  );

  const summaryText = useMemo(
    () => buildSettlementSummaryText(trip, balances, transfers),
    [trip, balances, transfers],
  );

  const handleOpenAddExpense = () => {
    setEditingExpense(null);
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleOpenScanExpense = () => {
    setEditingExpense(null);
    setAutoStartCamera(true);
    setModalOpen(true);
  };

  const handleEditExpense = (expense: Expense) => {
    setEditingExpense(expense);
    setAutoStartCamera(false);
    setModalOpen(true);
  };

  const handleSaveExpense = (
    expenseData: Omit<Expense, 'id'>,
    existingId?: string,
  ) => {
    setTrip((prev) => {
      if (existingId) {
        return {
          ...prev,
          expenses: prev.expenses.map((exp) =>
            exp.id === existingId ? { ...expenseData, id: existingId } : exp,
          ),
        };
      }
      const id = `exp-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      return {
        ...prev,
        expenses: [{ ...expenseData, id }, ...prev.expenses],
      };
    });
  };

  const handleDeleteExpense = (expenseId: string) => {
    setTrip((prev) => ({
      ...prev,
      expenses: prev.expenses.filter((exp) => exp.id !== expenseId),
    }));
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
    setTrip((prev) => ({
      ...prev,
      friends: [...prev.friends, { id, name }],
    }));
    return { ok: true };
  };

  const handleRemoveFriend = (friendId: string) => {
    setTrip((prev) => ({
      ...prev,
      friends: prev.friends.filter((f) => f.id !== friendId),
    }));
  };

  const handleMarkPaid = (transfer: Transfer) => {
    const id = `settle-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const today = new Date().toISOString().slice(0, 10);
    setTrip((prev) => ({
      ...prev,
      expenses: [
        {
          id,
          description: `Settlement: ${transfer.fromName} → ${transfer.toName}`,
          amountMinor: transfer.amountMinor,
          category: 'other',
          paidById: transfer.fromId,
          participantIds: [transfer.toId],
          splitMode: 'equal',
          date: today,
          isSettlement: true,
        },
        ...prev.expenses,
      ],
    }));
  };

  const handleUpdateTripName = (tripName: string) => {
    setTrip((prev) => ({ ...prev, tripName }));
  };

  const handleChangeCurrency = (currency: CurrencyCode) => {
    setTrip((prev) => ({ ...prev, currency }));
  };

  const handleResetDemo = () => {
    setTrip(createDemoTrip());
  };

  const handleStartBlank = () => {
    setTrip((prev) => ({
      ...prev,
      expenses: [],
    }));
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
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      <TopBar
        onOpenAddExpense={handleOpenAddExpense}
        disabledAdd={trip.friends.length === 0}
      />

      <main className="mx-auto w-full max-w-[1280px] flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <TripHeader
          tripName={trip.tripName}
          currency={trip.currency}
          friendCount={trip.friends.length}
          receiptCount={tripReceiptCount}
          totalSpendMinor={totalSpendMinor}
          spendingTrend={spendingTrend}
          transferCount={transfers.length}
          onUpdateTripName={handleUpdateTripName}
          onChangeCurrency={handleChangeCurrency}
          onResetDemo={handleResetDemo}
          onStartBlank={handleStartBlank}
        />

        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <div className="lg:col-span-7">
            <ReceiptsSection
              expenses={trip.expenses}
              friends={trip.friends}
              currency={trip.currency}
              categoryBreakdown={categoryBreakdown}
              onOpenAddExpense={handleOpenAddExpense}
              onOpenScanExpense={handleOpenScanExpense}
              onEditExpense={handleEditExpense}
              onDeleteExpense={handleDeleteExpense}
              onExportCsv={handleExportCsv}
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
              onAddFriend={handleAddFriend}
              onRemoveFriend={handleRemoveFriend}
            />
          </div>
        </div>
      </main>

      <ExpenseModal
        isOpen={modalOpen}
        editingExpense={editingExpense}
        friends={trip.friends}
        currency={trip.currency}
        autoStartCamera={autoStartCamera}
        onClose={() => {
          setModalOpen(false);
          setAutoStartCamera(false);
          setEditingExpense(null);
        }}
        onSave={handleSaveExpense}
      />
    </div>
  );
}
