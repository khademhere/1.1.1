import { Check, Copy, Download, Image as ImageIcon, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type { RecapCardTheme } from '../utils/recapCardPng';
import {
  buildTravelerStatementText,
  downloadTravelerStatementPng,
  renderTravelerStatementCardCanvas,
  type TravelerStatementData,
} from '../utils/travelerStatementPng';

interface TravelerStatementModalProps {
  statement: TravelerStatementData | null;
  onClose: () => void;
}

const THEMES: { id: RecapCardTheme; label: string }[] = [
  { id: 'classic', label: 'Classic' },
  { id: 'midnight', label: 'Midnight' },
  { id: 'paper', label: 'Minimal' },
];

export function TravelerStatementModal({
  statement,
  onClose,
}: TravelerStatementModalProps) {
  const [theme, setTheme] = useState<RecapCardTheme>('classic');
  const [copiedText, setCopiedText] = useState(false);
  const [copiedImage, setCopiedImage] = useState(false);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);

  const statementText = useMemo(
    () => (statement ? buildTravelerStatementText(statement) : ''),
    [statement],
  );

  useEffect(() => {
    if (!statement) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [statement, onClose]);

  useEffect(() => {
    const container = previewContainerRef.current;
    if (!statement || !container) return;
    const canvas = renderTravelerStatementCardCanvas(statement, theme);
    canvas.className = 'w-full h-auto rounded-lg border border-slate-200/80 shadow-xs';
    canvas.setAttribute(
      'aria-label',
      `${statement.travelerName}'s statement card preview`,
    );
    container.innerHTML = '';
    container.appendChild(canvas);
  }, [statement, theme]);

  if (!statement) return null;

  const canCopyImage =
    typeof navigator !== 'undefined' &&
    typeof navigator.clipboard?.write === 'function' &&
    typeof ClipboardItem !== 'undefined';

  const handleCopyText = async () => {
    try {
      await navigator.clipboard.writeText(statementText);
    } catch {
      // ignore restricted clipboard errors
    }
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const handleCopyImage = async () => {
    if (!canCopyImage) return;
    const canvas = renderTravelerStatementCardCanvas(statement, theme);
    canvas.toBlob(async (blob) => {
      if (!blob) return;
      try {
        await navigator.clipboard.write([
          new ClipboardItem({ 'image/png': blob }),
        ]);
        setCopiedImage(true);
        setTimeout(() => setCopiedImage(false), 2000);
      } catch {
        // ignore if denied
      }
    }, 'image/png');
  };

  const handleDownload = () => {
    downloadTravelerStatementPng(statement, theme);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-xs"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="traveler-statement-title"
        data-testid="traveler-statement-modal"
        className="flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 shrink-0">
          <div className="min-w-0">
            <h2
              id="traveler-statement-title"
              className="font-display text-lg font-semibold text-slate-900 truncate"
            >
              {statement.travelerName}’s Personal Statement
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Shareable breakdown card for DMs or group chats — copy text, copy image, or download PNG.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close statement modal"
            className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Theme Switcher */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 bg-slate-50/70 px-5 py-2.5 shrink-0">
          <span className="text-xs font-medium text-slate-600">Card style</span>
          <div className="inline-flex rounded-lg bg-slate-200/70 p-0.5 text-xs">
            {THEMES.map((item) => (
              <button
                key={item.id}
                type="button"
                data-testid={`statement-theme-${item.id}`}
                onClick={() => setTheme(item.id)}
                className={`rounded-md px-2.5 py-1 font-medium transition-colors ${
                  theme === item.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Live Canvas Preview */}
        <div className="flex-1 overflow-y-auto bg-slate-100/70 p-5">
          <div ref={previewContainerRef} data-testid="statement-canvas-preview" />
        </div>

        {/* Fixed Footer */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 bg-white px-5 py-3.5 shrink-0">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              data-testid="statement-copy-text"
              onClick={handleCopyText}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
            >
              {copiedText ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                  <span className="text-emerald-700">Text Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                  <span>Copy Text</span>
                </>
              )}
            </button>

            {canCopyImage && (
              <button
                type="button"
                data-testid="statement-copy-image"
                onClick={handleCopyImage}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 hover:text-slate-900 whitespace-nowrap"
              >
                {copiedImage ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />
                    <span className="text-emerald-700">Image Copied</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
                    <span>Copy Image</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="statement-download-png"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Download PNG</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
