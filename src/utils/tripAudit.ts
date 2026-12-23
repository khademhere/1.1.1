import type { Expense, Transfer, TripState } from '../types/trip';
import type { CashPoolSummary } from './cashPool';
import { formatMinorUnits } from './currency';

export type AuditSeverity = 'error' | 'warning' | 'info';
export type AuditActionTarget = 'edit-expense' | 'cash-pool' | 'settle-up';

export interface TripAuditIssue {
  id: string;
  severity: AuditSeverity;
  category: 'missing-split' | 'duplicate' | 'unsplit-cost' | 'cash-pool' | 'unsettled';
  title: string;
  detail: string;
  expenseId?: string;
  actionLabel?: string;
  actionTarget?: AuditActionTarget;
}

export interface TripAuditReport {
  status: 'clean' | 'warnings' | 'blockers';
  blockerCount: number;
  warningCount: number;
  infoCount: number;
  totalIssueCount: number;
  issues: TripAuditIssue[];
}

function normalizeDescriptionForDup(raw: string): string {
  return raw
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

function parseIsoDayNumber(dateStr: string): number | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!m) return null;
  return Math.floor(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3])) / 86_400_000);
}

function descriptionsLookSimilar(a: string, b: string): boolean {
  const na = normalizeDescriptionForDup(a);
  const nb = normalizeDescriptionForDup(b);
  if (!na || !nb) return false;
  if (na === nb) return true;
  if (na.includes(nb) || nb.includes(na)) return true;
  const wordsA = new Set(na.split(' ').filter((w) => w.length >= 3));
  const wordsB = new Set(nb.split(' ').filter((w) => w.length >= 3));
  if (wordsA.size === 0 || wordsB.size === 0) return false;
  let shared = 0;
  for (const w of wordsA) {
    if (wordsB.has(w)) shared += 1;
  }
  return shared / Math.min(wordsA.size, wordsB.size) >= 0.6;
}

export function buildPreLockAuditReport(
  trip: TripState,
  transfers: Transfer[],
  poolSummary?: CashPoolSummary,
): TripAuditReport {
  const issues: TripAuditIssue[] = [];
  const friendIds = new Set(trip.friends.map((f) => f.id));
  const nonSettlements = trip.expenses.filter((e) => !e.isSettlement);

  // 1. Missing participants, invalid payer, or split math mismatch (blockers)
  for (const exp of nonSettlements) {
    const validParticipants = exp.participantIds.filter((id) => friendIds.has(id));
    if (validParticipants.length === 0) {
      issues.push({
        id: `missing-part-${exp.id}`,
        severity: 'error',
        category: 'missing-split',
        title: `No split participants on "${exp.description}"`,
        detail: `${formatMinorUnits(exp.amountMinor, trip.currency)} on ${exp.date} has no travelers assigned to split the cost.`,
        expenseId: exp.id,
        actionLabel: 'Edit Receipt',
        actionTarget: 'edit-expense',
      });
      continue;
    }

    if (!friendIds.has(exp.paidById)) {
      issues.push({
        id: `missing-payer-${exp.id}`,
        severity: 'error',
        category: 'missing-split',
        title: `Missing payer on "${exp.description}"`,
        detail: `Assign a current traveler as the payer before locking.`,
        expenseId: exp.id,
        actionLabel: 'Edit Receipt',
        actionTarget: 'edit-expense',
      });
    }

    if (exp.splitMode === 'custom' && exp.customSharesMinor) {
      const shareSum = validParticipants.reduce(
        (acc, id) => acc + Math.max(0, Math.round(exp.customSharesMinor?.[id] ?? 0)),
        0,
      );
      if (shareSum !== exp.amountMinor) {
        issues.push({
          id: `mismatch-${exp.id}`,
          severity: 'error',
          category: 'missing-split',
          title: `Split total mismatch on "${exp.description}"`,
          detail: `Custom shares add up to ${formatMinorUnits(shareSum, trip.currency)} instead of ${formatMinorUnits(exp.amountMinor, trip.currency)}.`,
          expenseId: exp.id,
          actionLabel: 'Fix Split',
          actionTarget: 'edit-expense',
        });
      }
    }
  }

  // 2. Likely duplicate receipts (same amountMinor within 1 day + matching description or same payer & exact date)
  const seenPairs = new Set<string>();
  for (let i = 0; i < nonSettlements.length; i += 1) {
    for (let j = i + 1; j < nonSettlements.length; j += 1) {
      const a: Expense = nonSettlements[i];
      const b: Expense = nonSettlements[j];
      if (Boolean(a.isRefund) !== Boolean(b.isRefund)) continue;
      if (a.amountMinor !== b.amountMinor) continue;
      if (a.recurringId && b.recurringId && a.recurringId === b.recurringId) continue;

      const dayA = parseIsoDayNumber(a.date);
      const dayB = parseIsoDayNumber(b.date);
      if (dayA === null || dayB === null || Math.abs(dayA - dayB) > 1) continue;

      const sameDesc = descriptionsLookSimilar(a.description, b.description);
      const sameDayAndPayer = a.date === b.date && a.paidById === b.paidById;
      if (!sameDesc && !sameDayAndPayer) continue;

      const pairKey = [a.id, b.id].sort().join('::');
      if (seenPairs.has(pairKey)) continue;
      seenPairs.add(pairKey);

      issues.push({
        id: `dup-${pairKey}`,
        severity: 'warning',
        category: 'duplicate',
        title: `Possible duplicate: ${formatMinorUnits(a.amountMinor, trip.currency)}`,
        detail: `"${a.description}" (${a.date}) and "${b.description}" (${b.date}) have the same amount.`,
        expenseId: b.id,
        actionLabel: 'Review',
        actionTarget: 'edit-expense',
      });
    }
  }

  // 3. Large single-person (unsplit) costs worth double-checking
  const unsplitThresholdMinor = trip.currency === 'JPY' ? 3000 : 2500;
  if (trip.friends.length >= 2) {
    for (const exp of nonSettlements) {
      const validParticipants = exp.participantIds.filter((id) => friendIds.has(id));
      if (validParticipants.length === 1 && exp.amountMinor >= unsplitThresholdMinor) {
        const who =
          trip.friends.find((f) => f.id === validParticipants[0])?.name ?? '1 traveler';
        issues.push({
          id: `unsplit-${exp.id}`,
          severity: 'info',
          category: 'unsplit-cost',
          title: `Unsplit cost: "${exp.description}"`,
          detail: `${formatMinorUnits(exp.amountMinor, trip.currency)} is assigned only to ${who}. Confirm this wasn't meant to be shared.`,
          expenseId: exp.id,
          actionLabel: 'Edit Split',
          actionTarget: 'edit-expense',
        });
      }
    }
  }

  // 4. Cash pool leftover or overdrawn balance
  if (poolSummary && poolSummary.entryCount > 0 && poolSummary.balanceRemainingMinor !== 0) {
    const isOverdrawn = poolSummary.balanceRemainingMinor < 0;
    issues.push({
      id: 'cash-pool-balance',
      severity: 'warning',
      category: 'cash-pool',
      title: isOverdrawn
        ? `Cash pool is overdrawn (${formatMinorUnits(poolSummary.balanceRemainingMinor, trip.currency)})`
        : `Cash pool has ${formatMinorUnits(poolSummary.balanceRemainingMinor, trip.currency)} remaining`,
      detail: isOverdrawn
        ? 'Add a deposit or reconcile the cash pool in Minimum Transfers before locking.'
        : 'Refund leftover envelope cash or enable cash pool reconciliation in Minimum Transfers.',
      actionLabel: 'Open Cash Pool',
      actionTarget: 'cash-pool',
    });
  }

  // 5. Unsettled minimum transfers
  if (transfers.length > 0) {
    const totalPendingMinor = transfers.reduce((acc, t) => acc + t.amountMinor, 0);
    issues.push({
      id: 'unsettled-transfers',
      severity: 'warning',
      category: 'unsettled',
      title: `${transfers.length} unsettled ${transfers.length === 1 ? 'transfer' : 'transfers'} remaining`,
      detail: `${formatMinorUnits(totalPendingMinor, trip.currency)} is still owed across final settlement payments.`,
      actionLabel: 'View Transfers',
      actionTarget: 'settle-up',
    });
  }

  const blockerCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;
  const infoCount = issues.filter((i) => i.severity === 'info').length;

  return {
    status:
      blockerCount > 0 ? 'blockers' : warningCount > 0 ? 'warnings' : 'clean',
    blockerCount,
    warningCount,
    infoCount,
    totalIssueCount: issues.length,
    issues,
  };
}
