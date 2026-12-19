import type { CurrencyCode } from '../types/trip';
import { getCurrencyConfig } from './currency';

export interface ConverterCurrencyOption {
  code: string;
  name: string;
  symbol: string;
  decimals: 0 | 2;
}

export const CONVERTER_CURRENCIES: ConverterCurrencyOption[] = [
  { code: 'USD', name: 'US Dollar', symbol: '$', decimals: 2 },
  { code: 'EUR', name: 'Euro', symbol: '€', decimals: 2 },
  { code: 'GBP', name: 'British Pound', symbol: '£', decimals: 2 },
  { code: 'JPY', name: 'Japanese Yen', symbol: '¥', decimals: 0 },
  { code: 'CAD', name: 'Canadian Dollar', symbol: 'CA$', decimals: 2 },
  { code: 'AUD', name: 'Australian Dollar', symbol: 'A$', decimals: 2 },
  { code: 'CHF', name: 'Swiss Franc', symbol: 'CHF ', decimals: 2 },
  { code: 'KRW', name: 'South Korean Won', symbol: '₩', decimals: 0 },
  { code: 'THB', name: 'Thai Baht', symbol: '฿', decimals: 2 },
  { code: 'SGD', name: 'Singapore Dollar', symbol: 'S$', decimals: 2 },
  { code: 'MXN', name: 'Mexican Peso', symbol: 'MX$', decimals: 2 },
  { code: 'NZD', name: 'New Zealand Dollar', symbol: 'NZ$', decimals: 2 },
];

export interface ExchangeRateSuggestion {
  from: CurrencyCode;
  to: CurrencyCode;
  rate: number;
  date: string;
  source: string;
}

export interface LiveRatesTable {
  base: string;
  date: string;
  source: string;
  rates: Record<string, number>;
}

interface FrankfurterResponse {
  amount?: number;
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

export function getConverterCurrencyMeta(code: string): ConverterCurrencyOption {
  return (
    CONVERTER_CURRENCIES.find((c) => c.code === code) ?? {
      code,
      name: code,
      symbol: `${code} `,
      decimals: 2,
    }
  );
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

export function convertLiveAmount(
  rawAmount: string,
  rate: number,
  targetDecimals: 0 | 2,
): number | null {
  const cleaned = rawAmount.replace(/,/g, '').trim();
  if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;

  const value = Number(cleaned);
  if (!Number.isFinite(value) || value < 0) return null;
  if (!Number.isFinite(rate) || rate <= 0) return null;

  const converted = value * rate;
  const factor = targetDecimals === 0 ? 1 : 100;
  return Math.round(converted * factor) / factor;
}

export function formatConvertedCurrencyValue(
  value: number,
  currencyCode: string,
): string {
  const meta = getConverterCurrencyMeta(currencyCode);
  const formatted = value.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  return `${meta.symbol}${formatted}`;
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

export interface WorldExchangeRateQuote {
  from: string;
  to: CurrencyCode;
  rate: number;
  date: string;
  source: string;
}

export async function fetchWorldExchangeRate(
  fromCurrencyCode: string,
  toCurrency: CurrencyCode,
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  },
): Promise<WorldExchangeRateQuote> {
  const from = fromCurrencyCode.trim().toUpperCase();
  if (from === toCurrency) {
    return {
      from,
      to: toCurrency,
      rate: 1,
      date: new Date().toISOString().slice(0, 10),
      source: 'Parity',
    };
  }

  const doFetch = options?.fetchImpl ?? fetch;
  const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(from)}&symbols=${encodeURIComponent(toCurrency)}`;

  const response = await doFetch(url, {
    method: 'GET',
    signal: options?.signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Exchange rate unavailable for ${from} → ${toCurrency} (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as FrankfurterResponse;
  const rate = data?.rates?.[toCurrency];
  if (typeof rate !== 'number' || !Number.isFinite(rate) || rate <= 0) {
    throw new Error(`No live exchange rate available for ${from} → ${toCurrency}.`);
  }

  return {
    from,
    to: toCurrency,
    rate,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    source: 'Frankfurter (ECB)',
  };
}

export async function fetchLiveRatesTable(
  baseCurrency: string,
  targetCurrencies: string[],
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  },
): Promise<LiveRatesTable> {
  const symbols = Array.from(
    new Set(targetCurrencies.filter((code) => code !== baseCurrency)),
  );
  if (symbols.length === 0) {
    return {
      base: baseCurrency,
      date: new Date().toISOString().slice(0, 10),
      source: 'Parity',
      rates: { [baseCurrency]: 1 },
    };
  }

  const doFetch = options?.fetchImpl ?? fetch;
  const url = `https://api.frankfurter.dev/v1/latest?base=${encodeURIComponent(baseCurrency)}&symbols=${encodeURIComponent(symbols.join(','))}`;

  const response = await doFetch(url, {
    method: 'GET',
    signal: options?.signal,
    headers: {
      Accept: 'application/json',
    },
  });

  if (!response.ok) {
    throw new Error(`Live rates lookup failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as FrankfurterResponse;
  if (!data?.rates || typeof data.rates !== 'object') {
    throw new Error(`No exchange rates returned for ${baseCurrency}.`);
  }

  const rates: Record<string, number> = { [baseCurrency]: 1 };
  for (const [code, rate] of Object.entries(data.rates)) {
    if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
      rates[code] = rate;
    }
  }

  return {
    base: baseCurrency,
    date: typeof data.date === 'string' ? data.date : new Date().toISOString().slice(0, 10),
    source: 'Frankfurter (ECB)',
    rates,
  };
}
