import type { CurrencyCode, CurrencyConfig } from '../types/trip';

export const CURRENCIES: Record<CurrencyCode, CurrencyConfig> = {
  USD: { code: 'USD', symbol: '$', label: 'USD ($)', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', label: 'EUR (€)', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', label: 'GBP (£)', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', label: 'JPY (¥)', decimals: 0 },
  CAD: { code: 'CAD', symbol: 'CA$', label: 'CAD (CA$)', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', label: 'AUD (A$)', decimals: 2 },
};

export function getCurrencyConfig(code: CurrencyCode): CurrencyConfig {
  return CURRENCIES[code] ?? CURRENCIES.USD;
}

export function parseAmountToMinorUnits(raw: string, currency: CurrencyCode): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return null;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num) || num <= 0) return null;

  const { decimals } = getCurrencyConfig(currency);
  const factor = decimals === 0 ? 1 : 100;
  const minor = Math.round(num * factor);
  return minor > 0 ? minor : null;
}

export function parseNonNegativeMinorUnits(raw: string, currency: CurrencyCode): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned) return 0;
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num) || num < 0) return null;

  const { decimals } = getCurrencyConfig(currency);
  const factor = decimals === 0 ? 1 : 100;
  return Math.round(num * factor);
}

export function formatMinorUnitsInput(amountMinor: number, currency: CurrencyCode): string {
  const { decimals } = getCurrencyConfig(currency);
  if (decimals === 0) {
    return String(Math.round(amountMinor));
  }
  return (amountMinor / 100).toFixed(2);
}

export function formatMinorUnits(amountMinor: number, currency: CurrencyCode): string {
  const { symbol, decimals } = getCurrencyConfig(currency);
  const absMinor = Math.abs(amountMinor);
  const value = decimals === 0 ? absMinor : absMinor / 100;
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
  return amountMinor < 0 ? `-${symbol}${formatted}` : `${symbol}${formatted}`;
}

export function formatSignedMinorUnits(amountMinor: number, currency: CurrencyCode): string {
  if (amountMinor === 0) {
    return formatMinorUnits(0, currency);
  }
  const sign = amountMinor > 0 ? '+' : '-';
  return `${sign}${formatMinorUnits(Math.abs(amountMinor), currency)}`;
}
