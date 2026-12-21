import {
  AlertCircle,
  AlertTriangle,
  Check,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  CurrencyCode,
  Expense,
  ExpenseCategory,
  Friend,
} from '../types/trip';
import {
  buildCsvImportCandidates,
  buildExpensesFromCsvCandidates,
  parseCsvTable,
  SAMPLE_BANK_CSV,
  type AmountSignMode,
  type CsvColumnMapping,
  type CsvImportCandidate,
  type DateFormatOrder,
  type ParsedCsvTable,
} from '../utils/csvImport';
import { CURRENCIES, formatMinorUnits } from '../utils/currency';
import { CATEGORY_LABELS, CATEGORY_ORDER } from '../utils/settlement';

interface CsvImportModalProps {
  isOpen: boolean;
  onClose: () => void;
  friends: Friend[];
  defaultPayerId: string;
  currency: CurrencyCode;
  existingExpenses: Expense[];
  isLocked?: boolean;
  onImportExpenses: (expenses: Expense[]) => void;
}

export function CsvImportModal({
  isOpen,
  onClose,
  friends,
  defaultPayerId,
  currency,
  existingExpenses,
  isLocked = false,
  onImportExpenses,
}: CsvImportModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawCsv, setRawCsv] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);
  const [table, setTable] = useState<ParsedCsvTable | null>(null);
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    dateCol: 0,
    descriptionCol: 1,
    amountCol: 2,
    debitCol: -1,
    creditCol: -1,
    categoryCol: -1,
    cityCol: -1,
  });
  const [signMode, setSignMode] = useState<AmountSignMode>('negative-is-spend');
  const [dateOrder, setDateOrder] = useState<DateFormatOrder>('YMD');
  const [importCurrency, setImportCurrency] = useState<CurrencyCode>(currency);
  const [exchangeRateInput, setExchangeRateInput] = useState('1');
  const [paidById, setPaidById] = useState(defaultPayerId);
  const [participantIds, setParticipantIds] = useState<string[]>(() =>
    friends.map((f) => f.id),
  );
  const [tagDraft, setTagDraft] = useState('Bank Import');
  const [rowOverrides, setRowOverrides] = useState<
    Record<
      number,
      {
        selected?: boolean;
        description?: string;
        category?: ExpenseCategory;
      }
    >
  >({});

  useEffect(() => {
    if (!isOpen) return;
    setImportCurrency(currency);
    setExchangeRateInput('1');
    setPaidById(defaultPayerId || friends[0]?.id || '');
    setParticipantIds(friends.map((f) => f.id));
    setParseError(null);
  }, [isOpen, currency, defaultPayerId, friends]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const parsedRate = useMemo(() => {
    if (importCurrency === currency) return 1;
    const n = Number(exchangeRateInput);
    return Number.isFinite(n) && n > 0 ? n : 1;
  }, [importCurrency, currency, exchangeRateInput]);

  const loadCsvText = (text: string, sourceLabel: string | null) => {
    setRawCsv(text);
    setFileName(sourceLabel);
    setRowOverrides({});

    if (!text.trim()) {
      setTable(null);
      setParseError(null);
      return;
    }

    const parsed = parseCsvTable(text);
    if (!parsed || parsed.rows.length === 0) {
      setTable(null);
      setParseError('No data rows detected. Include a header row and at least one transaction.');
      return;
    }

    setTable(parsed);
    setMapping(parsed.suggestedMapping);
    setSignMode(parsed.suggestedSignMode);
    setDateOrder(parsed.suggestedDateOrder);
    setParseError(null);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2_000_000) {
      setParseError('CSV file is larger than 2 MB. Split it into a smaller statement.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      loadCsvText(content, file.name);
    };
    reader.onerror = () => {
      setParseError('Could not read the selected file.');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const candidates = useMemo<CsvImportCandidate[]>(() => {
    if (!table) return [];
    const base = buildCsvImportCandidates(table, mapping, {
      signMode,
      dateOrder,
      importCurrency,
      tripCurrency: currency,
      exchangeRate: parsedRate,
      existingExpenses,
    });
    return base.map((row) => {
      const ov = rowOverrides[row.rowIndex];
      if (!ov) return row;
      return {
        ...row,
        selected: ov.selected !== undefined ? ov.selected : row.selected,
        description: ov.description !== undefined ? ov.description : row.description,
        category: ov.category !== undefined ? ov.category : row.category,
      };
    });
  }, [
    table,
    mapping,
    signMode,
    dateOrder,
    importCurrency,
    currency,
    parsedRate,
    existingExpenses,
    rowOverrides,
  ]);

  const selectableRows = useMemo(
    () => candidates.filter((c) => !c.isLikelyCreditOrRefund),
    [candidates],
  );
  const selectedRows = useMemo(
    () => selectableRows.filter((c) => c.selected),
    [selectableRows],
  );
  const selectedTotalMinor = useMemo(
    () => selectedRows.reduce((sum, r) => sum + r.amountMinor, 0),
    [selectedRows],
  );
  const duplicateCount = useMemo(
    () => selectableRows.filter((c) => Boolean(c.duplicateOfDescription)).length,
    [selectableRows],
  );

  if (!isOpen) return null;

  const toggleAll = (checked: boolean) => {
    setRowOverrides((prev) => {
      const next = { ...prev };
      for (const row of selectableRows) {
        next[row.rowIndex] = { ...next[row.rowIndex], selected: checked };
      }
      return next;
    });
  };

  const toggleParticipant = (friendId: string) => {
    setParticipantIds((prev) => {
      if (prev.includes(friendId)) {
        if (prev.length === 1) return prev;
        return prev.filter((id) => id !== friendId);
      }
      return [...prev, friendId];
    });
  };

  const handleConfirmImport = () => {
    if (isLocked || selectedRows.length === 0) return;
    const built = buildExpensesFromCsvCandidates({
      rows: candidates,
      paidById: paidById || friends[0]?.id || '',
      participantIds:
        participantIds.length > 0 ? participantIds : [paidById || friends[0]?.id || ''],
      currency: importCurrency,
      tripCurrency: currency,
      exchangeRate: importCurrency !== currency ? parsedRate : undefined,
      tag: tagDraft.trim() || undefined,
    });
    if (built.length === 0) {
      setParseError('Select at least one valid debit/expense row to import.');
      return;
    }
    onImportExpenses(built);
    setRawCsv('');
    setFileName(null);
    setTable(null);
    setRowOverrides({});
    onClose();
  };

  const headerOptions = table?.headers ?? [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      data-testid="csv-import-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-4">
          <div className="flex items-start gap-3">
            <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-blue-200 bg-blue-50 text-blue-700">
              <FileSpreadsheet className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="csv-import-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Import Bank or Card CSV
              </h2>
              <p className="mt-0.5 text-xs text-slate-500">
                Upload a statement file or paste rows to preview, auto-categorize, skip duplicates, and add receipts in bulk.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close CSV import modal"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-5 py-4 space-y-4">
          {/* Upload or paste controls */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            <div className="md:col-span-5 flex flex-col justify-between gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-4">
              <div>
                <p className="text-xs font-semibold text-slate-800">
                  Upload .csv statement
                </p>
                <p className="mt-0.5 text-xs text-slate-500">
                  Supports standard bank/card exports with quoted merchant names or separate Debit/Credit columns.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 pt-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".csv,text/csv,text/plain"
                  onChange={handleFileChange}
                  className="hidden"
                  data-testid="csv-file-input"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{fileName ? 'Replace File' : 'Choose CSV File'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => loadCsvText(SAMPLE_BANK_CSV, 'sample-statement.csv')}
                  data-testid="csv-load-sample"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Try Sample
                </button>
              </div>
              {fileName && (
                <p className="truncate text-[11px] font-medium text-emerald-700">
                  Loaded: {fileName}
                </p>
              )}
            </div>

            <div className="md:col-span-7">
              <label
                htmlFor="csv-paste-input"
                className="block text-xs font-semibold text-slate-800"
              >
                Or paste CSV rows
              </label>
              <textarea
                id="csv-paste-input"
                data-testid="csv-paste-input"
                value={rawCsv}
                onChange={(e) => loadCsvText(e.target.value, null)}
                rows={4}
                placeholder={'Date,Description,Amount\n2026-11-18,Kichi Kichi Dinner,-94.50'}
                className="mt-1.5 w-full rounded-xl border border-slate-200 bg-white px-3 py-2 font-mono text-xs text-slate-800 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              />
            </div>
          </div>

          {parseError && (
            <div
              role="alert"
              className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs font-medium text-red-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{parseError}</span>
            </div>
          )}

          {/* Column mapping & defaults */}
          {table && (
            <>
              <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-xs font-semibold text-slate-900">
                    Column Mapping &amp; Import Defaults
                  </h3>
                  <span className="text-[11px] text-slate-500 tabular-nums">
                    {table.rows.length} raw {table.rows.length === 1 ? 'row' : 'rows'} detected
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Date
                    <select
                      value={mapping.dateCol}
                      onChange={(e) =>
                        setMapping((m) => ({ ...m, dateCol: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      {headerOptions.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] font-medium text-slate-600">
                    Description
                    <select
                      value={mapping.descriptionCol}
                      onChange={(e) =>
                        setMapping((m) => ({
                          ...m,
                          descriptionCol: Number(e.target.value),
                        }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      {headerOptions.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] font-medium text-slate-600">
                    Amount
                    <select
                      value={mapping.amountCol}
                      onChange={(e) =>
                        setMapping((m) => ({ ...m, amountCol: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      <option value={-1}>Use Debit column</option>
                      {headerOptions.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>

                  {mapping.amountCol === -1 ? (
                    <label className="block text-[11px] font-medium text-slate-600">
                      Debit
                      <select
                        value={mapping.debitCol}
                        onChange={(e) =>
                          setMapping((m) => ({ ...m, debitCol: Number(e.target.value) }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                      >
                        <option value={-1}>None</option>
                        {headerOptions.map((h, i) => (
                          <option key={`${h}-${i}`} value={i}>
                            {h}
                          </option>
                        ))}
                      </select>
                    </label>
                  ) : (
                    <label className="block text-[11px] font-medium text-slate-600">
                      Charges are
                      <select
                        value={signMode}
                        onChange={(e) => setSignMode(e.target.value as AmountSignMode)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                      >
                        <option value="negative-is-spend">Negative (-42.50)</option>
                        <option value="positive-is-spend">Positive (42.50)</option>
                      </select>
                    </label>
                  )}

                  <label className="block text-[11px] font-medium text-slate-600">
                    Date Order
                    <select
                      value={dateOrder}
                      onChange={(e) => setDateOrder(e.target.value as DateFormatOrder)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      <option value="YMD">YYYY-MM-DD</option>
                      <option value="MDY">MM/DD/YYYY</option>
                      <option value="DMY">DD/MM/YYYY</option>
                    </select>
                  </label>

                  <label className="block text-[11px] font-medium text-slate-600">
                    City (optional)
                    <select
                      value={mapping.cityCol}
                      onChange={(e) =>
                        setMapping((m) => ({ ...m, cityCol: Number(e.target.value) }))
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      <option value={-1}>None</option>
                      {headerOptions.map((h, i) => (
                        <option key={`${h}-${i}`} value={i}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-4 pt-1 border-t border-slate-200/80">
                  <label className="block text-[11px] font-medium text-slate-600">
                    Paid By
                    <select
                      value={paidById}
                      onChange={(e) => setPaidById(e.target.value)}
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      {friends.map((f) => (
                        <option key={f.id} value={f.id}>
                          {f.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="block text-[11px] font-medium text-slate-600">
                    Statement Currency
                    <select
                      value={importCurrency}
                      onChange={(e) =>
                        setImportCurrency(e.target.value as CurrencyCode)
                      }
                      className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                    >
                      {Object.values(CURRENCIES).map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </option>
                      ))}
                    </select>
                  </label>

                  {importCurrency !== currency ? (
                    <label className="block text-[11px] font-medium text-slate-600">
                      Rate (1 {importCurrency} → {currency})
                      <input
                        type="number"
                        min="0.0001"
                        step="any"
                        value={exchangeRateInput}
                        onChange={(e) => setExchangeRateInput(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 font-mono text-xs text-slate-900"
                      />
                    </label>
                  ) : (
                    <label className="block text-[11px] font-medium text-slate-600">
                      Tag imported rows
                      <input
                        type="text"
                        value={tagDraft}
                        maxLength={32}
                        onChange={(e) => setTagDraft(e.target.value)}
                        placeholder="e.g. Card Statement"
                        className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs text-slate-900"
                      />
                    </label>
                  )}

                  <div className="text-[11px] font-medium text-slate-600">
                    <span>Split Equally Between</span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {friends.map((f) => {
                        const active = participantIds.includes(f.id);
                        return (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => toggleParticipant(f.id)}
                            aria-pressed={active}
                            className={`rounded-md border px-2 py-1 text-[11px] font-medium transition-colors ${
                              active
                                ? 'border-blue-600 bg-blue-50 text-blue-800'
                                : 'border-slate-200 bg-white text-slate-500 hover:text-slate-800'
                            }`}
                          >
                            {f.name}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>

              {/* Preview Table */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        toggleAll(selectedRows.length < selectableRows.length)
                      }
                      className="font-medium text-blue-700 hover:underline"
                    >
                      {selectedRows.length < selectableRows.length
                        ? 'Select all charges'
                        : 'Deselect all'}
                    </button>
                    <span className="text-slate-300">·</span>
                    <span className="text-slate-600 tabular-nums">
                      {selectedRows.length} of {selectableRows.length} selected
                    </span>
                    {duplicateCount > 0 && (
                      <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        <span>{duplicateCount} possible dup</span>
                      </span>
                    )}
                  </div>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    Total: {formatMinorUnits(selectedTotalMinor, currency)}
                  </span>
                </div>

                {candidates.length === 0 ? (
                  <p className="px-4 py-8 text-center text-xs text-slate-500">
                    No valid rows matched these column settings. Try adjusting Date, Amount, or Date Order above.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[600px] text-left text-xs">
                      <thead className="border-b border-slate-200 bg-slate-50/40 text-[11px] font-semibold text-slate-500">
                        <tr>
                          <th className="w-9 px-3 py-2">Add</th>
                          <th className="px-2 py-2">Date</th>
                          <th className="px-2 py-2">Description</th>
                          <th className="px-2 py-2">Category</th>
                          <th className="px-3 py-2 text-right">Amount ({currency})</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {candidates.map((row) => {
                          const disabled = row.isLikelyCreditOrRefund;
                          return (
                            <tr
                              key={row.rowIndex}
                              className={
                                disabled
                                  ? 'bg-slate-50/80 text-slate-400'
                                  : row.selected
                                    ? 'bg-white'
                                    : 'bg-slate-50/40 text-slate-500'
                              }
                            >
                              <td className="px-3 py-2">
                                <input
                                  type="checkbox"
                                  checked={row.selected && !disabled}
                                  disabled={disabled}
                                  aria-label={`Select row ${row.description}`}
                                  onChange={(e) =>
                                    setRowOverrides((prev) => ({
                                      ...prev,
                                      [row.rowIndex]: {
                                        ...prev[row.rowIndex],
                                        selected: e.target.checked,
                                      },
                                    }))
                                  }
                                  className="h-3.5 w-3.5 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                                />
                              </td>
                              <td className="px-2 py-2 font-mono whitespace-nowrap tabular-nums">
                                {row.date}
                              </td>
                              <td className="px-2 py-2">
                                <input
                                  type="text"
                                  value={row.description}
                                  disabled={disabled}
                                  maxLength={120}
                                  aria-label={`Description for ${row.date}`}
                                  onChange={(e) =>
                                    setRowOverrides((prev) => ({
                                      ...prev,
                                      [row.rowIndex]: {
                                        ...prev[row.rowIndex],
                                        description: e.target.value,
                                      },
                                    }))
                                  }
                                  className="w-full min-w-[180px] rounded border border-transparent bg-transparent px-1.5 py-0.5 text-xs font-medium text-slate-900 hover:border-slate-200 focus:border-blue-600 focus:bg-white focus:outline-none disabled:text-slate-400"
                                />
                                {row.isLikelyCreditOrRefund && (
                                  <span className="ml-1.5 text-[11px] font-medium text-slate-400">
                                    Skipped refund/payment
                                  </span>
                                )}
                                {row.duplicateOfDescription && !disabled && (
                                  <p className="ml-1.5 mt-0.5 inline-flex items-center gap-1 text-[11px] text-amber-700">
                                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                                    <span>Possible duplicate of “{row.duplicateOfDescription}”</span>
                                  </p>
                                )}
                              </td>
                              <td className="px-2 py-2">
                                <select
                                  value={row.category}
                                  disabled={disabled}
                                  aria-label={`Category for ${row.description}`}
                                  onChange={(e) =>
                                    setRowOverrides((prev) => ({
                                      ...prev,
                                      [row.rowIndex]: {
                                        ...prev[row.rowIndex],
                                        category: e.target.value as ExpenseCategory,
                                      },
                                    }))
                                  }
                                  className="rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 disabled:bg-slate-100 disabled:text-slate-400"
                                >
                                  {CATEGORY_ORDER.map((cat) => (
                                    <option key={cat} value={cat}>
                                      {CATEGORY_LABELS[cat]}
                                    </option>
                                  ))}
                                </select>
                              </td>
                              <td className="px-3 py-2 text-right font-mono font-semibold whitespace-nowrap tabular-nums text-slate-900">
                                {row.isLikelyCreditOrRefund ? '+' : ''}
                                {formatMinorUnits(row.amountMinor, currency)}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-slate-50/70 px-5 py-3">
          <p className="text-xs text-slate-500">
            Imported receipts split equally and can be edited anytime before locking the trip.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmImport}
              disabled={isLocked || selectedRows.length === 0}
              data-testid="csv-import-confirm"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
              <span>
                Import {selectedRows.length}{' '}
                {selectedRows.length === 1 ? 'Receipt' : 'Receipts'}
              </span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
