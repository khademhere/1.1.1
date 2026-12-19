import { RotateCcw, X } from 'lucide-react';
import type { TripActivityEntry } from '../types/trip';

interface UndoToastProps {
  entry: TripActivityEntry | null;
  onUndo: (activityId: string) => void;
  onDismiss: () => void;
}

export function UndoToast({ entry, onUndo, onDismiss }: UndoToastProps) {
  if (!entry || entry.undoneAt || !entry.undoPayload) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      data-testid="undo-toast"
      className="fixed bottom-4 left-4 right-4 z-40 flex items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 shadow-lg sm:bottom-5 sm:left-auto sm:right-5 sm:w-full sm:max-w-md print:hidden"
    >
      <div className="min-w-0">
        <p className="truncate text-sm font-medium text-slate-900">
          {entry.summary}
        </p>
        {entry.detail && (
          <p className="truncate text-xs text-slate-500">{entry.detail}</p>
        )}
      </div>

      <div className="flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={() => onUndo(entry.id)}
          data-testid="undo-toast-button"
          className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Undo</span>
        </button>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss notification"
          className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
        >
          <X className="h-3.5 w-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
