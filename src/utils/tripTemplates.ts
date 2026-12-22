import type {
  ChecklistCategory,
  CurrencyCode,
  ExpenseCategory,
  SplitPreset,
  TripMilestone,
  TripMilestoneKind,
  TripState,
} from '../types/trip';
import { addDaysIso, isValidTripDate } from './recurring';
import { getTodayIsoDate, isValidCurrencyCode } from './tripLibrary';

export type TripTemplateId =
  | 'road-trip'
  | 'beach-villa'
  | 'city-break'
  | 'ski-weekend';

export interface TripTemplateMilestoneSeed {
  dayOffset: number;
  time?: string;
  endTime?: string;
  title: string;
  kind: TripMilestoneKind;
  location?: string;
  plannedRatio: number; // Fraction of total default budget
  notes?: string;
}

export interface TripTemplateChecklistSeed {
  title: string;
  category: ChecklistCategory;
}

export interface TripStarterTemplate {
  id: TripTemplateId;
  name: string;
  tagline: string;
  defaultTripName: string;
  defaultCurrency: CurrencyCode;
  durationDays: number;
  defaultBudgetMinor: number;
  defaultFriends: string[];
  categoryBudgetRatios: Partial<Record<ExpenseCategory, number>>;
  splitPresetSeeds: Array<{
    name: string;
    category?: ExpenseCategory;
    participantScope: 'all' | 'first-half' | 'first-two';
  }>;
  checklist: TripTemplateChecklistSeed[];
  milestones: TripTemplateMilestoneSeed[];
}

export const TRIP_STARTER_TEMPLATES: TripStarterTemplate[] = [
  {
    id: 'road-trip',
    name: 'Road Trip',
    tagline: 'Fuel splits, motels, park passes & scenic stops',
    defaultTripName: 'Pacific Coast Road Trip',
    defaultCurrency: 'USD',
    durationDays: 5,
    defaultBudgetMinor: 160000,
    defaultFriends: ['Maya', 'Liam', 'Priya', 'Noah'],
    categoryBudgetRatios: {
      lodging: 0.42,
      transit: 0.25,
      meals: 0.23,
      other: 0.1,
    },
    splitPresetSeeds: [
      { name: 'Fuel & Tolls', category: 'transit', participantScope: 'all' },
      { name: 'Roadside Snacks', category: 'meals', participantScope: 'all' },
      { name: 'Shared Motel Room', category: 'lodging', participantScope: 'first-two' },
    ],
    checklist: [
      { title: 'Download offline maps & playlists', category: 'activity' },
      { title: 'Reserve national park entry pass', category: 'activity' },
      { title: 'Car charger & aux/USB cables', category: 'packing' },
      { title: 'Insulated cooler & reusable bottles', category: 'packing' },
      { title: 'Sunglasses, jacket & roadside kit', category: 'packing' },
      { title: 'Confirm vehicle insurance & spare key', category: 'activity' },
    ],
    milestones: [
      {
        dayOffset: 0,
        time: '08:30',
        endTime: '12:30',
        title: 'Pick up car & start Highway Drive',
        kind: 'departure',
        location: 'Rental Hub',
        plannedRatio: 0.1,
        notes: 'Photograph fuel gauge and bumper before departing.',
      },
      {
        dayOffset: 0,
        time: '16:00',
        title: 'Check in at Coastal Motel',
        kind: 'lodging',
        location: 'Stop 1 Town Center',
        plannedRatio: 0.2,
        notes: 'Split parking fee and ask about late checkout.',
      },
      {
        dayOffset: 2,
        time: '10:00',
        endTime: '14:30',
        title: 'Scenic Overlook & Park Hike',
        kind: 'activity',
        location: 'National Park Gate',
        plannedRatio: 0.05,
        notes: 'Pack trail snacks and extra water.',
      },
      {
        dayOffset: 4,
        time: '17:00',
        title: 'Top off tank & return vehicle',
        kind: 'settlement',
        location: 'Airport Return',
        plannedRatio: 0.08,
        notes: 'Save final gas receipt for even fuel split.',
      },
    ],
  },
  {
    id: 'beach-villa',
    name: 'Beach Villa',
    tagline: 'Shared villa stay, groceries, boat days & dinners',
    defaultTripName: 'Coastal Villa Getaway',
    defaultCurrency: 'USD',
    durationDays: 6,
    defaultBudgetMinor: 320000,
    defaultFriends: ['Maya', 'Liam', 'Priya', 'Noah'],
    categoryBudgetRatios: {
      lodging: 0.52,
      meals: 0.26,
      transit: 0.1,
      other: 0.12,
    },
    splitPresetSeeds: [
      { name: 'Villa Groceries', category: 'meals', participantScope: 'all' },
      { name: 'Boat & Snorkel Day', category: 'other', participantScope: 'all' },
      { name: 'Airport Shuttle', category: 'transit', participantScope: 'all' },
    ],
    checklist: [
      { title: 'Coordinate villa check-in & gate code', category: 'activity' },
      { title: 'Order first-night grocery run', category: 'activity' },
      { title: 'Book sunset boat charter', category: 'activity' },
      { title: 'Reef-safe sunscreen & hats', category: 'packing' },
      { title: 'Swimwear & quick-dry towels', category: 'packing' },
      { title: 'Portable speaker & cards', category: 'packing' },
    ],
    milestones: [
      {
        dayOffset: 0,
        time: '15:00',
        title: 'Villa check-in & room draw',
        kind: 'lodging',
        location: 'Oceanfront Villa',
        plannedRatio: 0.4,
        notes: 'Ask host about Wi-Fi password and pool heater.',
      },
      {
        dayOffset: 1,
        time: '10:30',
        endTime: '12:00',
        title: 'Group grocery & drinks stock-up',
        kind: 'activity',
        location: 'Local Market',
        plannedRatio: 0.08,
        notes: 'Keep pantry essentials separate from personal extras.',
      },
      {
        dayOffset: 3,
        time: '14:00',
        endTime: '18:00',
        title: 'Catamaran & snorkel excursion',
        kind: 'activity',
        location: 'Harbor Marina',
        plannedRatio: 0.12,
        notes: 'Confirm tip policy before boarding.',
      },
      {
        dayOffset: 5,
        time: '11:00',
        title: 'Villa checkout & settle balances',
        kind: 'settlement',
        location: 'Oceanfront Villa',
        plannedRatio: 0.0,
        notes: 'Check deposit refund status with host.',
      },
    ],
  },
  {
    id: 'city-break',
    name: 'City Break',
    tagline: 'Boutique hotel, transit passes, dining & museums',
    defaultTripName: 'Long Weekend in Lisbon',
    defaultCurrency: 'EUR',
    durationDays: 4,
    defaultBudgetMinor: 180000,
    defaultFriends: ['Maya', 'Liam', 'Priya'],
    categoryBudgetRatios: {
      lodging: 0.44,
      meals: 0.3,
      transit: 0.14,
      other: 0.12,
    },
    splitPresetSeeds: [
      { name: 'Group Dinner', category: 'meals', participantScope: 'all' },
      { name: 'Metro & Airport Cabs', category: 'transit', participantScope: 'all' },
      { name: 'Museum Tickets', category: 'other', participantScope: 'all' },
    ],
    checklist: [
      { title: 'Book timed museum entry tickets', category: 'activity' },
      { title: 'Reserve Saturday dinner table', category: 'activity' },
      { title: 'Download transit card & offline map', category: 'activity' },
      { title: 'Comfortable walking shoes', category: 'packing' },
      { title: 'Power adapter & portable battery', category: 'packing' },
      { title: 'Light rain layer', category: 'packing' },
    ],
    milestones: [
      {
        dayOffset: 0,
        time: '13:00',
        endTime: '14:00',
        title: 'Airport express & drop bags',
        kind: 'departure',
        location: 'Central Station',
        plannedRatio: 0.05,
        notes: 'Grab rechargeable city transit cards at arrivals.',
      },
      {
        dayOffset: 0,
        time: '15:00',
        title: 'Hotel check-in',
        kind: 'lodging',
        location: 'Historic District',
        plannedRatio: 0.36,
        notes: 'Split city tourist tax at reception.',
      },
      {
        dayOffset: 1,
        time: '10:00',
        endTime: '13:00',
        title: 'Old town walk & food market lunch',
        kind: 'activity',
        location: 'City Market Hall',
        plannedRatio: 0.08,
        notes: 'Take turns covering stall tastings or log individually.',
      },
      {
        dayOffset: 2,
        time: '20:00',
        endTime: '22:30',
        title: 'Farewell tasting dinner',
        kind: 'activity',
        location: 'Downtown Bistro',
        plannedRatio: 0.14,
        notes: 'Ask for itemized receipt if splitting drinks separately.',
      },
    ],
  },
  {
    id: 'ski-weekend',
    name: 'Ski Weekend',
    tagline: 'Cabin stay, lift passes, gear rentals & après-ski',
    defaultTripName: 'Alpine Ski Weekend',
    defaultCurrency: 'USD',
    durationDays: 4,
    defaultBudgetMinor: 260000,
    defaultFriends: ['Maya', 'Liam', 'Priya', 'Noah'],
    categoryBudgetRatios: {
      lodging: 0.42,
      other: 0.3,
      meals: 0.18,
      transit: 0.1,
    },
    splitPresetSeeds: [
      { name: 'Cabin Groceries', category: 'meals', participantScope: 'all' },
      { name: 'Lift Tickets', category: 'other', participantScope: 'all' },
      { name: 'Mountain Shuttle', category: 'transit', participantScope: 'all' },
    ],
    checklist: [
      { title: 'Pre-book lift passes & gear rentals', category: 'activity' },
      { title: 'Check snow chains / winter tires', category: 'activity' },
      { title: 'Thermal base layers & wool socks', category: 'packing' },
      { title: 'Helmet, goggles & waterproof gloves', category: 'packing' },
      { title: 'Lip balm & high-SPF sunscreen', category: 'packing' },
      { title: 'Lodge slippers & swimsuit for hot tub', category: 'packing' },
    ],
    milestones: [
      {
        dayOffset: 0,
        time: '16:00',
        title: 'Chalet check-in & fireplace prep',
        kind: 'lodging',
        location: 'Mountain Village',
        plannedRatio: 0.38,
        notes: 'Split firewood and parking pass fees.',
      },
      {
        dayOffset: 1,
        time: '08:30',
        endTime: '15:30',
        title: 'First lift & full mountain day',
        kind: 'activity',
        location: 'Base Gondola',
        plannedRatio: 0.24,
        notes: 'Keep lift ticket refund insurance receipts.',
      },
      {
        dayOffset: 2,
        time: '16:00',
        endTime: '18:30',
        title: 'Après-ski & fondue dinner',
        kind: 'activity',
        location: 'Village Square',
        plannedRatio: 0.1,
        notes: 'Use itemized split for non-drinkers.',
      },
      {
        dayOffset: 3,
        time: '11:00',
        title: 'Return rental gear & settle up',
        kind: 'settlement',
        location: 'Rental Shop',
        plannedRatio: 0.0,
        notes: 'Snap photos of returned skis/boots for deposit.',
      },
    ],
  },
];

export interface BuildTripFromTemplateOptions {
  tripName?: string;
  currency?: CurrencyCode;
  startDate?: string;
  friendNames?: string[];
  budgetLimitMinor?: number;
}

export function getTripStarterTemplate(
  templateId: TripTemplateId,
): TripStarterTemplate | undefined {
  return TRIP_STARTER_TEMPLATES.find((t) => t.id === templateId);
}

export function buildTripFromTemplate(
  templateId: TripTemplateId,
  options: BuildTripFromTemplateOptions = {},
): TripState {
  const template =
    getTripStarterTemplate(templateId) ?? TRIP_STARTER_TEMPLATES[0];

  const startDate = isValidTripDate(options.startDate)
    ? options.startDate
    : getTodayIsoDate();
  const endDate = addDaysIso(startDate, Math.max(0, template.durationDays - 1));
  const currency: CurrencyCode = isValidCurrencyCode(options.currency)
    ? options.currency
    : template.defaultCurrency;

  const rawNames =
    options.friendNames && options.friendNames.length > 0
      ? options.friendNames
      : template.defaultFriends;
  const uniqueNames = Array.from(
    new Set(rawNames.map((n) => n.trim()).filter((n) => n.length > 0)),
  );
  const finalNames = uniqueNames.length > 0 ? uniqueNames : ['Maya', 'Liam'];

  const friends = finalNames.map((name, idx) => ({
    id: `f-${idx + 1}-${name.toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 8) || idx + 1}`,
    name,
  }));

  const budgetLimitMinor =
    typeof options.budgetLimitMinor === 'number' &&
    Number.isFinite(options.budgetLimitMinor) &&
    options.budgetLimitMinor > 0
      ? Math.round(options.budgetLimitMinor)
      : template.defaultBudgetMinor;

  const categoryBudgets: Partial<Record<ExpenseCategory, number>> = {};
  for (const [cat, ratio] of Object.entries(template.categoryBudgetRatios)) {
    if (typeof ratio === 'number' && ratio > 0) {
      categoryBudgets[cat as ExpenseCategory] = Math.round(
        budgetLimitMinor * ratio,
      );
    }
  }

  const splitPresets: SplitPreset[] = template.splitPresetSeeds.map(
    (seed, idx) => {
      let participantIds = friends.map((f) => f.id);
      if (seed.participantScope === 'first-two' && friends.length > 2) {
        participantIds = friends.slice(0, 2).map((f) => f.id);
      } else if (seed.participantScope === 'first-half' && friends.length > 2) {
        participantIds = friends
          .slice(0, Math.ceil(friends.length / 2))
          .map((f) => f.id);
      }
      return {
        id: `preset-${template.id}-${idx + 1}`,
        name: seed.name,
        ...(seed.category ? { category: seed.category } : {}),
        participantIds,
        splitMode: 'equal',
      };
    },
  );

  const createdAt = new Date().toISOString();
  const checklist = template.checklist.map((item, idx) => ({
    id: `chk-${template.id}-${idx + 1}`,
    title: item.title,
    category: item.category,
    completed: false,
    createdAt,
  }));

  const milestones: TripMilestone[] = template.milestones.map((ms, idx) => {
    const plannedAmountMinor =
      ms.plannedRatio > 0
        ? Math.round(budgetLimitMinor * ms.plannedRatio)
        : undefined;
    return {
      id: `ms-${template.id}-${idx + 1}`,
      date: addDaysIso(startDate, ms.dayOffset),
      ...(ms.time ? { time: ms.time } : {}),
      ...(ms.endTime ? { endTime: ms.endTime } : {}),
      title: ms.title,
      kind: ms.kind,
      ...(ms.location ? { location: ms.location } : {}),
      ...(plannedAmountMinor ? { plannedAmountMinor } : {}),
      ...(ms.notes ? { notes: ms.notes } : {}),
    };
  });

  return {
    tripName: options.tripName?.trim() || template.defaultTripName,
    currency,
    startDate,
    endDate,
    budgetLimitMinor,
    categoryBudgets,
    friends,
    expenses: [],
    recurringExpenses: [],
    splitPresets,
    checklist,
    milestones,
    memoryPhotos: [],
    polls: [],
  };
}
