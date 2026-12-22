import type { CurrencyCode } from '../types/trip';
import { formatMinorUnits } from './currency';

export interface PartialSettlementPreset {
  id: '25' | '50' | '75' | '100';
  label: string;
  amountMinor: number;
  isFull: boolean;
}

export interface PartialSettlementPreview {
  valid: boolean;
  isPartial: boolean;
  isFull: boolean;
  paidAmountMinor: number;
  remainingMinor: number;
  percentPaid: number;
  error?: string;
}

export function computePresetAmounts(totalMinor: number): PartialSettlementPreset[] {
  const safeTotal = Math.max(0, Math.round(totalMinor));
  if (safeTotal <= 0) return [];

  const q25 = Math.max(1, Math.round(safeTotal * 0.25));
  const q50 = Math.max(1, Math.round(safeTotal * 0.5));
  const q75 = Math.max(1, Math.round(safeTotal * 0.75));

  return [
    { id: '25', label: '25%', amountMinor: Math.min(safeTotal, q25), isFull: q25 >= safeTotal },
    { id: '50', label: '50%', amountMinor: Math.min(safeTotal, q50), isFull: q50 >= safeTotal },
    { id: '75', label: '75%', amountMinor: Math.min(safeTotal, q75), isFull: q75 >= safeTotal },
    { id: '100', label: 'Full', amountMinor: safeTotal, isFull: true },
  ];
}

export function computePartialSettlementPreview(
  totalMinor: number,
  paidMinor: number | null | undefined,
  currency: CurrencyCode,
): PartialSettlementPreview {
  const safeTotal = Math.max(0, Math.round(totalMinor));
  if (safeTotal <= 0) {
    return {
      valid: false,
      isPartial: false,
      isFull: false,
      paidAmountMinor: 0,
      remainingMinor: 0,
      percentPaid: 0,
      error: 'Settlement total must be greater than 0.',
    };
  }

  if (paidMinor === null || paidMinor === undefined || !Number.isFinite(paidMinor)) {
    return {
      valid: false,
      isPartial: false,
      isFull: false,
      paidAmountMinor: 0,
      remainingMinor: safeTotal,
      percentPaid: 0,
      error: 'Enter a valid payment amount greater than 0.',
    };
  }

  const roundedPaid = Math.round(paidMinor);
  if (roundedPaid <= 0) {
    return {
      valid: false,
      isPartial: false,
      isFull: false,
      paidAmountMinor: 0,
      remainingMinor: safeTotal,
      percentPaid: 0,
      error: 'Payment amount must be greater than 0.',
    };
  }

  if (roundedPaid > safeTotal) {
    return {
      valid: false,
      isPartial: false,
      isFull: false,
      paidAmountMinor: roundedPaid,
      remainingMinor: 0,
      percentPaid: 100,
      error: `Payment cannot exceed the owed balance (${formatMinorUnits(safeTotal, currency)}).`,
    };
  }

  const remainingMinor = safeTotal - roundedPaid;
  const isPartial = remainingMinor > 0;
  const percentPaid = Math.round((roundedPaid / safeTotal) * 100);

  return {
    valid: true,
    isPartial,
    isFull: !isPartial,
    paidAmountMinor: roundedPaid,
    remainingMinor,
    percentPaid,
  };
}

export function buildPartialSettlementNote(
  baseNote: string | undefined,
  paidMinor: number,
  totalMinor: number,
  currency: CurrencyCode,
): string | undefined {
  const trimmed = baseNote?.trim() ?? '';
  const remainingMinor = Math.max(0, Math.round(totalMinor) - Math.round(paidMinor));
  if (remainingMinor <= 0) {
    return trimmed || undefined;
  }
  const tag = `Partial payment (${formatMinorUnits(paidMinor, currency)} of ${formatMinorUnits(totalMinor, currency)} · ${formatMinorUnits(remainingMinor, currency)} left)`;
  if (!trimmed) {
    return tag.slice(0, 240);
  }
  return `${trimmed} · ${tag}`.slice(0, 240);
}

export function isPartialSettlementNote(note: string | undefined): boolean {
  if (!note) return false;
  return /\bpartial payment\b/i.test(note);
}
