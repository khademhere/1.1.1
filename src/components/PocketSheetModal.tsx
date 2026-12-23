import {
  CalendarDays,
  FileText,
  MapPin,
  Printer,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useMemo } from 'react';
import type { TripState } from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import { buildPocketItineraryModel } from '../utils/pocketSheet';

interface PocketSheetModalProps {
  isOpen: boolean;
  onClose: () => void;
  trip: TripState;
  hasCashPool: boolean;
  cashPoolBalanceMinor: number;
}

export function PocketSheetModal({
  isOpen,
  onClose,
  trip,
  hasCashPool,
  cashPoolBalanceMinor,
}: PocketSheetModalProps) {
  const model = useMemo(
    () =>
      buildPocketItineraryModel(trip, {
        hasCashPool,
        cashPoolBalanceMinor,
      }),
    [trip, hasCashPool, cashPoolBalanceMinor],
  );

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px] print:static print:block print:bg-white print:p-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pocket-sheet-title"
      data-testid="pocket-sheet-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900 print:max-h-none print:max-w-none print:overflow-visible print:rounded-none print:border-0 print:shadow-none">
        {/* Modal chrome (hidden when printing) */}
        <div className="flex items-center justify-between gap-3 border-b border-slate-200 px-5 py-3.5 dark:border-slate-700 print:hidden">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <FileText className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="pocket-sheet-title"
                className="text-sm font-semibold text-slate-900 dark:text-slate-100"
              >
                Printable Pocket Itinerary
              </h2>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                Compact day-by-day schedule and booking reference sheet.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="print-pocket-sheet-button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-semibold text-white shadow-xs transition-colors hover:bg-blue-800 whitespace-nowrap"
            >
              <Printer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Print Pocket Sheet</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close pocket sheet"
              className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
            >
              <X className="h-5 w-5" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Printable Sheet Content */}
        <div className="flex-1 overflow-y-auto bg-white p-6 text-slate-900 sm:p-8 print:overflow-visible print:p-0">
          {/* Masthead */}
          <div className="border-b-2 border-slate-900 pb-4">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-blue-700">
                  Wayfare Split · Pocket Booking Sheet
                </p>
                <h1 className="mt-1 text-2xl font-bold tracking-tight text-slate-900">
                  {model.tripName}
                </h1>
                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1">
                    <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" />
                    {model.startDate} to {model.endDate} ({model.totalDays}{' '}
                    {model.totalDays === 1 ? 'day' : 'days'})
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    {model.travelers.join(', ')}
                  </span>
                  {model.cities.length > 0 && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                      {model.cities.join(' · ')}
                    </span>
                  )}
                </div>
              </div>

              <div className="text-right text-[11px] text-slate-500">
                <p>Currency: {model.currency}</p>
                <p>Printed: {model.generatedDate}</p>
                {model.isLocked && (
                  <p className="mt-0.5 font-semibold text-slate-800">
                    Trip Locked · Final
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Summary Strip */}
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Scheduled Stops
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {model.totalMilestones}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Planned Budget
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {formatMinorUnits(model.totalPlannedMinor, model.currency)}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Booking Notes
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {model.bookingNotesCount}
              </p>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <p className="text-[10px] font-medium uppercase tracking-wide text-slate-500">
                Cash Pool Balance
              </p>
              <p className="mt-0.5 font-mono text-sm font-bold text-slate-900 tabular-nums">
                {model.hasCashPool
                  ? formatMinorUnits(model.cashPoolBalanceMinor, model.currency)
                  : '—'}
              </p>
            </div>
          </div>

          {/* Day-by-day Schedule */}
          {model.days.length === 0 ? (
            <div className="mt-6 rounded-xl border border-dashed border-slate-300 px-6 py-12 text-center">
              <p className="text-sm font-medium text-slate-700">
                No itinerary stops planned yet
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Add schedule stops, lodging confirmations, and times inside the Itinerary tab to populate your printable pocket sheet.
              </p>
            </div>
          ) : (
            <div className="mt-6 space-y-5">
              {model.days.map((day) => (
                <section
                  key={day.date}
                  data-testid="pocket-sheet-day"
                  className="break-inside-avoid rounded-xl border border-slate-200 overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 px-4 py-2 border-b border-slate-200">
                    <div className="flex items-center gap-2.5">
                      <span className="rounded bg-slate-900 px-2 py-0.5 font-mono text-[11px] font-semibold text-white">
                        Day {day.dayNumber}
                      </span>
                      <span className="text-sm font-semibold text-slate-900">
                        {day.date}
                      </span>
                      {day.cities.length > 0 && (
                        <span className="text-xs text-slate-600">
                          · {day.cities.join(', ')}
                        </span>
                      )}
                    </div>
                    {day.dayPlannedMinor > 0 && (
                      <span className="font-mono text-xs font-semibold text-slate-700 tabular-nums">
                        Est. {formatMinorUnits(day.dayPlannedMinor, model.currency)}
                      </span>
                    )}
                  </div>

                  <div className="divide-y divide-slate-100">
                    {day.items.map((item) => (
                      <div
                        key={item.id}
                        className="grid grid-cols-1 gap-1 px-4 py-2.5 sm:grid-cols-[110px_1fr_auto] sm:gap-3"
                      >
                        <div className="font-mono text-xs font-semibold text-blue-800 tabular-nums">
                          {item.timeRangeLabel}
                        </div>

                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900">
                              {item.title}
                            </span>
                            <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-medium text-slate-600">
                              {item.kindLabel}
                            </span>
                          </div>
                          {(item.location || item.city) && (
                            <p className="mt-0.5 text-xs text-slate-600">
                              {item.location &&
                              item.city &&
                              item.location.toLowerCase().includes(item.city.toLowerCase())
                                ? item.location
                                : [item.location, item.city].filter(Boolean).join(' · ')}
                            </p>
                          )}
                          {item.notes && (
                            <p className="mt-1 rounded border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] text-slate-700">
                              <span className="font-semibold">Booking / Notes:</span>{' '}
                              {item.notes}
                            </p>
                          )}
                        </div>

                        <div className="sm:text-right">
                          {typeof item.plannedAmountMinor === 'number' ? (
                            <span className="font-mono text-xs font-semibold text-slate-900 tabular-nums whitespace-nowrap">
                              {formatMinorUnits(item.plannedAmountMinor, model.currency)}
                            </span>
                          ) : (
                            <span className="text-[11px] text-slate-400">—</span>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
            </div>
          )}

          {/* Footer */}
          <div className="mt-6 flex items-center justify-between border-t border-slate-200 pt-3 text-[10px] text-slate-500">
            <span>Generated by Wayfare Split</span>
            <span>Fold & carry reference · {model.tripName}</span>
          </div>
        </div>
      </div>
    </div>
  );
}
