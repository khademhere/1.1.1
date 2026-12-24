import { Calculator, ChevronDown, ChevronUp } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { CurrencyCode } from '../types/trip';
import {
  formatMinorUnits,
  formatMinorUnitsInput,
  getCurrencyConfig,
} from '../utils/currency';
import {
  TIP_PERCENT_PRESETS,
  computeTipTaxBreakdown,
  type TipTaxValueMode,
} from '../utils/tipTax';

interface TipTaxCalculatorPanelProps {
  currency: CurrencyCode;
  currentAmountInput: string;
  participantCount: number;
  onApply: (payload: {
    totalAmountInput: string;
    taxMinor: number;
    tipMinor: number;
  }) => void;
}

export function TipTaxCalculatorPanel({
  currency,
  currentAmountInput,
  participantCount,
  onApply,
}: TipTaxCalculatorPanelProps) {
  const currencyConfig = getCurrencyConfig(currency);
  const [isOpen, setIsOpen] = useState(false);
  const [subtotalInput, setSubtotalInput] = useState('');
  const [taxMode, setTaxMode] = useState<TipTaxValueMode>('percent');
  const [taxInput, setTaxInput] = useState('0');
  const [tipMode, setTipMode] = useState<TipTaxValueMode>('percent');
  const [tipInput, setTipInput] = useState('15');
  const [tipOnPostTax, setTipOnPostTax] = useState(false);
  const [appliedFlash, setAppliedFlash] = useState(false);

  useEffect(() => {
    if (!appliedFlash) return;
    const t = window.setTimeout(() => setAppliedFlash(false), 1800);
    return () => window.clearTimeout(t);
  }, [appliedFlash]);

  const breakdown = useMemo(
    () =>
      computeTipTaxBreakdown({
        subtotalInput,
        taxMode,
        taxInput,
        tipMode,
        tipInput,
        tipOnPostTax,
        currency,
        participantCount,
      }),
    [
      subtotalInput,
      taxMode,
      taxInput,
      tipMode,
      tipInput,
      tipOnPostTax,
      currency,
      participantCount,
    ],
  );

  const handleToggle = () => {
    setIsOpen((prev) => {
      const next = !prev;
      if (next && !subtotalInput.trim() && currentAmountInput.trim()) {
        setSubtotalInput(currentAmountInput.trim());
      }
      return next;
    });
  };

  const handleApply = () => {
    if (!breakdown.isValid) return;
    onApply({
      totalAmountInput: formatMinorUnitsInput(breakdown.totalMinor, currency),
      taxMinor: breakdown.taxMinor,
      tipMinor: breakdown.tipMinor,
    });
    setAppliedFlash(true);
  };

  return (
    <div className="rounded-lg border border-slate-200 bg-slate-50/70">
      <button
        type="button"
        onClick={handleToggle}
        aria-expanded={isOpen}
        data-testid="tip-tax-toggle"
        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-xs font-medium text-slate-700 transition-colors hover:text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded-lg"
      >
        <span className="inline-flex items-center gap-1.5">
          <Calculator className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />
          <span>Tip &amp; Tax Calculator</span>
          {!isOpen && breakdown.isValid && (
            <span className="font-mono text-[11px] font-semibold text-blue-700 tabular-nums">
              · {formatMinorUnits(breakdown.totalMinor, currency)}
            </span>
          )}
        </span>
        {isOpen ? (
          <ChevronUp className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <div
          data-testid="tip-tax-panel"
          className="space-y-3 border-t border-slate-200 px-3 py-3"
        >
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {/* Subtotal */}
            <div>
              <div className="flex h-5 items-center">
                <label
                  htmlFor="tiptax-subtotal"
                  className="block text-[11px] font-medium text-slate-600"
                >
                  Subtotal ({currency})
                </label>
              </div>
              <div className="relative mt-1">
                <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 font-mono text-xs text-slate-500">
                  {currencyConfig.symbol}
                </span>
                <input
                  id="tiptax-subtotal"
                  data-testid="tiptax-subtotal-input"
                  type="text"
                  inputMode="decimal"
                  value={subtotalInput}
                  onChange={(e) => setSubtotalInput(e.target.value)}
                  placeholder={currencyConfig.decimals === 0 ? '10000' : '100.00'}
                  className="w-full rounded-md border border-slate-200 bg-white py-1.5 pl-8 pr-2.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>
            </div>

            {/* Tax */}
            <div>
              <div className="flex h-5 items-center justify-between gap-1">
                <label
                  htmlFor="tiptax-tax"
                  className="text-[11px] font-medium text-slate-600"
                >
                  Tax
                </label>
                <div
                  role="group"
                  aria-label="Tax input mode"
                  className="inline-flex rounded bg-slate-200/70 p-0.5 text-[10px]"
                >
                  <button
                    type="button"
                    aria-pressed={taxMode === 'percent'}
                    onClick={() => setTaxMode('percent')}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      taxMode === 'percent'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    aria-pressed={taxMode === 'amount'}
                    onClick={() => setTaxMode('amount')}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      taxMode === 'amount'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {currencyConfig.symbol.trim()}
                  </button>
                </div>
              </div>
              <input
                id="tiptax-tax"
                data-testid="tiptax-tax-input"
                type="text"
                inputMode="decimal"
                value={taxInput}
                onChange={(e) => setTaxInput(e.target.value)}
                placeholder={taxMode === 'percent' ? '8.5' : '0.00'}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>

            {/* Tip */}
            <div>
              <div className="flex h-5 items-center justify-between gap-1">
                <label
                  htmlFor="tiptax-tip"
                  className="text-[11px] font-medium text-slate-600"
                >
                  Tip
                </label>
                <div
                  role="group"
                  aria-label="Tip input mode"
                  className="inline-flex rounded bg-slate-200/70 p-0.5 text-[10px]"
                >
                  <button
                    type="button"
                    aria-pressed={tipMode === 'percent'}
                    onClick={() => setTipMode('percent')}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      tipMode === 'percent'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    %
                  </button>
                  <button
                    type="button"
                    aria-pressed={tipMode === 'amount'}
                    onClick={() => setTipMode('amount')}
                    className={`rounded px-1.5 py-0.5 font-medium ${
                      tipMode === 'amount'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600'
                    }`}
                  >
                    {currencyConfig.symbol.trim()}
                  </button>
                </div>
              </div>
              <input
                id="tiptax-tip"
                data-testid="tiptax-tip-input"
                type="text"
                inputMode="decimal"
                value={tipInput}
                onChange={(e) => setTipInput(e.target.value)}
                placeholder={tipMode === 'percent' ? '18' : '0.00'}
                className="mt-1 w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {/* Preset tip buttons + post-tax toggle */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label="Tip percentage presets"
              className="flex flex-wrap items-center gap-1"
            >
              {TIP_PERCENT_PRESETS.map((pct) => {
                const active =
                  tipMode === 'percent' && Number(tipInput.trim() || -1) === pct;
                return (
                  <button
                    key={pct}
                    type="button"
                    data-testid={`tip-preset-${pct}`}
                    aria-pressed={active}
                    onClick={() => {
                      setTipMode('percent');
                      setTipInput(String(pct));
                    }}
                    className={`rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors tabular-nums ${
                      active
                        ? 'border-blue-600 bg-blue-700 text-white'
                        : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                    }`}
                  >
                    {pct}%
                  </button>
                );
              })}
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 text-[11px] text-slate-600">
              <input
                type="checkbox"
                data-testid="tip-post-tax-toggle"
                checked={tipOnPostTax}
                onChange={(e) => setTipOnPostTax(e.target.checked)}
                className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
              />
              <span>Tip on post-tax</span>
            </label>
          </div>

          {breakdown.error && (
            <p role="alert" className="text-[11px] font-medium text-red-700">
              {breakdown.error}
            </p>
          )}

          {/* Live breakdown + Apply button */}
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-slate-200 bg-white px-3 py-2 text-xs">
            {breakdown.isValid ? (
              <div className="space-y-0.5 tabular-nums">
                <p
                  data-testid="tiptax-breakdown-line"
                  className="font-mono text-[11px] text-slate-600"
                >
                  {formatMinorUnits(breakdown.subtotalMinor, currency)} +{' '}
                  {formatMinorUnits(breakdown.taxMinor, currency)} tax +{' '}
                  {formatMinorUnits(breakdown.tipMinor, currency)} tip ={' '}
                  <strong className="font-semibold text-slate-900">
                    {formatMinorUnits(breakdown.totalMinor, currency)}
                  </strong>
                </p>
                <p className="text-[11px] text-slate-500">
                  {participantCount > 0
                    ? `${formatMinorUnits(breakdown.perPersonTotalMinor, currency)}/person across ${participantCount} (${formatMinorUnits(breakdown.perPersonTipMinor, currency)} tip ea)`
                    : 'Select participants below to preview per-person split.'}
                </p>
              </div>
            ) : (
              <span className="text-[11px] text-slate-500">
                Enter a subtotal to calculate tax, tip, and grand total.
              </span>
            )}

            <button
              type="button"
              disabled={!breakdown.isValid}
              onClick={handleApply}
              data-testid="tiptax-apply-button"
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
                appliedFlash
                  ? 'bg-emerald-600 text-white'
                  : 'bg-blue-700 text-white hover:bg-blue-800'
              }`}
            >
              {appliedFlash ? 'Applied!' : 'Apply Total'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
