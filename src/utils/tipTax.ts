import type { CurrencyCode } from '../types/trip';
import {
  parseNonNegativeMinorUnits,
} from './currency';

export type TipTaxValueMode = 'percent' | 'amount';

export const TIP_PERCENT_PRESETS = [0, 10, 15, 18, 20, 25] as const;

export interface TipTaxInput {
  subtotalInput: string;
  taxMode: TipTaxValueMode;
  taxInput: string;
  tipMode: TipTaxValueMode;
  tipInput: string;
  tipOnPostTax: boolean;
  currency: CurrencyCode;
  participantCount: number;
}

export interface TipTaxBreakdown {
  isValid: boolean;
  subtotalMinor: number;
  taxMinor: number;
  tipMinor: number;
  totalMinor: number;
  effectiveTaxPercent: number;
  effectiveTipPercent: number;
  perPersonSubtotalMinor: number;
  perPersonTaxMinor: number;
  perPersonTipMinor: number;
  perPersonTotalMinor: number;
  error: string | null;
}

export function parseNonNegativePercent(raw: string): number | null {
  const cleaned = raw.replace(/%/g, '').replace(/,/g, '').trim();
  if (!cleaned) return 0;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0 || num > 100) return null;
  return num;
}

export function computeTipTaxBreakdown(input: TipTaxInput): TipTaxBreakdown {
  const zero: TipTaxBreakdown = {
    isValid: false,
    subtotalMinor: 0,
    taxMinor: 0,
    tipMinor: 0,
    totalMinor: 0,
    effectiveTaxPercent: 0,
    effectiveTipPercent: 0,
    perPersonSubtotalMinor: 0,
    perPersonTaxMinor: 0,
    perPersonTipMinor: 0,
    perPersonTotalMinor: 0,
    error: null,
  };

  const subtotalTrimmed = input.subtotalInput.trim();
  if (!subtotalTrimmed) {
    return zero;
  }

  const subtotalMinor = parseNonNegativeMinorUnits(subtotalTrimmed, input.currency);
  if (subtotalMinor === null || subtotalMinor <= 0) {
    return { ...zero, error: 'Enter a subtotal greater than 0.' };
  }

  let taxMinor = 0;
  if (input.taxInput.trim()) {
    if (input.taxMode === 'percent') {
      const taxPct = parseNonNegativePercent(input.taxInput);
      if (taxPct === null) {
        return { ...zero, subtotalMinor, error: 'Enter a tax % between 0 and 100.' };
      }
      taxMinor = Math.round(subtotalMinor * (taxPct / 100));
    } else {
      const parsedTax = parseNonNegativeMinorUnits(input.taxInput, input.currency);
      if (parsedTax === null) {
        return { ...zero, subtotalMinor, error: 'Enter a valid non-negative tax amount.' };
      }
      taxMinor = parsedTax;
    }
  }

  const tipBaseMinor = input.tipOnPostTax ? subtotalMinor + taxMinor : subtotalMinor;

  let tipMinor = 0;
  if (input.tipInput.trim()) {
    if (input.tipMode === 'percent') {
      const tipPct = parseNonNegativePercent(input.tipInput);
      if (tipPct === null) {
        return {
          ...zero,
          subtotalMinor,
          taxMinor,
          error: 'Enter a tip % between 0 and 100.',
        };
      }
      tipMinor = Math.round(tipBaseMinor * (tipPct / 100));
    } else {
      const parsedTip = parseNonNegativeMinorUnits(input.tipInput, input.currency);
      if (parsedTip === null) {
        return {
          ...zero,
          subtotalMinor,
          taxMinor,
          error: 'Enter a valid non-negative tip amount.',
        };
      }
      tipMinor = parsedTip;
    }
  }

  const totalMinor = subtotalMinor + taxMinor + tipMinor;
  const effectiveTaxPercent =
    subtotalMinor > 0 ? Math.round((taxMinor / subtotalMinor) * 1000) / 10 : 0;
  const effectiveTipPercent =
    tipBaseMinor > 0 ? Math.round((tipMinor / tipBaseMinor) * 1000) / 10 : 0;

  const divisor = Math.max(1, input.participantCount);
  return {
    isValid: totalMinor > 0,
    subtotalMinor,
    taxMinor,
    tipMinor,
    totalMinor,
    effectiveTaxPercent,
    effectiveTipPercent,
    perPersonSubtotalMinor: Math.round(subtotalMinor / divisor),
    perPersonTaxMinor: Math.round(taxMinor / divisor),
    perPersonTipMinor: Math.round(tipMinor / divisor),
    perPersonTotalMinor: Math.round(totalMinor / divisor),
    error: null,
  };
}
