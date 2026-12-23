import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import type {
  CategorySummary,
  CurrencyCode,
  Expense,
  PersonBalance,
  Transfer,
  TripState,
} from '../types/trip';
import { formatMinorUnitsInput } from './currency';
import {
  computeTripDurationDays,
  deriveDefaultTripDates,
  formatTripDateRange,
  isValidTripDate,
} from './recurring';
import {
  CATEGORY_LABELS,
  computeTripSpendMinor,
  formatExpensePayersLabel,
} from './settlement';

export interface PdfReportModel {
  filename: string;
  title: string;
  dateRangeLabel: string;
  durationDays: number;
  travelerCount: number;
  currency: CurrencyCode;
  generatedDate: string;
  totalSpendFormatted: string;
  avgPerPersonFormatted: string;
  receiptCount: number;
  transferCount: number;
  categoryRows: string[][];
  balanceRows: string[][];
  transferRows: string[][];
  receiptRows: string[][];
  settlementRows: string[][];
}

export function sanitizePdfText(value: string): string {
  return value
    .replace(/→/g, '->')
    .replace(/[–—]/g, '-')
    .replace(/[“”]/g, '"')
    .replace(/[‘’]/g, "'")
    .replace(/…/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildPdfFilename(tripName: string): string {
  const slug = tripName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'trip'}-ledger.pdf`;
}

export function formatPdfCurrency(amountMinor: number, currency: CurrencyCode): string {
  const formatted = formatMinorUnitsInput(Math.abs(amountMinor), currency);
  const parts = formatted.split('.');
  parts[0] = parts[0].replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  const numWithCommas = parts.join('.');
  const prefixMap: Record<CurrencyCode, string> = {
    USD: '$',
    EUR: 'EUR ',
    GBP: 'GBP ',
    JPY: 'JPY ',
    CAD: 'CA$',
    AUD: 'A$',
  };
  const sign = amountMinor < 0 ? '-' : '';
  return `${sign}${prefixMap[currency]}${numWithCommas}`;
}

export function buildPdfReportModel(
  trip: TripState,
  balances: PersonBalance[],
  transfers: Transfer[],
  categoryBreakdown: CategorySummary[],
  generatedDateIso = new Date().toISOString().slice(0, 10),
): PdfReportModel {
  const fallbackDates = deriveDefaultTripDates(trip.expenses, generatedDateIso);
  const startDate = isValidTripDate(trip.startDate)
    ? trip.startDate
    : fallbackDates.startDate;
  const endDate =
    isValidTripDate(trip.endDate) && trip.endDate >= startDate
      ? trip.endDate
      : fallbackDates.endDate >= startDate
        ? fallbackDates.endDate
        : startDate;

  const durationDays = computeTripDurationDays(startDate, endDate);
  const dateRangeLabel = sanitizePdfText(formatTripDateRange(startDate, endDate));

  const friendMap = new Map<string, string>();
  for (const f of trip.friends) {
    friendMap.set(f.id, f.name);
  }

  const tripExpenses: Expense[] = trip.expenses
    .filter((e) => !e.isSettlement)
    .sort((a, b) => b.date.localeCompare(a.date));

  const settlements: Expense[] = trip.expenses
    .filter((e) => Boolean(e.isSettlement))
    .sort((a, b) => b.date.localeCompare(a.date));

  const totalSpendMinor = computeTripSpendMinor(trip.expenses);
  const avgMinor =
    trip.friends.length > 0 ? Math.round(totalSpendMinor / trip.friends.length) : 0;

  const categoryRows = categoryBreakdown.map((c) => [
    c.label,
    String(c.count),
    formatPdfCurrency(c.totalMinor, trip.currency),
    `${c.percent}%`,
  ]);

  const balanceRows = balances.map((b) => {
    const netLabel =
      b.netMinor > 0
        ? `+${formatPdfCurrency(b.netMinor, trip.currency)} (Gets back)`
        : b.netMinor < 0
          ? `${formatPdfCurrency(b.netMinor, trip.currency)} (Owes)`
          : `${formatPdfCurrency(0, trip.currency)} (Settled)`;
    return [
      sanitizePdfText(b.name),
      formatPdfCurrency(b.paidTripMinor, trip.currency),
      formatPdfCurrency(b.shareTripMinor, trip.currency),
      netLabel,
    ];
  });

  const transferRows = transfers.map((t, index) => [
    String(index + 1),
    sanitizePdfText(t.fromName),
    sanitizePdfText(t.toName),
    formatPdfCurrency(t.amountMinor, trip.currency),
  ]);

  const receiptRows = tripExpenses.map((exp) => {
    const payer = sanitizePdfText(formatExpensePayersLabel(exp, friendMap, null, trip.currency));
    const participants =
      exp.participantIds.length === trip.friends.length && trip.friends.length > 0
        ? `All ${trip.friends.length}`
        : exp.participantIds
            .map((id) => friendMap.get(id))
            .filter((name): name is string => Boolean(name))
            .map((name) => sanitizePdfText(name))
            .join(', ');

    const tagSuffix =
      exp.tags && exp.tags.length > 0
        ? ` [${exp.tags.map((t) => `#${sanitizePdfText(t)}`).join(', ')}]`
        : '';

    const recurringSuffix = exp.recurringFrequency
      ? ` (${exp.recurringFrequency === 'weekly' ? 'Weekly' : 'Monthly'})`
      : '';

    const refundSuffix = exp.isRefund ? ' (Refund)' : '';
    const amountText = exp.isRefund
      ? `-${formatPdfCurrency(exp.amountMinor, trip.currency)}`
      : formatPdfCurrency(exp.amountMinor, trip.currency);

    return [
      exp.date,
      `${sanitizePdfText(exp.description)}${recurringSuffix}${refundSuffix}`,
      `${CATEGORY_LABELS[exp.category]}${tagSuffix}`,
      payer,
      participants || '-',
      amountText,
    ];
  });

  const settlementRows = settlements.map((s) => {
    const payer = sanitizePdfText(friendMap.get(s.paidById) ?? 'Unknown');
    const recipient = sanitizePdfText(friendMap.get(s.participantIds[0]) ?? 'Unknown');
    const methodAndRef = [
      s.settlementMethod ? sanitizePdfText(s.settlementMethod) : null,
      s.settlementReference ? `Ref ${sanitizePdfText(s.settlementReference)}` : null,
    ]
      .filter(Boolean)
      .join(' · ');
    return [
      s.date,
      `${payer} -> ${recipient}`,
      methodAndRef || 'Recorded',
      formatPdfCurrency(s.amountMinor, trip.currency),
    ];
  });

  return {
    filename: buildPdfFilename(trip.tripName),
    title: sanitizePdfText(trip.tripName) || 'Group Trip Ledger',
    dateRangeLabel,
    durationDays,
    travelerCount: trip.friends.length,
    currency: trip.currency,
    generatedDate: generatedDateIso,
    totalSpendFormatted: formatPdfCurrency(totalSpendMinor, trip.currency),
    avgPerPersonFormatted: formatPdfCurrency(avgMinor, trip.currency),
    receiptCount: tripExpenses.length,
    transferCount: transfers.length,
    categoryRows,
    balanceRows,
    transferRows,
    receiptRows,
    settlementRows,
  };
}

export function createTripLedgerPdfDocument(
  trip: TripState,
  balances: PersonBalance[],
  transfers: Transfer[],
  categoryBreakdown: CategorySummary[],
  generatedDateIso?: string,
): { doc: jsPDF; model: PdfReportModel } {
  const model = buildPdfReportModel(
    trip,
    balances,
    transfers,
    categoryBreakdown,
    generatedDateIso,
  );

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'pt',
    format: 'letter',
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 40;
  const contentWidth = pageWidth - marginX * 2;

  // Header band
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(29, 78, 216); // blue-700
  doc.text('WAYFARE SPLIT - TRIP LEDGER & SETTLEMENT REPORT', marginX, 42);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.setTextColor(15, 23, 42); // slate-900
  doc.text(model.title, marginX, 66);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(100, 116, 139); // slate-500
  doc.text(
    `${model.dateRangeLabel} (${model.durationDays} ${model.durationDays === 1 ? 'day' : 'days'})  |  ${model.travelerCount} travelers  |  Currency: ${model.currency}  |  Exported ${model.generatedDate}`,
    marginX,
    84,
  );

  // KPI Strip
  const kpiTop = 98;
  const kpiHeight = 48;
  const colWidth = contentWidth / 4;
  doc.setDrawColor(226, 232, 240);
  doc.setFillColor(248, 250, 252);
  doc.roundedRect(marginX, kpiTop, contentWidth, kpiHeight, 6, 6, 'FD');

  const kpis = [
    { label: 'Total Trip Spend', value: model.totalSpendFormatted },
    { label: 'Average / Person', value: model.avgPerPersonFormatted },
    { label: 'Receipts Logged', value: String(model.receiptCount) },
    { label: 'Transfers to Settle', value: String(model.transferCount) },
  ];

  kpis.forEach((kpi, idx) => {
    const x = marginX + colWidth * idx + 12;
    if (idx > 0) {
      doc.setDrawColor(226, 232, 240);
      doc.line(
        marginX + colWidth * idx,
        kpiTop + 8,
        marginX + colWidth * idx,
        kpiTop + kpiHeight - 8,
      );
    }
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    doc.text(kpi.label, x, kpiTop + 17);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(kpi.value, x, kpiTop + 35);
  });

  let cursorY = kpiTop + kpiHeight + 22;

  const drawSectionHeading = (heading: string) => {
    if (cursorY > pageHeight - 100) {
      doc.addPage();
      cursorY = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(heading, marginX, cursorY);
    cursorY += 8;
  };

  // Section 1: Minimum Transfers to Settle
  drawSectionHeading('1. Minimum Transfers to Settle');
  if (model.transferRows.length === 0) {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10);
    doc.setTextColor(4, 120, 87);
    doc.text('All group balances are settled (0 transfers needed).', marginX, cursorY + 12);
    cursorY += 28;
  } else {
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['#', 'From', 'To', 'Amount']],
      body: model.transferRows,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 9,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 9,
        cellPadding: 6,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      columnStyles: {
        0: { cellWidth: 32, halign: 'center' },
        3: { halign: 'right', fontStyle: 'bold' },
      },
    });
    cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 20;
  }

  // Section 2: Per-Person Balances
  drawSectionHeading('2. Per-Person Balances');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Traveler', 'Total Paid', 'Fair Share', 'Net Balance']],
    body: model.balanceRows.length > 0 ? model.balanceRows : [['No travelers', '-', '-', '-']],
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: 9,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right' },
      3: { halign: 'right', fontStyle: 'bold' },
    },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 20;

  // Section 3: Category Spending Breakdown
  drawSectionHeading('3. Category Breakdown');
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Category', 'Receipts', 'Total Spend', 'Share']],
    body: model.categoryRows,
    theme: 'grid',
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontSize: 9,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 9,
      cellPadding: 6,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
    },
    columnStyles: {
      1: { halign: 'right' },
      2: { halign: 'right', fontStyle: 'bold' },
      3: { halign: 'right' },
    },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 20;

  // Section 4: Full Shared Receipts Ledger
  drawSectionHeading(`4. Shared Receipts Ledger (${model.receiptCount})`);
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    head: [['Date', 'Description', 'Category', 'Paid By', 'Split With', 'Amount']],
    body:
      model.receiptRows.length > 0
        ? model.receiptRows
        : [['-', 'No shared receipts logged yet', '-', '-', '-', formatPdfCurrency(0, model.currency)]],
    theme: 'grid',
    headStyles: {
      fillColor: [29, 78, 216],
      textColor: [255, 255, 255],
      fontSize: 8.5,
      fontStyle: 'bold',
    },
    styles: {
      fontSize: 8.5,
      cellPadding: 5,
      textColor: [30, 41, 59],
      lineColor: [226, 232, 240],
      lineWidth: 0.5,
      overflow: 'linebreak',
    },
    columnStyles: {
      0: { cellWidth: 62 },
      3: { cellWidth: 58 },
      5: { halign: 'right', fontStyle: 'bold', cellWidth: 68 },
    },
  });
  cursorY = ((doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY ?? cursorY) + 20;

  // Section 5: Recorded Settlements (if any)
  if (model.settlementRows.length > 0) {
    drawSectionHeading(`5. Recorded Settlements (${model.settlementRows.length})`);
    autoTable(doc, {
      startY: cursorY,
      margin: { left: marginX, right: marginX },
      head: [['Date', 'Transfer', 'Method & Reference', 'Amount']],
      body: model.settlementRows,
      theme: 'grid',
      headStyles: {
        fillColor: [4, 120, 87],
        textColor: [255, 255, 255],
        fontSize: 8.5,
        fontStyle: 'bold',
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 5,
        textColor: [30, 41, 59],
        lineColor: [226, 232, 240],
        lineWidth: 0.5,
      },
      columnStyles: {
        0: { cellWidth: 66 },
        3: { halign: 'right', fontStyle: 'bold', cellWidth: 72 },
      },
    });
  }

  // Page numbers footer on all pages
  const totalPages = doc.getNumberOfPages();
  for (let pageNum = 1; pageNum <= totalPages; pageNum += 1) {
    doc.setPage(pageNum);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(
      `Wayfare Split · Offline Trip Ledger  |  Page ${pageNum} of ${totalPages}`,
      marginX,
      pageHeight - 24,
    );
  }

  return { doc, model };
}

export function generateTripLedgerPdfBlob(
  trip: TripState,
  balances: PersonBalance[],
  transfers: Transfer[],
  categoryBreakdown: CategorySummary[],
  generatedDateIso?: string,
): { blob: Blob; filename: string; model: PdfReportModel } {
  const { doc, model } = createTripLedgerPdfDocument(
    trip,
    balances,
    transfers,
    categoryBreakdown,
    generatedDateIso,
  );
  const blob = doc.output('blob');
  return { blob, filename: model.filename, model };
}
