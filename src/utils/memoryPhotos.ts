import type { Friend, TripMemoryPhoto, TripMilestone } from '../types/trip';
import {
  MAX_EXPENSE_PHOTO_EDGE,
  getPhotoDimensionsFromScale,
  isValidExpensePhotoDataUrl,
} from './expensePhoto';

export interface MemoryPhotoFilterOptions {
  dateFilter?: string; // 'all' or YYYY-MM-DD
  milestoneIdFilter?: string; // 'all' | 'unlinked' | milestoneId
  query?: string;
  milestones?: TripMilestone[];
  friends?: Friend[];
}

export interface GallerySummary {
  totalCount: number;
  dayCount: number;
  linkedMilestoneCount: number;
}

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isValidMemoryPhoto(value: unknown): value is TripMemoryPhoto {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Partial<TripMemoryPhoto>;
  return (
    typeof candidate.id === 'string' &&
    candidate.id.trim().length > 0 &&
    typeof candidate.date === 'string' &&
    ISO_DATE_RE.test(candidate.date) &&
    typeof candidate.caption === 'string' &&
    typeof candidate.createdAt === 'string' &&
    isValidExpensePhotoDataUrl(candidate.photoDataUrl)
  );
}

export function normalizeMemoryPhotos(raw: unknown): TripMemoryPhoto[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter(isValidMemoryPhoto);
}

export function sortMemoryPhotosChronological(
  photos: TripMemoryPhoto[],
): TripMemoryPhoto[] {
  return [...photos].sort(
    (a, b) =>
      a.date.localeCompare(b.date) || a.createdAt.localeCompare(b.createdAt),
  );
}

export function filterMemoryPhotos(
  photos: TripMemoryPhoto[],
  options: MemoryPhotoFilterOptions = {},
): TripMemoryPhoto[] {
  const {
    dateFilter = 'all',
    milestoneIdFilter = 'all',
    query = '',
    milestones = [],
    friends = [],
  } = options;

  const milestoneMap = new Map<string, TripMilestone>();
  for (const ms of milestones) {
    milestoneMap.set(ms.id, ms);
  }

  const friendMap = new Map<string, string>();
  for (const f of friends) {
    friendMap.set(f.id, f.name);
  }

  const q = query.trim().toLowerCase();

  const filtered = photos.filter((photo) => {
    if (dateFilter !== 'all' && photo.date !== dateFilter) {
      return false;
    }

    if (milestoneIdFilter === 'unlinked' && photo.milestoneId) {
      return false;
    }
    if (
      milestoneIdFilter !== 'all' &&
      milestoneIdFilter !== 'unlinked' &&
      photo.milestoneId !== milestoneIdFilter
    ) {
      return false;
    }

    if (!q) return true;

    const linkedMilestone = photo.milestoneId
      ? milestoneMap.get(photo.milestoneId)
      : undefined;
    const uploaderName = photo.uploadedById
      ? friendMap.get(photo.uploadedById) ?? ''
      : '';

    return (
      photo.caption.toLowerCase().includes(q) ||
      photo.date.includes(q) ||
      uploaderName.toLowerCase().includes(q) ||
      (linkedMilestone?.title.toLowerCase().includes(q) ?? false) ||
      (linkedMilestone?.location?.toLowerCase().includes(q) ?? false)
    );
  });

  return sortMemoryPhotosChronological(filtered);
}

export function computeGallerySummary(photos: TripMemoryPhoto[]): GallerySummary {
  const days = new Set<string>();
  const milestones = new Set<string>();
  for (const photo of photos) {
    days.add(photo.date);
    if (photo.milestoneId) {
      milestones.add(photo.milestoneId);
    }
  }
  return {
    totalCount: photos.length,
    dayCount: days.size,
    linkedMilestoneCount: milestones.size,
  };
}

export function pruneDeletedMilestoneFromPhotos(
  photos: TripMemoryPhoto[],
  deletedMilestoneId: string,
): TripMemoryPhoto[] {
  return photos.map((photo) =>
    photo.milestoneId === deletedMilestoneId
      ? { ...photo, milestoneId: undefined }
      : photo,
  );
}

export function unassignDeletedFriendFromPhotos(
  photos: TripMemoryPhoto[],
  deletedFriendId: string,
): TripMemoryPhoto[] {
  return photos.map((photo) =>
    photo.uploadedById === deletedFriendId
      ? { ...photo, uploadedById: undefined }
      : photo,
  );
}

export function buildMemoryPhotoFilename(photo: TripMemoryPhoto): string {
  const slug = photo.caption
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  return `${photo.date}-${slug || 'memory'}.jpg`;
}

export function readMemoryPhotoFile(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const { width, height } = getPhotoDimensionsFromScale(
          img.naturalWidth || img.width,
          img.naturalHeight || img.height,
          MAX_EXPENSE_PHOTO_EDGE,
        );
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          throw new Error('Could not initialize image canvas.');
        }
        ctx.drawImage(img, 0, 0, width, height);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.82);
        URL.revokeObjectURL(objectUrl);
        if (!isValidExpensePhotoDataUrl(dataUrl)) {
          reject(new Error('Photo exceeds 1.5 MB after compression. Choose a smaller image.'));
          return;
        }
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result !== 'string' || !isValidExpensePhotoDataUrl(reader.result)) {
          reject(new Error('Please choose a valid JPEG, PNG, or WebP photo under 1.5 MB.'));
          return;
        }
        resolve(reader.result);
      };
      reader.onerror = () => reject(new Error('Could not read the selected photo file.'));
      reader.readAsDataURL(file);
    };
    img.src = objectUrl;
  });
}
