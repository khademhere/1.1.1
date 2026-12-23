import * as d3 from 'd3';
import { X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { CurrencyCode, Expense, ExpenseCategory } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  computeDailySpendingSeries,
  formatCompactCurrencyTick,
  type DailySpendPoint,
} from '../utils/dailySpend';
import { formatShortIsoDate } from '../utils/recurring';
import { CATEGORY_LABELS } from '../utils/settlement';

interface DailySpendBarChartProps {
  expenses: Expense[];
  currency: CurrencyCode;
  tripStartDate: string;
  tripEndDate: string;
  activeCategory: 'all' | ExpenseCategory;
  activeDate: string | null;
  onSelectDate: (date: string | null) => void;
}

const CHART_HEIGHT = 158;
const BAR_RADIUS = 3;

function buildTopRoundedBarPath(
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): string {
  if (height <= 0 || width <= 0) return '';
  const r = Math.min(radius, width / 2, height);
  return [
    `M ${x},${y + height}`,
    `L ${x},${y + r}`,
    `Q ${x},${y} ${x + r},${y}`,
    `L ${x + width - r},${y}`,
    `Q ${x + width},${y} ${x + width},${y + r}`,
    `L ${x + width},${y + height}`,
    'Z',
  ].join(' ');
}

export function DailySpendBarChart({
  expenses,
  currency,
  tripStartDate,
  tripEndDate,
  activeCategory,
  activeDate,
  onSelectDate,
}: DailySpendBarChartProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [containerWidth, setContainerWidth] = useState(560);
  const [hoveredPoint, setHoveredPoint] = useState<DailySpendPoint | null>(null);
  const [focusedDate, setFocusedDate] = useState<string | null>(null);
  const activeDateRef = useRef<string | null>(activeDate);
  const onSelectDateRef = useRef(onSelectDate);
  const layoutRef = useRef<{
    xScale: d3.ScaleBand<string>;
    yScale: d3.ScaleLinear<number, number>;
    innerWidth: number;
    innerHeight: number;
    marginTop: number;
    bandwidth: number;
  } | null>(null);

  useEffect(() => {
    activeDateRef.current = activeDate;
  }, [activeDate]);

  useEffect(() => {
    onSelectDateRef.current = onSelectDate;
  }, [onSelectDate]);

  const scopedExpenses = useMemo(() => {
    if (activeCategory === 'all') return expenses;
    return expenses.filter((e) => !e.isSettlement && e.category === activeCategory);
  }, [expenses, activeCategory]);

  const series = useMemo(
    () => computeDailySpendingSeries(scopedExpenses, tripStartDate, tripEndDate),
    [scopedExpenses, tripStartDate, tripEndDate],
  );

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const measure = () => {
      const next = Math.floor(el.getBoundingClientRect().width);
      if (next > 0) {
        setContainerWidth(next);
      }
    };

    measure();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // Clear stale hover point when underlying series updates
  useEffect(() => {
    setHoveredPoint(null);
    setFocusedDate(null);
  }, [series]);

  // Build persistent chart geometry (only rebuild on data, width, or currency change
  // so hover/focus/click never detach hit targets or steal keyboard focus).
  useEffect(() => {
    const svgEl = svgRef.current;
    if (!svgEl || series.points.length === 0) {
      layoutRef.current = null;
      return;
    }

    const width = Math.max(240, containerWidth);
    const height = CHART_HEIGHT;

    const maxVal = series.maxDayMinor > 0 ? series.maxDayMinor : 100;
    const sampleTick = formatCompactCurrencyTick(maxVal, currency);
    const leftMargin = Math.max(44, Math.min(68, sampleTick.length * 7.5 + 16));
    const margin = { top: 18, right: 10, bottom: 26, left: leftMargin };
    const innerWidth = Math.max(120, width - margin.left - margin.right);
    const innerHeight = Math.max(60, height - margin.top - margin.bottom);

    const svg = d3.select(svgEl);
    svg.selectAll('*').remove();
    svg
      .attr('width', width)
      .attr('height', height)
      .attr('viewBox', `0 0 ${width} ${height}`);

    const root = svg
      .append('g')
      .attr('transform', `translate(${margin.left},${margin.top})`);

    const xScale = d3
      .scaleBand<string>()
      .domain(series.points.map((d) => d.date))
      .range([0, innerWidth])
      .paddingInner(series.points.length > 24 ? 0.24 : 0.3)
      .paddingOuter(0.12);

    const yScale = d3
      .scaleLinear()
      .domain([0, maxVal])
      .nice(3)
      .range([innerHeight, 0]);

    const bandwidth = xScale.bandwidth();
    layoutRef.current = {
      xScale,
      yScale,
      innerWidth,
      innerHeight,
      marginTop: margin.top,
      bandwidth,
    };

    const yTicks = yScale.ticks(3);

    // Subtle horizontal gridlines
    root
      .append('g')
      .attr('aria-hidden', 'true')
      .selectAll('line')
      .data(yTicks)
      .join('line')
      .attr('x1', 0)
      .attr('x2', innerWidth)
      .attr('y1', (d) => yScale(d))
      .attr('y2', (d) => yScale(d))
      .attr('stroke', (d) => (d === 0 ? '#CBD5E1' : '#F1F5F9'))
      .attr('stroke-width', 1);

    // Y-axis ticks
    const yAxis = d3
      .axisLeft(yScale)
      .tickValues(yTicks)
      .tickSize(0)
      .tickPadding(8)
      .tickFormat((val) => formatCompactCurrencyTick(Number(val), currency));

    const yAxisG = root.append('g').attr('aria-hidden', 'true').call(yAxis);
    yAxisG.select('.domain').remove();
    yAxisG
      .selectAll('text')
      .attr('fill', '#64748B')
      .attr('font-size', '11px')
      .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace');

    // Compute non-overlapping X-axis tick dates
    const minLabelSpacingPx = 56;
    const maxTickCount = Math.max(2, Math.floor(innerWidth / minLabelSpacingPx));
    const totalPts = series.points.length;
    const step = Math.max(1, Math.ceil(totalPts / maxTickCount));
    const tickDates: string[] = [];
    for (let i = 0; i < totalPts; i += step) {
      tickDates.push(series.points[i].date);
    }
    if (totalPts > 1) {
      const lastDate = series.points[totalPts - 1].date;
      const prevTickDate = tickDates[tickDates.length - 1];
      const prevX = (xScale(prevTickDate) ?? 0) + bandwidth / 2;
      const lastX = (xScale(lastDate) ?? 0) + bandwidth / 2;
      if (lastDate !== prevTickDate && lastX - prevX >= minLabelSpacingPx * 0.85) {
        tickDates.push(lastDate);
      }
    }

    const labelLookup = new Map(series.points.map((p) => [p.date, p.shortLabel]));
    const xAxis = d3
      .axisBottom(xScale)
      .tickValues(tickDates)
      .tickSize(0)
      .tickPadding(9)
      .tickFormat((d) => labelLookup.get(String(d)) ?? String(d));

    const xAxisG = root
      .append('g')
      .attr('aria-hidden', 'true')
      .attr('transform', `translate(0,${innerHeight})`)
      .call(xAxis);
    xAxisG.select('.domain').remove();
    xAxisG
      .selectAll('text')
      .attr('fill', '#64748B')
      .attr('font-size', '11px')
      .attr('font-family', 'inherit');

    // Average daily spend reference line (shown when >= 2 days & avg > 0)
    if (series.points.length >= 2 && series.avgPerTripDayMinor > 0) {
      const avgY = yScale(series.avgPerTripDayMinor);
      const avgGroup = root.append('g').attr('aria-hidden', 'true');
      avgGroup
        .append('line')
        .attr('x1', 0)
        .attr('x2', innerWidth)
        .attr('y1', avgY)
        .attr('y2', avgY)
        .attr('stroke', '#94A3B8')
        .attr('stroke-width', 1)
        .attr('stroke-dasharray', '3 3');

      avgGroup
        .append('text')
        .attr('x', innerWidth - 2)
        .attr('y', Math.max(9, avgY - 4))
        .attr('text-anchor', 'end')
        .attr('fill', '#64748B')
        .attr('font-size', '10px')
        .attr('font-weight', '500')
        .text('Avg');
    }

    // Persistent bars + hit targets
    const barsGroup = root.append('g').attr('data-testid', 'daily-spend-bars');

    series.points.forEach((d) => {
      const bandX = xScale(d.date) ?? 0;
      const barWidth = Math.min(34, Math.max(3, bandwidth));
      const barX = bandX + (bandwidth - barWidth) / 2;
      const hasSpend = d.totalMinor > 0;
      const isNetRefundDay = d.totalMinor < 0;
      const rawBarHeight = hasSpend
        ? Math.max(3, Math.min(innerHeight, innerHeight - yScale(d.totalMinor)))
        : isNetRefundDay
          ? 4
          : 2;
      const barY = innerHeight - rawBarHeight;

      const itemG = barsGroup.append('g');

      // Visual bar shape (fill/opacity/focus stroke updated in-place below)
      itemG
        .append('path')
        .datum(d)
        .attr(
          'd',
          hasSpend
            ? buildTopRoundedBarPath(barX, barY, barWidth, rawBarHeight, BAR_RADIUS)
            : `M ${barX},${barY} h ${barWidth} v ${rawBarHeight} h ${-barWidth} Z`,
        )
        .attr(
          'fill',
          hasSpend ? '#3B82F6' : isNetRefundDay ? '#10B981' : '#E2E8F0',
        )
        .attr('data-bar-date', d.date);

      // Full-height transparent hit target for reliable hovering, clicking, and keyboard focus
      const hitRect = itemG
        .append('rect')
        .datum(d)
        .attr('x', bandX)
        .attr('y', 0)
        .attr('width', Math.max(bandwidth, 6))
        .attr('height', innerHeight)
        .attr('fill', 'transparent')
        .attr('cursor', hasSpend ? 'pointer' : 'default')
        .attr('data-hit-date', d.date)
        .on('mouseenter', () => setHoveredPoint(d))
        .on('mouseleave', () =>
          setHoveredPoint((prev) => (prev?.date === d.date ? null : prev)),
        );

      if (hasSpend) {
        const receiptWord = d.receiptCount === 1 ? 'receipt' : 'receipts';
        hitRect
          .attr('role', 'button')
          .attr('tabindex', 0)
          .attr('aria-pressed', activeDateRef.current === d.date ? 'true' : 'false')
          .attr(
            'aria-label',
            `${d.shortLabel}: ${formatMinorUnits(d.totalMinor, currency)} across ${d.receiptCount} ${receiptWord}`,
          )
          .on('click', () => {
            const current = activeDateRef.current;
            onSelectDateRef.current(current === d.date ? null : d.date);
          })
          .on('focus', () => {
            setFocusedDate(d.date);
            setHoveredPoint(d);
          })
          .on('blur', () => {
            setFocusedDate((prev) => (prev === d.date ? null : prev));
            setHoveredPoint((prev) => (prev?.date === d.date ? null : prev));
          })
          .on('keydown', (event: KeyboardEvent) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              const current = activeDateRef.current;
              onSelectDateRef.current(current === d.date ? null : d.date);
            }
          });
      }
    });

    // Dedicated non-interactive tooltip layer
    root.append('g').attr('data-layer', 'tooltip').attr('pointer-events', 'none');
  }, [series, containerWidth, currency]);

  // Update bar highlights, aria-pressed, and tooltip in-place without tearing down DOM nodes
  useEffect(() => {
    const svgEl = svgRef.current;
    const layout = layoutRef.current;
    if (!svgEl || !layout || series.points.length === 0) return;

    const svg = d3.select(svgEl);
    const peakDate = series.peakDay?.date ?? null;

    svg.selectAll<SVGPathElement, DailySpendPoint>('path[data-bar-date]').each(function (d) {
      const hasSpend = d.totalMinor > 0;
      const isSelected = activeDate === d.date;
      const isHovered = hoveredPoint?.date === d.date;
      const isFocused = focusedDate === d.date;
      const isPeak = peakDate === d.date && hasSpend;

      let fill = '#E2E8F0';
      if (hasSpend) {
        if (isSelected) {
          fill = '#1E3A8A';
        } else if (isHovered || isPeak) {
          fill = '#1D4ED8';
        } else {
          fill = '#3B82F6';
        }
      } else if (isHovered) {
        fill = '#CBD5E1';
      }

      const opacity = activeDate && !isSelected && hasSpend ? 0.35 : 1;

      d3.select(this)
        .attr('fill', fill)
        .attr('opacity', opacity)
        .attr('stroke', isFocused && hasSpend ? '#1E3A8A' : 'none')
        .attr('stroke-width', isFocused && hasSpend ? 1.5 : 0);
    });

    svg
      .selectAll<SVGRectElement, DailySpendPoint>('rect[data-hit-date][role="button"]')
      .attr('aria-pressed', (d) => (activeDate === d.date ? 'true' : 'false'));

    const tooltipLayer = svg.select<SVGGElement>('g[data-layer="tooltip"]');
    tooltipLayer.selectAll('*').remove();

    if (hoveredPoint) {
      const { xScale, yScale, innerWidth, innerHeight, marginTop, bandwidth } = layout;
      const bandX = xScale(hoveredPoint.date);
      if (bandX !== undefined) {
        const barWidth = Math.min(34, Math.max(3, bandwidth));
        const barX = bandX + (bandwidth - barWidth) / 2;
        const centerX = bandX + bandwidth / 2;
        const barTopY =
          hoveredPoint.totalMinor > 0
            ? yScale(hoveredPoint.totalMinor)
            : innerHeight - 2;

        const amountText = formatMinorUnits(hoveredPoint.totalMinor, currency);
        const countText =
          hoveredPoint.receiptCount === 0
            ? 'No receipts'
            : `${hoveredPoint.receiptCount} ${hoveredPoint.receiptCount === 1 ? 'receipt' : 'receipts'}`;
        const dateText = formatShortIsoDate(hoveredPoint.date, true);
        const line2 = `${amountText} · ${countText}`;

        const boxWidth = Math.max(122, Math.max(dateText.length, line2.length) * 6.5 + 18);
        const boxHeight = 36;
        const preferAbove = barTopY - boxHeight - 8;

        let boxX: number;
        let boxY: number;
        if (preferAbove >= -marginTop + 2) {
          boxX = Math.max(0, Math.min(innerWidth - boxWidth, centerX - boxWidth / 2));
          boxY = preferAbove;
        } else if (barX + barWidth + 8 + boxWidth <= innerWidth) {
          boxX = barX + barWidth + 8;
          boxY = Math.max(0, barTopY);
        } else if (barX - 8 - boxWidth >= 0) {
          boxX = barX - 8 - boxWidth;
          boxY = Math.max(0, barTopY);
        } else {
          boxX = Math.max(0, Math.min(innerWidth - boxWidth, centerX - boxWidth / 2));
          boxY = Math.max(0, barTopY + 8);
        }

        const tipG = tooltipLayer
          .append('g')
          .attr('pointer-events', 'none')
          .attr('data-testid', 'daily-bar-tooltip');

        tipG
          .append('rect')
          .attr('x', boxX)
          .attr('y', boxY)
          .attr('width', boxWidth)
          .attr('height', boxHeight)
          .attr('rx', 6)
          .attr('fill', '#0F172A')
          .attr('opacity', 0.96);

        tipG
          .append('text')
          .attr('x', boxX + 9)
          .attr('y', boxY + 14)
          .attr('fill', '#E2E8F0')
          .attr('font-size', '10px')
          .attr('font-weight', '600')
          .text(dateText);

        tipG
          .append('text')
          .attr('x', boxX + 9)
          .attr('y', boxY + 28)
          .attr('fill', '#FFFFFF')
          .attr('font-size', '10.5px')
          .attr('font-family', 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace')
          .text(line2);
      }
    }
  }, [series, containerWidth, currency, activeDate, hoveredPoint, focusedDate]);

  const titleSuffix =
    activeCategory === 'all' ? '' : ` · ${CATEGORY_LABELS[activeCategory]}`;

  return (
    <div
      className="mt-4 border-t border-slate-100 pt-4"
      data-testid="daily-spend-chart-section"
    >
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-slate-500">
          <span className="font-medium text-slate-700">
            Daily Spending{titleSuffix}
          </span>
          {series.peakDay && (
            <>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Peak {series.peakDay.shortLabel} (
                <span className="font-mono font-medium text-slate-700">
                  {formatMinorUnits(series.peakDay.totalMinor, currency)}
                </span>
                )
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">
                Avg{' '}
                <span className="font-mono font-medium text-slate-700">
                  {formatMinorUnits(series.avgPerTripDayMinor, currency)}
                </span>
                /day
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {activeDate ? (
            <button
              type="button"
              onClick={() => onSelectDate(null)}
              data-testid="clear-date-filter"
              className="inline-flex items-center gap-1 rounded text-xs font-medium text-blue-700 hover:text-blue-800 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 whitespace-nowrap"
            >
              <span>Filtered: {formatShortIsoDate(activeDate)}</span>
              <X className="h-3 w-3" aria-hidden="true" />
            </button>
          ) : series.points.length > 0 ? (
            <span className="text-slate-400 tabular-nums whitespace-nowrap">
              {series.activeDayCount}{' '}
              {series.activeDayCount === 1 ? 'active day' : 'active days'}
              {series.isSparse ? ' (active only)' : ''}
            </span>
          ) : null}
        </div>
      </div>

      {series.points.length === 0 ? (
        <p className="mt-3 py-4 text-center text-xs text-slate-400">
          No daily spending in {CATEGORY_LABELS[activeCategory === 'all' ? 'other' : activeCategory]} yet.
        </p>
      ) : (
        <div ref={containerRef} className="mt-2 w-full overflow-hidden">
          <svg
            ref={svgRef}
            role="img"
            aria-label={`Daily spending bar chart${titleSuffix}`}
            className="block w-full select-none"
          />
        </div>
      )}
    </div>
  );
}
