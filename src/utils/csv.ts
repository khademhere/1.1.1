import type { Expense, TripState } from '../types/trip';
import { formatMinorUnitsInput } from './currency';
import {
  CATEGORY_LABELS,
  computeExpenseShares,
  formatExpensePayersLabel,
  getExpenseSign,
} from './settlement';

const FORMULA_PREFIX_RE = /^[=+\-@\t\r]/;

export function escapeCsvField(value: string, neutralizeFormula = true): string {
  const safe =
    neutralizeFormula && FORMULA_PREFIX_RE.test(value) ? `'${value}` : value;
  if (/[",\r\n]/.test(safe) || safe !== safe.trim()) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildCsvFilename(tripName: string): string {
  const slug = tripName
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return `${slug || 'trip'}-expenses.csv`;
}

export function buildExpensesCsv(trip: TripState): string {
  const friendMap = new Map<string, string>();
  const friendOrderIds: string[] = [];
  for (const f of trip.friends) {
    friendMap.set(f.id, f.name);
    friendOrderIds.push(f.id);
  }

  const headers = [
    'Date',
    'Type',
    'Description',
    'Category',
    'Tags',
    'Paid By',
    'Currency',
    'Amount',
    'Split Mode',
    'Participants',
    ...trip.friends.map((f) => `${f.name} Share`),
  ];

  const sortedExpenses: Expense[] = [...trip.expenses].sort((a, b) =>
    b.date.localeCompare(a.date),
  );

  const rows: string[] = [headers.map((h) => escapeCsvField(h)).join(',')];

  for (const exp of sortedExpenses) {
    const shares = computeExpenseShares(exp, friendOrderIds);
    const payerName = formatExpensePayersLabel(exp, friendMap, null, trip.currency);
    const participantNames = exp.participantIds
      .map((id) => friendMap.get(id))
      .filter((name): name is string => Boolean(name))
      .join('; ');

    const typeLabel = exp.isSettlement
      ? 'Settlement'
      : exp.isRefund
        ? 'Refund / Credit'
        : exp.recurringFrequency === 'weekly'
          ? 'Recurring (Weekly)'
          : exp.recurringFrequency === 'monthly'
            ? 'Recurring (Monthly)'
            : 'Expense';

    const tagText = !exp.isSettlement && exp.tags?.length ? exp.tags.join('; ') : '';
    const sign = exp.isSettlement ? 1 : getExpenseSign(exp);

    const rowFields = [
      escapeCsvField(exp.date),
      escapeCsvField(typeLabel),
      escapeCsvField(exp.description),
      escapeCsvField(exp.isSettlement ? 'Settlement' : CATEGORY_LABELS[exp.category]),
      escapeCsvField(tagText),
      escapeCsvField(payerName),
      escapeCsvField(trip.currency),
      escapeCsvField(
        `${sign < 0 ? '-' : ''}${formatMinorUnitsInput(exp.amountMinor, trip.currency)}`,
        false,
      ),
      escapeCsvField(
        exp.splitMode === 'custom'
          ? 'Custom'
          : exp.splitMode === 'itemized'
            ? 'Itemized'
            : exp.splitMode === 'weighted'
              ? 'Weighted'
              : exp.splitMode === 'percentage'
                ? 'Percentage'
                : 'Equal',
      ),
      escapeCsvField(participantNames),
      ...trip.friends.map((f) => {
        const shareMinor = shares[f.id] ?? 0;
        const prefix = sign < 0 && shareMinor > 0 ? '-' : '';
        return escapeCsvField(
          `${prefix}${formatMinorUnitsInput(shareMinor, trip.currency)}`,
          false,
        );
      }),
    ];

    rows.push(rowFields.join(','));
  }

  return rows.join('\r\n');
}
