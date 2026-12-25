import type { Expense } from '../types/trip';
import type { FxVolatilityReport, HistoricalRatePoint } from './fxVolatility';

export interface SparklineCoord {
  index: number;
  date: string;
  rate: number;
  x: number;
  y: number;
  percentFromBooking: number;
}

export interface SparklineXTick {
  date: string;
  label: string;
  x: number;
  align: 'start' | 'middle' | 'end';
}

export interface SparklineYTick {
  value: number;
  y: number;
  label: string;
  kind: 'high' | 'baseline' | 'low';
}

export interface SparklineReceiptMarker {
  date: string;
  x: number;
  count: number;
  descriptions: string[];
}

export interface FxSparklineGeometry {
  width: number;
  height: number;
  padLeft: number;
  padRight: number;
  padTop: number;
  padBottom: number;
  plotLeft: number;
  plotRight: number;
  plotTop: number;
  plotBottom: number;
  rangeStartDate: string;
  rangeEndDate: string;
  totalCalendarDays: number;
  tradingDays: number;
  coords: SparklineCoord[];
  linePath: string;
  fullAreaPath: string;
  positiveAreaPath: string;
  negativeAreaPath: string;
  leadingBridgePath: string | null;
  trailingBridgePath: string | null;
  baselineY: number;
  bookingCoord: SparklineCoord;
  settlementCoord: SparklineCoord;
  minCoord: SparklineCoord;
  maxCoord: SparklineCoord;
  xTicks: SparklineXTick[];
  yTicks: SparklineYTick[];
  receiptMarkers: SparklineReceiptMarker[];
  hasDriftAboveBaseline: boolean;
  hasDriftBelowBaseline: boolean;
  isFlat: boolean;
  wasCarriedFromBeforeStart: boolean;
}

const MONTH_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const;

export function parseIsoDateUtcMs(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number);
  return Date.UTC(y || 1970, (m || 1) - 1, d || 1);
}

export function formatShortAxisDate(isoDate: string): string {
  const parts = isoDate.split('-').map(Number);
  if (parts.length !== 3 || !parts[1] || !parts[2]) return isoDate;
  const monthLabel = MONTH_SHORT[parts[1] - 1] ?? String(parts[1]);
  return `${monthLabel} ${parts[2]}`;
}

export function formatSparklineRateLabel(rate: number): string {
  if (!Number.isFinite(rate)) return '—';
  if (rate >= 100) return rate.toFixed(1);
  if (rate >= 10) return rate.toFixed(2);
  if (rate >= 1) return rate.toFixed(3);
  if (rate >= 0.01) return rate.toFixed(4);
  return rate.toFixed(5);
}

export function formatCalendarRangeSummary(
  startDate: string,
  endDate: string,
): { label: string; calendarDays: number } {
  const startMs = parseIsoDateUtcMs(startDate);
  const endMs = parseIsoDateUtcMs(endDate);
  const diffDays = Math.max(0, Math.round((endMs - startMs) / 86_400_000));
  const calendarDays = diffDays + 1;

  const startYear = startDate.slice(0, 4);
  const endYear = endDate.slice(0, 4);
  const startFmt = formatShortAxisDate(startDate);
  const endFmt = formatShortAxisDate(endDate);

  const label =
    startDate === endDate
      ? `${startFmt}, ${startYear}`
      : startYear === endYear
        ? `${startFmt} – ${endFmt}, ${endYear}`
        : `${startFmt}, ${startYear} – ${endFmt}, ${endYear}`;

  return { label, calendarDays };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function formatUtcIsoDate(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

function buildDriftLinePoints(
  points: HistoricalRatePoint[],
): { start: string; end: string } {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date));
  return {
    start: sorted[0].date,
    end: sorted[sorted.length - 1].date,
  };
}

export function buildFxSparklineGeometry(
  report: Pick<
    FxVolatilityReport,
    'points' | 'bookingPoint' | 'settlementPoint' | 'minPoint' | 'maxPoint' | 'requestedStartDate' | 'requestedEndDate'
  >,
  options?: {
    effectiveStartDate?: string;
    effectiveEndDate?: string;
    expenses?: Pick<Expense, 'date' | 'description' | 'isSettlement' | 'isRefund'>[];
    width?: number;
    height?: number;
  },
): FxSparklineGeometry | null {
  const points = [...report.points]
    .filter((pt) => Number.isFinite(pt.rate) && pt.rate > 0)
    .sort((a, b) => a.date.localeCompare(b.date));

  if (points.length === 0) return null;

  const width = options?.width ?? 520;
  const height = options?.height ?? 148;
  const padLeft = 48;
  const padRight = 16;
  const padTop = 18;
  const padBottom = 26;

  const plotLeft = padLeft;
  const plotRight = width - padRight;
  const plotTop = padTop;
  const plotBottom = height - padBottom;
  const innerW = Math.max(1, plotRight - plotLeft);
  const innerH = Math.max(1, plotBottom - plotTop);

  const bounds = buildDriftLinePoints(points);
  const rawStart = options?.effectiveStartDate ?? report.requestedStartDate ?? bounds.start;
  const rawEnd = options?.effectiveEndDate ?? report.requestedEndDate ?? bounds.end;

  const rangeStartDate = rawStart <= rawEnd ? rawStart : rawEnd;
  const rangeEndDate = rawStart <= rawEnd ? rawEnd : rawStart;

  const startMs = parseIsoDateUtcMs(rangeStartDate);
  const endMs = parseIsoDateUtcMs(rangeEndDate);
  const spanMs = Math.max(86_400_000, endMs - startMs);
  const totalCalendarDays = Math.max(1, Math.round((endMs - startMs) / 86_400_000) + 1);

  const xForDate = (isoDate: string): number => {
    const ms = parseIsoDateUtcMs(isoDate);
    const ratio = clamp((ms - startMs) / spanMs, 0, 1);
    return plotLeft + ratio * innerW;
  };

  const bookingRate = report.bookingPoint.rate;
  const minRate = Math.min(report.minPoint.rate, bookingRate);
  const maxRate = Math.max(report.maxPoint.rate, bookingRate);
  const rawSpan = maxRate - minRate;
  const isFlat = rawSpan <= Math.max(bookingRate * 0.00001, 1e-9);
  const paddingSpan = isFlat ? Math.max(bookingRate * 0.004, 0.001) : rawSpan * 0.14;

  const yMin = minRate - paddingSpan;
  const yMax = maxRate + paddingSpan;
  const ySpan = Math.max(1e-9, yMax - yMin);

  const yForRate = (rate: number): number =>
    plotTop + (1 - (rate - yMin) / ySpan) * innerH;

  const coords: SparklineCoord[] = points.map((pt, index) => ({
    index,
    date: pt.date,
    rate: pt.rate,
    x: xForDate(pt.date),
    y: yForRate(pt.rate),
    percentFromBooking: ((pt.rate - bookingRate) / bookingRate) * 100,
  }));

  const bookingCoord = coords[0];
  const settlementCoord = coords[coords.length - 1];

  let minCoord = coords[0];
  let maxCoord = coords[0];
  for (const c of coords) {
    if (c.rate < minCoord.rate) minCoord = c;
    if (c.rate > maxCoord.rate) maxCoord = c;
  }

  const baselineY = yForRate(bookingRate);

  const linePath =
    coords.length === 1
      ? `M ${plotLeft.toFixed(1)} ${coords[0].y.toFixed(1)} L ${plotRight.toFixed(1)} ${coords[0].y.toFixed(1)}`
      : coords
          .map((c, idx) => `${idx === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`)
          .join(' ');

  const firstX = coords.length === 1 ? plotLeft : coords[0].x;
  const lastX = coords.length === 1 ? plotRight : coords[coords.length - 1].x;

  const fullAreaPath = `${linePath} L ${lastX.toFixed(1)} ${plotBottom.toFixed(1)} L ${firstX.toFixed(1)} ${plotBottom.toFixed(1)} Z`;

  // Closed path anchored at baselineY so SVG clipPaths cleanly paint favorable (above) and costlier (below) drift
  const driftAreaFromBaseline = `${linePath} L ${lastX.toFixed(1)} ${baselineY.toFixed(1)} L ${firstX.toFixed(1)} ${baselineY.toFixed(1)} Z`;

  const hasDriftAboveBaseline = coords.some((c) => c.rate > bookingRate + bookingRate * 0.00001);
  const hasDriftBelowBaseline = coords.some((c) => c.rate < bookingRate - bookingRate * 0.00001);

  const wasCarriedFromBeforeStart = points[0].date < rangeStartDate;

  // If the exact trip end date falls on a weekend after the last ECB trading day,
  // show a subtle horizontal dashed extension to the exact end date.
  const trailingBridgePath =
    settlementCoord.x < plotRight - 2
      ? `M ${settlementCoord.x.toFixed(1)} ${settlementCoord.y.toFixed(1)} L ${plotRight.toFixed(1)} ${settlementCoord.y.toFixed(1)}`
      : null;

  const leadingBridgePath =
    bookingCoord.x > plotLeft + 2
      ? `M ${plotLeft.toFixed(1)} ${bookingCoord.y.toFixed(1)} L ${bookingCoord.x.toFixed(1)} ${bookingCoord.y.toFixed(1)}`
      : null;

  // Build X-axis ticks pinned to the exact trip date window
  const midMs = Math.round((startMs + endMs) / 2);
  const midDate = formatUtcIsoDate(midMs);
  const xTicks: SparklineXTick[] = [
    {
      date: rangeStartDate,
      label: formatShortAxisDate(rangeStartDate),
      x: plotLeft,
      align: 'start',
    },
  ];
  if (totalCalendarDays >= 4 && midDate !== rangeStartDate && midDate !== rangeEndDate) {
    xTicks.push({
      date: midDate,
      label: formatShortAxisDate(midDate),
      x: plotLeft + innerW * 0.5,
      align: 'middle',
    });
  }
  if (rangeEndDate !== rangeStartDate) {
    xTicks.push({
      date: rangeEndDate,
      label: formatShortAxisDate(rangeEndDate),
      x: plotRight,
      align: 'end',
    });
  }

  // Build Y-axis ticks (High, Low) — keep readable and non-overlapping
  const yTicks: SparklineYTick[] = isFlat
    ? [
        {
          value: bookingRate,
          y: baselineY,
          label: formatSparklineRateLabel(bookingRate),
          kind: 'baseline',
        },
      ]
    : [
        {
          value: maxRate,
          y: yForRate(maxRate),
          label: formatSparklineRateLabel(maxRate),
          kind: 'high',
        },
        {
          value: minRate,
          y: yForRate(minRate),
          label: formatSparklineRateLabel(minRate),
          kind: 'low',
        },
      ];

  // Aggregate logged trip expenses occurring within the exact chart date window
  const receiptMap = new Map<string, string[]>();
  for (const exp of options?.expenses ?? []) {
    if (exp.isSettlement || exp.isRefund) continue;
    if (exp.date >= rangeStartDate && exp.date <= rangeEndDate) {
      const list = receiptMap.get(exp.date) ?? [];
      list.push(exp.description);
      receiptMap.set(exp.date, list);
    }
  }

  const receiptMarkers: SparklineReceiptMarker[] = Array.from(receiptMap.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([date, descriptions]) => ({
      date,
      x: xForDate(date),
      count: descriptions.length,
      descriptions,
    }));

  return {
    width,
    height,
    padLeft,
    padRight,
    padTop,
    padBottom,
    plotLeft,
    plotRight,
    plotTop,
    plotBottom,
    rangeStartDate,
    rangeEndDate,
    totalCalendarDays,
    tradingDays: points.length,
    coords,
    linePath,
    fullAreaPath,
    positiveAreaPath: driftAreaFromBaseline,
    negativeAreaPath: driftAreaFromBaseline,
    leadingBridgePath,
    trailingBridgePath,
    baselineY,
    bookingCoord,
    settlementCoord,
    minCoord,
    maxCoord,
    xTicks,
    yTicks,
    receiptMarkers,
    hasDriftAboveBaseline,
    hasDriftBelowBaseline,
    isFlat,
    wasCarriedFromBeforeStart,
  };
}
