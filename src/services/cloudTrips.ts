import {
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import {
  arrayRemove,
  arrayUnion,
  collection,
  deleteDoc,
  deleteField,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
  type Timestamp,
  type Unsubscribe,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
} from '../firebase';
import type {
  Expense,
  TripLibraryEntry,
  TripMemoryPhoto,
  TripState,
} from '../types/trip';
import {
  BLUEPRINT_LIMITS,
  clampString,
  generateInviteCode,
  isValidFirestoreDocId,
  isValidInviteCode,
  parseInviteInput,
  stripUndefinedDeep,
} from '../utils/cloudInvite';
import { sanitizeCategoryBudgets } from '../utils/budget';
import { sanitizeExpenseLocation } from '../utils/expenseLocation';
import { normalizeFriendPaymentHandles } from '../utils/paymentLinks';
import { normalizePaidBySharesMinor } from '../utils/settlement';
import { normalizeFriendStayDates } from '../utils/stayProration';
import { sanitizeTravelerBudgetCapMinor } from '../utils/travelerBudget';
import { normalizeTripState } from '../utils/tripLibrary';

export interface CloudTripSummary {
  cloudTripId: string;
  tripName: string;
  currency: TripState['currency'];
  startDate: string;
  endDate: string;
  inviteCode: string;
  ownerUid: string;
  memberUids: string[];
  updatedAtIso: string;
  tripMeta: TripState;
}

function timestampToIso(ts: unknown): string {
  if (
    ts &&
    typeof ts === 'object' &&
    'toDate' in ts &&
    typeof (ts as Timestamp).toDate === 'function'
  ) {
    return (ts as Timestamp).toDate().toISOString();
  }
  if (typeof ts === 'string' && ts) return ts;
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallbackPrefix: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '-').slice(0, 120);
  if (isValidFirestoreDocId(cleaned)) return cleaned;
  return `${fallbackPrefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function clampPhotoDataUrl(dataUrl?: string): string | undefined {
  if (!dataUrl || typeof dataUrl !== 'string') return undefined;
  if (dataUrl.length > BLUEPRINT_LIMITS.photoDataUrlMax) return undefined;
  return dataUrl;
}

function buildTripMetaDocFields(trip: TripState) {
  const normalized = normalizeTripState(trip);
  const friends = normalized.friends.slice(0, BLUEPRINT_LIMITS.friendsMax).map((f) => {
    const paymentHandles = normalizeFriendPaymentHandles(f.paymentHandles);
    const budgetCapMinor = sanitizeTravelerBudgetCapMinor(f.budgetCapMinor);
    const stayDates = normalizeFriendStayDates(f.arrivalDate, f.departureDate);
    return {
      id: f.id.slice(0, 64),
      name: clampString(f.name, 40, 'Traveler'),
      ...(paymentHandles ? { paymentHandles } : {}),
      ...(budgetCapMinor !== undefined ? { budgetCapMinor } : {}),
      ...(stayDates.arrivalDate ? { arrivalDate: stayDates.arrivalDate } : {}),
      ...(stayDates.departureDate ? { departureDate: stayDates.departureDate } : {}),
    };
  });

  return stripUndefinedDeep({
    tripName: clampString(normalized.tripName, BLUEPRINT_LIMITS.tripNameMax, 'Shared Trip'),
    currency: normalized.currency,
    startDate: normalized.startDate ?? new Date().toISOString().slice(0, 10),
    endDate: normalized.endDate ?? new Date().toISOString().slice(0, 10),
    budgetLimitMinor:
      typeof normalized.budgetLimitMinor === 'number' && normalized.budgetLimitMinor > 0
        ? Math.round(normalized.budgetLimitMinor)
        : undefined,
    categoryBudgets: sanitizeCategoryBudgets(normalized.categoryBudgets),
    friends,
    recurringExpenses: (normalized.recurringExpenses ?? []).slice(
      0,
      BLUEPRINT_LIMITS.recurringMax,
    ),
    splitPresets: (normalized.splitPresets ?? []).slice(
      0,
      BLUEPRINT_LIMITS.splitPresetsMax,
    ),
    customCategories: (normalized.customCategories ?? []).slice(
      0,
      BLUEPRINT_LIMITS.customCategoriesMax,
    ),
    checklist: (normalized.checklist ?? []).slice(0, BLUEPRINT_LIMITS.checklistMax),
    milestones: (normalized.milestones ?? []).slice(0, BLUEPRINT_LIMITS.milestonesMax),
    polls: (normalized.polls ?? []).slice(0, BLUEPRINT_LIMITS.pollsMax),
    memberProfiles: normalized.memberProfiles ?? {},
    activityLog: (normalized.activityLog ?? []).slice(0, BLUEPRINT_LIMITS.activityLogMax),
    cashPoolEntries: (normalized.cashPoolEntries ?? []).slice(
      0,
      BLUEPRINT_LIMITS.cashPoolEntriesMax,
    ),
    ...(normalized.isLocked
      ? {
          isLocked: true,
          lockedAt: normalized.lockedAt?.slice(0, BLUEPRINT_LIMITS.lockedAtMax),
          lockedByUid: normalized.lockedByUid?.slice(0, 128),
          lockedByName: normalized.lockedByName
            ? clampString(
                normalized.lockedByName,
                BLUEPRINT_LIMITS.lockedByNameMax,
                'Traveler',
              )
            : undefined,
        }
      : {}),
  });
}

function buildExpenseDocFields(
  tripId: string,
  authorUid: string,
  expense: Expense,
) {
  const baseFields = stripUndefinedDeep({
    tripId,
    authorUid,
    description: clampString(
      expense.description,
      BLUEPRINT_LIMITS.expenseDescMax,
      'Shared Expense',
    ),
    amountMinor: Math.max(1, Math.round(expense.amountMinor)),
    category: expense.category,
    customCategoryId:
      typeof expense.customCategoryId === 'string' && expense.customCategoryId.trim()
        ? expense.customCategoryId.trim().slice(0, 64)
        : undefined,
    paidById: expense.paidById.slice(0, 64),
    paidBySharesMinor: normalizePaidBySharesMinor(
      expense.paidBySharesMinor,
      Math.max(1, Math.round(expense.amountMinor)),
    ),
    participantIds: expense.participantIds.slice(0, BLUEPRINT_LIMITS.friendsMax),
    splitMode: expense.splitMode,
    customSharesMinor: expense.customSharesMinor,
    splitWeights: expense.splitWeights,
    splitPercentages: expense.splitPercentages,
    lineItems: expense.lineItems?.slice(0, BLUEPRINT_LIMITS.lineItemsMax),
    taxMinor:
      typeof expense.taxMinor === 'number' && expense.taxMinor >= 0
        ? Math.round(expense.taxMinor)
        : undefined,
    tipMinor:
      typeof expense.tipMinor === 'number' && expense.tipMinor >= 0
        ? Math.round(expense.tipMinor)
        : undefined,
    date: expense.date,
    isSettlement: expense.isSettlement,
    isRefund: expense.isRefund ? true : undefined,
    originalCurrency: expense.originalCurrency,
    originalAmountMinor: expense.originalAmountMinor,
    exchangeRate: expense.exchangeRate,
    recurringId: expense.recurringId,
    recurringFrequency: expense.recurringFrequency,
    recurringOccurrence: expense.recurringOccurrence,
    recurringTotal: expense.recurringTotal,
    tags: expense.tags?.slice(0, BLUEPRINT_LIMITS.tagsMax),
    comments: expense.comments?.slice(0, BLUEPRINT_LIMITS.commentsMax),
    photoDataUrl: clampPhotoDataUrl(expense.photoDataUrl),
    location: sanitizeExpenseLocation(expense.location),
    settlementMethod: expense.settlementMethod
      ? clampString(expense.settlementMethod, 60)
      : undefined,
    settlementReference: expense.settlementReference
      ? clampString(expense.settlementReference, 80)
      : undefined,
    settlementNote: expense.settlementNote
      ? clampString(expense.settlementNote, 240)
      : undefined,
  });

  return baseFields;
}

export async function signInWithGoogle(): Promise<User> {
  const result = await signInWithPopup(auth, googleProvider);
  await upsertUserProfile(result.user);
  return result.user;
}

export async function signOutUser(): Promise<void> {
  await signOut(auth);
}

export async function upsertUserProfile(user: User): Promise<void> {
  const uid = user.uid;
  const email = user.email ?? `${uid}@users.wayfare.local`;
  const displayName = clampString(user.displayName ?? email.split('@')[0] ?? 'Traveler', 80, 'Traveler');
  const path = `users/${uid}`;

  try {
    const ref = doc(db, 'users', uid);
    const existingSnap = await getDoc(ref);
    if (existingSnap.exists()) {
      await updateDoc(
        ref,
        stripUndefinedDeep({
          displayName,
          email: clampString(email, 160, 'traveler@example.com'),
          photoURL: user.photoURL ? clampString(user.photoURL, 500) : deleteField(),
          updatedAt: serverTimestamp(),
        }),
      );
    } else {
      await setDoc(
        ref,
        stripUndefinedDeep({
          uid,
          displayName,
          email: clampString(email, 160, 'traveler@example.com'),
          photoURL: user.photoURL ? clampString(user.photoURL, 500) : undefined,
          updatedAt: serverTimestamp(),
        }),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function publishLocalTripToCloud(
  user: User,
  entry: TripLibraryEntry,
): Promise<TripLibraryEntry> {
  const cloudTripId = sanitizeId(
    entry.cloudTripId ?? `trip-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    'trip',
  );
  const inviteCode =
    entry.inviteCode && isValidInviteCode(entry.inviteCode)
      ? entry.inviteCode
      : generateInviteCode();

  const tripMeta = buildTripMetaDocFields(entry.trip);
  const tripPath = `trips/${cloudTripId}`;
  const invitePath = `tripInvites/${inviteCode}`;

  try {
    await setDoc(doc(db, 'trips', cloudTripId), {
      ...tripMeta,
      ownerUid: user.uid,
      memberUids: [user.uid],
      inviteCode,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, tripPath);
  }

  try {
    await setDoc(doc(db, 'tripInvites', inviteCode), {
      inviteCode,
      tripId: cloudTripId,
      ownerUid: user.uid,
      tripName: tripMeta.tripName,
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, invitePath);
  }

  // Batch expenses (skip generated recurring occurrences because syncRecurringExpenses derives them from tripMeta.recurringExpenses)
  const manualExpenses = entry.trip.expenses.filter((e) => !e.recurringId);
  for (let i = 0; i < manualExpenses.length; i += 400) {
    const chunk = manualExpenses.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const exp of chunk) {
      const expId = sanitizeId(exp.id, 'exp');
      const ref = doc(db, 'trips', cloudTripId, 'expenses', expId);
      batch.set(ref, {
        ...buildExpenseDocFields(cloudTripId, user.uid, { ...exp, id: expId }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${tripPath}/expenses`);
    }
  }

  // Batch memory photos
  const photos = entry.trip.memoryPhotos ?? [];
  const validPhotos = photos.filter(
    (p) => p.photoDataUrl.length <= BLUEPRINT_LIMITS.photoDataUrlMax,
  );
  for (let i = 0; i < validPhotos.length; i += 200) {
    const chunk = validPhotos.slice(i, i + 200);
    const batch = writeBatch(db);
    for (const photo of chunk) {
      const photoId = sanitizeId(photo.id, 'mem');
      const ref = doc(db, 'trips', cloudTripId, 'photos', photoId);
      batch.set(
        ref,
        stripUndefinedDeep({
          tripId: cloudTripId,
          uploadedByUid: user.uid,
          date: photo.date,
          milestoneId: photo.milestoneId?.slice(0, 64),
          caption: clampString(photo.caption, BLUEPRINT_LIMITS.photoCaptionMax, 'Trip photo'),
          uploadedById: photo.uploadedById?.slice(0, 64),
          photoDataUrl: photo.photoDataUrl,
          createdAt: serverTimestamp(),
        }),
      );
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `${tripPath}/photos`);
    }
  }

  const nowIso = new Date().toISOString();
  return {
    ...entry,
    id: cloudTripId,
    updatedAt: nowIso,
    syncMode: 'cloud',
    cloudTripId,
    inviteCode,
    ownerUid: user.uid,
    memberUids: [user.uid],
    lastSyncedAt: nowIso,
  };
}

export function subscribeToUserCloudTrips(
  uid: string,
  onTrips: (summaries: CloudTripSummary[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'trips';
  const q = query(
    collection(db, path),
    where('memberUids', 'array-contains', uid),
    limit(25),
  );

  return onSnapshot(
    q,
    (snapshot) => {
      const summaries: CloudTripSummary[] = snapshot.docs.map((docSnap) => {
        const data = docSnap.data();
        const tripMeta: TripState = normalizeTripState({
          tripName: String(data.tripName ?? 'Shared Trip'),
          currency: (data.currency ?? 'USD') as TripState['currency'],
          startDate: typeof data.startDate === 'string' ? data.startDate : undefined,
          endDate: typeof data.endDate === 'string' ? data.endDate : undefined,
          budgetLimitMinor:
            typeof data.budgetLimitMinor === 'number'
              ? data.budgetLimitMinor
              : undefined,
          categoryBudgets: sanitizeCategoryBudgets(data.categoryBudgets),
          friends: Array.isArray(data.friends) ? data.friends : [],
          expenses: [],
          recurringExpenses: Array.isArray(data.recurringExpenses)
            ? data.recurringExpenses
            : [],
          splitPresets: Array.isArray(data.splitPresets) ? data.splitPresets : [],
          customCategories: Array.isArray(data.customCategories)
            ? data.customCategories
            : [],
          checklist: Array.isArray(data.checklist) ? data.checklist : [],
          milestones: Array.isArray(data.milestones) ? data.milestones : [],
          polls: Array.isArray(data.polls) ? data.polls : [],
          memberProfiles:
            data.memberProfiles && typeof data.memberProfiles === 'object'
              ? (data.memberProfiles as Record<string, string>)
              : {},
          activityLog: Array.isArray(data.activityLog) ? data.activityLog : [],
          cashPoolEntries: Array.isArray(data.cashPoolEntries)
            ? data.cashPoolEntries
            : [],
          isLocked: data.isLocked === true ? true : undefined,
          lockedAt: typeof data.lockedAt === 'string' ? data.lockedAt : undefined,
          lockedByUid:
            typeof data.lockedByUid === 'string' ? data.lockedByUid : undefined,
          lockedByName:
            typeof data.lockedByName === 'string' ? data.lockedByName : undefined,
          memoryPhotos: [],
        });

        return {
          cloudTripId: docSnap.id,
          tripName: tripMeta.tripName,
          currency: tripMeta.currency,
          startDate: tripMeta.startDate ?? '',
          endDate: tripMeta.endDate ?? '',
          inviteCode: String(data.inviteCode ?? ''),
          ownerUid: String(data.ownerUid ?? ''),
          memberUids: Array.isArray(data.memberUids)
            ? data.memberUids.map(String)
            : [],
          updatedAtIso: timestampToIso(data.updatedAt),
          tripMeta,
        };
      });
      onTrips(summaries);
    },
    (error) => {
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, path);
    },
  );
}

export function subscribeToCloudTripDetail(
  tripId: string,
  onDetail: (payload: {
    manualExpenses: Expense[];
    photos: TripMemoryPhoto[];
  }) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  let latestExpenses: Expense[] = [];
  let latestPhotos: TripMemoryPhoto[] = [];
  let expensesReady = false;
  let photosReady = false;

  const emitIfReady = () => {
    if (expensesReady || photosReady) {
      onDetail({
        manualExpenses: latestExpenses,
        photos: latestPhotos,
      });
    }
  };

  const expPath = `trips/${tripId}/expenses`;
  const expQuery = query(collection(db, 'trips', tripId, 'expenses'), limit(300));
  const unsubExpenses = onSnapshot(
    expQuery,
    (snapshot) => {
      latestExpenses = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          description: String(d.description ?? 'Expense'),
          amountMinor: Number(d.amountMinor ?? 0),
          category: d.category,
          customCategoryId:
            typeof d.customCategoryId === 'string' && d.customCategoryId.trim()
              ? d.customCategoryId.trim()
              : undefined,
          paidById: String(d.paidById ?? ''),
          paidBySharesMinor:
            d.paidBySharesMinor && typeof d.paidBySharesMinor === 'object'
              ? (d.paidBySharesMinor as Record<string, number>)
              : undefined,
          participantIds: Array.isArray(d.participantIds) ? d.participantIds : [],
          splitMode: d.splitMode ?? 'equal',
          customSharesMinor: d.customSharesMinor,
          splitWeights: d.splitWeights,
          splitPercentages: d.splitPercentages,
          lineItems: Array.isArray(d.lineItems) ? d.lineItems : undefined,
          taxMinor: typeof d.taxMinor === 'number' ? d.taxMinor : undefined,
          tipMinor: typeof d.tipMinor === 'number' ? d.tipMinor : undefined,
          date: String(d.date ?? ''),
          isSettlement: typeof d.isSettlement === 'boolean' ? d.isSettlement : undefined,
          isRefund: typeof d.isRefund === 'boolean' ? d.isRefund : undefined,
          originalCurrency: d.originalCurrency,
          originalAmountMinor:
            typeof d.originalAmountMinor === 'number'
              ? d.originalAmountMinor
              : undefined,
          exchangeRate: typeof d.exchangeRate === 'number' ? d.exchangeRate : undefined,
          recurringId: typeof d.recurringId === 'string' ? d.recurringId : undefined,
          recurringFrequency: d.recurringFrequency,
          recurringOccurrence:
            typeof d.recurringOccurrence === 'number'
              ? d.recurringOccurrence
              : undefined,
          recurringTotal:
            typeof d.recurringTotal === 'number' ? d.recurringTotal : undefined,
          tags: Array.isArray(d.tags) ? d.tags : undefined,
          comments: Array.isArray(d.comments) ? d.comments : undefined,
          photoDataUrl: typeof d.photoDataUrl === 'string' ? d.photoDataUrl : undefined,
          location: sanitizeExpenseLocation(d.location),
          settlementMethod:
            typeof d.settlementMethod === 'string' ? d.settlementMethod : undefined,
          settlementReference:
            typeof d.settlementReference === 'string'
              ? d.settlementReference
              : undefined,
          settlementNote:
            typeof d.settlementNote === 'string' ? d.settlementNote : undefined,
          authorUid: typeof d.authorUid === 'string' ? d.authorUid : undefined,
        } as Expense;
      });
      expensesReady = true;
      emitIfReady();
    },
    (error) => {
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, expPath);
    },
  );

  const photoPath = `trips/${tripId}/photos`;
  const photoQuery = query(collection(db, 'trips', tripId, 'photos'), limit(100));
  const unsubPhotos = onSnapshot(
    photoQuery,
    (snapshot) => {
      latestPhotos = snapshot.docs.map((docSnap) => {
        const d = docSnap.data();
        return {
          id: docSnap.id,
          date: String(d.date ?? ''),
          milestoneId: typeof d.milestoneId === 'string' ? d.milestoneId : undefined,
          caption: String(d.caption ?? ''),
          uploadedById: typeof d.uploadedById === 'string' ? d.uploadedById : undefined,
          uploadedByUid: typeof d.uploadedByUid === 'string' ? d.uploadedByUid : undefined,
          photoDataUrl: String(d.photoDataUrl ?? ''),
          createdAt: timestampToIso(d.createdAt),
        };
      });
      photosReady = true;
      emitIfReady();
    },
    (error) => {
      if (onError) {
        onError(error);
        return;
      }
      handleFirestoreError(error, OperationType.LIST, photoPath);
    },
  );

  return () => {
    unsubExpenses();
    unsubPhotos();
  };
}

export async function syncCloudTripMetadata(
  cloudTripId: string,
  trip: TripState,
): Promise<void> {
  const path = `trips/${cloudTripId}`;
  const meta = buildTripMetaDocFields(trip);
  try {
    await updateDoc(doc(db, 'trips', cloudTripId), {
      tripName: meta.tripName,
      currency: meta.currency,
      startDate: meta.startDate,
      endDate: meta.endDate,
      budgetLimitMinor:
        meta.budgetLimitMinor !== undefined ? meta.budgetLimitMinor : deleteField(),
      categoryBudgets:
        meta.categoryBudgets !== undefined ? meta.categoryBudgets : deleteField(),
      friends: meta.friends,
      recurringExpenses: meta.recurringExpenses ?? [],
      splitPresets: meta.splitPresets ?? [],
      customCategories: meta.customCategories ?? [],
      checklist: meta.checklist ?? [],
      milestones: meta.milestones ?? [],
      polls: meta.polls ?? [],
      memberProfiles: meta.memberProfiles ?? {},
      activityLog: meta.activityLog ?? [],
      cashPoolEntries: meta.cashPoolEntries ?? [],
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncCloudTripLockState(
  cloudTripId: string,
  payload: {
    isLocked: boolean;
    lockedAt?: string;
    lockedByUid?: string;
    lockedByName?: string;
    activityLog: TripState['activityLog'];
  },
): Promise<void> {
  const path = `trips/${cloudTripId}`;
  try {
    if (payload.isLocked) {
      await updateDoc(doc(db, 'trips', cloudTripId), {
        isLocked: true,
        lockedAt: (payload.lockedAt ?? new Date().toISOString()).slice(
          0,
          BLUEPRINT_LIMITS.lockedAtMax,
        ),
        lockedByUid: payload.lockedByUid ?? deleteField(),
        lockedByName: payload.lockedByName
          ? clampString(payload.lockedByName, BLUEPRINT_LIMITS.lockedByNameMax, 'Traveler')
          : deleteField(),
        activityLog: (payload.activityLog ?? []).slice(0, BLUEPRINT_LIMITS.activityLogMax),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(doc(db, 'trips', cloudTripId), {
        isLocked: false,
        lockedAt: deleteField(),
        lockedByUid: deleteField(),
        lockedByName: deleteField(),
        activityLog: (payload.activityLog ?? []).slice(0, BLUEPRINT_LIMITS.activityLogMax),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function syncCloudExpensesBulkAdd(
  cloudTripId: string,
  authorUid: string,
  expenses: Expense[],
): Promise<void> {
  if (expenses.length === 0) return;
  const path = `trips/${cloudTripId}/expenses`;
  for (let i = 0; i < expenses.length; i += 400) {
    const chunk = expenses.slice(i, i + 400);
    const batch = writeBatch(db);
    for (const exp of chunk) {
      const expId = sanitizeId(exp.id, 'csv');
      const ref = doc(db, 'trips', cloudTripId, 'expenses', expId);
      batch.set(ref, {
        ...buildExpenseDocFields(cloudTripId, authorUid, { ...exp, id: expId }),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, path);
    }
  }
}

export async function syncCloudExpenseSave(
  cloudTripId: string,
  authorUid: string,
  expense: Expense,
  isNew: boolean,
): Promise<void> {
  const expId = sanitizeId(expense.id, 'exp');
  const path = `trips/${cloudTripId}/expenses/${expId}`;
  const fields = buildExpenseDocFields(cloudTripId, authorUid, expense);

  try {
    const ref = doc(db, 'trips', cloudTripId, 'expenses', expId);
    if (isNew) {
      await setDoc(ref, {
        ...fields,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      await updateDoc(ref, {
        description: fields.description,
        amountMinor: fields.amountMinor,
        category: fields.category,
        customCategoryId: fields.customCategoryId ?? deleteField(),
        paidById: fields.paidById,
        paidBySharesMinor: fields.paidBySharesMinor ?? deleteField(),
        participantIds: fields.participantIds,
        splitMode: fields.splitMode,
        date: fields.date,
        customSharesMinor: fields.customSharesMinor ?? deleteField(),
        splitWeights: fields.splitWeights ?? deleteField(),
        splitPercentages: fields.splitPercentages ?? deleteField(),
        lineItems: fields.lineItems ?? deleteField(),
        taxMinor: fields.taxMinor !== undefined ? fields.taxMinor : deleteField(),
        tipMinor: fields.tipMinor !== undefined ? fields.tipMinor : deleteField(),
        originalCurrency: fields.originalCurrency ?? deleteField(),
        originalAmountMinor:
          fields.originalAmountMinor !== undefined
            ? fields.originalAmountMinor
            : deleteField(),
        exchangeRate:
          fields.exchangeRate !== undefined ? fields.exchangeRate : deleteField(),
        tags: fields.tags ?? deleteField(),
        comments: fields.comments ?? deleteField(),
        photoDataUrl: fields.photoDataUrl ?? deleteField(),
        location: fields.location ?? deleteField(),
        settlementMethod: fields.settlementMethod ?? deleteField(),
        settlementReference: fields.settlementReference ?? deleteField(),
        settlementNote: fields.settlementNote ?? deleteField(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(
      error,
      isNew ? OperationType.CREATE : OperationType.UPDATE,
      path,
    );
  }
}

export async function syncCloudExpenseDelete(
  cloudTripId: string,
  expenseId: string,
): Promise<void> {
  const path = `trips/${cloudTripId}/expenses/${expenseId}`;
  try {
    await deleteDoc(doc(db, 'trips', cloudTripId, 'expenses', expenseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function syncCloudPhotoAdd(
  cloudTripId: string,
  uploadedByUid: string,
  photo: TripMemoryPhoto,
): Promise<void> {
  if (photo.photoDataUrl.length > BLUEPRINT_LIMITS.photoDataUrlMax) {
    throw new Error('Photo exceeds the 350 KB cloud sync limit. Please choose a smaller image.');
  }
  const photoId = sanitizeId(photo.id, 'mem');
  const path = `trips/${cloudTripId}/photos/${photoId}`;
  try {
    await setDoc(
      doc(db, 'trips', cloudTripId, 'photos', photoId),
      stripUndefinedDeep({
        tripId: cloudTripId,
        uploadedByUid,
        date: photo.date,
        milestoneId: photo.milestoneId?.slice(0, 64),
        caption: clampString(photo.caption, BLUEPRINT_LIMITS.photoCaptionMax, 'Trip memory'),
        uploadedById: photo.uploadedById?.slice(0, 64),
        photoDataUrl: photo.photoDataUrl,
        createdAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function syncCloudPhotoDelete(
  cloudTripId: string,
  photoId: string,
): Promise<void> {
  const path = `trips/${cloudTripId}/photos/${photoId}`;
  try {
    await deleteDoc(doc(db, 'trips', cloudTripId, 'photos', photoId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function rotateCloudInviteCode(
  cloudTripId: string,
  ownerUid: string,
  tripName: string,
  oldInviteCode?: string,
): Promise<string> {
  const newCode = generateInviteCode();
  const tripPath = `trips/${cloudTripId}`;
  const invitePath = `tripInvites/${newCode}`;

  try {
    await setDoc(doc(db, 'tripInvites', newCode), {
      inviteCode: newCode,
      tripId: cloudTripId,
      ownerUid,
      tripName: clampString(tripName, BLUEPRINT_LIMITS.tripNameMax, 'Shared Trip'),
      active: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, invitePath);
  }

  try {
    await updateDoc(doc(db, 'trips', cloudTripId), {
      inviteCode: newCode,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, tripPath);
  }

  if (oldInviteCode && isValidInviteCode(oldInviteCode) && oldInviteCode !== newCode) {
    try {
      await updateDoc(doc(db, 'tripInvites', oldInviteCode), {
        active: false,
        updatedAt: serverTimestamp(),
      });
    } catch {
      // Best-effort deactivation of older code
    }
  }

  return newCode;
}

export async function joinCloudTripByInvite(
  user: User,
  rawInviteOrUrl: string,
): Promise<{ tripId: string; tripName: string }> {
  const parsed = parseInviteInput(rawInviteOrUrl);
  if (!parsed) {
    throw new Error('Enter a valid invite code (e.g. WAY-7K9P2M) or invite link.');
  }

  const invitePath = `tripInvites/${parsed.inviteCode}`;
  let inviteSnap;
  try {
    inviteSnap = await getDoc(doc(db, 'tripInvites', parsed.inviteCode));
  } catch (error) {
    handleFirestoreError(error, OperationType.GET, invitePath);
  }

  if (!inviteSnap.exists()) {
    throw new Error('No active trip invite matched that code.');
  }

  const inviteData = inviteSnap.data();
  if (!inviteData.active) {
    throw new Error('That invite link has expired. Ask the trip owner for a new link.');
  }

  const targetTripId = String(inviteData.tripId ?? '');
  const tripName = String(inviteData.tripName ?? 'Shared Trip');
  if (!targetTripId || (parsed.tripId && parsed.tripId !== targetTripId)) {
    throw new Error('Invite link does not match a valid trip.');
  }

  const tripPath = `trips/${targetTripId}`;
  // Check if already a member first (if get succeeds, user is already in memberUids)
  try {
    const existingTripSnap = await getDoc(doc(db, 'trips', targetTripId));
    if (existingTripSnap.exists()) {
      return { tripId: targetTripId, tripName };
    }
  } catch {
    // Expected permission-denied when not yet a member; proceed to join update
  }

  // Note: Firestore rules Action 3 checks memberUids hasAll(existing) and size == existing + 1.
  // Because client cannot read trips/{targetTripId} before joining, we first check or update?
  // WAIT: Let's verify how Firestore client can append uid to memberUids WITHOUT reading trips/{targetTripId} first!
  // arrayUnion(user.uid) works in updateDoc WITHOUT reading the doc!
  try {
    const { arrayUnion } = await import('firebase/firestore');
    await updateDoc(doc(db, 'trips', targetTripId), {
      memberUids: arrayUnion(user.uid),
      lastJoinInviteCode: parsed.inviteCode,
      updatedAt: serverTimestamp(),
    });
    return { tripId: targetTripId, tripName };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, tripPath);
  }
}

export async function leaveOrDeleteCloudTrip(
  user: User,
  entry: TripLibraryEntry,
): Promise<void> {
  const cloudTripId = entry.cloudTripId;
  if (!cloudTripId) return;
  const tripPath = `trips/${cloudTripId}`;

  if (entry.ownerUid === user.uid) {
    // Owner deletes subcollections first while trip doc still exists (required by isTripMember)
    try {
      const expSnap = await getDocs(
        query(collection(db, 'trips', cloudTripId, 'expenses'), limit(300)),
      );
      if (!expSnap.empty) {
        const batch = writeBatch(db);
        expSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      const photoSnap = await getDocs(
        query(collection(db, 'trips', cloudTripId, 'photos'), limit(100)),
      );
      if (!photoSnap.empty) {
        const batch = writeBatch(db);
        photoSnap.docs.forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, `${tripPath}/subcollections`);
    }

    if (entry.inviteCode && isValidInviteCode(entry.inviteCode)) {
      try {
        await deleteDoc(doc(db, 'tripInvites', entry.inviteCode));
      } catch {
        // Ignore if already deleted
      }
    }

    try {
      await deleteDoc(doc(db, 'trips', cloudTripId));
    } catch (error) {
      handleFirestoreError(error, OperationType.DELETE, tripPath);
    }
    return;
  }

  // Non-owner leaves trip
  try {
    const { arrayRemove } = await import('firebase/firestore');
    await updateDoc(doc(db, 'trips', cloudTripId), {
      memberUids: arrayRemove(user.uid),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, tripPath);
  }
}
