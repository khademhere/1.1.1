export const INVITE_CODE_REGEX = /^[A-Z0-9-]+$/;
export const FIRESTORE_ID_REGEX = /^[a-zA-Z0-9_-]+$/;

export const BLUEPRINT_LIMITS = {
  tripNameMax: 80,
  expenseDescMax: 120,
  photoCaptionMax: 160,
  photoDataUrlMax: 350_000,
  friendsMax: 25,
  membersMax: 20,
  recurringMax: 30,
  checklistMax: 120,
  milestonesMax: 100,
  pollsMax: 40,
  tagsMax: 12,
  commentsMax: 50,
  lineItemsMax: 60,
  activityLogMax: 40,
  splitPresetsMax: 12,
  customCategoriesMax: 16,
  cashPoolEntriesMax: 120,
  locationLabelMax: 100,
  locationCityMax: 60,
  locationCountryMax: 60,
  locationCountryCodeMax: 3,
  locationAddressMax: 160,
  milestoneLocationMax: 80,
  milestoneNotesMax: 240,
  lockedByNameMax: 60,
  lockedAtMax: 40,
} as const;

export interface ParsedInvite {
  inviteCode: string;
  tripId?: string;
}

/**
 * Generates an uppercase shareable invite code like "WAY-7K9P2M".
 */
export function generateInviteCode(randomSource: () => number = Math.random): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 6; i += 1) {
    const idx = Math.floor(randomSource() * alphabet.length) % alphabet.length;
    suffix += alphabet[idx];
  }
  return `WAY-${suffix}`;
}

export function isValidInviteCode(code: string): boolean {
  const trimmed = code.trim().toUpperCase();
  return (
    trimmed.length >= 6 &&
    trimmed.length <= 24 &&
    INVITE_CODE_REGEX.test(trimmed)
  );
}

export function isValidFirestoreDocId(id: string): boolean {
  return id.length >= 1 && id.length <= 128 && FIRESTORE_ID_REGEX.test(id);
}

/**
 * Builds a shareable invite link from the current origin + pathname.
 */
export function buildInviteShareUrl(
  origin: string,
  pathname: string,
  tripId: string,
  inviteCode: string,
): string {
  const cleanOrigin = origin.replace(/\/+$/, '');
  const cleanPath = pathname.startsWith('/') ? pathname : `/${pathname}`;
  const params = new URLSearchParams({
    join: tripId,
    code: inviteCode.trim().toUpperCase(),
  });
  return `${cleanOrigin}${cleanPath}?${params.toString()}`;
}

/**
 * Parses either a full invite URL, a query string, or a standalone invite code.
 */
export function parseInviteInput(raw: string): ParsedInvite | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Handle URL or query string containing code= / join=
  if (trimmed.includes('://') || trimmed.includes('code=') || trimmed.includes('join=')) {
    try {
      const url = trimmed.includes('://')
        ? new URL(trimmed)
        : new URL(`https://wayfare.local/${trimmed.startsWith('?') ? trimmed : `?${trimmed}`}`);
      const rawCode = url.searchParams.get('code')?.trim().toUpperCase() ?? '';
      const rawTrip = url.searchParams.get('join')?.trim() ?? '';
      if (isValidInviteCode(rawCode)) {
        return {
          inviteCode: rawCode,
          tripId: rawTrip && isValidFirestoreDocId(rawTrip) ? rawTrip : undefined,
        };
      }
    } catch {
      return null;
    }
  }

  // Handle bare invite code
  const normalized = trimmed.toUpperCase();
  if (isValidInviteCode(normalized)) {
    return { inviteCode: normalized };
  }

  return null;
}

/**
 * Strips `undefined` recursively from objects/arrays before writing to Firestore.
 */
export function stripUndefinedDeep<T>(value: T): T {
  if (Array.isArray(value)) {
    return value.map((item) => stripUndefinedDeep(item)) as unknown as T;
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (val !== undefined) {
        out[key] = stripUndefinedDeep(val);
      }
    }
    return out as T;
  }
  return value;
}

/**
 * Bounds string length safely to mirror firebase-blueprint.json maxLength constraints.
 */
export function clampString(value: string, maxLength: number, fallback = ''): string {
  const trimmed = value.trim();
  if (!trimmed) return fallback;
  return trimmed.slice(0, maxLength);
}
