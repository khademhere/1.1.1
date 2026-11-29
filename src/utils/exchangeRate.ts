import type { CurrencyCode } from '../types/trip';
import { getCurrencyConfig } from './currency';

export interface ExchangeRateSuggestion {
  from: CurrencyCode;
  to: CurrencyCode;
  rate: number;
  date: string;
  source: string;
}

interface FrankfurterResponse {
  amount?: number;
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

export function formatExchangeRate(rate: number): string {
  if (!Number.isFinite(rate) || rate <= 0) return '';
  const decimals = rate < 0.1 ? 6 : 4;
  return Number(rate.toFixed(decimals)).toString();
}

export function parseExchangeRate(raw: string): number | null {
  const cleaned = raw.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
  const num = Number(cleaned);
  return Number.isFinite(num) && num > 0 ? num : null;
}

export function convertAmountToBaseMinor(
  rawForeignAmount: string,
  _fromCurrency: CurrencyCode,
  baseCurrency: CurrencyCode,
  exchangeRate: number,
): number | null {
  const cleaned = rawForeignAmount.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const foreignValue = Number(cleaned);
  if (!Number.isFinite(foreignValue) || foreignValue <= 0) return null;
  if (!Number.isFinite(exchangeRate) || exchangeRate <= 0) return null;

  const { decimals } = getCurrencyConfig(baseCurrency);
  const factor = decimals === 0 ? 1 : 100;
  const convertedMinor = Math.round(foreignValue * exchangeRate * factor);
  return convertedMinor > 0 ? convertedMinor : null;
}

export async function fetchSuggestedExchangeRate(
  fromCurrency: CurrencyCode,
  toCurrency: CurrencyCode,
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  },
): Promise<ExchangeRateSuggestion> {
  if (fromCurrency === toCurrency) {
    return {
      from: fromCurrency,
      to: toCurrency,
      rate: 1,
      date: new Date().toISOString().slice(0, 10),
      source: 'Parity',
    };
  }

  const doFetch = options?.fetchImpl ?? fetch;
  const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(fromCurrency)}&symbols=${encodeURIComponent(toCurrency)}`;

  const response = await doFetch(url, {
    method: 'GET',
    signal: options?.signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Exchange rate lookup failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as FrankfurterResponse;
  const rate = data?.rates?.[toCurrency];
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error(`No exchange rate available for ${fromCurrency} to ${toCurrency}.`);
  }

  return {
    from: fromCurrency,
    to: toCurrency,
    rate,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    source: 'Frankfurter (ECB)',
  };
}
