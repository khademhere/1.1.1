import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  SplitMode,
} from '../types/trip.ts';
import {
  formatMinorUnits,
  getCurrencyConfig,
  parseAmountToMinorUnits,
} from './currency.ts';
import {
  isValidIsoDate,
  normalizeCurrencyCode,
  normalizeExpenseCategory,
} from './receiptScan.ts';
import {
  getPrimaryPayerId,
  normalizePaidBySharesMinor,
} from './settlement.ts';
import { normalizeTagList } from './tags.ts';
import {
  computePercentageShares,
  computeWeightedShares,
} from './weightedSplit.ts';

export const MAX_QUICK_EXPENSE_LENGTH = 300;

export interface QuickExpenseFriendRef {
  id: string;
  name: string;
}

export interface QuickExpenseRequest {
  text: string;
  friends: QuickExpenseFriendRef[];
  tripCurrency: CurrencyCode;
  todayIso: string;
}

export type QuickExpenseSplitMode = Exclude<SplitMode, 'itemized'>;

export interface ParsedQuickExpense {
  description: string;
  amount: number;
  amountMinor: number;
  currency: CurrencyCode;
  category: ExpenseCategory;
  date: string;
  paidById: string;
  paidBySharesMinor?: Record<string, number>;
  participantIds: string[];
  splitMode: QuickExpenseSplitMode;
  splitWeights?: Record<string, number>;
  splitPercentages?: Record<string, number>;
  customSharesMinor?: Record<string, number>;
  tags?: string[];
}

export type QuickExpenseValidationResult =
  | {
      ok: true;
      data: QuickExpenseRequest;
    }
  | {
      ok: false;
      status: number;
      error: string;
    };

export function validateParseExpensePayload(
  payload: unknown,
): QuickExpenseValidationResult {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return { ok: false, status: 400, error: 'Request body must be a JSON object.' };
  }

  const record = payload as Record<string, unknown>;
  const rawText = typeof record.text === 'string' ? record.text.trim() : '';
  if (!rawText) {
    return {
      ok: false,
      status: 400,
      error: 'Enter an expense description like "Maya paid $48 ramen for everyone".',
    };
  }
  if (rawText.length > MAX_QUICK_EXPENSE_LENGTH) {
    return {
      ok: false,
      status: 400,
      error: `Keep quick expense notes under ${MAX_QUICK_EXPENSE_LENGTH} characters.`,
    };
  }

  const tripCurrency = normalizeCurrencyCode(record.tripCurrency);
  if (!tripCurrency) {
    return { ok: false, status: 400, error: 'Unsupported trip currency code.' };
  }

  const rawToday = typeof record.todayIso === 'string' ? record.todayIso.trim() : '';
  const todayIso = isValidIsoDate(rawToday)
    ? rawToday
    : new Date().toISOString().slice(0, 10);

  if (!Array.isArray(record.friends) || record.friends.length === 0) {
    return {
      ok: false,
      status: 400,
      error: 'Add at least one traveler to the trip before parsing an expense.',
    };
  }

  const friends: QuickExpenseFriendRef[] = [];
  const seenIds = new Set<string>();
  for (const item of record.friends) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
    const obj = item as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 80) : '';
    const name = typeof obj.name === 'string' ? obj.name.trim().slice(0, 60) : '';
    if (!id || !name || seenIds.has(id)) continue;
    seenIds.add(id);
    friends.push({ id, name });
    if (friends.length >= 30) break;
  }

  if (friends.length === 0) {
    return { ok: false, status: 400, error: 'Invalid traveler list.' };
  }

  return {
    ok: true,
    data: {
      text: rawText,
      friends,
      tripCurrency,
      todayIso,
    },
  };
}

function resolveFriendId(
  rawRef: unknown,
  friends: QuickExpenseFriendRef[],
): string | null {
  if (typeof rawRef !== 'string') return null;
  const candidate = rawRef.trim();
  if (!candidate) return null;

  const exactId = friends.find((f) => f.id === candidate);
  if (exactId) return exactId.id;

  const lower = candidate.toLowerCase();
  const exactName = friends.find((f) => f.name.toLowerCase() === lower);
  if (exactName) return exactName.id;

  const firstNameMatches = friends.filter(
    (f) => f.name.toLowerCase().split(/\s+/)[0] === lower,
  );
  if (firstNameMatches.length === 1) return firstNameMatches[0].id;

  return null;
}

function parsePositiveNumber(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : null;
  }
  if (typeof raw === 'string') {
    const cleaned = raw.replace(/[^0-9.-]/g, '').trim();
    if (!cleaned) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num > 0 ? num : null;
  }
  return null;
}

function toMinorUnits(value: number, currency: CurrencyCode): number | null {
  const { decimals } = getCurrencyConfig(currency);
  const formatted = decimals === 0 ? String(Math.round(value)) : value.toFixed(decimals);
  return parseAmountToMinorUnits(formatted, currency);
}

function toNonNegativeMinorUnits(value: number, currency: CurrencyCode): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const { decimals } = getCurrencyConfig(currency);
  const factor = 10 ** decimals;
  return Math.round(value * factor);
}

function normalizeSplitMode(raw: unknown): QuickExpenseSplitMode {
  if (typeof raw !== 'string') return 'equal';
  const mode = raw.trim().toLowerCase();
  if (mode === 'weighted' || mode === 'percentage' || mode === 'custom') {
    return mode;
  }
  return 'equal';
}

export function parseQuickExpenseJson(
  rawText: string,
  ctx: {
    friends: QuickExpenseFriendRef[];
    tripCurrency: CurrencyCode;
    todayIso: string;
  },
): ParsedQuickExpense | null {
  if (ctx.friends.length === 0) return null;

  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  if (!cleaned) return null;

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const obj = parsed as Record<string, unknown>;
  const rawDescription =
    typeof obj.description === 'string'
      ? obj.description.replace(/\s+/g, ' ').trim().slice(0, 80)
      : '';
  if (!rawDescription) return null;

  const rawAmount = parsePositiveNumber(obj.amount);
  if (rawAmount === null) return null;

  const currency = normalizeCurrencyCode(obj.currency) ?? ctx.tripCurrency;
  const amountMinor = toMinorUnits(rawAmount, currency);
  if (!amountMinor || amountMinor <= 0) return null;

  const category: ExpenseCategory =
    normalizeExpenseCategory(obj.category) ?? 'meals';

  const rawDate = typeof obj.date === 'string' ? obj.date.trim() : '';
  const date = isValidIsoDate(rawDate) ? rawDate : ctx.todayIso;

  const friendOrderIds = ctx.friends.map((f) => f.id);
  const defaultPayerId = ctx.friends[0].id;

  // Resolve payers (single or multi-payer)
  let paidById = resolveFriendId(obj.paidById, ctx.friends) ?? defaultPayerId;
  let paidBySharesMinor: Record<string, number> | undefined;

  if (Array.isArray(obj.payers) && obj.payers.length > 0) {
    const rawPayerShares: Record<string, number> = {};
    for (const item of obj.payers) {
      if (!item || typeof item !== 'object' || Array.isArray(item)) continue;
      const pObj = item as Record<string, unknown>;
      const fId = resolveFriendId(pObj.friendId ?? pObj.name, ctx.friends);
      const pAmount = parsePositiveNumber(pObj.amount);
      if (!fId || pAmount === null) continue;
      const pMinor = toNonNegativeMinorUnits(pAmount, currency);
      if (pMinor > 0) {
        rawPayerShares[fId] = (rawPayerShares[fId] ?? 0) + pMinor;
      }
    }
    const payerEntries = Object.entries(rawPayerShares).filter(([, v]) => v > 0);
    if (payerEntries.length >= 2) {
      const sum = payerEntries.reduce((acc, [, v]) => acc + v, 0);
      const diff = amountMinor - sum;
      if (Math.abs(diff) <= 2) {
        const primary = getPrimaryPayerId(rawPayerShares, paidById);
        rawPayerShares[primary] = (rawPayerShares[primary] ?? 0) + diff;
        const normalized = normalizePaidBySharesMinor(rawPayerShares, amountMinor);
        if (normalized) {
          paidBySharesMinor = normalized;
          paidById = getPrimaryPayerId(normalized, primary);
        }
      }
    } else if (payerEntries.length === 1) {
      paidById = payerEntries[0][0];
    }
  }

  // Resolve participants
  const participantSet = new Set<string>();
  if (Array.isArray(obj.participantIds)) {
    for (const rawId of obj.participantIds) {
      const resolved = resolveFriendId(rawId, ctx.friends);
      if (resolved) participantSet.add(resolved);
    }
  }
  const participantIds =
    participantSet.size > 0
      ? friendOrderIds.filter((id) => participantSet.has(id))
      : friendOrderIds;

  // Resolve split mode and allocations
  let splitMode = normalizeSplitMode(obj.splitMode);
  let splitWeights: Record<string, number> | undefined;
  let splitPercentages: Record<string, number> | undefined;
  let customSharesMinor: Record<string, number> | undefined;

  if (splitMode === 'percentage' && Array.isArray(obj.shares)) {
    const pctMap: Record<string, number> = {};
    for (const entry of obj.shares) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const eObj = entry as Record<string, unknown>;
      const fId = resolveFriendId(eObj.friendId ?? eObj.name, ctx.friends);
      const val = parsePositiveNumber(eObj.value);
      if (fId && val !== null && participantIds.includes(fId)) {
        pctMap[fId] = Math.round(val * 100) / 100;
      }
    }
    const computed = computePercentageShares(
      amountMinor,
      participantIds,
      pctMap,
      friendOrderIds,
    );
    if (computed) {
      splitPercentages = pctMap;
      customSharesMinor = computed;
    } else {
      splitMode = 'equal';
    }
  } else if (splitMode === 'weighted' && Array.isArray(obj.shares)) {
    const wMap: Record<string, number> = {};
    for (const entry of obj.shares) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const eObj = entry as Record<string, unknown>;
      const fId = resolveFriendId(eObj.friendId ?? eObj.name, ctx.friends);
      const val = parsePositiveNumber(eObj.value);
      if (fId && val !== null && participantIds.includes(fId)) {
        wMap[fId] = Math.round(val * 100) / 100;
      }
    }
    const computed = computeWeightedShares(
      amountMinor,
      participantIds,
      wMap,
      friendOrderIds,
    );
    if (computed) {
      splitWeights = wMap;
      customSharesMinor = computed;
    } else {
      splitMode = 'equal';
    }
  } else if (splitMode === 'custom' && Array.isArray(obj.shares)) {
    const cMap: Record<string, number> = {};
    let runningSum = 0;
    let allValid = true;
    for (const id of participantIds) {
      cMap[id] = 0;
    }
    for (const entry of obj.shares) {
      if (!entry || typeof entry !== 'object' || Array.isArray(entry)) continue;
      const eObj = entry as Record<string, unknown>;
      const fId = resolveFriendId(eObj.friendId ?? eObj.name, ctx.friends);
      const rawVal = eObj.value;
      const numVal =
        typeof rawVal === 'number'
          ? rawVal
          : typeof rawVal === 'string'
            ? Number(rawVal.replace(/[^0-9.-]/g, '').trim())
            : NaN;
      if (!fId || !participantIds.includes(fId) || !Number.isFinite(numVal) || numVal < 0) {
        allValid = false;
        break;
      }
      cMap[fId] = toNonNegativeMinorUnits(numVal, currency);
    }
    runningSum = participantIds.reduce((acc, id) => acc + (cMap[id] ?? 0), 0);
    if (allValid && Math.abs(amountMinor - runningSum) <= 2 && runningSum > 0) {
      const diff = amountMinor - runningSum;
      if (diff !== 0) {
        cMap[participantIds[0]] = Math.max(0, (cMap[participantIds[0]] ?? 0) + diff);
      }
      customSharesMinor = cMap;
    } else {
      splitMode = 'equal';
    }
  } else {
    splitMode = 'equal';
  }

  const tags = Array.isArray(obj.tags)
    ? normalizeTagList(obj.tags.filter((t): t is string => typeof t === 'string'))
    : [];

  const result: ParsedQuickExpense = {
    description: rawDescription,
    amount: Number(rawAmount.toFixed(getCurrencyConfig(currency).decimals)),
    amountMinor,
    currency,
    category,
    date,
    paidById,
    participantIds,
    splitMode,
  };

  if (paidBySharesMinor) result.paidBySharesMinor = paidBySharesMinor;
  if (splitWeights) result.splitWeights = splitWeights;
  if (splitPercentages) result.splitPercentages = splitPercentages;
  if (customSharesMinor) result.customSharesMinor = customSharesMinor;
  if (tags.length > 0) result.tags = tags;

  return result;
}

export function buildExpenseFromQuickParse(
  parsed: ParsedQuickExpense,
): Omit<Expense, 'id'> {
  return {
    description: parsed.description,
    amountMinor: parsed.amountMinor,
    category: parsed.category,
    paidById: parsed.paidById,
    paidBySharesMinor: parsed.paidBySharesMinor,
    participantIds: parsed.participantIds,
    splitMode: parsed.splitMode,
    splitWeights: parsed.splitWeights,
    splitPercentages: parsed.splitPercentages,
    customSharesMinor: parsed.customSharesMinor,
    date: parsed.date,
    tags: parsed.tags,
  };
}

export function formatQuickParseSplitSummary(
  parsed: ParsedQuickExpense,
  friends: Friend[],
): string {
  const friendMap = new Map(friends.map((f) => [f.id, f.name]));
  const names = parsed.participantIds.map((id) => friendMap.get(id) ?? 'Traveler');

  if (parsed.splitMode === 'percentage' && parsed.splitPercentages) {
    return parsed.participantIds
      .map((id) => `${friendMap.get(id) ?? '?'} ${parsed.splitPercentages?.[id] ?? 0}%`)
      .join(' · ');
  }
  if (parsed.splitMode === 'weighted' && parsed.splitWeights) {
    return parsed.participantIds
      .map((id) => `${friendMap.get(id) ?? '?'} ${parsed.splitWeights?.[id] ?? 1}x`)
      .join(' · ');
  }
  if (parsed.splitMode === 'custom' && parsed.customSharesMinor) {
    return parsed.participantIds
      .map(
        (id) =>
          `${friendMap.get(id) ?? '?'} ${formatMinorUnits(
            parsed.customSharesMinor?.[id] ?? 0,
            parsed.currency,
          )}`,
      )
      .join(' · ');
  }
  if (parsed.participantIds.length === friends.length && friends.length > 1) {
    return `Split equally among all ${friends.length}`;
  }
  return `Split equally: ${names.join(', ')}`;
}
