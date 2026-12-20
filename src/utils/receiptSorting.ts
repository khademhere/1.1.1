import type { Expense } from '../types/trip.ts';

export type ReceiptSortOption =
  | 'date-desc'
  | 'date-asc'
  | 'amount-desc'
  | 'amount-asc'
  | 'payer-asc';

export const RECEIPT_SORT_LABELS: Record<ReceiptSortOption, string> = {
  'date-desc': 'Newest first',
  'date-asc': 'Oldest first',
  'amount-desc': 'Highest amount',
  'amount-asc': 'Lowest amount',
  'payer-asc': 'Payer A–Z',
};

export function sortTripExpenses(
  expenses: Expense[],
  sortOption: ReceiptSortOption,
  friendMap: Map<string, string>,
): Expense[] {
  const copy = [...expenses];
  copy.sort((a, b) => {
    if (sortOption === 'date-asc') {
      const cmp = a.date.localeCompare(b.date);
      if (cmp !== 0) return cmp;
    } else if (sortOption === 'amount-desc') {
      if (b.amountMinor !== a.amountMinor) return b.amountMinor - a.amountMinor;
    } else if (sortOption === 'amount-asc') {
      if (a.amountMinor !== b.amountMinor) return a.amountMinor - b.amountMinor;
    } else if (sortOption === 'payer-asc') {
      const payerA = (friendMap.get(a.paidById) ?? '').toLowerCase();
      const payerB = (friendMap.get(b.paidById) ?? '').toLowerCase();
      const cmp = payerA.localeCompare(payerB);
      if (cmp !== 0) return cmp;
    } else {
      const cmp = b.date.localeCompare(a.date);
      if (cmp !== 0) return cmp;
    }

    // Deterministic tie-breakers
    const dateCmp = b.date.localeCompare(a.date);
    if (dateCmp !== 0) return dateCmp;
    return a.description.localeCompare(b.description);
  });
  return copy;
}

export function buildDuplicatedExpenseData(
  expense: Expense,
  todayIso: string,
): Omit<Expense, 'id'> {
  const baseTitle = expense.description.trim() || 'Shared Expense';
  const suffix = ' (copy)';
  const maxBaseLen = Math.max(1, 80 - suffix.length);
  const nextTitle = baseTitle.toLowerCase().endsWith(suffix)
    ? baseTitle.slice(0, 80)
    : `${baseTitle.slice(0, maxBaseLen)}${suffix}`;

  return {
    description: nextTitle,
    amountMinor: expense.amountMinor,
    category: expense.category,
    paidById: expense.paidById,
    paidBySharesMinor: expense.paidBySharesMinor
      ? { ...expense.paidBySharesMinor }
      : undefined,
    participantIds: [...expense.participantIds],
    splitMode: expense.splitMode,
    customSharesMinor: expense.customSharesMinor
      ? { ...expense.customSharesMinor }
      : undefined,
    splitWeights: expense.splitWeights ? { ...expense.splitWeights } : undefined,
    splitPercentages: expense.splitPercentages
      ? { ...expense.splitPercentages }
      : undefined,
    lineItems: expense.lineItems
      ? expense.lineItems.map((item, idx) => ({
          ...item,
          id: `li-${Date.now().toString(36)}-${idx + 1}`,
          participantIds: [...item.participantIds],
        }))
      : undefined,
    taxMinor: expense.taxMinor,
    tipMinor: expense.tipMinor,
    date: todayIso,
    originalCurrency: expense.originalCurrency,
    originalAmountMinor: expense.originalAmountMinor,
    exchangeRate: expense.exchangeRate,
    tags: expense.tags ? [...expense.tags] : undefined,
    location: expense.location ? { ...expense.location } : undefined,
  };
}
