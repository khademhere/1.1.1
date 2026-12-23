import { ChevronDown, Clock, Moon, Sun, Sunrise, Sunset } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  TIMEZONE_OPTIONS,
  formatDualClockSnapshot,
  type DayPeriod,
} from '../utils/timezoneClock';

interface TimezoneClockWidgetProps {
  homeTz: string;
  destTz: string;
  use24Hour: boolean;
  onChangeHomeTz: (tz: string) => void;
  onChangeDestTz: (tz: string) => void;
  onToggle24Hour: () => void;
}

function PeriodIcon({ period }: { period: DayPeriod }) {
  if (period === 'morning') return <Sunrise className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" aria-hidden="true" />;
  if (period === 'afternoon') return <Sun className="h-3.5 w-3.5 text-amber-500 dark:text-amber-300" aria-hidden="true" />;
  if (period === 'evening') return <Sunset className="h-3.5 w-3.5 text-indigo-500 dark:text-indigo-400" aria-hidden="true" />;
  return <Moon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-300" aria-hidden="true" />;
}

export function TimezoneClockWidget({
  homeTz,
  destTz,
  use24Hour,
  onChangeHomeTz,
  onChangeDestTz,
  onToggle24Hour,
}: TimezoneClockWidgetProps) {
  const [open, setOpen] = useState(false);
  const [alignRight, setAlignRight] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const containerRef = useRef<HTMLDivElement>(null);

  const handleToggleOpen = () => {
    setOpen((prev) => {
      const next = !prev;
      if (next && containerRef.current) {
        const rect = containerRef.current.getBoundingClientRect();
        const popoverWidth = Math.min(340, window.innerWidth - 32);
        const overflowsRight = rect.left + popoverWidth > window.innerWidth - 16;
        const fitsLeftFromRight = rect.right - popoverWidth >= 16;
        setAlignRight(overflowsRight && fitsLeftFromRight);
      }
      return next;
    });
  };

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onPointer = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointer);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onPointer);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const snapshot = useMemo(
    () => formatDualClockSnapshot(now, homeTz, destTz, use24Hour),
    [now, homeTz, destTz, use24Hour],
  );

  const ensureOption = (tz: string) =>
    TIMEZONE_OPTIONS.some((o) => o.iana === tz)
      ? TIMEZONE_OPTIONS
      : [{ iana: tz, label: snapshot.home.iana === tz ? snapshot.home.label : snapshot.dest.label, region: 'Local' }, ...TIMEZONE_OPTIONS];

  const homeShort = snapshot.home.label.split(' / ')[0];
  const destShort = snapshot.dest.label.split(' / ')[0];

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        data-testid="timezone-clock-trigger"
        onClick={handleToggleOpen}
        aria-expanded={open}
        aria-label={`Dual timezone clocks: Home ${snapshot.home.timeText}, Destination ${snapshot.dest.timeText}`}
        className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 shadow-xs transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800 whitespace-nowrap shrink-0"
      >
        <Clock className="h-3.5 w-3.5 text-blue-700 dark:text-blue-400" aria-hidden="true" />
        <span className="inline-flex items-center gap-1 tabular-nums font-mono">
          <span className="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400">
            Home
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {snapshot.home.timeText}
          </span>
        </span>
        <span className="text-slate-300 dark:text-slate-600" aria-hidden="true">
          |
        </span>
        <span className="inline-flex items-center gap-1 tabular-nums font-mono">
          <span className="font-sans text-[11px] font-medium text-slate-500 dark:text-slate-400">
            {destShort}
          </span>
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {snapshot.dest.timeText}
          </span>
          {snapshot.dayShiftLabel && (
            <span className="rounded bg-blue-50 px-1 py-0.5 text-[10px] font-semibold text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              {snapshot.dayShiftLabel}
            </span>
          )}
        </span>
        <ChevronDown className="h-3 w-3 text-slate-400" aria-hidden="true" />
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Dual timezone clocks settings"
          data-testid="timezone-clock-popover"
          className={`absolute z-40 mt-2 w-[min(340px,calc(100vw-2rem))] rounded-xl border border-slate-200 bg-white p-4 shadow-xl dark:border-slate-700 dark:bg-slate-900 ${
            alignRight ? 'right-0' : 'left-0'
          }`}
        >
          <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                Home &amp; Destination Clocks
              </p>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                {snapshot.offsetDiffLabel}
              </p>
            </div>
            <button
              type="button"
              data-testid="timezone-format-toggle"
              onClick={onToggle24Hour}
              className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] font-semibold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
            >
              {use24Hour ? '24h' : '12h'}
            </button>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-2.5">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-2.5 dark:border-slate-700 dark:bg-slate-800/60">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  Home
                </span>
                <PeriodIcon period={snapshot.home.dayPeriod} />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {snapshot.home.timeText}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {snapshot.home.dateText} · {snapshot.home.offsetLabel}
              </p>
              {snapshot.home.isQuietHours && (
                <p className="mt-1 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                  Quiet hours at home
                </p>
              )}
            </div>

            <div className="rounded-lg border border-blue-200 bg-blue-50/50 p-2.5 dark:border-blue-800 dark:bg-blue-950/30">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-300">
                  Trip
                </span>
                <PeriodIcon period={snapshot.dest.dayPeriod} />
              </div>
              <p className="mt-1 font-mono text-lg font-bold text-slate-900 tabular-nums dark:text-slate-100">
                {snapshot.dest.timeText}
              </p>
              <p className="text-[10px] text-slate-500 dark:text-slate-400">
                {snapshot.dest.dateText} · {snapshot.dest.offsetLabel}
              </p>
              {snapshot.dest.isQuietHours && (
                <p className="mt-1 text-[10px] font-medium text-indigo-700 dark:text-indigo-300">
                  Quiet hours at trip
                </p>
              )}
            </div>
          </div>

          <div className="mt-3 space-y-2">
            <div>
              <label
                htmlFor="home-tz-select"
                className="block text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                Home Timezone ({homeShort})
              </label>
              <select
                id="home-tz-select"
                data-testid="home-tz-select"
                value={homeTz}
                onChange={(e) => onChangeHomeTz(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {ensureOption(homeTz).map((opt) => (
                  <option key={`home-${opt.iana}`} value={opt.iana}>
                    {opt.label} ({opt.iana})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="dest-tz-select"
                className="block text-[10px] font-medium uppercase tracking-wide text-slate-500 dark:text-slate-400"
              >
                Destination Timezone ({destShort})
              </label>
              <select
                id="dest-tz-select"
                data-testid="dest-tz-select"
                value={destTz}
                onChange={(e) => onChangeDestTz(e.target.value)}
                className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 focus:border-blue-600 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
              >
                {ensureOption(destTz).map((opt) => (
                  <option key={`dest-${opt.iana}`} value={opt.iana}>
                    {opt.label} ({opt.iana})
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
