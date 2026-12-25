import type { CurrencyCode, Expense, TripState } from '../types/trip';
import { getCurrencyConfig } from './currency';

export type FxVolatilitySeverity = 'calm' | 'moderate' | 'high';

export interface HistoricalRatePoint {
  date: string; // YYYY-MM-DD
  rate: number;
}

export interface HistoricalRateSeries {
  base: string;
  quote: string;
  startDate: string;
  endDate: string;
  source: string;
  points: HistoricalRatePoint[];
  fetchedAt: string; // ISO timestamp
}

export interface ReceiptFxDriftItem {
  expenseId: string;
  description: string;
  date: string;
  originalCurrency: CurrencyCode;
  originalAmountMinor: number;
  recordedRate: number; // trip currency per 1 unit of originalCurrency
  settlementRate: number; // trip currency per 1 unit of originalCurrency
  recordedBaseMinor: number;
  atSettlementBaseMinor: number;
  deltaBaseMinor: number; // positive = costs more in trip currency at settlement
  percentShift: number;
}

export interface FxVolatilityReport {
  base: string;
  quote: string;
  requestedStartDate: string;
  requestedEndDate: string;
  bookingPoint: HistoricalRatePoint;
  settlementPoint: HistoricalRatePoint;
  minPoint: HistoricalRatePoint;
  maxPoint: HistoricalRatePoint;
  averageRate: number;
  rateDelta: number;
  percentShift: number; // ((settlement - booking) / booking) * 100
  absPercentShift: number;
  rangePercent: number; // ((max - min) / min) * 100
  severity: FxVolatilitySeverity;
  direction: 'up' | 'down' | 'flat';
  // How much more (positive) or less (negative) a trip costing `totalTripSpendMinor`
  // would cost in `base` currency if foreign purchasing power stayed constant.
  tripSpendImpactBaseMinor: number | null;
  headline: string;
  summary: string;
  badgeLabel: string;
  points: HistoricalRatePoint[];
  source: string;
}

const DESTINATION_CURRENCY_KEYWORDS: Array<{ keywords: string[]; currency: string }> = [
  {
    keywords: [
      'kyoto',
      'tokyo',
      'hakone',
      'osaka',
      'sapporo',
      'japan',
      'fukuoka',
      'hiroshima',
      'nara',
      'okinawa',
    ],
    currency: 'JPY',
  },
  {
    keywords: [
      'paris',
      'nice',
      'lyon',
      'france',
      'rome',
      'milan',
      'florence',
      'venice',
      'italy',
      'barcelona',
      'madrid',
      'spain',
      'berlin',
      'munich',
      'germany',
      'amsterdam',
      'netherlands',
      'lisbon',
      'porto',
      'portugal',
      'athens',
      'santorini',
      'greece',
      'vienna',
      'austria',
      'dublin',
      'ireland',
      'europe',
    ],
    currency: 'EUR',
  },
  {
    keywords: ['london', 'edinburgh', 'uk', 'england', 'scotland', 'manchester'],
    currency: 'GBP',
  },
  {
    keywords: ['zurich', 'geneva', 'interlaken', 'zermatt', 'swiss', 'switzerland'],
    currency: 'CHF',
  },
  { keywords: ['seoul', 'busan', 'jeju', 'korea'], currency: 'KRW' },
  { keywords: ['bangkok', 'phuket', 'chiang mai', 'thailand'], currency: 'THB' },
  { keywords: ['singapore'], currency: 'SGD' },
  { keywords: ['mexico city', 'cancun', 'tulum', 'oaxaca', 'mexico'], currency: 'MXN' },
  { keywords: ['sydney', 'melbourne', 'brisbane', 'australia'], currency: 'AUD' },
  { keywords: ['toronto', 'montreal', 'vancouver', 'banff', 'canada'], currency: 'CAD' },
  { keywords: ['auckland', 'queenstown', 'new zealand'], currency: 'NZD' },
  {
    keywords: ['new york', 'nyc', 'san francisco', 'los angeles', 'chicago', 'miami', 'hawaii', 'usa'],
    currency: 'USD',
  },
];

const CACHE_PREFIX = 'wayfare-split:fx-series-v1:';
const CACHE_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours

interface FrankfurterTimeSeriesResponse {
  amount?: number;
  base?: string;
  start_date?: string;
  end_date?: string;
  rates?: Record<string, Record<string, number>>;
}

interface FrankfurterSingleDateResponse {
  amount?: number;
  base?: string;
  date?: string;
  rates?: Record<string, number>;
}

function isIsoDate(value: string): boolean {
  return /^\d{4}-\d{2}-\d{2}$/.test(value);
}

function shiftIsoDateDays(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + deltaDays);
  return dt.toISOString().slice(0, 10);
}

export function clampFxDateWindow(
  rawStartDate: string,
  rawEndDate: string,
  todayIso: string = new Date().toISOString().slice(0, 10),
): { startDate: string; endDate: string; wasClampedToToday: boolean } {
  const safeToday = isIsoDate(todayIso) ? todayIso : new Date().toISOString().slice(0, 10);
  let start = isIsoDate(rawStartDate) ? rawStartDate : shiftIsoDateDays(safeToday, -14);
  let end = isIsoDate(rawEndDate) ? rawEndDate : safeToday;
  let wasClampedToToday = false;

  if (end > safeToday) {
    end = safeToday;
    wasClampedToToday = true;
  }
  if (start > end) {
    // If booking date is in the future relative to today, compare the trailing 30 days
    start = shiftIsoDateDays(end, -30);
    wasClampedToToday = true;
  }
  if (start === end) {
    start = shiftIsoDateDays(end, -7);
  }

  return { startDate: start, endDate: end, wasClampedToToday };
}

export function inferVolatilityTargetCurrency(
  trip: Pick<TripState, 'tripName' | 'currency' | 'expenses' | 'milestones'>,
): string {
  const base = trip.currency;

  // 1. Prefer the most common foreign originalCurrency across logged receipts
  const counts = new Map<string, number>();
  for (const exp of trip.expenses) {
    if (exp.isSettlement) continue;
    if (exp.originalCurrency && exp.originalCurrency !== base) {
      counts.set(exp.originalCurrency, (counts.get(exp.originalCurrency) ?? 0) + 1);
    }
  }
  if (counts.size > 0) {
    const sorted = Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
    return sorted[0][0];
  }

  // 2. Infer from destination keywords in trip name, milestones, and receipt locations
  const haystack = [
    trip.tripName,
    ...(trip.milestones ?? []).map((m) => `${m.city ?? ''} ${m.location ?? ''} ${m.title}`),
    ...trip.expenses.map((e) => `${e.location?.city ?? ''} ${e.location?.country ?? ''}`),
  ]
    .join(' ')
    .toLowerCase();

  for (const entry of DESTINATION_CURRENCY_KEYWORDS) {
    if (
      entry.currency !== base &&
      entry.keywords.some((kw) => haystack.includes(kw))
    ) {
      return entry.currency;
    }
  }

  // 3. Sensible default distinct from base currency
  return base === 'JPY' ? 'USD' : base === 'EUR' ? 'USD' : 'EUR';
}

export function readCachedRateSeries(
  base: string,
  quote: string,
  startDate: string,
  endDate: string,
): HistoricalRateSeries | null {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return null;
    const key = `${CACHE_PREFIX}${base}:${quote}:${startDate}:${endDate}`;
    const raw = window.localStorage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as HistoricalRateSeries;
    if (!parsed || !Array.isArray(parsed.points) || parsed.points.length === 0) {
      return null;
    }
    const ageMs = Date.now() - Date.parse(parsed.fetchedAt);
    if (!Number.isFinite(ageMs) || ageMs > CACHE_TTL_MS) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function writeCachedRateSeries(series: HistoricalRateSeries): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    const key = `${CACHE_PREFIX}${series.base}:${series.quote}:${series.startDate}:${series.endDate}`;
    window.localStorage.setItem(key, JSON.stringify(series));
  } catch {
    // Ignore quota or restricted storage errors
  }
}

export async function fetchHistoricalRateSeries(
  baseCurrency: string,
  quoteCurrency: string,
  rawStartDate: string,
  rawEndDate: string,
  options?: {
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
    todayIso?: string;
    skipCache?: boolean;
  },
): Promise<HistoricalRateSeries> {
  const base = baseCurrency.trim().toUpperCase();
  const quote = quoteCurrency.trim().toUpperCase();
  const { startDate, endDate } = clampFxDateWindow(
    rawStartDate,
    rawEndDate,
    options?.todayIso,
  );

  if (base === quote) {
    return {
      base,
      quote,
      startDate,
      endDate,
      source: 'Parity',
      points: [
        { date: startDate, rate: 1 },
        { date: endDate, rate: 1 },
      ],
      fetchedAt: new Date().toISOString(),
    };
  }

  if (!options?.skipCache && !options?.fetchImpl) {
    const cached = readCachedRateSeries(base, quote, startDate, endDate);
    if (cached) return cached;
  }

  const doFetch = options?.fetchImpl ?? fetch;
  const rangeUrl = `https://api.frankfurter.dev/v1/${encodeURIComponent(startDate)}..${encodeURIComponent(endDate)}?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(quote)}`;

  const response = await doFetch(rangeUrl, {
    method: 'GET',
    signal: options?.signal,
    headers: { Accept: 'application/json' },
  });

  if (!response.ok) {
    throw new Error(`Historical FX lookup failed (HTTP ${response.status}).`);
  }

  const data = (await response.json()) as FrankfurterTimeSeriesResponse;
  const points: HistoricalRatePoint[] = [];

  if (data?.rates && typeof data.rates === 'object') {
    for (const [date, rateMap] of Object.entries(data.rates)) {
      const rate = rateMap?.[quote];
      if (typeof rate === 'number' && Number.isFinite(rate) && rate > 0) {
        points.push({ date, rate });
      }
    }
  }

  points.sort((a, b) => a.date.localeCompare(b.date));

  // If the selected window fell solely on a weekend/holiday with only 1 point,
  // fetch the closest prior business day to give a meaningful comparison.
  if (points.length === 1) {
    const priorStart = shiftIsoDateDays(startDate, -7);
    const priorUrl = `https://api.frankfurter.dev/v1/${encodeURIComponent(priorStart)}?base=${encodeURIComponent(base)}&symbols=${encodeURIComponent(quote)}`;
    try {
      const priorRes = await doFetch(priorUrl, {
        method: 'GET',
        signal: options?.signal,
        headers: { Accept: 'application/json' },
      });
      if (priorRes.ok) {
        const priorData = (await priorRes.json()) as FrankfurterSingleDateResponse;
        const priorRate = priorData?.rates?.[quote];
        const priorDate = typeof priorData?.date === 'string' ? priorData.date : priorStart;
        if (
          typeof priorRate === 'number' &&
          Number.isFinite(priorRate) &&
          priorRate > 0 &&
          priorDate < points[0].date
        ) {
          points.unshift({ date: priorDate, rate: priorRate });
        }
      }
    } catch {
      // Keep the single valid point if prior lookup fails
    }
  }

  if (points.length === 0) {
    throw new Error(`No historical ECB rates available for ${base} → ${quote}.`);
  }

  const series: HistoricalRateSeries = {
    base,
    quote,
    startDate: data.start_date ?? startDate,
    endDate: data.end_date ?? endDate,
    source: 'Frankfurter (ECB)',
    points,
    fetchedAt: new Date().toISOString(),
  };

  if (!options?.fetchImpl) {
    writeCachedRateSeries(series);
  }

  return series;
}

export function classifyFxVolatility(
  absPercentShift: number,
  rangePercent: number,
): FxVolatilitySeverity {
  if (absPercentShift >= 3 || rangePercent >= 5) return 'high';
  if (absPercentShift >= 1 || rangePercent >= 2) return 'moderate';
  return 'calm';
}

export function formatSignedPercent(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (rounded === 0) return '0.00%';
  return `${rounded > 0 ? '+' : ''}${rounded.toFixed(2)}%`;
}

export function analyzeFxVolatility(
  series: HistoricalRateSeries,
  options?: {
    totalTripSpendMinor?: number;
    baseCurrencyCode?: CurrencyCode;
    requestedStartDate?: string;
    requestedEndDate?: string;
  },
): FxVolatilityReport | null {
  const points = [...series.points]
    .filter((p) => Number.isFinite(p.rate) && p.rate > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length === 0) return null;

  const bookingPoint = points[0];
  const settlementPoint = points[points.length - 1];

  let minPoint = points[0];
  let maxPoint = points[0];
  let sum = 0;

  for (const pt of points) {
    sum += pt.rate;
    if (pt.rate < minPoint.rate) minPoint = pt;
    if (pt.rate > maxPoint.rate) maxPoint = pt;
  }

  const averageRate = sum / points.length;
  const rateDelta = settlementPoint.rate - bookingPoint.rate;
  const percentShift = ((settlementPoint.rate - bookingPoint.rate) / bookingPoint.rate) * 100;
  const absPercentShift = Math.abs(percentShift);
  const rangePercent = ((maxPoint.rate - minPoint.rate) / minPoint.rate) * 100;

  const direction: FxVolatilityReport['direction'] =
    absPercentShift < 0.05 ? 'flat' : percentShift > 0 ? 'up' : 'down';

  const severity = classifyFxVolatility(absPercentShift, rangePercent);

  // If the group holds `base` currency and spends in `quote`,
  // booking a trip worth `totalTripSpendMinor` in `base` locks in
  // `totalTripSpendMinor * bookingRate` units of `quote`.
  // At settlement, buying that same `quote` basket costs:
  // `totalTripSpendMinor * (bookingRate / settlementRate)`.
  let tripSpendImpactBaseMinor: number | null = null;
  if (
    typeof options?.totalTripSpendMinor === 'number' &&
    options.totalTripSpendMinor > 0 &&
    settlementPoint.rate > 0
  ) {
    const equivalentAtSettlement =
      options.totalTripSpendMinor * (bookingPoint.rate / settlementPoint.rate);
    tripSpendImpactBaseMinor = Math.round(
      equivalentAtSettlement - options.totalTripSpendMinor,
    );
  }

  const shortPct =
    absPercentShift < 0.05
      ? '0.0%'
      : `${percentShift > 0 ? '+' : ''}${percentShift.toFixed(1)}%`;

  const badgeLabel =
    severity === 'calm'
      ? `${series.base}/${series.quote} ${shortPct}`
      : `${series.base}/${series.quote} ${shortPct}`;

  let headline = '';
  let summary = '';

  if (severity === 'high') {
    headline = `High FX volatility: ${series.base}/${series.quote} moved ${formatSignedPercent(percentShift)}`;
  } else if (severity === 'moderate') {
    headline = `Moderate FX shift: ${series.base}/${series.quote} moved ${formatSignedPercent(percentShift)}`;
  } else {
    headline = `Stable FX rate: ${series.base}/${series.quote} moved ${formatSignedPercent(percentShift)}`;
  }

  if (direction === 'up') {
    summary = `${series.base} strengthened vs ${series.quote} between ${bookingPoint.date} and ${settlementPoint.date} (${rangePercent.toFixed(2)}% peak-to-trough swing). Settling ${series.quote}-denominated bills in ${series.base} costs less now.`;
  } else if (direction === 'down') {
    summary = `${series.quote} strengthened vs ${series.base} between ${bookingPoint.date} and ${settlementPoint.date} (${rangePercent.toFixed(2)}% peak-to-trough swing). Settling ${series.quote}-denominated bills in ${series.base} costs more now.`;
  } else {
    summary = `${series.base}/${series.quote} stayed nearly flat between ${bookingPoint.date} and ${settlementPoint.date} (${rangePercent.toFixed(2)}% peak-to-trough swing).`;
  }

  return {
    base: series.base,
    quote: series.quote,
    requestedStartDate: options?.requestedStartDate ?? series.startDate,
    requestedEndDate: options?.requestedEndDate ?? series.endDate,
    bookingPoint,
    settlementPoint,
    minPoint,
    maxPoint,
    averageRate,
    rateDelta,
    percentShift,
    absPercentShift,
    rangePercent,
    severity,
    direction,
    tripSpendImpactBaseMinor,
    headline,
    summary,
    badgeLabel,
    points,
    source: series.source,
  };
}

export function computeReceiptFxDrift(
  expenses: Expense[],
  tripCurrency: CurrencyCode,
  settlementBasePerQuoteRates: Record<string, number>,
): ReceiptFxDriftItem[] {
  const { decimals } = getCurrencyConfig(tripCurrency);
  const factor = decimals === 0 ? 1 : 100;
  const items: ReceiptFxDriftItem[] = [];

  for (const exp of expenses) {
    if (exp.isSettlement || exp.isRefund) continue;
    if (
      !exp.originalCurrency ||
      exp.originalCurrency === tripCurrency ||
      !exp.originalAmountMinor ||
      !exp.exchangeRate ||
      exp.exchangeRate <= 0
    ) {
      continue;
    }

    const settlementRate = settlementBasePerQuoteRates[exp.originalCurrency];
    if (typeof settlementRate !== 'number' || !Number.isFinite(settlementRate) || settlementRate <= 0) {
      continue;
    }

    const origConfig = getCurrencyConfig(exp.originalCurrency);
    const origMajor = exp.originalAmountMinor / (origConfig.decimals === 0 ? 1 : 100);
    const atSettlementBaseMinor = Math.round(origMajor * settlementRate * factor);
    const deltaBaseMinor = atSettlementBaseMinor - exp.amountMinor;
    const percentShift = ((settlementRate - exp.exchangeRate) / exp.exchangeRate) * 100;

    items.push({
      expenseId: exp.id,
      description: exp.description,
      date: exp.date,
      originalCurrency: exp.originalCurrency,
      originalAmountMinor: exp.originalAmountMinor,
      recordedRate: exp.exchangeRate,
      settlementRate,
      recordedBaseMinor: exp.amountMinor,
      atSettlementBaseMinor,
      deltaBaseMinor,
      percentShift,
    });
  }

  return items.sort((a, b) => Math.abs(b.deltaBaseMinor) - Math.abs(a.deltaBaseMinor));
}
