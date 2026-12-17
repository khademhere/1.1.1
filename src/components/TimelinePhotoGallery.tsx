import {
  Camera,
  Download,
  Flag,
  ImagePlus,
  Trash2,
  Upload,
  User,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  Friend,
  TripMemoryPhoto,
  TripMilestone,
} from '../types/trip';
import {
  estimateDataUrlBytes,
  formatPhotoSizeLabel,
} from '../utils/expensePhoto';
import {
  buildMemoryPhotoFilename,
  computeGallerySummary,
  filterMemoryPhotos,
  readMemoryPhotoFile,
} from '../utils/memoryPhotos';
import { formatTimelineDayHeading } from '../utils/timeline';

export interface MemoryPhotoDraftTarget {
  date: string;
  milestoneId?: string;
  requestKey: number;
}

interface TimelinePhotoGalleryProps {
  photos: TripMemoryPhoto[];
  milestones: TripMilestone[];
  friends: Friend[];
  tripStartDate: string;
  draftTarget: MemoryPhotoDraftTarget | null;
  lightboxPhoto: TripMemoryPhoto | null;
  onSelectLightboxPhoto: (photo: TripMemoryPhoto | null) => void;
  onAddPhoto: (photo: Omit<TripMemoryPhoto, 'id' | 'createdAt'>) => void;
  onDeletePhoto: (photoId: string) => void;
}

export function TimelinePhotoGallery({
  photos,
  milestones,
  friends,
  tripStartDate,
  draftTarget,
  lightboxPhoto,
  onSelectLightboxPhoto,
  onAddPhoto,
  onDeletePhoto,
}: TimelinePhotoGalleryProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sectionRef = useRef<HTMLDivElement | null>(null);

  const [showUploadForm, setShowUploadForm] = useState(false);
  const [draftDate, setDraftDate] = useState(tripStartDate);
  const [draftMilestoneId, setDraftMilestoneId] = useState('');
  const [draftUploadedById, setDraftUploadedById] = useState(friends[0]?.id ?? '');
  const [draftCaption, setDraftCaption] = useState('');
  const [draftPhotoDataUrl, setDraftPhotoDataUrl] = useState<string | undefined>(
    undefined,
  );
  const [isReadingFile, setIsReadingFile] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const [dateFilter, setDateFilter] = useState<string>('all');
  const [milestoneFilter, setMilestoneFilter] = useState<string>('all');

  useEffect(() => {
    if (!draftTarget) return;
    setDraftDate(draftTarget.date);
    setDraftMilestoneId(draftTarget.milestoneId ?? '');
    setDraftUploadedById((prev) => prev || friends[0]?.id || '');
    setFormError(null);
    setShowUploadForm(true);
    sectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
  }, [draftTarget, friends]);

  useEffect(() => {
    if (!lightboxPhoto) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onSelectLightboxPhoto(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [lightboxPhoto, onSelectLightboxPhoto]);

  const milestoneMap = useMemo(() => {
    const map = new Map<string, TripMilestone>();
    for (const ms of milestones) {
      map.set(ms.id, ms);
    }
    return map;
  }, [milestones]);

  const friendMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const f of friends) {
      map.set(f.id, f.name);
    }
    return map;
  }, [friends]);

  const summary = useMemo(() => computeGallerySummary(photos), [photos]);

  const photoDates = useMemo(
    () =>
      Array.from(new Set(photos.map((p) => p.date))).sort((a, b) =>
        a.localeCompare(b),
      ),
    [photos],
  );

  const sortedMilestones = useMemo(
    () =>
      [...milestones].sort(
        (a, b) =>
          a.date.localeCompare(b.date) ||
          (a.time ?? '99:99').localeCompare(b.time ?? '99:99'),
      ),
    [milestones],
  );

  const visiblePhotos = useMemo(
    () =>
      filterMemoryPhotos(photos, {
        dateFilter,
        milestoneIdFilter: milestoneFilter,
        milestones,
        friends,
      }),
    [photos, dateFilter, milestoneFilter, milestones, friends],
  );

  useEffect(() => {
    if (dateFilter !== 'all' && !photos.some((p) => p.date === dateFilter)) {
      setDateFilter('all');
    }
  }, [dateFilter, photos]);

  useEffect(() => {
    if (
      milestoneFilter !== 'all' &&
      milestoneFilter !== 'unlinked' &&
      !milestones.some((m) => m.id === milestoneFilter)
    ) {
      setMilestoneFilter('all');
    }
  }, [milestoneFilter, milestones]);

  const handleFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setIsReadingFile(true);
    setFormError(null);
    try {
      const dataUrl = await readMemoryPhotoFile(file);
      setDraftPhotoDataUrl(dataUrl);
      if (!draftCaption.trim()) {
        const cleanBase = file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
        if (cleanBase) {
          setDraftCaption(cleanBase.slice(0, 80));
        }
      }
    } catch (err: unknown) {
      setFormError(
        err instanceof Error ? err.message : 'Could not load the selected photo.',
      );
    } finally {
      setIsReadingFile(false);
    }
  };

  const handleMilestoneSelectionChange = (nextMilestoneId: string) => {
    setDraftMilestoneId(nextMilestoneId);
    if (nextMilestoneId) {
      const ms = milestoneMap.get(nextMilestoneId);
      if (ms) {
        setDraftDate(ms.date);
      }
    }
  };

  const handleSaveMemoryPhoto = (e: React.FormEvent) => {
    e.preventDefault();
    if (!draftPhotoDataUrl) {
      setFormError('Choose an image file to attach to the timeline.');
      return;
    }
    const cleanCaption = draftCaption.trim();
    if (!cleanCaption) {
      setFormError('Enter a short caption for this memory photo.');
      return;
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(draftDate)) {
      setFormError('Select a valid date for this photo.');
      return;
    }

    onAddPhoto({
      date: draftDate,
      milestoneId: draftMilestoneId || undefined,
      caption: cleanCaption,
      uploadedById: draftUploadedById || undefined,
      photoDataUrl: draftPhotoDataUrl,
    });

    setDraftPhotoDataUrl(undefined);
    setDraftCaption('');
    setDraftMilestoneId('');
    setFormError(null);
    setShowUploadForm(false);
  };

  const lightboxMilestone = lightboxPhoto?.milestoneId
    ? milestoneMap.get(lightboxPhoto.milestoneId)
    : undefined;
  const lightboxUploader = lightboxPhoto?.uploadedById
    ? friendMap.get(lightboxPhoto.uploadedById)
    : undefined;

  return (
    <div
      ref={sectionRef}
      data-testid="trip-photo-gallery"
      className="rounded-xl border border-slate-200 bg-white p-5"
    >
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="font-display text-base font-semibold text-slate-900">
            Trip Photo Gallery
          </h3>
          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
            {summary.totalCount === 0
              ? 'Attach group memory photos linked to specific days or trip milestones.'
              : `${summary.totalCount} ${summary.totalCount === 1 ? 'photo' : 'photos'} across ${summary.dayCount} ${summary.dayCount === 1 ? 'day' : 'days'} · ${summary.linkedMilestoneCount} linked to ${summary.linkedMilestoneCount === 1 ? 'milestone' : 'milestones'}`}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {photos.length > 0 && (
            <>
              <label htmlFor="gallery-day-filter" className="sr-only">
                Filter gallery by day
              </label>
              <select
                id="gallery-day-filter"
                data-testid="gallery-day-filter"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="all">All Days ({photos.length})</option>
                {photoDates.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <label htmlFor="gallery-milestone-filter" className="sr-only">
                Filter gallery by milestone
              </label>
              <select
                id="gallery-milestone-filter"
                data-testid="gallery-milestone-filter"
                value={milestoneFilter}
                onChange={(e) => setMilestoneFilter(e.target.value)}
                className="max-w-[13rem] rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
              >
                <option value="all">All Moments</option>
                <option value="unlinked">Day-Only Photos</option>
                {sortedMilestones.map((ms) => (
                  <option key={ms.id} value={ms.id}>
                    {ms.date} · {ms.title}
                  </option>
                ))}
              </select>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              setDraftDate(tripStartDate);
              setDraftMilestoneId('');
              setDraftUploadedById((prev) => prev || friends[0]?.id || '');
              setFormError(null);
              setShowUploadForm((prev) => !prev);
            }}
            aria-expanded={showUploadForm}
            data-testid="open-add-memory-photo"
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-blue-800 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Camera className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Add Memory Photo</span>
          </button>
        </div>
      </div>

      {/* Inline Upload & Link Memory Photo Form */}
      {showUploadForm && (
        <form
          onSubmit={handleSaveMemoryPhoto}
          data-testid="add-memory-photo-form"
          className="mt-4 space-y-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4"
        >
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-semibold text-slate-900">
              Attach Memory Photo to Timeline
            </h4>
            <button
              type="button"
              onClick={() => setShowUploadForm(false)}
              aria-label="Close memory photo form"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-slate-400 hover:bg-slate-200/60 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept="image/jpeg,image/png,image/webp,image/*"
            onChange={handleFileSelected}
            data-testid="memory-photo-file-input"
            className="sr-only"
            aria-label="Choose memory photo file"
          />

          <div className="grid grid-cols-1 gap-3 lg:grid-cols-12 lg:items-start">
            {/* Upload / Preview box */}
            <div className="lg:col-span-4">
              {draftPhotoDataUrl ? (
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white p-2.5">
                  <img
                    src={draftPhotoDataUrl}
                    alt="Selected memory photo preview"
                    referrerPolicy="no-referrer"
                    className="h-16 w-20 shrink-0 rounded-md object-cover bg-slate-100"
                  />
                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-medium text-slate-800">
                      Ready to attach
                    </p>
                    <p className="font-mono text-[11px] text-slate-500 tabular-nums">
                      {formatPhotoSizeLabel(estimateDataUrlBytes(draftPhotoDataUrl))}
                    </p>
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex items-center gap-1 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
                    >
                      <Upload className="h-3 w-3" aria-hidden="true" />
                      <span>Replace photo</span>
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={isReadingFile}
                  className="flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-5 text-xs font-medium text-slate-700 transition-colors hover:border-blue-500 hover:bg-blue-50/40 hover:text-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <ImagePlus className="h-4 w-4 text-blue-700" aria-hidden="true" />
                  <span>
                    {isReadingFile ? 'Optimizing photo...' : 'Choose JPEG, PNG, or WebP'}
                  </span>
                </button>
              )}
            </div>

            {/* Metadata inputs */}
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:col-span-8">
              <div className="sm:col-span-2">
                <label
                  htmlFor="memory-photo-caption"
                  className="block text-xs font-medium text-slate-700"
                >
                  Caption
                </label>
                <input
                  id="memory-photo-caption"
                  data-testid="memory-photo-caption"
                  type="text"
                  value={draftCaption}
                  onChange={(e) => {
                    setDraftCaption(e.target.value);
                    if (formError) setFormError(null);
                  }}
                  placeholder="e.g. Sunset over Lake Ashi from the ropeway"
                  maxLength={100}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="memory-photo-date"
                  className="block text-xs font-medium text-slate-700"
                >
                  Linked Trip Day
                </label>
                <input
                  id="memory-photo-date"
                  data-testid="memory-photo-date"
                  type="date"
                  value={draftDate}
                  onChange={(e) => setDraftDate(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                />
              </div>

              <div>
                <label
                  htmlFor="memory-photo-milestone"
                  className="block text-xs font-medium text-slate-700"
                >
                  Linked Milestone <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <select
                  id="memory-photo-milestone"
                  data-testid="memory-photo-milestone"
                  value={draftMilestoneId}
                  onChange={(e) => handleMilestoneSelectionChange(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                >
                  <option value="">None (day memory only)</option>
                  {sortedMilestones.map((ms) => (
                    <option key={ms.id} value={ms.id}>
                      {ms.date} · {ms.title}
                    </option>
                  ))}
                </select>
              </div>

              {friends.length > 0 && (
                <div>
                  <label
                    htmlFor="memory-photo-member"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Uploaded By <span className="font-normal text-slate-400">(optional)</span>
                  </label>
                  <select
                    id="memory-photo-member"
                    data-testid="memory-photo-member"
                    value={draftUploadedById}
                    onChange={(e) => setDraftUploadedById(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-900 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/20"
                  >
                    <option value="">Group upload</option>
                    {friends.map((f) => (
                      <option key={f.id} value={f.id}>
                        {f.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="flex items-end justify-end gap-2 sm:col-start-2">
                <button
                  type="button"
                  onClick={() => setShowUploadForm(false)}
                  className="rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  data-testid="save-memory-photo-button"
                  disabled={isReadingFile}
                  className="inline-flex items-center gap-1 rounded-lg bg-blue-700 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-blue-800 disabled:opacity-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Save Photo</span>
                </button>
              </div>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-medium text-red-700">
              {formError}
            </p>
          )}
        </form>
      )}

      {/* Photo Grid or Empty State */}
      {photos.length === 0 ? (
        !showUploadForm && (
          <div className="mt-4 flex flex-col items-center justify-center border-t border-slate-100 pt-6 pb-2 text-center">
            <p className="text-xs text-slate-500">
              No memory photos uploaded yet. Use <span className="font-medium text-slate-700">Add Memory Photo</span> above or <span className="font-medium text-slate-700">+ Photo</span> on any day card below.
            </p>
          </div>
        )
      ) : visiblePhotos.length === 0 ? (
        <div className="mt-4 border-t border-slate-100 pt-6 pb-2 text-center">
          <p className="text-xs font-medium text-slate-700">
            No memory photos match the selected day or milestone filter.
          </p>
          <button
            type="button"
            onClick={() => {
              setDateFilter('all');
              setMilestoneFilter('all');
            }}
            className="mt-1.5 text-xs font-medium text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
          >
            Reset gallery filters
          </button>
        </div>
      ) : (
        <ul
          data-testid="gallery-photo-grid"
          className="mt-4 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-3"
        >
          {visiblePhotos.map((photo) => {
            const linkedMilestone = photo.milestoneId
              ? milestoneMap.get(photo.milestoneId)
              : undefined;
            const uploader = photo.uploadedById
              ? friendMap.get(photo.uploadedById)
              : undefined;
            return (
              <li key={photo.id} className="group space-y-2">
                <button
                  type="button"
                  onClick={() => onSelectLightboxPhoto(photo)}
                  aria-label={`View memory photo '${photo.caption}'`}
                  className="block w-full aspect-[4/3] overflow-hidden rounded-lg bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
                >
                  <img
                    src={photo.photoDataUrl}
                    alt={photo.caption}
                    referrerPolicy="no-referrer"
                    className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-[1.02]"
                  />
                </button>

                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-semibold text-slate-900">
                      {photo.caption}
                    </p>
                    <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-slate-500">
                      <span className="font-mono tabular-nums">{photo.date}</span>
                      {uploader && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5">
                            <User className="h-3 w-3 text-slate-400" aria-hidden="true" />
                            <span>{uploader}</span>
                          </span>
                        </>
                      )}
                      {linkedMilestone && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="inline-flex items-center gap-0.5 text-emerald-700 font-medium truncate max-w-[14rem]">
                            <Flag className="h-3 w-3 shrink-0" aria-hidden="true" />
                            <span className="truncate">{linkedMilestone.title}</span>
                          </span>
                        </>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onDeletePhoto(photo.id)}
                    aria-label={`Delete memory photo '${photo.caption}'`}
                    className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-slate-400 transition-colors hover:bg-red-50 hover:text-red-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Lightbox Modal for Memory Photos */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 p-4 backdrop-blur-[1px]"
          onClick={(e) => {
            if (e.target === e.currentTarget) onSelectLightboxPhoto(null);
          }}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="memory-photo-lightbox-title"
            data-testid="memory-photo-lightbox"
            className="w-full max-w-xl overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-200 px-5 py-3.5">
              <div className="min-w-0">
                <h3
                  id="memory-photo-lightbox-title"
                  className="font-display text-base font-semibold text-slate-900"
                >
                  {lightboxPhoto.caption}
                </h3>
                <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500">
                  <span>{formatTimelineDayHeading(lightboxPhoto.date)}</span>
                  {lightboxUploader && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span>Uploaded by {lightboxUploader}</span>
                    </>
                  )}
                  {lightboxMilestone && (
                    <>
                      <span aria-hidden="true">·</span>
                      <span className="font-medium text-emerald-700">
                        Milestone: {lightboxMilestone.title}
                      </span>
                    </>
                  )}
                </p>
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                <a
                  href={lightboxPhoto.photoDataUrl}
                  download={buildMemoryPhotoFilename(lightboxPhoto)}
                  aria-label="Download memory photo"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 hover:bg-slate-50 whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <Download className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Download</span>
                </a>
                <button
                  type="button"
                  onClick={() => onSelectLightboxPhoto(null)}
                  aria-label="Close memory photo preview"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <X className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex items-center justify-center bg-slate-950/5 p-4">
              <img
                src={lightboxPhoto.photoDataUrl}
                alt={lightboxPhoto.caption}
                referrerPolicy="no-referrer"
                className="max-h-[65vh] w-auto rounded-lg object-contain"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
