import {
  Camera,
  ChevronLeft,
  ChevronRight,
  Download,
  Images,
  ReceiptText,
  Search,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type {
  CurrencyCode,
  Expense,
  Friend,
  TripMemoryPhoto,
} from '../types/trip';
import { formatMinorUnits } from '../utils/currency';
import {
  buildPhotoDownloadFilename,
  buildUnifiedPhotoGallery,
  computeGalleryCounts,
  filterPhotoGallery,
  type GalleryFilterKind,
  type GalleryPhotoItem,
} from '../utils/photoGallery';

interface PhotoGalleryModalProps {
  isOpen: boolean;
  onClose: () => void;
  expenses: Expense[];
  memoryPhotos: TripMemoryPhoto[];
  friends: Friend[];
  currency: CurrencyCode;
  tripName: string;
}

const KIND_BADGES: Record<
  GalleryPhotoItem['kind'],
  { label: string; className: string }
> = {
  receipt: {
    label: 'Receipt',
    className:
      'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/60 dark:text-blue-300 dark:border-blue-800',
  },
  settlement: {
    label: 'Proof',
    className:
      'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800',
  },
  memory: {
    label: 'Memory',
    className:
      'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/60 dark:text-violet-300 dark:border-violet-800',
  },
};

export function PhotoGalleryModal({
  isOpen,
  onClose,
  expenses,
  memoryPhotos,
  friends,
  currency,
  tripName,
}: PhotoGalleryModalProps) {
  const [kindFilter, setKindFilter] = useState<GalleryFilterKind>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePhotoId, setActivePhotoId] = useState<string | null>(null);

  const allPhotos = useMemo(
    () => buildUnifiedPhotoGallery(expenses, memoryPhotos, friends, currency),
    [expenses, memoryPhotos, friends, currency],
  );
  const counts = useMemo(() => computeGalleryCounts(allPhotos), [allPhotos]);
  const filteredPhotos = useMemo(
    () => filterPhotoGallery(allPhotos, kindFilter, searchQuery),
    [allPhotos, kindFilter, searchQuery],
  );

  const activeIndex = useMemo(
    () =>
      activePhotoId
        ? filteredPhotos.findIndex((p) => p.id === activePhotoId)
        : -1,
    [filteredPhotos, activePhotoId],
  );
  const activePhoto = activeIndex >= 0 ? filteredPhotos[activeIndex] : null;

  useEffect(() => {
    if (!isOpen) {
      setActivePhotoId(null);
      return;
    }
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activePhotoId) {
          setActivePhotoId(null);
        } else {
          onClose();
        }
        return;
      }
      if (!activePhotoId || filteredPhotos.length <= 1) return;
      if (e.key === 'ArrowRight') {
        const nextIdx = (activeIndex + 1) % filteredPhotos.length;
        setActivePhotoId(filteredPhotos[nextIdx].id);
      } else if (e.key === 'ArrowLeft') {
        const prevIdx =
          (activeIndex - 1 + filteredPhotos.length) % filteredPhotos.length;
        setActivePhotoId(filteredPhotos[prevIdx].id);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, activePhotoId, activeIndex, filteredPhotos, onClose]);

  if (!isOpen) return null;

  const filterTabs: Array<{
    key: GalleryFilterKind;
    label: string;
    count: number;
    icon: typeof Images;
  }> = [
    { key: 'all', label: 'All', count: counts.all, icon: Images },
    { key: 'receipt', label: 'Receipts', count: counts.receipt, icon: ReceiptText },
    {
      key: 'settlement',
      label: 'Proofs',
      count: counts.settlement,
      icon: ShieldCheck,
    },
    { key: 'memory', label: 'Memories', count: counts.memory, icon: Camera },
  ];

  const handleStep = (delta: number) => {
    if (filteredPhotos.length === 0) return;
    const nextIdx =
      (activeIndex + delta + filteredPhotos.length) % filteredPhotos.length;
    setActivePhotoId(filteredPhotos[nextIdx].id);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-3 sm:p-5 backdrop-blur-[1px]"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          if (activePhoto) setActivePhotoId(null);
          else onClose();
        }
      }}
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-gallery-title"
      data-testid="photo-gallery-modal"
    >
      <div className="flex max-h-[92vh] w-full max-w-5xl flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-700 dark:bg-slate-900">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 px-5 py-4 dark:border-slate-700">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
              <Images className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="photo-gallery-title"
                className="text-base font-semibold text-slate-900 dark:text-slate-100"
              >
                Trip Photo Gallery
              </h2>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                All receipt scans, settlement proofs, and memories for {tripName}.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close photo gallery"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          >
            <X className="h-5 w-5" aria-hidden="true" />
          </button>
        </div>

        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 bg-slate-50/70 px-5 py-3 dark:border-slate-800 dark:bg-slate-800/40">
          <div
            role="tablist"
            aria-label="Filter photos by type"
            className="flex flex-wrap items-center gap-1"
          >
            {filterTabs.map((tab) => {
              const Icon = tab.icon;
              const active = kindFilter === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  data-testid={`gallery-filter-${tab.key}`}
                  onClick={() => {
                    setKindFilter(tab.key);
                    setActivePhotoId(null);
                  }}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    active
                      ? 'bg-blue-700 text-white shadow-xs'
                      : 'text-slate-600 hover:bg-slate-200/70 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-700'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tab.label}</span>
                  <span
                    className={`rounded px-1 text-[10px] font-mono tabular-nums ${
                      active
                        ? 'bg-white/20 text-white'
                        : 'bg-slate-200/80 text-slate-600 dark:bg-slate-700 dark:text-slate-300'
                    }`}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="relative w-full sm:w-60">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400"
              aria-hidden="true"
            />
            <input
              type="search"
              data-testid="gallery-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search title, date, traveler..."
              className="w-full rounded-lg border border-slate-200 bg-white py-1.5 pl-8 pr-3 text-xs text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            />
          </div>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-5">
          {activePhoto ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setActivePhotoId(null)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                >
                  <ChevronLeft className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Back to grid</span>
                </button>

                <div className="flex items-center gap-2">
                  <span className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    {activeIndex + 1} / {filteredPhotos.length}
                  </span>
                  <a
                    href={activePhoto.photoDataUrl}
                    download={buildPhotoDownloadFilename(activePhoto)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800"
                  >
                    <Download className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Download</span>
                  </a>
                </div>
              </div>

              <div className="relative flex min-h-[300px] max-h-[60vh] items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-950/95 dark:border-slate-700">
                {filteredPhotos.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleStep(-1)}
                    aria-label="Previous photo"
                    className="absolute left-3 z-10 rounded-full bg-slate-900/75 p-2 text-white transition-colors hover:bg-slate-800"
                  >
                    <ChevronLeft className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}

                <img
                  src={activePhoto.photoDataUrl}
                  alt={activePhoto.title}
                  className="max-h-[58vh] w-auto max-w-full object-contain"
                />

                {filteredPhotos.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleStep(1)}
                    aria-label="Next photo"
                    className="absolute right-3 z-10 rounded-full bg-slate-900/75 p-2 text-white transition-colors hover:bg-slate-800"
                  >
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-700 dark:bg-slate-800/60">
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={`inline-flex rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${KIND_BADGES[activePhoto.kind].className}`}
                    >
                      {KIND_BADGES[activePhoto.kind].label}
                    </span>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {activePhoto.title}
                    </h3>
                  </div>
                  <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    {activePhoto.date} · {activePhoto.subtitle}
                    {activePhoto.uploaderName ? ` · ${activePhoto.uploaderName}` : ''}
                  </p>
                </div>
                {typeof activePhoto.amountMinor === 'number' && (
                  <span className="font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                    {formatMinorUnits(activePhoto.amountMinor, activePhoto.currency ?? currency)}
                  </span>
                )}
              </div>
            </div>
          ) : filteredPhotos.length === 0 ? (
            <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 px-6 py-16 text-center dark:border-slate-700">
              <Images
                className="h-9 w-9 text-slate-300 dark:text-slate-600"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-semibold text-slate-700 dark:text-slate-200">
                {allPhotos.length === 0
                  ? 'No photos saved in this trip yet'
                  : 'No photos match your filter'}
              </p>
              <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
                {allPhotos.length === 0
                  ? 'Attach receipt photos when adding expenses, upload proof screenshots when settling up, or add memories in the Itinerary.'
                  : 'Try clearing the search query or switching to the All tab.'}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
              {filteredPhotos.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  data-testid="gallery-photo-card"
                  onClick={() => setActivePhotoId(item.id)}
                  className="group overflow-hidden rounded-xl border border-slate-200 bg-white text-left transition-all hover:border-blue-400 hover:shadow-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 dark:border-slate-700 dark:bg-slate-800/70 dark:hover:border-blue-500"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-slate-100 dark:bg-slate-900">
                    <img
                      src={item.photoDataUrl}
                      alt={item.title}
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                    />
                    <span
                      className={`absolute left-2 top-2 rounded-md border px-1.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs ${KIND_BADGES[item.kind].className}`}
                    >
                      {KIND_BADGES[item.kind].label}
                    </span>
                  </div>
                  <div className="px-2.5 py-2">
                    <p className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                      {item.title}
                    </p>
                    <div className="mt-0.5 flex items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                      <span className="truncate">{item.date}</span>
                      {typeof item.amountMinor === 'number' && (
                        <span className="font-mono font-medium tabular-nums text-slate-700 dark:text-slate-200">
                          {formatMinorUnits(item.amountMinor, item.currency ?? currency)}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
