import {
  Activity,
  AlertTriangle,
  ArrowLeftRight,
  CheckCircle2,
  Loader2,
  RefreshCw,
  TrendingDown,
  TrendingUp,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CurrencyCode, Expense } from '../types/trip';
import { formatMinorUnits, formatSignedMinorUnits } from '../utils/currency';
import {
  CONVERTER_CURRENCIES,
  formatExchangeRate,
  getConverterCurrencyMeta,
} from '../utils/exchangeRate';
import {
  type FxVolatilityReport,
  type HistoricalRateSeries,
  analyzeFxVolatility,
  clampFxDateWindow,
  computeReceiptFxDrift,
  fetchHistoricalRateSeries,
  formatSignedPercent,
} from '../utils/fxVolatility';
import { FxDriftSparkline } from './FxDriftSparkline';

interface FxVolatilityPanelProps {
  tripCurrency: CurrencyCode;
  defaultQuoteCurrency: string;
  bookingDate: string;
  settlementDate: string;
  totalTripSpendMinor: number;
  expenses: Expense[];
  todayIso: string;
  onReportChange?: (report: FxVolatilityReport | null) => void;
}

export function FxVolatilityPanel({
  tripCurrency,
  defaultQuoteCurrency,
  bookingDate: initialBookingDate,
  settlementDate: initialSettlementDate,
  totalTripSpendMinor,
  expenses,
  todayIso,
  onReportChange,
}: FxVolatilityPanelProps) {
  const [baseCurrency, setBaseCurrency] = useState<string>(tripCurrency);
  const [quoteCurrency, setQuoteCurrency] = useState<string>(
    defaultQuoteCurrency !== tripCurrency
      ? defaultQuoteCurrency
      : tripCurrency === 'JPY'
        ? 'USD'
        : 'JPY',
  );
  const [bookingDate, setBookingDate] = useState<string>(initialBookingDate);
  const [settlementDate, setSettlementDate] = useState<string>(initialSettlementDate);
  const [series, setSeries] = useState<HistoricalRateSeries | null>(null);
  const [extraSettlementRates, setExtraSettlementRates] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    setBaseCurrency(tripCurrency);
  }, [tripCurrency]);

  useEffect(() => {
    if (defaultQuoteCurrency && defaultQuoteCurrency !== tripCurrency) {
      setQuoteCurrency(defaultQuoteCurrency);
    }
  }, [defaultQuoteCurrency, tripCurrency]);

  useEffect(() => {
    setBookingDate(initialBookingDate);
  }, [initialBookingDate]);

  useEffect(() => {
    setSettlementDate(initialSettlementDate);
  }, [initialSettlementDate]);

  const dateWindow = useMemo(
    () => clampFxDateWindow(bookingDate, settlementDate, todayIso),
    [bookingDate, settlementDate, todayIso],
  );

  // Fetch main currency pair historical series
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchHistoricalRateSeries(
      baseCurrency,
      quoteCurrency,
      bookingDate,
      settlementDate,
      {
        signal: controller.signal,
        todayIso,
        skipCache: refreshTick > 0,
      },
    )
      .then((result) => {
        setSeries(result);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoading(false);
        setSeries(null);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to load historical exchange rates right now.',
        );
      });

    return () => controller.abort();
  }, [baseCurrency, quoteCurrency, bookingDate, settlementDate, todayIso, refreshTick]);

  // Also fetch settlement-date rates for any foreign-currency receipts logged in the trip
  const foreignReceiptCurrencies = useMemo(() => {
    const codes = new Set<CurrencyCode>();
    for (const exp of expenses) {
      if (exp.isSettlement || exp.isRefund) continue;
      if (
        exp.originalCurrency &&
        exp.originalCurrency !== tripCurrency &&
        exp.originalAmountMinor &&
        exp.exchangeRate
      ) {
        codes.add(exp.originalCurrency);
      }
    }
    return Array.from(codes);
  }, [expenses, tripCurrency]);

  useEffect(() => {
    if (foreignReceiptCurrencies.length === 0) {
      setExtraSettlementRates({});
      return;
    }

    const controller = new AbortController();
    let active = true;

    Promise.allSettled(
      foreignReceiptCurrencies.map(async (orig) => {
        const res = await fetchHistoricalRateSeries(
          orig,
          tripCurrency,
          dateWindow.startDate,
          dateWindow.endDate,
          { signal: controller.signal, todayIso },
        );
        const last = res.points[res.points.length - 1];
        return { orig, rate: last?.rate ?? 0 };
      }),
    ).then((results) => {
      if (!active) return;
      const map: Record<string, number> = {};
      for (const r of results) {
        if (r.status === 'fulfilled' && r.value.rate > 0) {
          map[r.value.orig] = r.value.rate;
        }
      }
      setExtraSettlementRates(map);
    });

    return () => {
      active = false;
      controller.abort();
    };
  }, [foreignReceiptCurrencies, tripCurrency, dateWindow.startDate, dateWindow.endDate, todayIso]);

  const report = useMemo(() => {
    if (!series) return null;
    return analyzeFxVolatility(series, {
      totalTripSpendMinor:
        baseCurrency === tripCurrency ? totalTripSpendMinor : undefined,
      baseCurrencyCode: baseCurrency === tripCurrency ? tripCurrency : undefined,
      requestedStartDate: bookingDate,
      requestedEndDate: settlementDate,
    });
  }, [series, baseCurrency, tripCurrency, totalTripSpendMinor, bookingDate, settlementDate]);

  useEffect(() => {
    onReportChange?.(report);
  }, [report, onReportChange]);

  const receiptDrift = useMemo(() => {
    if (foreignReceiptCurrencies.length === 0) return [];
    const rates: Record<string, number> = { ...extraSettlementRates };
    if (report && report.base === tripCurrency && report.settlementPoint.rate > 0) {
      // Invert base/quote -> quote/base (tripCurrency per 1 foreign unit)
      rates[report.quote] = 1 / report.settlementPoint.rate;
    } else if (report && report.quote === tripCurrency && report.settlementPoint.rate > 0) {
      rates[report.base] = report.settlementPoint.rate;
    }
    return computeReceiptFxDrift(expenses, tripCurrency, rates);
  }, [expenses, tripCurrency, extraSettlementRates, foreignReceiptCurrencies, report]);

  const handleSwap = () => {
    setBaseCurrency(quoteCurrency);
    setQuoteCurrency(baseCurrency);
  };

  const quoteMeta = getConverterCurrencyMeta(quoteCurrency);
  const totalReceiptDriftMinor = receiptDrift.reduce((sum, item) => sum + item.deltaBaseMinor, 0);

  const severityStyles =
    report?.severity === 'high'
      ? {
          banner: 'border-rose-200 bg-rose-50/90 text-rose-950',
          icon: 'text-rose-600',
          stroke: '#e11d48',
          fill: '#fda4af',
          dot: 'bg-rose-600',
          badge: 'bg-rose-100 text-rose-800',
        }
      : report?.severity === 'moderate'
        ? {
            banner: 'border-amber-200 bg-amber-50/90 text-amber-950',
            icon: 'text-amber-600',
            stroke: '#d97706',
            fill: '#fcd34d',
            dot: 'bg-amber-600',
            badge: 'bg-amber-100 text-amber-800',
          }
        : {
            banner: 'border-emerald-200 bg-emerald-50/80 text-emerald-950',
            icon: 'text-emerald-600',
            stroke: '#059669',
            fill: '#6ee7b7',
            dot: 'bg-emerald-600',
            badge: 'bg-emerald-100 text-emerald-800',
          };

  return (
    <div data-testid="fx-volatility-panel" className="space-y-3">
      {/* Currency Pair Selector */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
        <div>
          <label
            htmlFor="fx-vol-base"
            className="block text-xs font-medium text-slate-700"
          >
            Home / Base
          </label>
          <select
            id="fx-vol-base"
            data-testid="fx-vol-base-select"
            value={baseCurrency}
            onChange={(e) => setBaseCurrency(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CONVERTER_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleSwap}
          aria-label="Swap base and comparison currencies"
          className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 sm:w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
        </button>

        <div>
          <label
            htmlFor="fx-vol-quote"
            className="block text-xs font-medium text-slate-700"
          >
            Destination Currency
          </label>
          <select
            id="fx-vol-quote"
            data-testid="fx-vol-quote-select"
            value={quoteCurrency}
            onChange={(e) => setQuoteCurrency(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-2 text-sm font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          >
            {CONVERTER_CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.code} — {c.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Booking vs Settlement Date Window */}
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
        <div>
          <label
            htmlFor="fx-vol-booking-date"
            className="block text-xs font-medium text-slate-700"
          >
            Booking Date
          </label>
          <input
            id="fx-vol-booking-date"
            data-testid="fx-vol-booking-date"
            type="date"
            max={todayIso}
            value={bookingDate}
            onChange={(e) => setBookingDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <div>
          <label
            htmlFor="fx-vol-settlement-date"
            className="block text-xs font-medium text-slate-700"
          >
            Settlement Date
          </label>
          <input
            id="fx-vol-settlement-date"
            data-testid="fx-vol-settlement-date"
            type="date"
            max={todayIso}
            value={settlementDate}
            onChange={(e) => setSettlementDate(e.target.value)}
            className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
          />
        </div>

        <button
          type="button"
          onClick={() => setRefreshTick((n) => n + 1)}
          disabled={loading}
          aria-label="Refresh historical FX rates"
          className="inline-flex h-[34px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>Refresh</span>
        </button>
      </div>

      {dateWindow.wasClampedToToday && (
        <p className="text-[11px] text-slate-500">
          Future trip dates adjusted to the latest available ECB window ({dateWindow.startDate} to {dateWindow.endDate}).
        </p>
      )}

      {/* Loading / Error / Report Body */}
      {loading && !report ? (
        <div className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm text-slate-600">
          <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
          <span>Fetching historical ECB exchange rates...</span>
        </div>
      ) : error ? (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50/70 p-4">
          <p role="alert" className="text-xs font-medium text-red-700">
            {error}
          </p>
          <button
            type="button"
            onClick={() => setRefreshTick((n) => n + 1)}
            className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
          >
            <RefreshCw className="h-3 w-3" aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      ) : report ? (
        <div className="space-y-2.5">
          {/* Alert Banner */}
          <div
            role="status"
            data-testid="fx-volatility-alert-banner"
            data-severity={report.severity}
            className={`flex items-start gap-2 rounded-xl border px-3 py-2 text-xs ${severityStyles.banner}`}
          >
            {report.severity === 'high' ? (
              <AlertTriangle
                className={`mt-0.5 h-4 w-4 shrink-0 ${severityStyles.icon}`}
                aria-hidden="true"
              />
            ) : report.severity === 'moderate' ? (
              <Activity
                className={`mt-0.5 h-4 w-4 shrink-0 ${severityStyles.icon}`}
                aria-hidden="true"
              />
            ) : (
              <CheckCircle2
                className={`mt-0.5 h-4 w-4 shrink-0 ${severityStyles.icon}`}
                aria-hidden="true"
              />
            )}
            <div className="min-w-0 flex-1">
              <p className="font-semibold">{report.headline}</p>
              <p className="mt-0.5 leading-relaxed opacity-90">{report.summary}</p>
            </div>
          </div>

          {/* 3-KPI Strip */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-500">Booking Rate</p>
              <p
                data-testid="fx-vol-booking-rate"
                className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums"
              >
                {formatExchangeRate(report.bookingPoint.rate)} {report.quote}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                1 {report.base} · {report.bookingPoint.date}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-500">Settlement Rate</p>
              <p
                data-testid="fx-vol-settlement-rate"
                className="mt-0.5 flex items-center gap-1 font-mono text-sm font-semibold text-slate-900 tabular-nums"
              >
                <span>
                  {formatExchangeRate(report.settlementPoint.rate)} {report.quote}
                </span>
                {report.direction === 'up' ? (
                  <TrendingUp className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                ) : report.direction === 'down' ? (
                  <TrendingDown className="h-3.5 w-3.5 text-rose-600" aria-hidden="true" />
                ) : null}
              </p>
              <p className="mt-0.5 font-mono text-[10px] text-slate-400">
                1 {report.base} · {report.settlementPoint.date}
              </p>
            </div>

            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3 py-2">
              <p className="text-[11px] font-medium text-slate-500">
                {report.tripSpendImpactBaseMinor !== null
                  ? 'Est. Trip Impact'
                  : 'Period Change'}
              </p>
              {report.tripSpendImpactBaseMinor !== null ? (
                <>
                  <p
                    data-testid="fx-vol-trip-impact"
                    className={`mt-0.5 font-mono text-sm font-semibold tabular-nums ${
                      report.tripSpendImpactBaseMinor > 0
                        ? 'text-rose-700'
                        : report.tripSpendImpactBaseMinor < 0
                          ? 'text-emerald-700'
                          : 'text-slate-900'
                    }`}
                  >
                    {formatSignedMinorUnits(report.tripSpendImpactBaseMinor, tripCurrency)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                    on {formatMinorUnits(totalTripSpendMinor, tripCurrency)} {quoteMeta.code} eq.
                  </p>
                </>
              ) : (
                <>
                  <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums">
                    {formatSignedPercent(report.percentShift)}
                  </p>
                  <p className="mt-0.5 text-[10px] text-slate-400 tabular-nums">
                    Swing {report.rangePercent.toFixed(2)}%
                  </p>
                </>
              )}
            </div>
          </div>

          {/* Interactive calendar-proportional exchange rate sparkline */}
          <FxDriftSparkline
            report={report}
            effectiveStartDate={dateWindow.startDate}
            effectiveEndDate={dateWindow.endDate}
            expenses={expenses}
            strokeColor={severityStyles.stroke}
          />

          {/* Per-Receipt Foreign-Currency Drift Breakdown */}
          {receiptDrift.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  Foreign-Currency Receipt Drift
                </h3>
                <span
                  className={`font-mono text-xs font-semibold tabular-nums ${
                    totalReceiptDriftMinor > 0
                      ? 'text-rose-700'
                      : totalReceiptDriftMinor < 0
                        ? 'text-emerald-700'
                        : 'text-slate-600'
                  }`}
                >
                  Net {formatSignedMinorUnits(totalReceiptDriftMinor, tripCurrency)}
                </span>
              </div>
              <ul className="divide-y divide-slate-100">
                {receiptDrift.slice(0, 6).map((item) => (
                  <li
                    key={item.expenseId}
                    className="flex items-center justify-between gap-2 py-2 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-slate-900">
                        {item.description}
                      </p>
                      <p className="font-mono text-[10px] text-slate-500 tabular-nums">
                        {item.date} · Logged {formatMinorUnits(item.originalAmountMinor, item.originalCurrency)}{' '}
                        → {formatMinorUnits(item.recordedBaseMinor, tripCurrency)}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p
                        className={`font-mono text-xs font-semibold tabular-nums ${
                          item.deltaBaseMinor > 0
                            ? 'text-rose-700'
                            : item.deltaBaseMinor < 0
                              ? 'text-emerald-700'
                              : 'text-slate-600'
                        }`}
                      >
                        {formatSignedMinorUnits(item.deltaBaseMinor, tripCurrency)}
                      </p>
                      <p className="font-mono text-[10px] text-slate-400 tabular-nums">
                        {formatSignedPercent(item.percentShift)}
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <p className="text-right text-[10px] text-slate-400">
            Source: {report.source} historical daily reference rates
          </p>
        </div>
      ) : null}
    </div>
  );
}
