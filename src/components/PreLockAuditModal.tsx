import {
  AlertOctagon,
  AlertTriangle,
  CheckCircle2,
  Info,
  Lock,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect } from 'react';
import type { TripAuditIssue, TripAuditReport } from '../utils/tripAudit';

interface PreLockAuditModalProps {
  isOpen: boolean;
  tripName: string;
  report: TripAuditReport;
  onClose: () => void;
  onConfirmLock: () => void;
  onJumpToIssue: (issue: TripAuditIssue) => void;
}

export function PreLockAuditModal({
  isOpen,
  tripName,
  report,
  onClose,
  onConfirmLock,
  onJumpToIssue,
}: PreLockAuditModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isClean = report.status === 'clean' && report.infoCount === 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="pre-lock-audit-title"
      data-testid="pre-lock-audit-modal"
    >
      <div className="flex max-h-[90vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div
              className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                report.status === 'blockers'
                  ? 'bg-red-50 text-red-700 dark:bg-red-950/60 dark:text-red-300'
                  : report.status === 'warnings'
                    ? 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300'
                    : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
              }`}
            >
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="pre-lock-audit-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Pre-Lock Trip Audit
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Checking {tripName} for duplicates, unsplit costs, and open balances before locking.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close audit modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Summary strip */}
        <div className="grid grid-cols-3 gap-px border-b border-slate-200 bg-slate-200 dark:border-slate-700 dark:bg-slate-700">
          <div className="bg-slate-50 px-4 py-2.5 dark:bg-slate-800/80">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Blockers</p>
            <p
              data-testid="audit-blocker-count"
              className={`font-mono text-base font-semibold tabular-nums ${
                report.blockerCount > 0 ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {report.blockerCount}
            </p>
          </div>
          <div className="bg-slate-50 px-4 py-2.5 dark:bg-slate-800/80">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">Warnings</p>
            <p
              data-testid="audit-warning-count"
              className={`font-mono text-base font-semibold tabular-nums ${
                report.warningCount > 0 ? 'text-amber-700 dark:text-amber-300' : 'text-slate-900 dark:text-slate-100'
              }`}
            >
              {report.warningCount}
            </p>
          </div>
          <div className="bg-slate-50 px-4 py-2.5 dark:bg-slate-800/80">
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">To Double-Check</p>
            <p
              data-testid="audit-info-count"
              className="font-mono text-base font-semibold tabular-nums text-slate-900 dark:text-slate-100"
            >
              {report.infoCount}
            </p>
          </div>
        </div>

        {/* Issue list */}
        <div className="flex-1 overflow-y-auto p-5">
          {isClean ? (
            <div className="flex flex-col items-center rounded-xl border border-emerald-200 bg-emerald-50/70 px-6 py-10 text-center dark:border-emerald-800 dark:bg-emerald-950/40">
              <CheckCircle2 className="h-9 w-9 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              <p className="mt-3 text-sm font-semibold text-emerald-900 dark:text-emerald-200">
                Everything looks clean and settled
              </p>
              <p className="mt-1 max-w-sm text-xs text-emerald-800/80 dark:text-emerald-300/80">
                No duplicate receipts, split mismatches, leftover cash pool balances, or pending transfers were found.
              </p>
            </div>
          ) : (
            <ul className="space-y-2.5" data-testid="audit-issues-list">
              {report.issues.map((issue) => {
                const Icon =
                  issue.severity === 'error'
                    ? AlertOctagon
                    : issue.severity === 'warning'
                      ? AlertTriangle
                      : Info;
                const toneClass =
                  issue.severity === 'error'
                    ? 'border-red-200 bg-red-50/70 text-red-900 dark:border-red-800 dark:bg-red-950/40 dark:text-red-200'
                    : issue.severity === 'warning'
                      ? 'border-amber-200 bg-amber-50/70 text-amber-950 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200'
                      : 'border-slate-200 bg-slate-50/80 text-slate-900 dark:border-slate-700 dark:bg-slate-800/60 dark:text-slate-100';
                const iconClass =
                  issue.severity === 'error'
                    ? 'text-red-600 dark:text-red-400'
                    : issue.severity === 'warning'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-blue-600 dark:text-blue-400';

                return (
                  <li
                    key={issue.id}
                    data-testid="audit-issue-row"
                    className={`flex flex-wrap items-center justify-between gap-3 rounded-xl border px-3.5 py-3 ${toneClass}`}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5">
                      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${iconClass}`} aria-hidden="true" />
                      <div className="min-w-0">
                        <p className="text-xs font-semibold">{issue.title}</p>
                        <p className="mt-0.5 text-[11px] opacity-85">{issue.detail}</p>
                      </div>
                    </div>

                    {issue.actionLabel && issue.actionTarget && (
                      <button
                        type="button"
                        onClick={() => onJumpToIssue(issue)}
                        className="shrink-0 rounded-lg border border-current/20 bg-white/80 px-2.5 py-1 text-[11px] font-semibold text-slate-800 transition-colors hover:bg-white dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        {issue.actionLabel}
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-5 py-3.5 dark:border-slate-700 dark:bg-slate-800/50">
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Locking makes expenses, splits, itinerary, packing, and polls read-only.
          </p>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="button"
              data-testid="confirm-lock-from-audit"
              onClick={onConfirmLock}
              className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 dark:bg-blue-700 dark:hover:bg-blue-600"
            >
              <Lock className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{isClean ? 'Lock Trip' : 'Lock Anyway'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
