import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  ExpenseLocation,
  SplitMode,
} from '../types/trip';
import { BLUEPRINT_LIMITS, clampString } from './cloudInvite';
import { getCurrencyConfig } from './currency';
import { analyzeExpenseAlerts } from './receiptAlerts';

export interface CsvColumnMapping {
  dateCol: number;
  descriptionCol: number;
  amountCol: number; // -1 when using separate debit/credit columns
  debitCol: number; // -1 if unused
  creditCol: number; // -1 if unused
  categoryCol: number; // -1 if unused
  cityCol: number; // -1 if unused
}

export type AmountSignMode = 'negative-is-spend' | 'positive-is-spend';
export type DateFormatOrder = 'MDY' | 'DMY' | 'YMD';

export interface ParsedCsvTable {
  headers: string[];
  rows: string[][];
  suggestedMapping: CsvColumnMapping;
  suggestedSignMode: AmountSignMode;
  suggestedDateOrder: DateFormatOrder;
}

export interface CsvImportCandidate {
  rowIndex: number;
  date: string;
  description: string;
  amountMinor: number;
  category: ExpenseCategory;
  city?: string;
  isLikelyCreditOrRefund: boolean;
  duplicateOfDescription?: string;
  rawLinePreview: string;
  selected: boolean;
}

export interface BuildCsvExpensesOptions {
  rows: CsvImportCandidate[];
  paidById: string;
  participantIds: string[];
  currency: CurrencyCode;
  tripCurrency: CurrencyCode;
  exchangeRate?: number;
  splitMode?: Extract<SplitMode, 'equal'>;
  tag?: string;
  idPrefix?: string;
}

/**
 * RFC-4180 compliant CSV parser supporting quoted commas, escaped quotes (""),
 * UTF-8 BOM stripping, and CRLF/LF line endings.
 */
export function parseCsvMatrix(rawCsv: string): string[][] {
  const text = rawCsv.replace(/^\uFEFF/, '');
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];

    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"' && field.length === 0) {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && text[i + 1] === '\n') {
        i += 1;
      }
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) {
        rows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  return rows;
}

function findColumnByKeywords(headers: string[], keywords: string[]): number {
  const normalized = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim());
  for (const kw of keywords) {
    const exactIdx = normalized.findIndex((h) => h === kw);
    if (exactIdx !== -1) return exactIdx;
  }
  for (const kw of keywords) {
    const partialIdx = normalized.findIndex((h) => h.includes(kw));
    if (partialIdx !== -1) return partialIdx;
  }
  return -1;
}

export function autoMapCsvColumns(headers: string[]): CsvColumnMapping {
  const dateCol = findColumnByKeywords(headers, [
    'transaction date',
    'trans date',
    'posted date',
    'posting date',
    'date',
    'posted',
    'time',
  ]);
  const descriptionCol = findColumnByKeywords(headers, [
    'description',
    'merchant',
    'payee',
    'vendor',
    'name',
    'details',
    'memo',
    'title',
  ]);
  const debitCol = findColumnByKeywords(headers, ['debit', 'charge', 'withdrawal', 'outflow']);
  const creditCol = findColumnByKeywords(headers, ['credit', 'payment', 'deposit', 'inflow']);
  let amountCol = findColumnByKeywords(headers, [
    'amount',
    'total',
    'cost',
    'price',
    'value',
    'usd',
    'eur',
    'gbp',
    'jpy',
  ]);

  if (debitCol !== -1 && amountCol === debitCol) {
    amountCol = -1;
  }

  const categoryCol = findColumnByKeywords(headers, [
    'category',
    'type',
    'mcc',
    'group',
  ]);
  const cityCol = findColumnByKeywords(headers, [
    'city',
    'location',
    'town',
    'place',
    'address',
  ]);

  return {
    dateCol: dateCol !== -1 ? dateCol : 0,
    descriptionCol: descriptionCol !== -1 ? descriptionCol : Math.min(1, headers.length - 1),
    amountCol: debitCol !== -1 && amountCol === -1 ? -1 : amountCol !== -1 ? amountCol : Math.min(2, headers.length - 1),
    debitCol,
    creditCol,
    categoryCol,
    cityCol,
  };
}

function parseRawNumericValue(raw: string): number | null {
  let cleaned = raw.trim();
  if (!cleaned) return null;

  // Accounting negatives: ($42.50) -> -42.50
  const isParenNegative = cleaned.startsWith('(') && cleaned.endsWith(')');
  if (isParenNegative) {
    cleaned = cleaned.slice(1, -1);
  }

  cleaned = cleaned.replace(/[€£¥$,\s]|USD|EUR|GBP|JPY|CAD|AUD/gi, '');
  if (!cleaned || cleaned === '-' || cleaned === '+') return null;

  const num = Number(cleaned);
  if (!Number.isFinite(num)) return null;
  return isParenNegative ? -Math.abs(num) : num;
}

export function detectAmountSignMode(
  rows: string[][],
  amountCol: number,
): AmountSignMode {
  if (amountCol < 0) return 'positive-is-spend';
  let negCount = 0;
  let posCount = 0;
  for (const row of rows.slice(0, 50)) {
    const val = parseRawNumericValue(row[amountCol] ?? '');
    if (val === null || val === 0) continue;
    if (val < 0) negCount += 1;
    else posCount += 1;
  }
  return negCount >= posCount && negCount > 0
    ? 'negative-is-spend'
    : 'positive-is-spend';
}

export function detectDateFormatOrder(
  rows: string[][],
  dateCol: number,
): DateFormatOrder {
  if (dateCol < 0) return 'MDY';
  for (const row of rows.slice(0, 40)) {
    const cell = (row[dateCol] ?? '').trim();
    if (/^\d{4}[-/]\d{1,2}[-/]\d{1,2}/.test(cell)) return 'YMD';
    const m = /^(\d{1,2})[-/](\d{1,2})[-/](\d{2,4})/.exec(cell);
    if (m) {
      const first = Number(m[1]);
      const second = Number(m[2]);
      if (first > 12 && second <= 12) return 'DMY';
      if (second > 12 && first <= 12) return 'MDY';
    }
  }
  return 'MDY';
}

export function parseCsvTable(rawCsv: string): ParsedCsvTable | null {
  const matrix = parseCsvMatrix(rawCsv);
  if (matrix.length === 0) return null;

  // Treat first row as header row if it contains non-numeric text labels
  const firstRow = matrix[0];
  const looksLikeHeader = firstRow.some((cell) => /[a-zA-Z]/.test(cell));
  const headers = looksLikeHeader
    ? firstRow.map((h, idx) => h || `Column ${idx + 1}`)
    : firstRow.map((_, idx) => `Column ${idx + 1}`);
  const rows = looksLikeHeader ? matrix.slice(1) : matrix;

  const suggestedMapping = autoMapCsvColumns(headers);
  const suggestedSignMode = detectAmountSignMode(rows, suggestedMapping.amountCol);
  const suggestedDateOrder = detectDateFormatOrder(rows, suggestedMapping.dateCol);

  return {
    headers,
    rows,
    suggestedMapping,
    suggestedSignMode,
    suggestedDateOrder,
  };
}

export function parseFlexibleDateIso(
  raw: string,
  order: DateFormatOrder = 'MDY',
): string | null {
  const trimmed = raw.trim().split(/[T\s]/)[0] ?? '';
  if (!trimmed) return null;

  // YYYY-MM-DD or YYYY/M/D
  const isoMatch = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(trimmed);
  if (isoMatch) {
    const year = Number(isoMatch[1]);
    const month = Number(isoMatch[2]);
    const day = Number(isoMatch[3]);
    return formatValidatedIsoDate(year, month, day);
  }

  // MM/DD/YYYY or DD/MM/YYYY or M/D/YY
  const slashMatch = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(trimmed);
  if (slashMatch) {
    const a = Number(slashMatch[1]);
    const b = Number(slashMatch[2]);
    let year = Number(slashMatch[3]);
    if (year < 100) year += year >= 70 ? 1900 : 2000;

    if (order === 'DMY') {
      return formatValidatedIsoDate(year, b, a);
    }
    return formatValidatedIsoDate(year, a, b);
  }

  return null;
}

function formatValidatedIsoDate(year: number, month: number, day: number): string | null {
  if (year < 1990 || year > 2100) return null;
  if (month < 1 || month > 12) return null;
  if (day < 1 || day > 31) return null;
  const check = new Date(Date.UTC(year, month - 1, day));
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }
  return `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function classifyExpenseCategory(
  description: string,
  rawCategory = '',
): ExpenseCategory {
  const combined = `${rawCategory} ${description}`.toLowerCase();

  if (
    /\b(hotel|inn|ryokan|airbnb|vrbo|hostel|resort|motel|lodging|stay|machiya|suite|booking\.com|expedia)\b/.test(
      combined,
    )
  ) {
    return 'lodging';
  }

  if (
    /\b(uber|lyft|taxi|cab|train|shinkansen|rail|jr |metro|subway|bus|tram|ferry|flight|airline|airport|delta|united|ana |jal |suica|pasmo|grab|transit|parking|toll|gas|shell|bp|rental car|hertz|avis)\b/.test(
      combined,
    )
  ) {
    return 'transit';
  }

  if (
    /\b(restaurant|cafe|coffee|starbucks|ramen|sushi|izakaya|bistro|bar|pub|brewery|bakery|dining|dinner|lunch|breakfast|brunch|meal|food|grocery|supermarket|7-eleven|lawson|familymart|trader joe|whole foods|matcha|tea|pizza|burger|ubereats|doordash)\b/.test(
      combined,
    )
  ) {
    return 'meals';
  }

  return 'other';
}

export function buildCsvImportCandidates(
  table: ParsedCsvTable,
  mapping: CsvColumnMapping,
  options: {
    signMode: AmountSignMode;
    dateOrder: DateFormatOrder;
    importCurrency: CurrencyCode;
    tripCurrency: CurrencyCode;
    exchangeRate?: number;
    existingExpenses: Expense[];
  },
): CsvImportCandidate[] {
  const { decimals } = getCurrencyConfig(options.importCurrency);
  const scale = decimals === 0 ? 1 : 100;
  const fxRate =
    options.importCurrency === options.tripCurrency
      ? 1
      : options.exchangeRate && options.exchangeRate > 0
        ? options.exchangeRate
        : 1;

  const candidates: CsvImportCandidate[] = [];

  table.rows.forEach((cells, rowIndex) => {
    const rawDate = mapping.dateCol >= 0 ? (cells[mapping.dateCol] ?? '') : '';
    const date = parseFlexibleDateIso(rawDate, options.dateOrder);
    if (!date) return;

    const rawDesc =
      mapping.descriptionCol >= 0 ? (cells[mapping.descriptionCol] ?? '') : '';
    const description = clampString(
      rawDesc.replace(/\s+/g, ' '),
      BLUEPRINT_LIMITS.expenseDescMax,
      'Imported receipt',
    );

    let spendAmount: number | null = null;
    let isLikelyCreditOrRefund = false;

    if (mapping.debitCol >= 0 && mapping.amountCol < 0) {
      const debitVal = parseRawNumericValue(cells[mapping.debitCol] ?? '');
      const creditVal =
        mapping.creditCol >= 0
          ? parseRawNumericValue(cells[mapping.creditCol] ?? '')
          : null;
      if (debitVal !== null && Math.abs(debitVal) > 0) {
        spendAmount = Math.abs(debitVal);
      } else if (creditVal !== null && Math.abs(creditVal) > 0) {
        isLikelyCreditOrRefund = true;
        spendAmount = Math.abs(creditVal);
      }
    } else if (mapping.amountCol >= 0) {
      const val = parseRawNumericValue(cells[mapping.amountCol] ?? '');
      if (val === null || val === 0) return;
      if (options.signMode === 'negative-is-spend') {
        if (val < 0) {
          spendAmount = Math.abs(val);
        } else {
          isLikelyCreditOrRefund = true;
          spendAmount = val;
        }
      } else {
        if (val > 0) {
          spendAmount = val;
        } else {
          isLikelyCreditOrRefund = true;
          spendAmount = Math.abs(val);
        }
      }
    }

    if (spendAmount === null || !Number.isFinite(spendAmount) || spendAmount <= 0) {
      return;
    }

    const originalMinor = Math.round(spendAmount * scale);
    const amountMinor = Math.max(1, Math.round(originalMinor * fxRate));

    const rawCat =
      mapping.categoryCol >= 0 ? (cells[mapping.categoryCol] ?? '') : '';
    const category = classifyExpenseCategory(description, rawCat);
    const rawCity = mapping.cityCol >= 0 ? (cells[mapping.cityCol] ?? '').trim() : '';
    const city = rawCity
      ? clampString(rawCity, BLUEPRINT_LIMITS.locationCityMax, '')
      : undefined;

    // Quick duplicate check against existing trip expenses
    const probeExpense: Expense = {
      id: `__csv_probe_${rowIndex}__`,
      description,
      amountMinor,
      category,
      date,
      paidById: 'csv-probe',
      participantIds: ['csv-probe'],
      splitMode: 'equal',
    };
    const alerts = analyzeExpenseAlerts(
      [...options.existingExpenses.filter((e) => !e.isSettlement), probeExpense],
      options.tripCurrency,
    );
    const dupAlert = alerts.alertsByExpenseId
      .get(probeExpense.id)
      ?.find((a) => a.kind === 'duplicate');
    const duplicatePeer = dupAlert?.relatedExpenseId
      ? options.existingExpenses.find((e) => e.id === dupAlert.relatedExpenseId)
      : undefined;

    candidates.push({
      rowIndex,
      date,
      description,
      amountMinor,
      category,
      city,
      isLikelyCreditOrRefund,
      duplicateOfDescription: duplicatePeer?.description,
      rawLinePreview: cells.slice(0, 4).join(' · '),
      selected: !isLikelyCreditOrRefund && !duplicatePeer,
    });
  });

  return candidates;
}

export function buildExpensesFromCsvCandidates(
  options: BuildCsvExpensesOptions,
): Expense[] {
  const chosen = options.rows.filter(
    (row) => row.selected && !row.isLikelyCreditOrRefund && row.amountMinor > 0,
  );
  const nowToken = Date.now().toString(36);
  const prefix = options.idPrefix ?? 'csv';
  const tags = options.tag?.trim() ? [clampString(options.tag, 32, 'CSV Import')] : undefined;

  return chosen.map((row, idx) => {
    const location: ExpenseLocation | undefined = row.city
      ? {
          label: clampString(row.city, BLUEPRINT_LIMITS.locationLabelMax, row.city),
          city: clampString(row.city, BLUEPRINT_LIMITS.locationCityMax, row.city),
          source: 'manual',
        }
      : undefined;

    const expense: Expense = {
      id: `${prefix}-${nowToken}-${idx}-${Math.random().toString(36).slice(2, 5)}`,
      description: clampString(
        row.description,
        BLUEPRINT_LIMITS.expenseDescMax,
        'Imported receipt',
      ),
      amountMinor: Math.max(1, Math.round(row.amountMinor)),
      category: row.category,
      paidById: options.paidById,
      participantIds:
        options.participantIds.length > 0
          ? [...options.participantIds]
          : [options.paidById],
      splitMode: options.splitMode ?? 'equal',
      date: row.date,
      ...(tags ? { tags } : {}),
      ...(location ? { location } : {}),
      ...(options.currency !== options.tripCurrency && options.exchangeRate
        ? {
            originalCurrency: options.currency,
            originalAmountMinor: Math.max(
              1,
              Math.round(row.amountMinor / options.exchangeRate),
            ),
            exchangeRate: options.exchangeRate,
          }
        : {}),
    };

    return expense;
  });
}

export const SAMPLE_BANK_CSV = `Date,Description,Category,Amount,City
2026-11-18,Kichi Kichi Omurice Dinner,Dining,-94.50,Kyoto
2026-11-18,JR West Haruka Express Tickets,Transit,-46.00,Kyoto
2026-11-19,Blue Bottle Coffee Kyoto,Cafe,-18.20,Kyoto
2026-11-19,Nishiki Market Street Food,Dining,-34.80,Kyoto
2026-11-20,Credit Card Autopay Payment,Payment,500.00,`;
