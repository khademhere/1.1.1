import assert from 'node:assert/strict';
import test from 'node:test';
import type { Expense } from '../types/trip';
import {
  autoMapCsvColumns,
  buildCsvImportCandidates,
  buildExpensesFromCsvCandidates,
  classifyExpenseCategory,
  parseCsvMatrix,
  parseCsvTable,
  parseFlexibleDateIso,
} from './csvImport';

test('parseCsvMatrix handles quoted commas, escaped quotes, BOM, and CRLF', () => {
  const raw = '\uFEFFDate,Description,Amount\r\n2026-11-18,"Trader Joe\'s, ""Kyoto""",-42.50\r\n\r\n';
  const matrix = parseCsvMatrix(raw);
  assert.equal(matrix.length, 2);
  assert.deepEqual(matrix[1], ['2026-11-18', 'Trader Joe\'s, "Kyoto"', '-42.50']);
});

test('autoMapCsvColumns handles single Amount and split Debit/Credit statements', () => {
  const single = autoMapCsvColumns(['Posted Date', 'Merchant Name', 'Amount', 'City']);
  assert.equal(single.dateCol, 0);
  assert.equal(single.descriptionCol, 1);
  assert.equal(single.amountCol, 2);
  assert.equal(single.cityCol, 3);

  const split = autoMapCsvColumns(['Trans Date', 'Description', 'Debit', 'Credit']);
  assert.equal(split.dateCol, 0);
  assert.equal(split.descriptionCol, 1);
  assert.equal(split.amountCol, -1);
  assert.equal(split.debitCol, 2);
  assert.equal(split.creditCol, 3);
});

test('parseFlexibleDateIso parses YMD, MDY, and DMY dates', () => {
  assert.equal(parseFlexibleDateIso('2026-11-18', 'MDY'), '2026-11-18');
  assert.equal(parseFlexibleDateIso('11/18/2026', 'MDY'), '2026-11-18');
  assert.equal(parseFlexibleDateIso('18/11/2026', 'DMY'), '2026-11-18');
  assert.equal(parseFlexibleDateIso('11/8/26', 'MDY'), '2026-11-08');
  assert.equal(parseFlexibleDateIso('2026-02-31', 'YMD'), null);
});

test('classifyExpenseCategory maps travel merchant descriptions', () => {
  assert.equal(classifyExpenseCategory('Gion Machiya Ryokan'), 'lodging');
  assert.equal(classifyExpenseCategory('JR West Shinkansen Ticket'), 'transit');
  assert.equal(classifyExpenseCategory('Blue Bottle Coffee Kyoto'), 'meals');
  assert.equal(classifyExpenseCategory('Souvenir Shop'), 'other');
});

test('buildCsvImportCandidates detects refunds, duplicates, and sign modes', () => {
  const csv = [
    'Date,Description,Amount,City',
    '2026-11-15,Pontocho Alley Izakaya,-168.00,Kyoto',
    '2026-11-18,Kichi Kichi Dinner,-94.50,Kyoto',
    '2026-11-19,Card Autopay Payment,500.00,',
  ].join('\n');

  const table = parseCsvTable(csv);
  assert.ok(table);
  assert.equal(table.suggestedSignMode, 'negative-is-spend');
  assert.equal(table.suggestedDateOrder, 'YMD');

  const existing: Expense[] = [
    {
      id: 'exp-3',
      description: 'Pontocho Alley Izakaya Dinner',
      amountMinor: 16800,
      category: 'meals',
      paidById: 'f-priya',
      participantIds: ['f-maya', 'f-priya'],
      splitMode: 'equal',
      date: '2026-11-15',
    },
  ];

  const candidates = buildCsvImportCandidates(table, table.suggestedMapping, {
    signMode: 'negative-is-spend',
    dateOrder: 'YMD',
    importCurrency: 'USD',
    tripCurrency: 'USD',
    existingExpenses: existing,
  });

  assert.equal(candidates.length, 3);
  assert.ok(candidates[0].duplicateOfDescription);
  assert.equal(candidates[0].selected, false); // duplicate unchecked by default
  assert.equal(candidates[1].amountMinor, 9450);
  assert.equal(candidates[1].selected, true);
  assert.equal(candidates[2].isLikelyCreditOrRefund, true);
  assert.equal(candidates[2].selected, false);

  const built = buildExpensesFromCsvCandidates({
    rows: candidates,
    paidById: 'f-maya',
    participantIds: ['f-maya', 'f-liam'],
    currency: 'USD',
    tripCurrency: 'USD',
    tag: 'Card Statement',
  });
  assert.equal(built.length, 1);
  assert.equal(built[0].description, 'Kichi Kichi Dinner');
  assert.equal(built[0].amountMinor, 9450);
  assert.equal(built[0].location?.city, 'Kyoto');
  assert.deepEqual(built[0].tags, ['Card Statement']);
});

test('buildCsvImportCandidates handles zero-decimal JPY and separate debit/credit columns', () => {
  const csv = [
    'Date,Merchant,Debit,Credit',
    '2026-11-18,Ramen Shop,¥1250,',
    '2026-11-19,Refund,,¥500',
  ].join('\n');

  const table = parseCsvTable(csv);
  assert.ok(table);

  const candidates = buildCsvImportCandidates(table, table.suggestedMapping, {
    signMode: 'positive-is-spend',
    dateOrder: 'YMD',
    importCurrency: 'JPY',
    tripCurrency: 'JPY',
    existingExpenses: [],
  });

  assert.equal(candidates.length, 2);
  assert.equal(candidates[0].amountMinor, 1250);
  assert.equal(candidates[0].selected, true);
  assert.equal(candidates[1].isLikelyCreditOrRefund, true);
  assert.equal(candidates[1].selected, false);
});
