import { Check, Download, FileText, Printer, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CategorySummary,
  PersonBalance,
  Transfer,
  TripState,
} from '../types/trip';
import {
  buildPdfReportModel,
  generateTripLedgerPdfBlob,
} from '../utils/pdfExport';

interface PdfExportModalProps {
  isOpen: boolean;
  trip: TripState;
  balances: PersonBalance[];
  transfers: Transfer[];
  categoryBreakdown: CategorySummary[];
  onClose: () => void;
}

export function PdfExportModal({
  isOpen,
  trip,
  balances,
  transfers,
  categoryBreakdown,
  onClose,
}: PdfExportModalProps) {
  const [downloaded, setDownloaded] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setDownloaded(false);
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const model = useMemo(() => {
    if (!isOpen) return null;
    return buildPdfReportModel(trip, balances, transfers, categoryBreakdown);
  }, [isOpen, trip, balances, transfers, categoryBreakdown]);

  if (!isOpen || !model) {
    return null;
  }

  const handleDownloadPdf = () => {
    const { blob, filename } = generateTripLedgerPdfBlob(
      trip,
      balances,
      transfers,
      categoryBreakdown,
      model.generatedDate,
    );
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2500);
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px] print:static print:block print:bg-white print:p-0"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pdf-export-modal-title"
        data-testid="pdf-export-modal"
        className="flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none"
      >
        {/* Modal Chrome Header (hidden in print) */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 print:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-700">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="pdf-export-modal-title"
                className="truncate font-display text-base font-semibold text-slate-900"
              >
                PDF Ledger &amp; Settlement Report
              </h2>
              <p className="truncate font-mono text-xs text-slate-500">
                {model.filename}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handlePrint}
              data-testid="print-pdf-button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <Printer className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              <span>Print</span>
            </button>

            <button
              type="button"
              onClick={handleDownloadPdf}
              data-testid="download-pdf-button"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-blue-700 px-3 text-xs font-semibold text-white transition-colors hover:bg-blue-800 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
            >
              {downloaded ? (
                <>
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Downloaded</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download PDF</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={onClose}
              aria-label="Close PDF export preview"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Print-Ready Paper Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100/80 p-4 sm:p-6 print:overflow-visible print:bg-white print:p-0">
          <article
            data-testid="pdf-report-preview"
            className="mx-auto max-w-[780px] rounded-lg border border-slate-200 bg-white p-5 sm:p-8 print:max-w-none print:rounded-none print:border-0 print:p-0"
          >
            {/* Document Masthead */}
            <header className="pb-4">
              <p className="text-[11px] font-bold uppercase tracking-wider text-blue-700">
                Wayfare Split — Trip Ledger &amp; Settlement Report
              </p>
              <h3 className="mt-1 font-display text-2xl font-bold text-slate-900">
                {model.title}
              </h3>
              <p className="mt-1 text-xs text-slate-500 tabular-nums">
                {model.dateRangeLabel} ({model.durationDays}{' '}
                {model.durationDays === 1 ? 'day' : 'days'}) · {model.travelerCount}{' '}
                {model.travelerCount === 1 ? 'traveler' : 'travelers'} · Currency:{' '}
                {model.currency} · Exported {model.generatedDate}
              </p>
            </header>

            {/* Hairline KPI Strip */}
            <div className="grid grid-cols-2 divide-y divide-slate-200 border-y border-slate-200 bg-slate-50/70 sm:grid-cols-4 sm:divide-x sm:divide-y-0">
              <div className="px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Total Trip Spend
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {model.totalSpendFormatted}
                </p>
              </div>
              <div className="px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Average / Person
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {model.avgPerPersonFormatted}
                </p>
              </div>
              <div className="px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Receipts Logged
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {model.receiptCount}
                </p>
              </div>
              <div className="px-3.5 py-2.5">
                <p className="text-[11px] font-medium text-slate-500">
                  Transfers to Settle
                </p>
                <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                  {model.transferCount}
                </p>
              </div>
            </div>

            {/* Section 1: Minimum Transfers to Settle */}
            <section className="mt-6">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                1. Minimum Transfers to Settle
              </h4>
              {model.transferRows.length === 0 ? (
                <p className="mt-2 text-xs font-medium text-emerald-700">
                  All group balances are settled (0 transfers needed).
                </p>
              ) : (
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-slate-900 text-white">
                        <th className="w-10 px-2.5 py-2 text-center font-semibold">
                          #
                        </th>
                        <th className="px-2.5 py-2 font-semibold">From</th>
                        <th className="px-2.5 py-2 font-semibold">To</th>
                        <th className="px-2.5 py-2 text-right font-semibold">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                      {model.transferRows.map((row) => (
                        <tr key={`${row[0]}-${row[1]}-${row[2]}`}>
                          <td className="px-2.5 py-2 text-center font-mono text-slate-500 tabular-nums">
                            {row[0]}
                          </td>
                          <td className="px-2.5 py-2 font-medium text-slate-800">
                            {row[1]}
                          </td>
                          <td className="px-2.5 py-2 font-medium text-slate-800">
                            {row[2]}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {row[3]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Section 2: Per-Person Balances */}
            <section className="mt-6">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                2. Per-Person Balances
              </h4>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-100 text-slate-800">
                      <th className="px-2.5 py-2 font-semibold">Traveler</th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Total Paid
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Fair Share
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Net Balance
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                    {model.balanceRows.length > 0 ? (
                      model.balanceRows.map((row) => (
                        <tr key={row[0]}>
                          <td className="px-2.5 py-2 font-medium text-slate-900">
                            {row[0]}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                            {row[1]}
                          </td>
                          <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                            {row[2]}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-mono font-semibold tabular-nums ${
                              row[3].startsWith('+')
                                ? 'text-emerald-700'
                                : row[3].startsWith('-')
                                  ? 'text-rose-700'
                                  : 'text-slate-600'
                            }`}
                          >
                            {row[3]}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={4}
                          className="px-2.5 py-3 text-center text-slate-500"
                        >
                          No travelers on this trip.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 3: Category Breakdown */}
            <section className="mt-6">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                3. Category Breakdown
              </h4>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="border-y border-slate-200 bg-slate-100 text-slate-800">
                      <th className="px-2.5 py-2 font-semibold">Category</th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Receipts
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Total Spend
                      </th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Share
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                    {model.categoryRows.map((row) => (
                      <tr key={row[0]}>
                        <td className="px-2.5 py-2 font-medium text-slate-900">
                          {row[0]}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-slate-700 tabular-nums">
                          {row[1]}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                          {row[2]}
                        </td>
                        <td className="px-2.5 py-2 text-right font-mono text-slate-600 tabular-nums">
                          {row[3]}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 4: Shared Receipts Ledger */}
            <section className="mt-6">
              <h4 className="font-display text-sm font-semibold text-slate-900">
                4. Shared Receipts Ledger ({model.receiptCount})
              </h4>
              <div className="mt-2 overflow-x-auto">
                <table className="w-full border-collapse text-left text-xs">
                  <thead>
                    <tr className="bg-blue-700 text-white">
                      <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                        Date
                      </th>
                      <th className="px-2.5 py-2 font-semibold">Description</th>
                      <th className="px-2.5 py-2 font-semibold">Category</th>
                      <th className="px-2.5 py-2 font-semibold">Paid By</th>
                      <th className="px-2.5 py-2 font-semibold">Split With</th>
                      <th className="px-2.5 py-2 text-right font-semibold">
                        Amount
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                    {model.receiptRows.length > 0 ? (
                      model.receiptRows.map((row, idx) => (
                        <tr key={`${row[0]}-${row[1]}-${idx}`}>
                          <td className="whitespace-nowrap px-2.5 py-2 font-mono text-slate-600 tabular-nums">
                            {row[0]}
                          </td>
                          <td className="px-2.5 py-2 font-medium text-slate-900">
                            {row[1]}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600">{row[2]}</td>
                          <td className="whitespace-nowrap px-2.5 py-2 text-slate-700">
                            {row[3]}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600">{row[4]}</td>
                          <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono font-semibold text-slate-900 tabular-nums">
                            {row[5]}
                          </td>
                        </tr>
                      ))
                    ) : (
                      <tr>
                        <td
                          colSpan={6}
                          className="px-2.5 py-3 text-center text-slate-500"
                        >
                          No shared receipts logged yet.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </section>

            {/* Section 5: Recorded Settlements (when present) */}
            {model.settlementRows.length > 0 && (
              <section className="mt-6">
                <h4 className="font-display text-sm font-semibold text-slate-900">
                  5. Recorded Settlements ({model.settlementRows.length})
                </h4>
                <div className="mt-2 overflow-x-auto">
                  <table className="w-full border-collapse text-left text-xs">
                    <thead>
                      <tr className="bg-emerald-700 text-white">
                        <th className="whitespace-nowrap px-2.5 py-2 font-semibold">
                          Date
                        </th>
                        <th className="px-2.5 py-2 font-semibold">Transfer</th>
                        <th className="px-2.5 py-2 font-semibold">
                          Method &amp; Reference
                        </th>
                        <th className="px-2.5 py-2 text-right font-semibold">
                          Amount
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-200 border-b border-slate-200">
                      {model.settlementRows.map((row, idx) => (
                        <tr key={`${row[0]}-${row[1]}-${idx}`}>
                          <td className="whitespace-nowrap px-2.5 py-2 font-mono text-slate-600 tabular-nums">
                            {row[0]}
                          </td>
                          <td className="px-2.5 py-2 font-medium text-slate-900">
                            {row[1]}
                          </td>
                          <td className="px-2.5 py-2 text-slate-600">{row[2]}</td>
                          <td className="whitespace-nowrap px-2.5 py-2 text-right font-mono font-semibold text-emerald-700 tabular-nums">
                            {row[3]}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            <footer className="mt-6 border-t border-slate-200 pt-3 text-[11px] text-slate-400">
              Wayfare Split · Offline Trip Ledger &amp; Settlement Summary
            </footer>
          </article>
        </div>
      </div>
    </div>
  );
}
