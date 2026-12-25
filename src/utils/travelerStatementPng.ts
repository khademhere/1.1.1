import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
  Transfer,
} from '../types/trip';
import { formatMinorUnits, formatSignedMinorUnits } from './currency';
import { formatCompactHandlesSummary, hasAnyPaymentHandle } from './paymentLinks';
import { RECAP_CARD_THEMES, type RecapCardTheme } from './recapCardPng';
import {
  computeExpenseShares,
  getExpensePayerSharesMinor,
  getSignedExpenseAmountMinor,
} from './settlement';
import { formatStayRangeLabel } from './stayProration';
import { computeTravelerBudgetStatus } from './travelerBudget';

export interface TravelerStatementLineItem {
  id: string;
  date: string;
  description: string;
  category: ExpenseCategory;
  isRefund: boolean;
  totalMinor: number;
  paidMinor: number;
  shareMinor: number;
}

export interface TravelerStatementTransferItem {
  id: string;
  direction: 'pay' | 'receive';
  counterpartyName: string;
  amountMinor: number;
  handleSummary: string;
}

export interface TravelerStatementCategoryItem {
  category: ExpenseCategory;
  label: string;
  shareMinor: number;
  percent: number;
}

export interface TravelerStatementData {
  tripName: string;
  dateRangeLabel: string;
  travelerId: string;
  travelerName: string;
  stayRangeLabel: string | null;
  currency: CurrencyCode;
  personalCostMinor: number;
  paidOutOfPocketMinor: number;
  refundsReceivedMinor: number;
  netMinor: number;
  budgetCapMinor: number | null;
  budgetStatusLabel: string | null;
  budgetLevel: 'none' | 'ok' | 'warning' | 'over';
  categories: TravelerStatementCategoryItem[];
  transfers: TravelerStatementTransferItem[];
  items: TravelerStatementLineItem[];
}

const CATEGORY_META: Record<ExpenseCategory, { label: string; color: string }> = {
  lodging: { label: 'Lodging', color: '#2563eb' },
  meals: { label: 'Meals', color: '#059669' },
  transit: { label: 'Transit', color: '#d97706' },
  other: { label: 'Other', color: '#64748b' },
};

function formatTripDateRange(startDate?: string, endDate?: string): string {
  if (!startDate && !endDate) return 'Trip Statement';
  const fmt = (raw: string) => {
    const [y, m, d] = raw.split('-').map(Number);
    if (!y || !m || !d) return raw;
    return new Intl.DateTimeFormat('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC',
    }).format(new Date(Date.UTC(y, m - 1, d)));
  };
  if (startDate && endDate && startDate !== endDate) {
    return `${fmt(startDate)} – ${fmt(endDate)}`;
  }
  return fmt(startDate ?? endDate ?? '');
}

/**
 * Builds a single-traveler financial statement with exact receipts, categories,
 * budget cap progress, and direct settlement instructions.
 */
export function buildTravelerStatementData(params: {
  tripName: string;
  tripStartDate?: string;
  tripEndDate?: string;
  currency: CurrencyCode;
  friends: Friend[];
  expenses: Expense[];
  transfers: Transfer[];
  friendId: string;
}): TravelerStatementData | null {
  const {
    tripName,
    tripStartDate = '',
    tripEndDate = '',
    currency,
    friends,
    expenses,
    transfers,
    friendId,
  } = params;

  const friend = friends.find((f) => f.id === friendId);
  if (!friend) return null;

  const friendOrderIds = friends.map((f) => f.id);
  const friendMap = new Map(friends.map((f) => [f.id, f]));

  let personalCostMinor = 0;
  let paidOutOfPocketMinor = 0;
  let refundsReceivedMinor = 0;

  const categoryTotals: Record<ExpenseCategory, number> = {
    lodging: 0,
    meals: 0,
    transit: 0,
    other: 0,
  };
  const items: TravelerStatementLineItem[] = [];

  for (const exp of expenses) {
    if (exp.isSettlement) continue;
    const isRefund = Boolean(exp.isRefund);
    const sign = isRefund ? -1 : 1;
    const signedTotal = getSignedExpenseAmountMinor(exp);
    const payerShares = getExpensePayerSharesMinor(exp);
    const paidMinor = (payerShares[friendId] ?? 0) * sign;

    const expenseShares = computeExpenseShares(exp, friendOrderIds);
    const shareMinor = (expenseShares[friendId] ?? 0) * sign;

    if (paidMinor === 0 && shareMinor === 0) continue;

    personalCostMinor += shareMinor;
    if (isRefund) {
      refundsReceivedMinor += Math.abs(shareMinor);
      paidOutOfPocketMinor += paidMinor;
    } else {
      paidOutOfPocketMinor += paidMinor;
    }
    categoryTotals[exp.category] = (categoryTotals[exp.category] ?? 0) + shareMinor;

    items.push({
      id: exp.id,
      date: exp.date,
      description: exp.description,
      category: exp.category,
      isRefund,
      totalMinor: signedTotal,
      paidMinor,
      shareMinor,
    });
  }

  items.sort((a, b) => b.date.localeCompare(a.date) || Math.abs(b.shareMinor) - Math.abs(a.shareMinor));

  // Net balance from transfers if available (respects cash pool reconciliation),
  // otherwise paid - share.
  const myTransfers: TravelerStatementTransferItem[] = [];
  for (const tx of transfers) {
    if (tx.fromId === friendId) {
      const recipient = friendMap.get(tx.toId);
      myTransfers.push({
        id: tx.id,
        direction: 'pay',
        counterpartyName: tx.toName,
        amountMinor: tx.amountMinor,
        handleSummary: hasAnyPaymentHandle(recipient)
          ? formatCompactHandlesSummary(recipient)
          : '',
      });
    } else if (tx.toId === friendId) {
      myTransfers.push({
        id: tx.id,
        direction: 'receive',
        counterpartyName: tx.fromName,
        amountMinor: tx.amountMinor,
        handleSummary: '',
      });
    }
  }

  const netFromTransfers = myTransfers.reduce(
    (acc, tx) => acc + (tx.direction === 'receive' ? tx.amountMinor : -tx.amountMinor),
    0,
  );
  const netMinor = myTransfers.length > 0 ? netFromTransfers : paidOutOfPocketMinor - personalCostMinor;

  const positiveCatSum = Math.max(
    0,
    Object.values(categoryTotals).reduce((acc, v) => acc + Math.max(0, v), 0),
  );
  const categories: TravelerStatementCategoryItem[] = (
    Object.keys(categoryTotals) as ExpenseCategory[]
  )
    .map((cat) => {
      const val = categoryTotals[cat];
      return {
        category: cat,
        label: CATEGORY_META[cat].label,
        shareMinor: val,
        percent:
          positiveCatSum > 0 && val > 0 ? Math.round((val / positiveCatSum) * 100) : 0,
      };
    })
    .filter((item) => item.shareMinor !== 0)
    .sort((a, b) => b.shareMinor - a.shareMinor);

  const budgetStatus = computeTravelerBudgetStatus(personalCostMinor, friend.budgetCapMinor);
  const budgetStatusLabel = budgetStatus.hasCap && budgetStatus.capMinor !== null
    ? budgetStatus.level === 'over'
      ? `${formatMinorUnits(budgetStatus.overByMinor, currency)} over ${formatMinorUnits(budgetStatus.capMinor, currency)} cap`
      : `${formatMinorUnits(budgetStatus.remainingMinor ?? 0, currency)} left of ${formatMinorUnits(budgetStatus.capMinor, currency)} cap`
    : null;

  return {
    tripName: tripName.trim() || 'Shared Trip',
    dateRangeLabel: formatTripDateRange(tripStartDate, tripEndDate),
    travelerId: friend.id,
    travelerName: friend.name,
    stayRangeLabel:
      tripStartDate && tripEndDate
        ? formatStayRangeLabel(friend, tripStartDate, tripEndDate)
        : null,
    currency,
    personalCostMinor,
    paidOutOfPocketMinor,
    refundsReceivedMinor,
    netMinor,
    budgetCapMinor: budgetStatus.capMinor,
    budgetStatusLabel,
    budgetLevel: budgetStatus.level,
    categories,
    transfers: myTransfers,
    items,
  };
}

/**
 * Formats a concise DM-ready plain-text summary for one traveler.
 */
export function buildTravelerStatementText(data: TravelerStatementData): string {
  const lines: string[] = [
    `${data.travelerName}'s Statement — ${data.tripName}`,
    data.dateRangeLabel + (data.stayRangeLabel ? ` · Stay: ${data.stayRangeLabel}` : ''),
    '',
    `Your total share: ${formatMinorUnits(data.personalCostMinor, data.currency)}`,
    `Paid out of pocket: ${formatMinorUnits(data.paidOutOfPocketMinor, data.currency)}`,
    `Net balance: ${formatSignedMinorUnits(data.netMinor, data.currency)} (${
      data.netMinor > 0 ? 'gets back' : data.netMinor < 0 ? 'owes' : 'settled'
    })`,
  ];

  if (data.budgetStatusLabel) {
    lines.push(`Personal budget: ${data.budgetStatusLabel}`);
  }

  lines.push('');
  if (data.transfers.length === 0) {
    lines.push('Settlement: All settled up ($0 due).');
  } else {
    lines.push('Settlement:');
    for (const tx of data.transfers) {
      const amount = formatMinorUnits(tx.amountMinor, data.currency);
      if (tx.direction === 'pay') {
        const handleNote = tx.handleSummary ? ` (${tx.handleSummary})` : '';
        lines.push(`• Pay ${tx.counterpartyName}: ${amount}${handleNote}`);
      } else {
        lines.push(`• Receive from ${tx.counterpartyName}: ${amount}`);
      }
    }
  }

  if (data.items.length > 0) {
    lines.push('', `Breakdown (${data.items.length} receipts):`);
    for (const item of data.items.slice(0, 10)) {
      const shareStr = formatSignedMinorUnits(item.shareMinor, data.currency).replace(/^\+/, '');
      lines.push(`• ${item.description}: ${shareStr}`);
    }
    if (data.items.length > 10) {
      lines.push(`• +${data.items.length - 10} more receipts`);
    }
  }

  return lines.join('\n');
}

export function buildTravelerStatementFilename(
  tripName: string,
  travelerName: string,
): string {
  const slug = (s: string) =>
    s
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .slice(0, 28) || 'statement';
  return `wayfare-${slug(tripName)}-${slug(travelerName)}-statement.png`;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

/**
 * Renders a crisp high-DPI shareable single-traveler statement card PNG onto a canvas.
 */
export function renderTravelerStatementCardCanvas(
  data: TravelerStatementData,
  theme: RecapCardTheme = 'classic',
): HTMLCanvasElement {
  const palette = RECAP_CARD_THEMES[theme];
  const logicalWidth = 760;
  const maxVisibleItems = 8;
  const shownItems = data.items.slice(0, maxVisibleItems);
  const hasOverflowItems = data.items.length > maxVisibleItems;

  const headerHeight = 148;
  const kpiHeight = 104;
  const budgetHeight = data.budgetStatusLabel ? 50 : 0;
  const transferRowHeight = 36;
  const transfersBlockHeight = 56 + Math.max(1, data.transfers.length) * transferRowHeight;
  const categoriesHeight =
    data.categories.length > 0 ? 52 + data.categories.length * 30 : 0;
  const itemsHeight =
    shownItems.length > 0
      ? 56 + shownItems.length * 30 + (hasOverflowItems ? 24 : 0)
      : 0;
  const footerHeight = 58;

  const cardPadding = 28;
  const innerGap = 18;
  const cardHeight =
    headerHeight +
    24 +
    kpiHeight +
    (budgetHeight > 0 ? 12 + budgetHeight : 0) +
    innerGap +
    transfersBlockHeight +
    (categoriesHeight > 0 ? innerGap + categoriesHeight : 0) +
    (itemsHeight > 0 ? innerGap + itemsHeight : 0) +
    footerHeight;

  const outerPad = 24;
  const logicalHeight = cardHeight + outerPad * 2;
  const dpr = 2;

  const canvas = document.createElement('canvas');
  canvas.width = logicalWidth * dpr;
  canvas.height = logicalHeight * dpr;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;
  ctx.scale(dpr, dpr);

  const fontSans = 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const fontMono = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';

  // Outer background
  ctx.fillStyle = palette.outerBg;
  ctx.fillRect(0, 0, logicalWidth, logicalHeight);

  const cardX = outerPad;
  const cardY = outerPad;
  const cardW = logicalWidth - outerPad * 2;

  // Card body
  drawRoundedRect(ctx, cardX, cardY, cardW, cardHeight, 20);
  ctx.fillStyle = palette.cardBg;
  ctx.fill();
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = palette.cardBorder;
  ctx.stroke();

  // Header banner (clipped to top corners)
  ctx.save();
  drawRoundedRect(ctx, cardX, cardY, cardW, cardHeight, 20);
  ctx.clip();
  const grad = ctx.createLinearGradient(cardX, cardY, cardX + cardW, cardY + headerHeight);
  grad.addColorStop(0, palette.headerStart);
  grad.addColorStop(1, palette.headerEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(cardX, cardY, cardW, headerHeight);
  ctx.restore();

  const contentX = cardX + cardPadding;
  const contentW = cardW - cardPadding * 2;

  ctx.textBaseline = 'top';
  ctx.fillStyle = palette.headerEyebrow;
  ctx.font = `600 12px ${fontSans}`;
  ctx.fillText('PERSONAL TRIP STATEMENT', contentX, cardY + 26);

  ctx.fillStyle = palette.headerTitle;
  ctx.font = `700 28px ${fontSans}`;
  ctx.fillText(
    truncateText(ctx, `${data.travelerName} · ${data.tripName}`, contentW),
    contentX,
    cardY + 50,
  );

  ctx.fillStyle = palette.headerMeta;
  ctx.font = `500 13px ${fontSans}`;
  const subline = data.stayRangeLabel
    ? `${data.dateRangeLabel}  ·  Stay: ${data.stayRangeLabel}`
    : data.dateRangeLabel;
  ctx.fillText(truncateText(ctx, subline, contentW), contentX, cardY + 94);

  // Net badge pill in top-right of header
  const netLabel =
    data.netMinor > 0 ? 'GETS BACK' : data.netMinor < 0 ? 'OWES GROUP' : 'ALL SETTLED';
  ctx.font = `700 11px ${fontSans}`;
  const badgeW = Math.max(92, ctx.measureText(netLabel).width + 24);
  drawRoundedRect(ctx, cardX + cardW - cardPadding - badgeW, cardY + 22, badgeW, 24, 12);
  ctx.fillStyle = 'rgba(255,255,255,0.16)';
  ctx.fill();
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.fillText(netLabel, cardX + cardW - cardPadding - badgeW / 2, cardY + 28);
  ctx.textAlign = 'left';

  let cursorY = cardY + headerHeight + 24;

  // 3 KPI tiles
  const tileGap = 12;
  const tileW = (contentW - tileGap * 2) / 3;
  const kpis = [
    {
      label: 'YOUR SHARE',
      value: formatMinorUnits(data.personalCostMinor, data.currency),
      color: palette.textPrimary,
    },
    {
      label: 'PAID OUT OF POCKET',
      value: formatMinorUnits(data.paidOutOfPocketMinor, data.currency),
      color: palette.textPrimary,
    },
    {
      label: 'NET BALANCE',
      value: formatSignedMinorUnits(data.netMinor, data.currency),
      color:
        data.netMinor > 0
          ? palette.positive
          : data.netMinor < 0
            ? palette.negative
            : palette.textPrimary,
    },
  ];
  kpis.forEach((kpi, idx) => {
    const x = contentX + idx * (tileW + tileGap);
    drawRoundedRect(ctx, x, cursorY, tileW, kpiHeight, 12);
    ctx.fillStyle = palette.surfaceBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle = palette.surfaceBorder;
    ctx.stroke();

    ctx.fillStyle = palette.textMuted;
    ctx.font = `600 11px ${fontSans}`;
    ctx.fillText(kpi.label, x + 16, cursorY + 20);

    ctx.fillStyle = kpi.color;
    ctx.font = `700 22px ${fontMono}`;
    ctx.fillText(truncateText(ctx, kpi.value, tileW - 32), x + 16, cursorY + 50);
  });
  cursorY += kpiHeight;

  // Budget cap bar if set
  if (budgetHeight > 0 && data.budgetStatusLabel) {
    cursorY += 12;
    drawRoundedRect(ctx, contentX, cursorY, contentW, budgetHeight, 10);
    ctx.fillStyle =
      data.budgetLevel === 'over' ? 'rgba(225, 29, 72, 0.1)' : palette.surfaceBg;
    ctx.fill();
    ctx.lineWidth = 1;
    ctx.strokeStyle =
      data.budgetLevel === 'over' ? 'rgba(225, 29, 72, 0.3)' : palette.surfaceBorder;
    ctx.stroke();

    ctx.fillStyle =
      data.budgetLevel === 'over' ? palette.negative : palette.textSecondary;
    ctx.font = `600 12px ${fontSans}`;
    ctx.fillText('PERSONAL BUDGET CAP', contentX + 14, cursorY + 18);

    ctx.textAlign = 'right';
    ctx.font = `600 12px ${fontMono}`;
    ctx.fillText(data.budgetStatusLabel, contentX + contentW - 14, cursorY + 18);
    ctx.textAlign = 'left';
    cursorY += budgetHeight;
  }

  // Settlement Instructions box
  cursorY += innerGap;
  drawRoundedRect(ctx, contentX, cursorY, contentW, transfersBlockHeight, 12);
  ctx.fillStyle = palette.surfaceBg;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = palette.surfaceBorder;
  ctx.stroke();

  ctx.fillStyle = palette.sectionLabel;
  ctx.font = `700 11px ${fontSans}`;
  ctx.fillText('SETTLEMENT INSTRUCTIONS', contentX + 16, cursorY + 16);

  if (data.transfers.length === 0) {
    ctx.fillStyle = palette.positive;
    ctx.font = `600 14px ${fontSans}`;
    ctx.fillText('All settled up — no payment needed.', contentX + 16, cursorY + 42);
  } else {
    data.transfers.forEach((tx, idx) => {
      const rowY = cursorY + 42 + idx * transferRowHeight;
      const lineLabel =
        tx.direction === 'pay'
          ? `Pay ${tx.counterpartyName}${tx.handleSummary ? `  ·  ${tx.handleSummary}` : ''}`
          : `Receive from ${tx.counterpartyName}`;
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `600 14px ${fontSans}`;
      ctx.fillText(truncateText(ctx, lineLabel, contentW - 150), contentX + 16, rowY + 6);

      ctx.textAlign = 'right';
      ctx.fillStyle = tx.direction === 'pay' ? palette.negative : palette.positive;
      ctx.font = `700 15px ${fontMono}`;
      ctx.fillText(
        formatMinorUnits(tx.amountMinor, data.currency),
        contentX + contentW - 16,
        rowY + 5,
      );
      ctx.textAlign = 'left';
    });
  }
  cursorY += transfersBlockHeight;

  // Categories breakdown
  if (categoriesHeight > 0) {
    cursorY += innerGap;
    ctx.fillStyle = palette.sectionLabel;
    ctx.font = `700 11px ${fontSans}`;
    ctx.fillText('CATEGORY BREAKDOWN', contentX, cursorY + 4);

    data.categories.forEach((cat, idx) => {
      const rowY = cursorY + 28 + idx * 30;
      ctx.fillStyle = palette.textSecondary;
      ctx.font = `600 13px ${fontSans}`;
      ctx.fillText(cat.label, contentX, rowY);

      const barX = contentX + 110;
      const barW = contentW - 250;
      drawRoundedRect(ctx, barX, rowY + 4, barW, 8, 4);
      ctx.fillStyle = palette.barTrack;
      ctx.fill();

      const fillW = Math.max(cat.shareMinor > 0 ? 6 : 0, (barW * Math.min(100, Math.max(0, cat.percent))) / 100);
      if (fillW > 0) {
        drawRoundedRect(ctx, barX, rowY + 4, fillW, 8, 4);
        ctx.fillStyle = CATEGORY_META[cat.category].color;
        ctx.fill();
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `600 13px ${fontMono}`;
      ctx.fillText(
        `${formatMinorUnits(cat.shareMinor, data.currency)} (${cat.percent}%)`,
        contentX + contentW,
        rowY,
      );
      ctx.textAlign = 'left';
    });
    cursorY += categoriesHeight;
  }

  // Receipt line items
  if (itemsHeight > 0) {
    cursorY += innerGap;
    ctx.fillStyle = palette.sectionLabel;
    ctx.font = `700 11px ${fontSans}`;
    ctx.fillText(`INCLUDED RECEIPTS (${data.items.length})`, contentX, cursorY + 4);

    let itemY = cursorY + 28;
    shownItems.forEach((item, idx) => {
      if (idx > 0) {
        ctx.fillStyle = palette.divider;
        ctx.fillRect(contentX, itemY - 5, contentW, 1);
      }
      ctx.fillStyle = palette.textPrimary;
      ctx.font = `500 13px ${fontSans}`;
      const label = item.isRefund ? `${item.description} (Refund)` : item.description;
      ctx.fillText(truncateText(ctx, label, contentW - 180), contentX, itemY + 3);

      ctx.textAlign = 'right';
      ctx.fillStyle = item.isRefund ? palette.positive : palette.textSecondary;
      ctx.font = `600 13px ${fontMono}`;
      const amtStr = item.isRefund
        ? `-${formatMinorUnits(Math.abs(item.shareMinor), data.currency)}`
        : formatMinorUnits(item.shareMinor, data.currency);
      ctx.fillText(amtStr, contentX + contentW, itemY + 3);
      ctx.textAlign = 'left';
      itemY += 30;
    });

    if (hasOverflowItems) {
      ctx.fillStyle = palette.textMuted;
      ctx.font = `500 12px ${fontSans}`;
      ctx.fillText(
        `+ ${data.items.length - maxVisibleItems} more receipts in Wayfare Split`,
        contentX,
        itemY + 2,
      );
    }
    cursorY += itemsHeight;
  }

  // Footer
  ctx.fillStyle = palette.divider;
  ctx.fillRect(contentX, cardY + cardHeight - footerHeight, contentW, 1);
  ctx.fillStyle = palette.footerText;
  ctx.font = `500 12px ${fontSans}`;
  ctx.fillText('Wayfare Split · Personal Traveler Statement', contentX, cardY + cardHeight - 36);
  ctx.textAlign = 'right';
  ctx.fillText(data.currency, contentX + contentW, cardY + cardHeight - 36);
  ctx.textAlign = 'left';

  return canvas;
}

export function downloadTravelerStatementPng(
  data: TravelerStatementData,
  theme: RecapCardTheme = 'classic',
): void {
  const canvas = renderTravelerStatementCardCanvas(data, theme);
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = buildTravelerStatementFilename(data.tripName, data.travelerName);
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }, 'image/png');
}
