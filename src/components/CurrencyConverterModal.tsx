import { Activity, ArrowLeftRight, Loader2, RefreshCw, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CurrencyCode, Expense } from '../types/trip';
import {
  CONVERTER_CURRENCIES,
  type LiveRatesTable,
  convertLiveAmount,
  fetchLiveRatesTable,
  formatConvertedCurrencyValue,
  formatExchangeRate,
  getConverterCurrencyMeta,
} from '../utils/exchangeRate';
import type { FxVolatilityReport } from '../utils/fxVolatility';
import { FxVolatilityPanel } from './FxVolatilityPanel';

export type CurrencyConverterTab = 'converter' | 'volatility';

interface CurrencyConverterModalProps {
  isOpen: boolean;
  tripCurrency: CurrencyCode;
  initialTab?: CurrencyConverterTab;
  defaultQuoteCurrency?: string;
  bookingDate?: string;
  settlementDate?: string;
  totalTripSpendMinor?: number;
  expenses?: Expense[];
  todayIso?: string;
  onVolatilityReportChange?: (report: FxVolatilityReport | null) => void;
  onClose: () => void;
}

const PRESET_AMOUNTS = ['10', '50', '100', '1000'] as const;

export function CurrencyConverterModal({
  isOpen,
  tripCurrency,
  initialTab = 'converter',
  defaultQuoteCurrency,
  bookingDate,
  settlementDate,
  totalTripSpendMinor = 0,
  expenses = [],
  todayIso,
  onVolatilityReportChange,
  onClose,
}: CurrencyConverterModalProps) {
  const defaultFrom = tripCurrency === 'JPY' ? 'USD' : 'JPY';
  const safeToday = todayIso ?? new Date().toISOString().slice(0, 10);
  const safeBookingDate = bookingDate ?? safeToday;
  const safeSettlementDate = settlementDate ?? safeToday;
  const safeQuoteCurrency =
    defaultQuoteCurrency && defaultQuoteCurrency !== tripCurrency
      ? defaultQuoteCurrency
      : tripCurrency === 'JPY'
        ? 'USD'
        : 'JPY';

  const [activeTab, setActiveTab] = useState<CurrencyConverterTab>(initialTab);
  const [amountInput, setAmountInput] = useState('1000');
  const [fromCurrency, setFromCurrency] = useState<string>(defaultFrom);
  const [toCurrency, setToCurrency] = useState<string>(tripCurrency);
  const [ratesTable, setRatesTable] = useState<LiveRatesTable | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    if (!isOpen) return;
    setActiveTab(initialTab);
    setToCurrency(tripCurrency);
    setFromCurrency((prev) => (prev === tripCurrency ? (tripCurrency === 'JPY' ? 'USD' : 'JPY') : prev));
    setAmountInput(tripCurrency === 'JPY' ? '100' : '1000');
  }, [isOpen, tripCurrency, initialTab]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen || activeTab !== 'converter') return;

    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const symbols = CONVERTER_CURRENCIES.map((c) => c.code);
    fetchLiveRatesTable(fromCurrency, symbols, { signal: controller.signal })
      .then((table) => {
        setRatesTable(table);
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (err instanceof Error && err.name === 'AbortError') return;
        setLoading(false);
        setError(
          err instanceof Error
            ? err.message
            : 'Unable to fetch live exchange rates right now.',
        );
      });

    return () => controller.abort();
  }, [isOpen, activeTab, fromCurrency, refreshTick]);

  const fromMeta = useMemo(
    () => getConverterCurrencyMeta(fromCurrency),
    [fromCurrency],
  );
  const toMeta = useMemo(() => getConverterCurrencyMeta(toCurrency), [toCurrency]);

  const activeRate = useMemo(() => {
    if (fromCurrency === toCurrency) return 1;
    if (!ratesTable || ratesTable.base !== fromCurrency) return null;
    return ratesTable.rates[toCurrency] ?? null;
  }, [fromCurrency, toCurrency, ratesTable]);

  const convertedValue = useMemo(() => {
    if (!activeRate) return null;
    return convertLiveAmount(amountInput, activeRate, toMeta.decimals);
  }, [amountInput, activeRate, toMeta.decimals]);

  const parsedSourceValue = useMemo(() => {
    const cleaned = amountInput.replace(/,/g, '').trim();
    if (!cleaned || !/^\d+(\.\d+)?$/.test(cleaned)) return null;
    const num = Number(cleaned);
    return Number.isFinite(num) && num >= 0 ? num : null;
  }, [amountInput]);

  const comparisonRows = useMemo(() => {
    if (!ratesTable || ratesTable.base !== fromCurrency) return [];
    return CONVERTER_CURRENCIES.filter((item) => item.code !== fromCurrency).map(
      (item) => {
        const rate = ratesTable.rates[item.code] ?? null;
        const converted =
          rate !== null ? convertLiveAmount(amountInput, rate, item.decimals) : null;
        return {
          ...item,
          rate,
          converted,
        };
      },
    );
  }, [ratesTable, fromCurrency, amountInput]);

  if (!isOpen) return null;

  const handleSwap = () => {
    setFromCurrency(toCurrency);
    setToCurrency(fromCurrency);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="fx-converter-title"
        data-testid="currency-converter-modal"
        className={`flex w-full max-h-[94vh] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl ${
          activeTab === 'volatility' ? 'max-w-xl' : 'max-w-lg'
        }`}
      >
        <div className="flex shrink-0 items-center justify-between border-b border-slate-200 px-5 py-3">
          <div>
            <h2
              id="fx-converter-title"
              className="font-display text-lg font-semibold text-slate-900"
            >
              {activeTab === 'volatility'
                ? 'FX Volatility & Rate Shift'
                : 'Currency Converter'}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              {activeTab === 'volatility'
                ? 'Compare ECB exchange rates between booking and settlement dates.'
                : 'Live exchange rates across multi-country trip currencies.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close currency converter"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="shrink-0 border-b border-slate-200 bg-slate-50/60 px-5 py-2">
          <div
            role="tablist"
            aria-label="FX tool mode"
            className="inline-flex rounded-lg bg-slate-200/70 p-0.5"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'converter'}
              data-testid="tab-fx-converter"
              onClick={() => setActiveTab('converter')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeTab === 'converter'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <ArrowLeftRight className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Quick Converter</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'volatility'}
              data-testid="tab-fx-volatility"
              onClick={() => setActiveTab('volatility')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                activeTab === 'volatility'
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Activity className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Booking vs Settlement</span>
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto space-y-4 px-5 py-4">
          {activeTab === 'volatility' ? (
            <FxVolatilityPanel
              tripCurrency={tripCurrency}
              defaultQuoteCurrency={safeQuoteCurrency}
              bookingDate={safeBookingDate}
              settlementDate={safeSettlementDate}
              totalTripSpendMinor={totalTripSpendMinor}
              expenses={expenses}
              todayIso={safeToday}
              onReportChange={onVolatilityReportChange}
            />
          ) : (
          <>
          {/* Amount & Quick Presets */}
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="fx-amount-input"
                className="text-xs font-medium text-slate-700"
              >
                Amount ({fromCurrency})
              </label>
              <div className="flex items-center gap-1">
                {PRESET_AMOUNTS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setAmountInput(preset)}
                    className={`rounded-md px-2 py-0.5 font-mono text-xs font-medium transition-colors tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                      amountInput === preset
                        ? 'bg-slate-900 text-white'
                        : 'bg-slate-100 text-slate-600 hover:bg-slate-200/70 hover:text-slate-900'
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
            </div>

            <div className="relative mt-1.5">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 font-mono text-sm text-slate-500">
                {fromMeta.symbol.trim()}
              </span>
              <input
                id="fx-amount-input"
                type="text"
                inputMode="decimal"
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="100"
                autoFocus
                className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-12 pr-3 font-mono text-base font-medium text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* From / Swap / To */}
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-[1fr_auto_1fr] sm:items-end">
            <div>
              <label
                htmlFor="fx-from-currency"
                className="block text-xs font-medium text-slate-700"
              >
                From
              </label>
              <select
                id="fx-from-currency"
                value={fromCurrency}
                onChange={(e) => setFromCurrency(e.target.value)}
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
              aria-label="Swap source and target currencies"
              title="Swap currencies"
              className="inline-flex h-9 w-full items-center justify-center rounded-lg border border-slate-200 bg-white px-2.5 text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 sm:w-9 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <ArrowLeftRight className="h-4 w-4" aria-hidden="true" />
            </button>

            <div>
              <label
                htmlFor="fx-to-currency"
                className="block text-xs font-medium text-slate-700"
              >
                To
              </label>
              <select
                id="fx-to-currency"
                value={toCurrency}
                onChange={(e) => setToCurrency(e.target.value)}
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

          {/* Primary Conversion Result */}
          <div
            data-testid="fx-conversion-result"
            className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
          >
            {loading && !ratesTable ? (
              <div className="flex items-center gap-2 text-sm text-slate-600">
                <Loader2 className="h-4 w-4 animate-spin text-blue-700" aria-hidden="true" />
                <span>Fetching live exchange rates...</span>
              </div>
            ) : error ? (
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p role="alert" className="text-xs font-medium text-red-700">
                  {error}
                </p>
                <button
                  type="button"
                  onClick={() => setRefreshTick((n) => n + 1)}
                  className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <RefreshCw className="h-3 w-3" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-slate-500 tabular-nums">
                      {parsedSourceValue !== null
                        ? `${formatConvertedCurrencyValue(parsedSourceValue, fromCurrency)} ${fromCurrency} =`
                        : `${fromCurrency} → ${toCurrency}`}
                    </p>
                    <p
                      data-testid="fx-converted-headline"
                      className="mt-0.5 font-mono text-2xl font-semibold tracking-tight text-slate-900 tabular-nums"
                    >
                      {convertedValue !== null
                        ? `${formatConvertedCurrencyValue(convertedValue, toCurrency)} ${toCurrency}`
                        : '—'}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => setRefreshTick((n) => n + 1)}
                    disabled={loading}
                    aria-label="Refresh live exchange rates"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 disabled:opacity-50 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <RefreshCw
                      className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
                      aria-hidden="true"
                    />
                    <span>Refresh</span>
                  </button>
                </div>

                {activeRate !== null && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200/80 pt-2 text-xs text-slate-500 tabular-nums">
                    <span>
                      1 {fromCurrency} ={' '}
                      <span className="font-mono font-medium text-slate-700">
                        {formatExchangeRate(activeRate)}
                      </span>{' '}
                      {toCurrency}
                      <span aria-hidden="true"> · </span>
                      1 {toCurrency} ={' '}
                      <span className="font-mono font-medium text-slate-700">
                        {formatExchangeRate(1 / activeRate)}
                      </span>{' '}
                      {fromCurrency}
                    </span>
                    {ratesTable && (
                      <span>
                        {ratesTable.source} · {ratesTable.date}
                      </span>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Multi-Country Comparison List */}
          {comparisonRows.length > 0 && !error && (
            <div className="border-t border-slate-200 pt-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-700">
                  Quick Multi-Country Rates
                </h3>
                <span className="text-xs text-slate-400">
                  Click any currency to target
                </span>
              </div>

              <ul
                data-testid="fx-comparison-list"
                className="mt-2 grid grid-cols-1 gap-1.5 sm:grid-cols-2 max-h-56 overflow-y-auto pr-0.5"
              >
                {comparisonRows.map((row) => {
                  const isTarget = row.code === toCurrency;
                  return (
                    <li key={row.code}>
                      <button
                        type="button"
                        onClick={() => setToCurrency(row.code)}
                        aria-pressed={isTarget}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                          isTarget
                            ? 'border-blue-600 bg-blue-50/50 text-slate-900'
                            : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900">
                            {row.code}
                          </p>
                          <p className="truncate text-[11px] text-slate-500">
                            {row.name}
                          </p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="font-mono text-xs font-semibold text-slate-900 tabular-nums">
                            {row.converted !== null
                              ? formatConvertedCurrencyValue(row.converted, row.code)
                              : '—'}
                          </p>
                          <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                            {row.rate !== null ? `×${formatExchangeRate(row.rate)}` : ''}
                          </p>
                        </div>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
          </>
          )}
        </div>

        <div className="flex shrink-0 items-center justify-end border-t border-slate-200 bg-white px-5 py-2.5">
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
