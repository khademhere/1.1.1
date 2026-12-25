export type ExpenseCategory = 'lodging' | 'meals' | 'transit' | 'other';

export type CustomCategoryIcon =
  | 'utensils'
  | 'coffee'
  | 'wine'
  | 'plane'
  | 'car'
  | 'fuel'
  | 'ticket'
  | 'camera'
  | 'shopping-bag'
  | 'home'
  | 'heart'
  | 'gift'
  | 'wifi'
  | 'sparkles';

export type CustomCategoryColor =
  | 'indigo'
  | 'rose'
  | 'teal'
  | 'amber'
  | 'violet'
  | 'cyan'
  | 'emerald'
  | 'slate';

export interface CustomCategory {
  id: string;
  name: string;
  icon: CustomCategoryIcon;
  color: CustomCategoryColor;
  baseCategory: ExpenseCategory;
}

export type SplitMode =
  | 'equal'
  | 'custom'
  | 'itemized'
  | 'weighted'
  | 'percentage';

export interface ReceiptLineItem {
  id: string;
  label: string;
  amountMinor: number; // Integer minor units in receipt currency (or trip currency when same)
  participantIds: string[];
}

export type CurrencyCode = 'USD' | 'EUR' | 'GBP' | 'JPY' | 'CAD' | 'AUD';

export interface CurrencyConfig {
  code: CurrencyCode;
  symbol: string;
  label: string;
  decimals: 0 | 2;
}

export type PaymentHandleProvider = 'venmo' | 'paypal' | 'cashapp' | 'zelle' | 'upi';

export type FriendPaymentHandles = Partial<Record<PaymentHandleProvider, string>>;

export interface Friend {
  id: string;
  name: string;
  paymentHandles?: FriendPaymentHandles;
  budgetCapMinor?: number;
  arrivalDate?: string; // Optional YYYY-MM-DD arrival date for stay-night proration
  departureDate?: string; // Optional YYYY-MM-DD departure date for stay-night proration
}

export type RecurrenceFrequency = 'weekly' | 'monthly';

export interface ExpenseComment {
  id: string;
  authorId: string;
  authorName?: string;
  body: string;
  createdAt: string; // ISO timestamp
}

export type ExpenseLocationSource = 'receipt' | 'exif' | 'device' | 'manual';

export interface ExpenseLocation {
  label: string;
  city?: string;
  country?: string;
  countryCode?: string;
  address?: string;
  lat?: number;
  lng?: number;
  source?: ExpenseLocationSource;
}

export interface Expense {
  id: string;
  description: string;
  amountMinor: number; // Integer minor units (cents for USD/EUR/GBP/CAD/AUD, yen for JPY)
  category: ExpenseCategory;
  customCategoryId?: string;
  paidById: string;
  paidBySharesMinor?: Record<string, number>; // Optional multi-payer map: friendId -> minor units paid
  participantIds: string[];
  splitMode: SplitMode;
  customSharesMinor?: Record<string, number>;
  splitWeights?: Record<string, number>;
  splitPercentages?: Record<string, number>;
  lineItems?: ReceiptLineItem[];
  taxMinor?: number;
  tipMinor?: number;
  date: string; // YYYY-MM-DD
  isSettlement?: boolean;
  isRefund?: boolean;
  originalCurrency?: CurrencyCode;
  originalAmountMinor?: number;
  exchangeRate?: number;
  recurringId?: string;
  recurringFrequency?: RecurrenceFrequency;
  recurringOccurrence?: number;
  recurringTotal?: number;
  tags?: string[];
  comments?: ExpenseComment[];
  photoDataUrl?: string;
  location?: ExpenseLocation;
  settlementMethod?: string;
  settlementReference?: string;
  settlementNote?: string;
  authorUid?: string;
}

export interface RecurringExpense {
  id: string;
  description: string;
  amountMinor: number; // Integer minor units per occurrence in trip base currency
  category: ExpenseCategory;
  frequency: RecurrenceFrequency;
  paidById: string;
  paidBySharesMinor?: Record<string, number>;
  participantIds: string[];
  splitMode: SplitMode;
  customSharesMinor?: Record<string, number>;
  splitWeights?: Record<string, number>;
  splitPercentages?: Record<string, number>;
  startDate?: string; // Optional YYYY-MM-DD override inside trip range
  active: boolean;
  excludedDates?: string[]; // Individual occurrence dates manually removed by user
  originalCurrency?: CurrencyCode;
  originalAmountMinor?: number;
  exchangeRate?: number;
  tags?: string[];
  photoDataUrl?: string;
}

export type ChecklistCategory = 'packing' | 'activity';

export interface ChecklistItem {
  id: string;
  title: string;
  category: ChecklistCategory;
  assignedToId?: string;
  completed: boolean;
  createdAt: string; // ISO timestamp
}

export type TripMilestoneKind =
  | 'departure'
  | 'lodging'
  | 'activity'
  | 'settlement'
  | 'custom';

export interface TripMilestone {
  id: string;
  date: string; // YYYY-MM-DD
  time?: string; // HH:MM optional
  endTime?: string; // HH:MM optional
  title: string;
  kind: TripMilestoneKind;
  location?: string;
  city?: string; // Normalized city label for trip map & filtering
  lat?: number;
  lng?: number;
  plannedAmountMinor?: number; // Estimated budget cost in trip base currency minor units
  notes?: string; // Booking reference or planning notes
  linkedExpenseId?: string; // Linked receipt ID once converted to an expense
}

export interface TripMemoryPhoto {
  id: string;
  date: string; // YYYY-MM-DD
  milestoneId?: string;
  caption: string;
  uploadedById?: string;
  uploadedByUid?: string;
  photoDataUrl: string;
  createdAt: string; // ISO timestamp
}

export type PollCategory = 'activity' | 'restaurant' | 'dates';

export interface PollOption {
  id: string;
  label: string;
  detail?: string;
  voterIds: string[];
}

export interface TripPoll {
  id: string;
  question: string;
  category: PollCategory;
  allowMultiple: boolean;
  closed: boolean;
  createdById?: string;
  createdAt: string; // ISO timestamp
  options: PollOption[];
}

export type TripActivityKind =
  | 'expense-added'
  | 'expense-edited'
  | 'expense-deleted'
  | 'settlement-recorded'
  | 'settlement-deleted'
  | 'poll-created'
  | 'poll-voted'
  | 'poll-closed'
  | 'traveler-added'
  | 'traveler-claimed'
  | 'trip-updated';

export type TripUndoPayload =
  | { kind: 'restore-deleted-expense'; expense: Expense }
  | {
      kind: 'revert-edited-expense';
      previousExpense: Expense;
      currentExpenseId: string;
    }
  | { kind: 'remove-added-expense'; expenseId: string }
  | {
      kind: 'restore-trip-snapshot';
      previousMeta: Pick<
        TripState,
        | 'tripName'
        | 'currency'
        | 'startDate'
        | 'endDate'
        | 'budgetLimitMinor'
        | 'categoryBudgets'
      >;
    };

export interface TripActivityEntry {
  id: string;
  kind: TripActivityKind;
  actorUid?: string;
  actorFriendId?: string;
  actorName: string;
  summary: string;
  detail?: string;
  createdAt: string; // ISO timestamp
  undoPayload?: TripUndoPayload;
  undoneAt?: string;
}

export interface SplitPreset {
  id: string;
  name: string;
  category?: ExpenseCategory;
  participantIds: string[];
  splitMode: 'equal' | 'weighted' | 'percentage';
  splitWeights?: Record<string, number>;
  splitPercentages?: Record<string, number>;
}

export type CashPoolEntryType = 'deposit' | 'drawdown' | 'refund';

export interface CashPoolEntry {
  id: string;
  type: CashPoolEntryType;
  amountMinor: number; // Positive integer minor units in trip base currency
  date: string; // YYYY-MM-DD
  description: string;
  friendId?: string; // Contributor (deposit) or recipient (refund)
  participantIds?: string[]; // Travelers sharing a drawdown
  note?: string;
  createdAt: string; // ISO timestamp
}

export interface TripState {
  tripName: string;
  currency: CurrencyCode;
  startDate?: string; // YYYY-MM-DD inclusive trip start
  endDate?: string; // YYYY-MM-DD inclusive trip end
  budgetLimitMinor?: number; // Optional total group spending cap in base currency minor units
  categoryBudgets?: Partial<Record<ExpenseCategory, number>>; // Optional per-category spending caps in minor units
  friends: Friend[];
  expenses: Expense[];
  recurringExpenses?: RecurringExpense[];
  splitPresets?: SplitPreset[];
  customCategories?: CustomCategory[];
  checklist?: ChecklistItem[];
  milestones?: TripMilestone[];
  memoryPhotos?: TripMemoryPhoto[];
  polls?: TripPoll[];
  memberProfiles?: Record<string, string>; // Firebase UID -> claimed Friend ID
  activityLog?: TripActivityEntry[]; // Bounded recent collaborative activity & undo history
  cashPoolEntries?: CashPoolEntry[]; // Shared trip cash kitty deposits, drawdowns, and refunds
  isLocked?: boolean; // True when balances are settled and the trip is frozen read-only
  lockedAt?: string; // ISO timestamp when the trip was locked
  lockedByUid?: string; // Firebase UID of member who locked a cloud trip
  lockedByName?: string; // Display name of traveler who locked the trip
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

export interface TagSummary {
  tag: string;
  totalMinor: number;
  count: number;
}

export type TripSyncMode = 'local' | 'cloud';

export interface TripLibraryEntry {
  id: string;
  updatedAt: string; // ISO timestamp
  trip: TripState;
  syncMode?: TripSyncMode;
  cloudTripId?: string;
  inviteCode?: string;
  ownerUid?: string;
  memberUids?: string[];
  lastSyncedAt?: string;
}

export interface TripLibraryState {
  version: 1;
  activeTripId: string;
  trips: TripLibraryEntry[];
}
