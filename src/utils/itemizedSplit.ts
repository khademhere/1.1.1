import type { CurrencyCode, ReceiptLineItem } from '../types/trip';
import { getCurrencyConfig } from './currency';

export interface ItemizedSplitInput {
  lineItems: ReceiptLineItem[];
  taxMinor?: number;
  tipMinor?: number;
  friendOrderIds: string[];
  receiptCurrency?: CurrencyCode;
  baseCurrency?: CurrencyCode;
  exchangeRate?: number;
}

export interface ItemizedSplitResult {
  validItemCount: number;
  subtotalReceiptMinor: number;
  taxReceiptMinor: number;
  tipReceiptMinor: number;
  totalReceiptMinor: number;
  totalBaseMinor: number;
  participantIds: string[];
  perPersonSubtotalReceiptMinor: Record<string, number>;
  perPersonTaxReceiptMinor: Record<string, number>;
  perPersonTipReceiptMinor: Record<string, number>;
  perPersonTotalReceiptMinor: Record<string, number>;
  perPersonBaseSharesMinor: Record<string, number>;
}

/**
 * Deterministically distributes an integer minor-unit total across non-negative weights
 * using Hamilton's largest-remainder method so the returned shares sum exactly to totalMinor.
 */
export function distributeLargestRemainder(
  totalMinor: number,
  weights: number[],
): number[] {
  if (weights.length === 0) return [];
  const target = Math.max(0, Math.round(totalMinor));
  if (target === 0) return weights.map(() => 0);

  const safeWeights = weights.map((w) => (Number.isFinite(w) && w > 0 ? w : 0));
  const weightSum = safeWeights.reduce((acc, w) => acc + w, 0);

  if (weightSum <= 0) {
    const count = weights.length;
    const base = Math.floor(target / count);
    const rem = target % count;
    return weights.map((_, idx) => base + (idx < rem ? 1 : 0));
  }

  const exacts = safeWeights.map((w) => (target * w) / weightSum);
  const floors = exacts.map((val) => Math.floor(val));
  const floorSum = floors.reduce((acc, val) => acc + val, 0);
  let remainder = target - floorSum;

  const rankedIndices = exacts
    .map((val, idx) => ({
      idx,
      frac: val - floors[idx],
    }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < rankedIndices.length && remainder > 0; i += 1) {
    floors[rankedIndices[i].idx] += 1;
    remainder -= 1;
  }

  return floors;
}

export function orderParticipants(
  participantIds: string[],
  friendOrderIds: string[],
): string[] {
  const unique = Array.from(new Set(participantIds));
  const ordered = friendOrderIds.filter((id) => unique.includes(id));
  for (const id of unique) {
    if (!ordered.includes(id)) {
      ordered.push(id);
    }
  }
  return ordered;
}

export function convertReceiptMinorToBaseMinor(
  receiptMinor: number,
  receiptCurrency: CurrencyCode,
  baseCurrency: CurrencyCode,
  exchangeRate: number,
): number {
  const safeMinor = Math.max(0, Math.round(receiptMinor));
  if (safeMinor === 0) return 0;
  if (receiptCurrency === baseCurrency) return safeMinor;
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) return safeMinor;

  const receiptFactor = getCurrencyConfig(receiptCurrency).decimals === 0 ? 1 : 100;
  const baseFactor = getCurrencyConfig(baseCurrency).decimals === 0 ? 1 : 100;
  const receiptAmount = safeMinor / receiptFactor;
  return Math.max(0, Math.round(receiptAmount * exchangeRate * baseFactor));
}

export function computeItemizedSplit(
  input: ItemizedSplitInput,
): ItemizedSplitResult {
  const taxReceiptMinor = Math.max(0, Math.round(input.taxMinor ?? 0));
  const tipReceiptMinor = Math.max(0, Math.round(input.tipMinor ?? 0));

  const perPersonSubtotalReceiptMinor: Record<string, number> = {};
  const activeParticipantSet = new Set<string>();
  let subtotalReceiptMinor = 0;
  let validItemCount = 0;

  for (const item of input.lineItems) {
    const amountMinor = Math.max(0, Math.round(item.amountMinor));
    const orderedItemParticipants = orderParticipants(
      item.participantIds,
      input.friendOrderIds,
    );
    if (amountMinor <= 0 || orderedItemParticipants.length === 0) {
      continue;
    }

    validItemCount += 1;
    subtotalReceiptMinor += amountMinor;
    const itemShares = distributeLargestRemainder(
      amountMinor,
      orderedItemParticipants.map(() => 1),
    );
    orderedItemParticipants.forEach((id, idx) => {
      activeParticipantSet.add(id);
      perPersonSubtotalReceiptMinor[id] =
        (perPersonSubtotalReceiptMinor[id] ?? 0) + itemShares[idx];
    });
  }

  const participantIds = orderParticipants(
    Array.from(activeParticipantSet),
    input.friendOrderIds,
  );

  const weights = participantIds.map(
    (id) => perPersonSubtotalReceiptMinor[id] ?? 0,
  );
  const taxShares = distributeLargestRemainder(taxReceiptMinor, weights);
  const tipShares = distributeLargestRemainder(tipReceiptMinor, weights);

  const perPersonTaxReceiptMinor: Record<string, number> = {};
  const perPersonTipReceiptMinor: Record<string, number> = {};
  const perPersonTotalReceiptMinor: Record<string, number> = {};

  participantIds.forEach((id, idx) => {
    const sub = perPersonSubtotalReceiptMinor[id] ?? 0;
    const tax = taxShares[idx] ?? 0;
    const tip = tipShares[idx] ?? 0;
    perPersonTaxReceiptMinor[id] = tax;
    perPersonTipReceiptMinor[id] = tip;
    perPersonTotalReceiptMinor[id] = sub + tax + tip;
  });

  const totalReceiptMinor =
    subtotalReceiptMinor +
    (participantIds.length > 0 ? taxReceiptMinor + tipReceiptMinor : 0);

  const isForeign =
    Boolean(input.receiptCurrency) &&
    Boolean(input.baseCurrency) &&
    input.receiptCurrency !== input.baseCurrency &&
    typeof input.exchangeRate === 'number' &&
    input.exchangeRate > 0;

  const totalBaseMinor =
    isForeign && input.receiptCurrency && input.baseCurrency && input.exchangeRate
      ? convertReceiptMinorToBaseMinor(
          totalReceiptMinor,
          input.receiptCurrency,
          input.baseCurrency,
          input.exchangeRate,
        )
      : totalReceiptMinor;

  const perPersonBaseSharesMinor: Record<string, number> = {};
  if (participantIds.length > 0) {
    if (!isForeign) {
      for (const id of participantIds) {
        perPersonBaseSharesMinor[id] = perPersonTotalReceiptMinor[id] ?? 0;
      }
    } else {
      const receiptWeights = participantIds.map(
        (id) => perPersonTotalReceiptMinor[id] ?? 0,
      );
      const baseShares = distributeLargestRemainder(totalBaseMinor, receiptWeights);
      participantIds.forEach((id, idx) => {
        perPersonBaseSharesMinor[id] = baseShares[idx] ?? 0;
      });
    }
  }

  return {
    validItemCount,
    subtotalReceiptMinor,
    taxReceiptMinor,
    tipReceiptMinor,
    totalReceiptMinor,
    totalBaseMinor,
    participantIds,
    perPersonSubtotalReceiptMinor,
    perPersonTaxReceiptMinor,
    perPersonTipReceiptMinor,
    perPersonTotalReceiptMinor,
    perPersonBaseSharesMinor,
  };
}

export function formatItemizedSummary(
  lineItems: ReceiptLineItem[] | undefined,
  taxMinor?: number,
  tipMinor?: number,
): string {
  const count = (lineItems ?? []).filter(
    (item) => item.amountMinor > 0 && item.participantIds.length > 0,
  ).length;
  const itemPart = `${count} ${count === 1 ? 'item' : 'items'}`;
  const hasTax = (taxMinor ?? 0) > 0;
  const hasTip = (tipMinor ?? 0) > 0;
  if (hasTax && hasTip) return `Itemized (${itemPart} + tax & tip)`;
  if (hasTax) return `Itemized (${itemPart} + tax)`;
  if (hasTip) return `Itemized (${itemPart} + tip)`;
  return `Itemized (${itemPart})`;
}
