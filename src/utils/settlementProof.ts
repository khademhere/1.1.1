import { isValidExpensePhotoDataUrl } from './expensePhoto';

export const PAYMENT_METHODS = [
  'Venmo',
  'Zelle',
  'PayPay',
  'Bank Transfer',
  'Wise',
  'Cash',
  'Other',
] as const;

export type PaymentMethod = (typeof PAYMENT_METHODS)[number];

export interface SettlementProofDetails {
  tripName: string;
  fromName: string;
  toName: string;
  amountFormatted: string;
  method: string;
  referenceId: string;
  date: string;
  note?: string;
}

export function generateSettlementReferenceId(
  dateIso: string,
  randomSeed?: string,
): string {
  const compactDate = /^\d{4}-\d{2}-\d{2}$/.test(dateIso)
    ? dateIso.replace(/-/g, '')
    : new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const suffix = (
    randomSeed ??
    Math.random().toString(36).slice(2, 6).toUpperCase()
  )
    .replace(/[^A-Z0-9]/gi, '')
    .toUpperCase()
    .slice(0, 4)
    .padEnd(4, '0');
  return `WF-${compactDate}-${suffix}`;
}

export function buildSettlementDescription(
  fromName: string,
  toName: string,
  method?: string,
): string {
  const base = `Settlement: ${fromName} → ${toName}`;
  const cleanMethod = method?.trim();
  return cleanMethod ? `${base} (${cleanMethod})` : base;
}

export function buildProofDownloadFilename(
  fromName: string,
  toName: string,
  date: string,
): string {
  const slugify = (val: string) =>
    val
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'traveler';
  const safeDate = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : 'settlement';
  return `settlement-${slugify(fromName)}-to-${slugify(toName)}-${safeDate}.png`;
}

export function buildSettlementReceiptLines(
  details: SettlementProofDetails,
): Array<{ label: string; value: string }> {
  const rows: Array<{ label: string; value: string }> = [
    { label: 'Paid By', value: details.fromName.trim() || 'Traveler' },
    { label: 'Paid To', value: details.toName.trim() || 'Recipient' },
    { label: 'Payment Method', value: details.method.trim() || 'Bank Transfer' },
    { label: 'Settlement Date', value: details.date || 'Today' },
    {
      label: 'Reference ID',
      value: details.referenceId.trim() || generateSettlementReferenceId(details.date),
    },
    { label: 'Trip Ledger', value: details.tripName.trim() || 'Group Trip' },
  ];

  const cleanNote = details.note?.trim();
  if (cleanNote) {
    rows.push({ label: 'Note', value: cleanNote });
  }

  return rows;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  const r = Math.min(radius, width / 2, height / 2);
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + width - r, y);
  ctx.quadraticCurveTo(x + width, y, x + width, y + r);
  ctx.lineTo(x + width, y + height - r);
  ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  ctx.lineTo(x + r, y + height);
  ctx.quadraticCurveTo(x, y + height, x, y + height - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function fitSingleLineText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) {
    return text;
  }
  let clipped = text;
  while (clipped.length > 1 && ctx.measureText(`${clipped}…`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}…`;
}

export function renderSettlementReceiptDataUrl(
  details: SettlementProofDetails,
): string {
  const rows = buildSettlementReceiptLines(details);
  const width = 640;
  const rowHeight = 52;
  const cardX = 36;
  const cardY = 36;
  const cardW = width - cardX * 2;
  const rowsTop = 314;
  const footerHeight = 84;
  const cardH = rowsTop - cardY + rows.length * rowHeight + footerHeight;
  const height = cardH + cardY * 2;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize receipt canvas.');
  }

  // Outer neutral canvas
  ctx.fillStyle = '#F1F5F9';
  ctx.fillRect(0, 0, width, height);

  // Subtle card shadow
  ctx.save();
  ctx.shadowColor = 'rgba(15, 23, 42, 0.08)';
  ctx.shadowBlur = 24;
  ctx.shadowOffsetY = 8;
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.restore();

  // Crisp 1px card border
  drawRoundedRect(ctx, cardX, cardY, cardW, cardH, 16);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  // Brand + Verified Check Row
  const innerX = cardX + 36;
  const innerRight = cardX + cardW - 36;

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 18px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Wayfare Split', innerX, cardY + 42);

  // Emerald confirmation status (icon + text, never hue-only)
  const badgeX = innerRight - 144;
  const badgeY = cardY + 26;
  drawRoundedRect(ctx, badgeX, badgeY, 144, 32, 8);
  ctx.fillStyle = '#ECFDF5';
  ctx.fill();
  ctx.strokeStyle = '#A7F3D0';
  ctx.lineWidth = 1;
  ctx.stroke();

  // Checkmark circle
  ctx.beginPath();
  ctx.arc(badgeX + 18, badgeY + 16, 8, 0, Math.PI * 2);
  ctx.fillStyle = '#047857';
  ctx.fill();
  ctx.strokeStyle = '#FFFFFF';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(badgeX + 14.5, badgeY + 16);
  ctx.lineTo(badgeX + 17, badgeY + 18.8);
  ctx.lineTo(badgeX + 22, badgeY + 13.5);
  ctx.stroke();

  ctx.fillStyle = '#065F46';
  ctx.font = '600 13px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Payment Settled', badgeX + 32, badgeY + 16.5);

  // Header divider
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, cardY + 80);
  ctx.lineTo(innerRight, cardY + 80);
  ctx.stroke();

  // Title & Amount Hero
  ctx.fillStyle = '#64748B';
  ctx.font = '500 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Settlement Payment Receipt', innerX, cardY + 114);

  ctx.fillStyle = '#0F172A';
  ctx.font = '700 44px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
  ctx.fillText(
    fitSingleLineText(ctx, details.amountFormatted, cardW - 72),
    innerX,
    cardY + 164,
  );

  // Transfer Party Summary
  ctx.fillStyle = '#334155';
  ctx.font = '600 16px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const partyText = fitSingleLineText(
    ctx,
    `${details.fromName}  ->  ${details.toName}`,
    cardW - 72,
  );
  ctx.fillText(partyText, innerX, cardY + 214);

  // Perforated dashed divider above ledger rows
  ctx.save();
  ctx.setLineDash([6, 5]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, cardY + 252);
  ctx.lineTo(innerRight, cardY + 252);
  ctx.stroke();
  ctx.restore();

  // Key-value rows
  rows.forEach((row, index) => {
    const y = rowsTop + index * rowHeight;

    ctx.fillStyle = '#64748B';
    ctx.font = '500 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText(row.label, innerX, y + 24);

    ctx.fillStyle = '#0F172A';
    const isMono = row.label === 'Reference ID' || row.label === 'Settlement Date';
    ctx.font = isMono
      ? '600 14px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
      : '600 14px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(fitSingleLineText(ctx, row.value, 310), innerRight, y + 24);
    ctx.textAlign = 'left';

    if (index < rows.length - 1) {
      ctx.strokeStyle = '#F1F5F9';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(innerX, y + rowHeight);
      ctx.lineTo(innerRight, y + rowHeight);
      ctx.stroke();
    }
  });

  // Footer
  const footerY = rowsTop + rows.length * rowHeight + 18;
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(innerX, footerY);
  ctx.lineTo(innerRight, footerY);
  ctx.stroke();

  ctx.fillStyle = '#64748B';
  ctx.font = '400 12px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('Generated payment confirmation · Group Trip Ledger', innerX, footerY + 28);

  const dataUrl = canvas.toDataURL('image/png');
  if (!isValidExpensePhotoDataUrl(dataUrl)) {
    return canvas.toDataURL('image/jpeg', 0.88);
  }
  return dataUrl;
}
