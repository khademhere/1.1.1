import type { CurrencyCode, Expense, ExpenseCategory } from '../types/trip';
import { formatMinorUnits, getCurrencyConfig } from './currency';

export type ExpenseAlertKind = 'duplicate' | 'large';

export interface ExpenseAlert {
  id: string;
  kind: ExpenseAlertKind;
  expenseId: string;
  relatedExpenseId?: string;
  title: string;
  detail: string;
}

export interface ExpenseAlertAnalysis {
  alerts: ExpenseAlert[];
  activeAlerts: ExpenseAlert[];
  alertsByExpenseId: Map<string, ExpenseAlert[]>;
  duplicateCount: number;
  largeCount: number;
}

const STOP_WORDS = new Set([
  'the',
  'and',
  'for',
  'with',
  'from',
  'trip',
  'day',
  'night',
  'nights',
  'copy',
]);

function normalizeDescriptionTokens(raw: string): string[] {
  return raw
    .toLowerCase()
    .replace(/\(copy\)/gi, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function normalizedDescKey(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/\(copy\)/gi, '')
    .replace(/[^a-z0-9]/g, '')
    .trim();
}

function dayDifference(isoA: string, isoB: string): number {
  const a = Date.parse(`${isoA}T00:00:00Z`);
  const b = Date.parse(`${isoB}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return Number.POSITIVE_INFINITY;
  return Math.abs(Math.round((a - b) / 86_400_000));
}

function descriptionSimilarity(a: string, b: string): number {
  const keyA = normalizedDescKey(a);
  const keyB = normalizedDescKey(b);
  if (!keyA || !keyB) return 0;
  if (keyA === keyB) return 1;
  if (keyA.includes(keyB) || keyB.includes(keyA)) return 0.85;

  const tokensA = new Set(normalizeDescriptionTokens(a));
  const tokensB = new Set(normalizeDescriptionTokens(b));
  if (tokensA.size === 0 || tokensB.size === 0) return 0;

  let overlap = 0;
  for (const t of tokensA) {
    if (tokensB.has(t)) overlap += 1;
  }
  const union = new Set([...tokensA, ...tokensB]).size;
  return union > 0 ? overlap / union : 0;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  if (sorted.length % 2 === 1) return sorted[mid];
  return (sorted[mid - 1] + sorted[mid]) / 2;
}

function isLikelyDuplicatePair(a: Expense, b: Expense): boolean {
  if (a.isSettlement || b.isSettlement) return false;
  if (a.id === b.id) return false;
  if (Boolean(a.isRefund) !== Boolean(b.isRefund)) return false;
  if (a.amountMinor !== b.amountMinor) return false;

  // Exclude different occurrences of the same recurring rule
  if (a.recurringId && b.recurringId && a.recurringId === b.recurringId) {
    return false;
  }

  const days = dayDifference(a.date, b.date);
  if (days > 2) return false;

  const sim = descriptionSimilarity(a.description, b.description);
  if (sim >= 0.6) return true;

  // Same exact day, same amount, same payer, and same category
  if (days === 0 && a.paidById === b.paidById && a.category === b.category) {
    return true;
  }

  return false;
}

/**
 * Finds probable duplicate expenses across a trip's non-settlement receipts.
 */
export function detectDuplicateExpenses(
  expenses: Expense[],
  currency: CurrencyCode,
): ExpenseAlert[] {
  const candidates = expenses.filter((e) => !e.isSettlement);
  const alerts: ExpenseAlert[] = [];
  const seenPairs = new Set<string>();

  for (let i = 0; i < candidates.length; i += 1) {
    for (let j = i + 1; j < candidates.length; j += 1) {
      const a = candidates[i];
      const b = candidates[j];
      if (!isLikelyDuplicatePair(a, b)) continue;

      const pairIds = [a.id, b.id].sort();
      const pairKey = `dup:${pairIds[0]}:${pairIds[1]}`;
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      const days = dayDifference(a.date, b.date);
      const timing =
        days === 0 ? 'same day' : `${days} ${days === 1 ? 'day' : 'days'} apart`;
      const amountText = formatMinorUnits(b.amountMinor, currency);

      // Attach alert to the later/second entry while referencing the first
      const target = b.date >= a.date ? b : a;
      const other = target.id === b.id ? a : b;

      alerts.push({
        id: pairKey,
        kind: 'duplicate',
        expenseId: target.id,
        relatedExpenseId: other.id,
        title: 'Possible duplicate',
        detail: `Matches "${other.description}" (${amountText}, ${timing}).`,
      });
    }
  }

  return alerts;
}

function getMinimumOutlierFloorMinor(currency: CurrencyCode): number {
  const { decimals } = getCurrencyConfig(currency);
  // $100 / €100 / £100 floor for 2-decimal currencies; ¥10,000 for 0-decimal JPY
  return decimals === 0 ? 10000 : 10000;
}

/**
 * Flags receipts that are unusually large compared to peer expenses
 * without triggering noisy alerts on tiny trips or standard lodging nights.
 */
export function detectUnusuallyLargeExpenses(
  expenses: Expense[],
  currency: CurrencyCode,
): ExpenseAlert[] {
  const candidates = expenses.filter((e) => !e.isSettlement && !e.recurringId);
  if (candidates.length < 4) return [];

  const floorMinor = getMinimumOutlierFloorMinor(currency);
  const overallMedian = median(candidates.map((e) => e.amountMinor));
  const alerts: ExpenseAlert[] = [];

  for (const exp of candidates) {
    if (exp.amountMinor < floorMinor) continue;

    // Compare against other expenses in the same category when there is enough sample size
    const sameCatPeers = candidates.filter(
      (e) => e.id !== exp.id && e.category === exp.category,
    );
    const otherPeers = candidates.filter((e) => e.id !== exp.id);

    let baseline = 0;
    let multiplierThreshold = 3.0;
    let comparisonScope = 'typical trip receipt';

    if (sameCatPeers.length >= 2) {
      baseline = median(sameCatPeers.map((e) => e.amountMinor));
      multiplierThreshold = 2.6;
      comparisonScope = `typical ${exp.category} receipt`;
    } else if (otherPeers.length >= 3) {
      // Avoid flagging standard lodging just because meals/transit are cheaper
      if (exp.category === 'lodging') {
        const ratioVsAll = overallMedian > 0 ? exp.amountMinor / overallMedian : 0;
        if (ratioVsAll < 5.0) continue;
        baseline = overallMedian;
        multiplierThreshold = 5.0;
      } else {
        baseline = median(otherPeers.map((e) => e.amountMinor));
        multiplierThreshold = 3.2;
      }
    }

    if (baseline <= 0) continue;
    const ratio = exp.amountMinor / baseline;
    if (ratio >= multiplierThreshold) {
      const formattedRatio = ratio >= 10 ? `${Math.round(ratio)}×` : `${ratio.toFixed(1)}×`;
      alerts.push({
        id: `large:${exp.id}:${exp.amountMinor}`,
        kind: 'large',
        expenseId: exp.id,
        title: 'Unusually large amount',
        detail: `${formatMinorUnits(exp.amountMinor, currency)} is ${formattedRatio} the ${comparisonScope} (${formatMinorUnits(Math.round(baseline), currency)}).`,
      });
    }
  }

  return alerts;
}

export function analyzeExpenseAlerts(
  expenses: Expense[],
  currency: CurrencyCode,
  dismissedIds: string[] = [],
): ExpenseAlertAnalysis {
  const dismissed = new Set(dismissedIds);
  const duplicates = detectDuplicateExpenses(expenses, currency);
  const large = detectUnusuallyLargeExpenses(expenses, currency);
  const alerts = [...duplicates, ...large];
  const activeAlerts = alerts.filter((a) => !dismissed.has(a.id));

  const alertsByExpenseId = new Map<string, ExpenseAlert[]>();
  let duplicateCount = 0;
  let largeCount = 0;

  for (const alert of activeAlerts) {
    if (alert.kind === 'duplicate') duplicateCount += 1;
    if (alert.kind === 'large') largeCount += 1;
    const existing = alertsByExpenseId.get(alert.expenseId) ?? [];
    existing.push(alert);
    alertsByExpenseId.set(alert.expenseId, existing);
  }

  return {
    alerts,
    activeAlerts,
    alertsByExpenseId,
    duplicateCount,
    largeCount,
  };
}

/**
 * Live warning check for an unsaved expense draft inside ExpenseModal.
 */
export function checkDraftExpenseAlerts(
  draft: {
    description: string;
    amountMinor: number;
    category: ExpenseCategory;
    date: string;
    paidById: string;
  },
  existingExpenses: Expense[],
  currency: CurrencyCode,
  excludeId?: string,
): ExpenseAlert[] {
  if (!draft.amountMinor || draft.amountMinor <= 0) return [];
  const tempId = '__draft__';
  const draftExpense: Expense = {
    id: tempId,
    description: draft.description.trim() || 'Draft receipt',
    amountMinor: draft.amountMinor,
    category: draft.category,
    date: draft.date || new Date().toISOString().slice(0, 10),
    paidById: draft.paidById || 'draft-payer',
    participantIds: [draft.paidById || 'draft-payer'],
    splitMode: 'equal',
  };

  const peers = existingExpenses.filter((e) => !e.isSettlement && e.id !== excludeId);
  const all = [...peers, draftExpense];
  const analysis = analyzeExpenseAlerts(all, currency);
  return analysis.alertsByExpenseId.get(tempId) ?? [];
}
