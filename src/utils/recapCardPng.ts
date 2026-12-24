import type { ExpenseCategory } from '../types/trip';
import { formatBudgetPercent } from './budget';
import { formatMinorUnits, formatSignedMinorUnits } from './currency';
import type { TripRecapData } from './tripRecap';

export type RecapCardTheme = 'classic' | 'midnight' | 'paper';

export interface RecapCardPalette {
  id: RecapCardTheme;
  label: string;
  outerBg: string;
  cardBg: string;
  cardBorder: string;
  headerStart: string;
  headerEnd: string;
  headerEyebrow: string;
  headerTitle: string;
  headerMeta: string;
  surfaceBg: string;
  surfaceBorder: string;
  divider: string;
  sectionLabel: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  barTrack: string;
  positive: string;
  negative: string;
  refundBg: string;
  refundBorder: string;
  refundText: string;
  settledBg: string;
  settledText: string;
  footerText: string;
}

export const RECAP_CARD_THEMES: Record<RecapCardTheme, RecapCardPalette> = {
  classic: {
    id: 'classic',
    label: 'Classic',
    outerBg: '#f1f5f9',
    cardBg: '#ffffff',
    cardBorder: '#cbd5e1',
    headerStart: '#0f172a',
    headerEnd: '#1d4ed8',
    headerEyebrow: '#93c5fd',
    headerTitle: '#ffffff',
    headerMeta: '#cbd5e1',
    surfaceBg: '#f8fafc',
    surfaceBorder: '#e2e8f0',
    divider: '#f1f5f9',
    sectionLabel: '#475569',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    barTrack: '#e2e8f0',
    positive: '#047857',
    negative: '#b91c1c',
    refundBg: '#ecfdf5',
    refundBorder: '#a7f3d0',
    refundText: '#065f46',
    settledBg: '#ecfdf5',
    settledText: '#065f46',
    footerText: '#64748b',
  },
  midnight: {
    id: 'midnight',
    label: 'Midnight',
    outerBg: '#020617',
    cardBg: '#0f172a',
    cardBorder: '#1e293b',
    headerStart: '#1e1b4b',
    headerEnd: '#0f766e',
    headerEyebrow: '#5eead4',
    headerTitle: '#f8fafc',
    headerMeta: '#cbd5e1',
    surfaceBg: '#1e293b',
    surfaceBorder: '#334155',
    divider: '#1e293b',
    sectionLabel: '#94a3b8',
    textPrimary: '#f8fafc',
    textSecondary: '#cbd5e1',
    textMuted: '#94a3b8',
    barTrack: '#334155',
    positive: '#34d399',
    negative: '#f87171',
    refundBg: 'rgba(16, 185, 129, 0.16)',
    refundBorder: 'rgba(52, 211, 153, 0.4)',
    refundText: '#6ee7b7',
    settledBg: 'rgba(16, 185, 129, 0.16)',
    settledText: '#6ee7b7',
    footerText: '#64748b',
  },
  paper: {
    id: 'paper',
    label: 'Minimal',
    outerBg: '#fafaf9',
    cardBg: '#ffffff',
    cardBorder: '#e7e5e4',
    headerStart: '#1c1917',
    headerEnd: '#44403c',
    headerEyebrow: '#d6d3d1',
    headerTitle: '#fafaf9',
    headerMeta: '#d6d3d1',
    surfaceBg: '#fafaf9',
    surfaceBorder: '#e7e5e4',
    divider: '#f5f5f4',
    sectionLabel: '#57534e',
    textPrimary: '#1c1917',
    textSecondary: '#44403c',
    textMuted: '#78716c',
    barTrack: '#e7e5e4',
    positive: '#047857',
    negative: '#b91c1c',
    refundBg: '#ecfdf5',
    refundBorder: '#a7f3d0',
    refundText: '#065f46',
    settledBg: '#f5f5f4',
    settledText: '#292524',
    footerText: '#78716c',
  },
};

export const RECAP_CARD_CATEGORY_COLORS: Record<ExpenseCategory, string> = {
  lodging: '#2563eb',
  meals: '#059669',
  transit: '#d97706',
  other: '#64748b',
};

export interface RecapCardHighlight {
  label: string;
  title: string;
  subtitle: string;
}

export interface RecapCardLayout {
  width: number;
  height: number;
  highlights: RecapCardHighlight[];
  budgetBannerText: string | null;
  budgetIsExceeded: boolean;
  refundBannerText: string | null;
  metaLine: string;
  footerLine: string;
}

export function buildRecapCardLayout(recap: TripRecapData): RecapCardLayout {
  const width = 1080;

  const highlights: RecapCardHighlight[] = [];
  if (recap.topCategory) {
    highlights.push({
      label: 'TOP CATEGORY',
      title: recap.topCategory.label,
      subtitle: `${formatMinorUnits(recap.topCategory.totalMinor, recap.currency)} · ${recap.topCategory.percent}%`,
    });
  }
  if (recap.topPayer) {
    highlights.push({
      label: 'TOP PAYER',
      title: recap.topPayer.name,
      subtitle: `${formatMinorUnits(recap.topPayer.paidMinor, recap.currency)} · ${recap.topPayer.sharePercent}%`,
    });
  }
  if (recap.biggestExpense) {
    highlights.push({
      label: 'BIGGEST RECEIPT',
      title: recap.biggestExpense.description,
      subtitle: `${formatMinorUnits(recap.biggestExpense.amountMinor, recap.currency)} · ${recap.biggestExpense.payerName}`,
    });
  }

  let budgetBannerText: string | null = null;
  let budgetIsExceeded = false;
  if (recap.budgetSummary) {
    const absDelta = formatMinorUnits(
      Math.abs(recap.budgetSummary.deltaMinor),
      recap.currency,
    );
    budgetIsExceeded = recap.budgetSummary.isExceeded;
    budgetBannerText = `Budget: ${formatBudgetPercent(recap.budgetSummary.usedPercent)} of ${formatMinorUnits(recap.budgetSummary.limitMinor, recap.currency)} · ${absDelta} ${budgetIsExceeded ? 'over cap' : 'under cap'}`;
  }

  const refundBannerText =
    recap.refundTotalMinor > 0
      ? `Includes ${formatMinorUnits(recap.refundTotalMinor, recap.currency)} in refunds (${recap.refundCount} ${recap.refundCount === 1 ? 'credit' : 'credits'})`
      : null;

  const metaLine = `${recap.dateRange} · ${recap.travelerCount} ${recap.travelerCount === 1 ? 'traveler' : 'travelers'} · ${recap.receiptCount} ${recap.receiptCount === 1 ? 'receipt' : 'receipts'}`;
  const footerLine = `Shared from Wayfare Split · ${recap.tripName}`;

  const bannerH = (budgetBannerText ? 58 : 0) + (refundBannerText ? 58 : 0);
  const highlightsH = highlights.length > 0 ? 124 : 0;
  const categoryH =
    recap.categoryRows.length > 0 ? recap.categoryRows.length * 46 + 66 : 0;
  const travelerH = Math.max(1, recap.travelerRows.length) * 44 + 66;
  const transferH =
    recap.transfers.length > 0 ? recap.transfers.length * 40 + 66 : 82;

  const height =
    430 + bannerH + highlightsH + categoryH + travelerH + transferH + 92;

  return {
    width,
    height,
    highlights,
    budgetBannerText,
    budgetIsExceeded,
    refundBannerText,
    metaLine,
    footerLine,
  };
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let s = text;
  while (s.length > 1 && ctx.measureText(`${s}…`).width > maxWidth) {
    s = s.slice(0, -1);
  }
  return `${s}…`;
}

export function renderRecapCardBlob(
  recap: TripRecapData,
  theme: RecapCardTheme = 'classic',
): Promise<Blob | null> {
  const palette = RECAP_CARD_THEMES[theme];
  const layout = buildRecapCardLayout(recap);
  const { width, height } = layout;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return Promise.resolve(null);

  // Outer backdrop
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, width, height);

  // Card shell
  drawRoundRect(ctx, 40, 40, width - 80, height - 80, 28);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Header gradient band
  ctx.save();
  drawRoundRect(ctx, 40, 40, width - 80, 212, 28);
  ctx.clip();
  const grad = ctx.createLinearGradient(40, 40, width - 40, 252);
  grad.addColorStop(0, palette.headerStart);
  grad.addColorStop(1, palette.headerEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(40, 40, width - 80, 212);
  ctx.restore();

  // Subtle decorative circles on header
  ctx.save();
  drawRoundRect(ctx, 40, 40, width - 80, 212, 28);
  ctx.clip();
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.arc(width - 120, 76, 120, 0, Math.PI * 2);
  ctx.fill();
  ctx.beginPath();
  ctx.arc(width - 210, 224, 90, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // Header copy
  ctx.fillStyle = palette.headerEyebrow;
  ctx.font = '700 17px system-ui, -apple-system, sans-serif';
  ctx.fillText('WAYFARE SPLIT · TRIP WRAP-UP', 88, 98);

  ctx.fillStyle = palette.headerTitle;
  ctx.font = '800 42px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, recap.tripName, width - 176), 88, 156);

  ctx.fillStyle = palette.headerMeta;
  ctx.font = '500 20px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, layout.metaLine, width - 176), 88, 198);

  // KPI cards
  let y = 286;
  const innerW = width - 176;
  const kpiW = (innerW - 32) / 3;
  const kpis = [
    {
      label: 'TOTAL SPEND',
      value: formatMinorUnits(recap.totalSpendMinor, recap.currency),
    },
    {
      label: 'AVG / PERSON',
      value: formatMinorUnits(recap.avgPerPersonMinor, recap.currency),
    },
    {
      label: 'AVG / DAY',
      value: formatMinorUnits(recap.avgPerDayMinor, recap.currency),
    },
  ];
  kpis.forEach((kpi, idx) => {
    const x = 88 + idx * (kpiW + 16);
    drawRoundRect(ctx, x, y, kpiW, 102, 16);
    ctx.fillStyle = palette.surfaceBg;
    ctx.fill();
    ctx.strokeStyle = palette.surfaceBorder;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = palette.textMuted;
    ctx.font = '700 13px system-ui, -apple-system, sans-serif';
    ctx.fillText(kpi.label, x + 22, y + 34);

    ctx.fillStyle = palette.textPrimary;
    ctx.font = '700 30px ui-monospace, SFMono-Regular, monospace';
    ctx.fillText(truncateText(ctx, kpi.value, kpiW - 44), x + 22, y + 76);
  });

  y += 126;

  // Budget status banner
  if (layout.budgetBannerText) {
    drawRoundRect(ctx, 88, y, innerW, 44, 12);
    ctx.fillStyle = layout.budgetIsExceeded
      ? theme === 'midnight'
        ? 'rgba(239, 68, 68, 0.16)'
        : '#fef2f2'
      : palette.surfaceBg;
    ctx.fill();
    ctx.strokeStyle = layout.budgetIsExceeded
      ? theme === 'midnight'
        ? 'rgba(248, 113, 113, 0.4)'
        : '#fecaca'
      : palette.surfaceBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = layout.budgetIsExceeded ? palette.negative : palette.textSecondary;
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, layout.budgetBannerText, innerW - 36), 108, y + 28);
    y += 58;
  }

  // Refund banner
  if (layout.refundBannerText) {
    drawRoundRect(ctx, 88, y, innerW, 44, 12);
    ctx.fillStyle = palette.refundBg;
    ctx.fill();
    ctx.strokeStyle = palette.refundBorder;
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.fillStyle = palette.refundText;
    ctx.font = '600 17px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, layout.refundBannerText, innerW - 36), 108, y + 28);
    y += 58;
  }

  // Highlights row
  if (layout.highlights.length > 0) {
    y += 8;
    const count = layout.highlights.length;
    const hCardW = (innerW - (count - 1) * 14) / count;
    layout.highlights.forEach((h, idx) => {
      const x = 88 + idx * (hCardW + 14);
      drawRoundRect(ctx, x, y, hCardW, 92, 14);
      ctx.fillStyle = palette.surfaceBg;
      ctx.fill();
      ctx.strokeStyle = palette.surfaceBorder;
      ctx.lineWidth = 1.2;
      ctx.stroke();

      ctx.fillStyle = palette.textMuted;
      ctx.font = '700 12px system-ui, -apple-system, sans-serif';
      ctx.fillText(h.label, x + 18, y + 26);

      ctx.fillStyle = palette.textPrimary;
      ctx.font = '700 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, h.title, hCardW - 36), x + 18, y + 54);

      ctx.fillStyle = palette.textMuted;
      ctx.font = '500 15px ui-monospace, SFMono-Regular, monospace';
      ctx.fillText(truncateText(ctx, h.subtitle, hCardW - 36), x + 18, y + 78);
    });
    y += 120;
  } else {
    y += 16;
  }

  // Category Breakdown
  if (recap.categoryRows.length > 0) {
    ctx.fillStyle = palette.sectionLabel;
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('SPENDING BY CATEGORY', 88, y);
    y += 28;

    for (const row of recap.categoryRows) {
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '600 18px system-ui, -apple-system, sans-serif';
      ctx.fillText(truncateText(ctx, row.label, 125), 88, y + 22);

      const amtText = `${formatMinorUnits(row.totalMinor, recap.currency)} (${row.percent}%)`;
      ctx.fillStyle = palette.textSecondary;
      ctx.font = '600 18px ui-monospace, SFMono-Regular, monospace';
      const amtW = ctx.measureText(amtText).width;
      ctx.fillText(amtText, width - 88 - amtW, y + 22);

      const barX = 224;
      const barW = Math.max(120, width - 88 - barX - 220);
      drawRoundRect(ctx, barX, y + 10, barW, 12, 6);
      ctx.fillStyle = palette.barTrack;
      ctx.fill();

      const fillW = Math.max(10, Math.round((row.percent / 100) * barW));
      drawRoundRect(ctx, barX, y + 10, fillW, 12, 6);
      ctx.fillStyle = RECAP_CARD_CATEGORY_COLORS[row.category];
      ctx.fill();
      y += 46;
    }
    y += 30;
  }

  // Net Balances
  ctx.fillStyle = palette.sectionLabel;
  ctx.font = '700 15px system-ui, -apple-system, sans-serif';
  ctx.fillText('NET BALANCES', 88, y);
  y += 24;

  for (const row of recap.travelerRows) {
    ctx.strokeStyle = palette.divider;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(88, y + 36);
    ctx.lineTo(width - 88, y + 36);
    ctx.stroke();

    ctx.fillStyle = palette.textPrimary;
    ctx.font = '600 20px system-ui, -apple-system, sans-serif';
    ctx.fillText(truncateText(ctx, row.name, 460), 88, y + 24);

    const netText =
      row.netMinor === 0
        ? 'Settled'
        : formatSignedMinorUnits(row.netMinor, recap.currency);
    ctx.fillStyle =
      row.netMinor > 0
        ? palette.positive
        : row.netMinor < 0
          ? palette.negative
          : palette.textMuted;
    ctx.font = '700 20px ui-monospace, SFMono-Regular, monospace';
    const nw = ctx.measureText(netText).width;
    ctx.fillText(netText, width - 88 - nw, y + 24);
    y += 44;
  }

  y += 36;

  // Transfers
  if (recap.transfers.length > 0) {
    ctx.fillStyle = palette.sectionLabel;
    ctx.font = '700 15px system-ui, -apple-system, sans-serif';
    ctx.fillText('TRANSFERS TO SETTLE UP', 88, y);
    y += 26;
    for (const tx of recap.transfers) {
      ctx.fillStyle = palette.textPrimary;
      ctx.font = '500 19px system-ui, -apple-system, sans-serif';
      ctx.fillText(
        truncateText(ctx, `${tx.fromName}  →  ${tx.toName}`, innerW - 180),
        88,
        y + 20,
      );
      const val = formatMinorUnits(tx.amountMinor, recap.currency);
      ctx.font = '700 19px ui-monospace, SFMono-Regular, monospace';
      const vw = ctx.measureText(val).width;
      ctx.fillText(val, width - 88 - vw, y + 20);
      y += 40;
    }
  } else {
    drawRoundRect(ctx, 88, y - 4, innerW, 54, 14);
    ctx.fillStyle = recap.isAllSettled ? palette.settledBg : palette.surfaceBg;
    ctx.fill();
    ctx.fillStyle = recap.isAllSettled ? palette.settledText : palette.textMuted;
    ctx.font = '600 18px system-ui, -apple-system, sans-serif';
    ctx.fillText(
      recap.isAllSettled
        ? 'All settled up — zero transfers remaining.'
        : 'Add shared receipts to generate your settlement summary.',
      112,
      y + 29,
    );
    y += 66;
  }

  // Footer stamp
  const footerY = height - 68;
  ctx.strokeStyle = palette.divider;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(88, footerY - 26);
  ctx.lineTo(width - 88, footerY - 26);
  ctx.stroke();

  ctx.fillStyle = palette.footerText;
  ctx.font = '600 14px system-ui, -apple-system, sans-serif';
  ctx.fillText(truncateText(ctx, layout.footerLine, innerW - 180), 88, footerY);

  const badgeText = `WAYFARE SPLIT`;
  const bw = ctx.measureText(badgeText).width;
  ctx.fillText(badgeText, width - 88 - bw, footerY);

  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
