import type {
  CurrencyCode,
  Expense,
  Friend,
  TripMemoryPhoto,
} from '../types/trip';

export type GalleryPhotoKind = 'receipt' | 'settlement' | 'memory';
export type GalleryFilterKind = 'all' | GalleryPhotoKind;

export interface GalleryPhotoItem {
  id: string;
  sourceId: string;
  kind: GalleryPhotoKind;
  photoDataUrl: string;
  title: string;
  subtitle: string;
  date: string;
  uploaderName?: string;
  amountMinor?: number;
  currency?: CurrencyCode;
}

export interface GalleryCounts {
  all: number;
  receipt: number;
  settlement: number;
  memory: number;
}

function isUsablePhotoDataUrl(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 16;
}

export function buildUnifiedPhotoGallery(
  expenses: Expense[],
  memoryPhotos: TripMemoryPhoto[],
  friends: Friend[],
  currency: CurrencyCode,
): GalleryPhotoItem[] {
  const friendNames = new Map(friends.map((f) => [f.id, f.name]));
  const items: GalleryPhotoItem[] = [];

  for (const exp of expenses) {
    if (!isUsablePhotoDataUrl(exp.photoDataUrl)) continue;
    const isSettlement = Boolean(exp.isSettlement);
    const payerName = friendNames.get(exp.paidById);
    const locationPart = exp.location?.city || exp.location?.label;

    items.push({
      id: `${isSettlement ? 'settlement' : 'receipt'}:${exp.id}`,
      sourceId: exp.id,
      kind: isSettlement ? 'settlement' : 'receipt',
      photoDataUrl: exp.photoDataUrl,
      title: exp.description.trim() || (isSettlement ? 'Settlement proof' : 'Receipt photo'),
      subtitle: isSettlement
        ? exp.settlementMethod
          ? `Settlement via ${exp.settlementMethod}`
          : 'Settlement proof'
        : locationPart || `Category: ${exp.category}`,
      date: exp.date,
      uploaderName: payerName,
      amountMinor: exp.amountMinor,
      currency,
    });
  }

  for (const mem of memoryPhotos) {
    if (!isUsablePhotoDataUrl(mem.photoDataUrl)) continue;
    const uploaderName = mem.uploadedById ? friendNames.get(mem.uploadedById) : undefined;
    items.push({
      id: `memory:${mem.id}`,
      sourceId: mem.id,
      kind: 'memory',
      photoDataUrl: mem.photoDataUrl,
      title: mem.caption.trim() || 'Trip memory',
      subtitle: uploaderName ? `Shared by ${uploaderName}` : 'Trip memory photo',
      date: mem.date,
      uploaderName,
    });
  }

  return items.sort((a, b) => {
    if (a.date !== b.date) return b.date.localeCompare(a.date);
    return b.id.localeCompare(a.id);
  });
}

export function computeGalleryCounts(items: GalleryPhotoItem[]): GalleryCounts {
  let receipt = 0;
  let settlement = 0;
  let memory = 0;
  for (const item of items) {
    if (item.kind === 'receipt') receipt += 1;
    else if (item.kind === 'settlement') settlement += 1;
    else memory += 1;
  }
  return {
    all: items.length,
    receipt,
    settlement,
    memory,
  };
}

export function filterPhotoGallery(
  items: GalleryPhotoItem[],
  kindFilter: GalleryFilterKind,
  searchQuery: string,
): GalleryPhotoItem[] {
  const q = searchQuery.trim().toLowerCase();
  return items.filter((item) => {
    if (kindFilter !== 'all' && item.kind !== kindFilter) return false;
    if (!q) return true;
    const haystack = [
      item.title,
      item.subtitle,
      item.uploaderName ?? '',
      item.date,
      item.kind,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });
}

export function buildPhotoDownloadFilename(item: GalleryPhotoItem): string {
  const slug = item.title
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
  const ext = item.photoDataUrl.startsWith('data:image/png')
    ? 'png'
    : item.photoDataUrl.startsWith('data:image/webp')
      ? 'webp'
      : 'jpg';
  return `${item.date}-${item.kind}-${slug || 'photo'}.${ext}`;
}
