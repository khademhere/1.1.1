import { useId, useMemo, useState } from 'react';
import type { Expense } from '../types/trip';
import { formatExchangeRate } from '../utils/exchangeRate';
import {
  buildFxSparklineGeometry,
  formatCalendarRangeSummary,
} from '../utils/fxSparkline';
import { type FxVolatilityReport, formatSignedPercent } from '../utils/fxVolatility';

interface FxDriftSparklineProps {
  report: FxVolatilityReport;
  effectiveStartDate: string;
  effectiveEndDate: string;
  expenses: Expense[];
  strokeColor: string;
}

export function FxDriftSparkline({
  report,
  effectiveStartDate,
  effectiveEndDate,
  expenses,
  strokeColor,
}: FxDriftSparklineProps) {
  const reactId = useId();
  const safeId = reactId.replace(/[^a-zA-Z0-9_-]/g, '');
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);
  const [hoveredReceiptDate, setHoveredReceiptDate] = useState<string | null>(null);

  const geometry = useMemo(
    () =>
      buildFxSparklineGeometry(report, {
        effectiveStartDate,
        effectiveEndDate,
        expenses,
        width: 520,
        height: 124,
      }),
    [report, effectiveStartDate, effectiveEndDate, expenses],
  );

  const rangeSummary = useMemo(
    () => formatCalendarRangeSummary(effectiveStartDate, effectiveEndDate),
    [effectiveStartDate, effectiveEndDate],
  );

  if (!geometry) return null;

  const activeIndex =
    hoveredIndex !== null && hoveredIndex >= 0 && hoveredIndex < geometry.coords.length
      ? hoveredIndex
      : geometry.coords.length - 1;
  const activeCoord = geometry.coords[activeIndex];
  const activeReceiptMarker = hoveredReceiptDate
    ? geometry.receiptMarkers.find((m) => m.date === hoveredReceiptDate) ?? null
    : null;

  const aboveClipId = `fx-clip-above-${safeId}`;
  const belowClipId = `fx-clip-below-${safeId}`;
  const aboveGradId = `fx-grad-above-${safeId}`;
  const belowGradId = `fx-grad-below-${safeId}`;

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (geometry.coords.length <= 1) return;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      setHoveredReceiptDate(null);
      setHoveredIndex((prev) => Math.max(0, (prev ?? geometry.coords.length - 1) - 1));
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      setHoveredReceiptDate(null);
      setHoveredIndex((prev) =>
        Math.min(geometry.coords.length - 1, (prev ?? geometry.coords.length - 1) + 1),
      );
    } else if (e.key === 'Home') {
      e.preventDefault();
      setHoveredReceiptDate(null);
      setHoveredIndex(0);
    } else if (e.key === 'End') {
      e.preventDefault();
      setHoveredReceiptDate(null);
      setHoveredIndex(geometry.coords.length - 1);
    } else if (e.key === 'Escape') {
      setHoveredIndex(null);
      setHoveredReceiptDate(null);
    }
  };

  return (
    <div
      data-testid="fx-drift-sparkline-card"
      className="rounded-xl border border-slate-200 bg-white p-3 space-y-1.5"
    >
      {/* Header: pair, live readout on row 1; exact trip date span on row 2 */}
      <div className="space-y-0.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-1.5 text-xs">
            <span className="font-semibold text-slate-900 whitespace-nowrap">
              {report.base}/{report.quote} Drift Over Trip
            </span>
            <span className="text-slate-300 hidden sm:inline" aria-hidden="true">
              ·
            </span>
            <span
              data-testid="fx-sparkline-range-label"
              className="hidden sm:inline font-mono text-[11px] font-medium text-slate-600 tabular-nums whitespace-nowrap"
            >
              {rangeSummary.label}
            </span>
          </div>

          <div
            data-testid="fx-sparkline-readout"
            className="shrink-0 rounded-md border border-slate-200 bg-slate-50 px-2 py-0.5 text-right font-mono text-[10.5px] tabular-nums whitespace-nowrap"
          >
            {activeReceiptMarker ? (
              <span className="text-blue-700 font-medium">
                {activeReceiptMarker.date}: {activeReceiptMarker.count}{' '}
                {activeReceiptMarker.count === 1 ? 'receipt' : 'receipts'}
              </span>
            ) : (
              <>
                <span className="text-slate-500">{activeCoord.date}</span>{' '}
                <span className="font-semibold text-slate-900">
                  {formatExchangeRate(activeCoord.rate)}
                </span>{' '}
                <span
                  className={
                    activeCoord.percentFromBooking > 0.05
                      ? 'font-semibold text-emerald-700'
                      : activeCoord.percentFromBooking < -0.05
                        ? 'font-semibold text-rose-700'
                        : 'text-slate-500'
                  }
                >
                  ({formatSignedPercent(activeCoord.percentFromBooking)})
                </span>
              </>
            )}
          </div>
        </div>
        <p className="text-[10px] text-slate-500 leading-tight">
          <span className="sm:hidden font-mono text-slate-600">{rangeSummary.label} · </span>
          {geometry.totalCalendarDays} calendar {geometry.totalCalendarDays === 1 ? 'day' : 'days'} ·{' '}
          {geometry.tradingDays} ECB trading {geometry.tradingDays === 1 ? 'day' : 'days'}
          {geometry.wasCarriedFromBeforeStart
            ? ` · Opening rate from prior business day (${report.bookingPoint.date})`
            : ''}
        </p>
      </div>

      {/* Interactive calendar-proportional sparkline SVG */}
      <div
        role="group"
        tabIndex={0}
        aria-label={`${report.base} to ${report.quote} exchange rate drift chart from ${geometry.rangeStartDate} to ${geometry.rangeEndDate}. Use left and right arrow keys to inspect daily rates.`}
        onKeyDown={handleKeyDown}
        onMouseLeave={() => {
          setHoveredIndex(null);
          setHoveredReceiptDate(null);
        }}
        className="rounded-lg outline-none focus-visible:ring-2 focus-visible:ring-blue-600/60"
      >
        <svg
          data-testid="fx-drift-sparkline"
          data-range-start={geometry.rangeStartDate}
          data-range-end={geometry.rangeEndDate}
          data-calendar-days={geometry.totalCalendarDays}
          viewBox={`0 0 ${geometry.width} ${geometry.height}`}
          role="img"
          aria-label={`${report.base} to ${report.quote} exchange rate sparkline showing ${formatSignedPercent(report.percentShift)} drift over ${rangeSummary.label}`}
          className="h-[124px] w-full overflow-visible select-none"
        >
          <defs>
            <clipPath id={aboveClipId}>
              <rect
                x={geometry.plotLeft}
                y={geometry.plotTop - 4}
                width={geometry.plotRight - geometry.plotLeft}
                height={Math.max(0, geometry.baselineY - (geometry.plotTop - 4))}
              />
            </clipPath>
            <clipPath id={belowClipId}>
              <rect
                x={geometry.plotLeft}
                y={geometry.baselineY}
                width={geometry.plotRight - geometry.plotLeft}
                height={Math.max(0, geometry.plotBottom - geometry.baselineY + 4)}
              />
            </clipPath>
            <linearGradient id={aboveGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#10b981" stopOpacity="0.32" />
              <stop offset="100%" stopColor="#10b981" stopOpacity="0.05" />
            </linearGradient>
            <linearGradient id={belowGradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f43f5e" stopOpacity="0.06" />
              <stop offset="100%" stopColor="#f43f5e" stopOpacity="0.30" />
            </linearGradient>
          </defs>

          {/* Subtle horizontal gridlines + Y-axis labels */}
          {geometry.yTicks.map((tick) => (
            <g key={tick.kind}>
              <line
                x1={geometry.plotLeft}
                x2={geometry.plotRight}
                y1={tick.y}
                y2={tick.y}
                stroke="#e2e8f0"
                strokeWidth="1"
              />
              <text
                x={geometry.plotLeft - 6}
                y={tick.y + 3.5}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[9.5px]"
              >
                {tick.label}
              </text>
            </g>
          ))}

          {/* X-axis bottom rail */}
          <line
            x1={geometry.plotLeft}
            x2={geometry.plotRight}
            y1={geometry.plotBottom}
            y2={geometry.plotBottom}
            stroke="#cbd5e1"
            strokeWidth="1"
          />

          {/* Drift bands relative to booking baseline */}
          {geometry.hasDriftAboveBaseline && (
            <path
              d={geometry.positiveAreaPath}
              fill={`url(#${aboveGradId})`}
              clipPath={`url(#${aboveClipId})`}
            />
          )}
          {geometry.hasDriftBelowBaseline && (
            <path
              d={geometry.negativeAreaPath}
              fill={`url(#${belowGradId})`}
              clipPath={`url(#${belowClipId})`}
            />
          )}

          {/* Dashed booking rate baseline */}
          <line
            x1={geometry.plotLeft}
            x2={geometry.plotRight}
            y1={geometry.baselineY}
            y2={geometry.baselineY}
            stroke="#64748b"
            strokeWidth="1.1"
            strokeDasharray="4 4"
            opacity="0.7"
          />

          {/* Weekend bridge extensions to exact trip boundaries */}
          {geometry.leadingBridgePath && (
            <path
              d={geometry.leadingBridgePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeDasharray="2 3"
              opacity="0.55"
            />
          )}
          {geometry.trailingBridgePath && (
            <path
              d={geometry.trailingBridgePath}
              fill="none"
              stroke={strokeColor}
              strokeWidth="1.5"
              strokeDasharray="2 3"
              opacity="0.55"
            />
          )}

          {/* Active vertical hover crosshair */}
          {hoveredIndex !== null && (
            <line
              x1={activeCoord.x}
              x2={activeCoord.x}
              y1={geometry.plotTop}
              y2={geometry.plotBottom}
              stroke="#94a3b8"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
          )}

          {/* Main exchange rate trend line */}
          <path
            d={geometry.linePath}
            fill="none"
            stroke={strokeColor}
            strokeWidth="2.2"
            strokeLinejoin="round"
            strokeLinecap="round"
          />

          {/* High / Low callout dots (if distinct from active hover) */}
          {!geometry.isFlat && geometry.minCoord.index !== activeIndex && (
            <circle
              cx={geometry.minCoord.x}
              cy={geometry.minCoord.y}
              r={2.5}
              fill="#ffffff"
              stroke="#e11d48"
              strokeWidth="1.5"
            />
          )}
          {!geometry.isFlat && geometry.maxCoord.index !== activeIndex && (
            <circle
              cx={geometry.maxCoord.x}
              cy={geometry.maxCoord.y}
              r={2.5}
              fill="#ffffff"
              stroke="#059669"
              strokeWidth="1.5"
            />
          )}

          {/* Booking start anchor ring */}
          <circle
            cx={geometry.bookingCoord.x}
            cy={geometry.bookingCoord.y}
            r={3.5}
            fill="#ffffff"
            stroke="#475569"
            strokeWidth="1.8"
          />

          {/* Data point nodes & generous hover columns */}
          {geometry.coords.map((c, idx) => {
            const isActive = idx === activeIndex;
            const prevX = idx === 0 ? geometry.plotLeft : (geometry.coords[idx - 1].x + c.x) / 2;
            const nextX =
              idx === geometry.coords.length - 1
                ? geometry.plotRight
                : (c.x + geometry.coords[idx + 1].x) / 2;
            const hitW = Math.max(8, nextX - prevX);

            return (
              <g key={c.date}>
                <circle
                  cx={c.x}
                  cy={c.y}
                  r={isActive ? 4.5 : 2.1}
                  fill={isActive ? strokeColor : '#ffffff'}
                  stroke={strokeColor}
                  strokeWidth={isActive ? 2 : 1.3}
                  className="transition-all duration-100"
                />
                <rect
                  x={prevX}
                  y={geometry.plotTop - 4}
                  width={hitW}
                  height={geometry.plotBottom - geometry.plotTop + 6}
                  fill="transparent"
                  className="cursor-crosshair"
                  onMouseEnter={() => {
                    setHoveredReceiptDate(null);
                    setHoveredIndex(idx);
                  }}
                />
              </g>
            );
          })}

          {/* Receipt-date markers along the bottom timeline */}
          {geometry.receiptMarkers.map((marker) => (
            <g
              key={marker.date}
              data-testid="fx-sparkline-receipt-marker"
              className="cursor-pointer"
              onMouseEnter={() => setHoveredReceiptDate(marker.date)}
              onMouseLeave={() => setHoveredReceiptDate(null)}
            >
              <title>
                {marker.date}: {marker.count} {marker.count === 1 ? 'receipt' : 'receipts'} (
                {marker.descriptions.slice(0, 2).join(', ')})
              </title>
              <polygon
                points={`${marker.x},${geometry.plotBottom - 3.5} ${marker.x + 3.5},${geometry.plotBottom} ${marker.x},${geometry.plotBottom + 3.5} ${marker.x - 3.5},${geometry.plotBottom}`}
                fill="#2563eb"
                stroke="#ffffff"
                strokeWidth="1"
              />
            </g>
          ))}

          {/* X-axis exact trip date ticks */}
          {geometry.xTicks.map((tick) => (
            <g key={tick.date}>
              <line
                x1={tick.x}
                x2={tick.x}
                y1={geometry.plotBottom}
                y2={geometry.plotBottom + 4}
                stroke="#94a3b8"
                strokeWidth="1"
              />
              <text
                x={tick.x}
                y={geometry.height - 6}
                textAnchor={tick.align}
                className="fill-slate-500 font-mono text-[10px] font-medium"
              >
                {tick.label}
              </text>
            </g>
          ))}
        </svg>
      </div>

      {/* Compact visual legend */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[10px] text-slate-500">
        <span className="inline-flex items-center gap-1">
          <span className="inline-block h-0 w-3 border-t border-dashed border-slate-500" aria-hidden="true" />
          Booking baseline
        </span>
        {geometry.hasDriftAboveBaseline && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-[2px] bg-emerald-400/70" aria-hidden="true" />
            Favorable drift
          </span>
        )}
        {geometry.hasDriftBelowBaseline && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rounded-[2px] bg-rose-400/70" aria-hidden="true" />
            Costlier drift
          </span>
        )}
        {geometry.receiptMarkers.length > 0 && (
          <span className="inline-flex items-center gap-1">
            <span className="inline-block h-2 w-2 rotate-45 bg-blue-600" aria-hidden="true" />
            Receipt days ({geometry.receiptMarkers.length})
          </span>
        )}
      </div>

      {/* Single-row High / Avg / Low / Swing summary */}
      <div className="grid grid-cols-2 gap-x-3 gap-y-1 border-t border-slate-100 pt-2 text-[10.5px] font-mono text-slate-500 tabular-nums sm:flex sm:flex-nowrap sm:items-center sm:justify-between">
        <span className="whitespace-nowrap">
          Low <strong className="text-slate-800">{formatExchangeRate(report.minPoint.rate)}</strong>{' '}
          <span className="text-slate-400">({report.minPoint.date.slice(5)})</span>
        </span>
        <span className="whitespace-nowrap">
          Avg{' '}
          <strong className="text-slate-800">
            {report.averageRate.toFixed(report.averageRate < 0.1 ? 5 : 2)}
          </strong>
        </span>
        <span className="whitespace-nowrap">
          High <strong className="text-slate-800">{formatExchangeRate(report.maxPoint.rate)}</strong>{' '}
          <span className="text-slate-400">({report.maxPoint.date.slice(5)})</span>
        </span>
        <span className="whitespace-nowrap sm:text-right">
          Swing <strong className="text-slate-800">{report.rangePercent.toFixed(2)}%</strong>
        </span>
      </div>
    </div>
  );
}
