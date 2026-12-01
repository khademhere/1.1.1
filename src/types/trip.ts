export type ExpenseCategory = 'lodging' | 'meals' | 'transit' | 'other';

export type SplitMode = 'equal' | 'custom';

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'JPY' | 'CAD' | 'AUD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  decimals: 0 | 2;
}

export interface Friend {
  id: string;
  name: string;
}

export interface Expense {
  id: string;
  description: string;
  amountMinor: number; // Integer minor units (cents for USD/EUR/GBP/CAD/AUD, yen for JPY)
  category: ExpenseCategory;
  paidById: string;
  participantIds: string[];
  splitMode: SplitMode;
  customSharesMinor?: Record<string, number>;
  date: string; // YYYY-MM-DD
  isSettlement?: boolean;
  originalCurrency?: CurrencyCode;
  originalAmountMinor?: number;
  exchangeRate?: number;
}

export type CategoryBudgets = Partial<Record<ExpenseCategory, number>>;

export type BudgetStatus = 'unset' | 'ok' | 'near' | 'over';

export interface CategoryBudgetProgress {
  category: ExpenseCategory;
  label: string;
  spentMinor: number;
  limitMinor: number | null;
  remainingMinor: number | null;
  overByMinor: number;
  usagePercent: number; // Uncapped integer percentage (e.g., 110 when 10% over)
  fillPercent: number; // Clamped 0..100 for progress bar width
  status: BudgetStatus;
}

export interface TripState {
  tripName: string;
  currency: CurrencyCode;
  friends: Friend[];
  expenses: Expense[];
  categoryBudgets?: CategoryBudgets;
}

export interface PersonBalance {
  friendId: string;
  name: string;
  paidTripMinor: number;
  shareTripMinor: number;
  settledOutMinor: number;
  settledInMinor: number;
  netMinor: number; // Positive = gets money back; Negative = owes money
  involvedExpenseCount: number;
}

export interface Transfer {
  id: string;
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amountMinor: number;
}

export interface CategorySummary {
  category: ExpenseCategory;
  label: string;
  totalMinor: number;
  count: number;
  percent: number;
}
