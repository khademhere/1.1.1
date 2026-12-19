import { Keyboard, X } from 'lucide-react';
import { useEffect } from 'react';
import { KEYBOARD_SHORTCUTS } from '../utils/splitPresets';

interface ShortcutsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function ShortcutsModal({ isOpen, onClose }: ShortcutsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const captureShortcuts = KEYBOARD_SHORTCUTS.filter((s) => s.group === 'Capture');
  const navigateShortcuts = KEYBOARD_SHORTCUTS.filter((s) => s.group === 'Navigate');

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/40 p-4 backdrop-blur-[1px]"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
        data-testid="shortcuts-modal"
        className="w-full max-w-md rounded-xl border border-slate-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-slate-200 bg-slate-50 text-blue-700">
              <Keyboard className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="shortcuts-modal-title"
                className="font-display text-base font-semibold text-slate-900"
              >
                Keyboard Shortcuts
              </h2>
              <p className="text-xs text-slate-500">
                Single-key shortcuts work whenever you are not typing.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Quick Capture
            </h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {captureShortcuts.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between py-2 text-sm text-slate-700"
                >
                  <span>{item.description}</span>
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 shadow-[0_1px_0_0_rgba(148,163,184,0.3)]">
                    {item.label}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Navigate
            </h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {navigateShortcuts.map((item) => (
                <li
                  key={item.key}
                  className="flex items-center justify-between py-2 text-sm text-slate-700"
                >
                  <span>{item.description}</span>
                  <kbd className="rounded border border-slate-200 bg-slate-50 px-2 py-0.5 font-mono text-xs font-semibold text-slate-700 shadow-[0_1px_0_0_rgba(148,163,184,0.3)]">
                    {item.label}
                  </kbd>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}
