import type { TripState } from '../types/trip';

export interface TimezoneOption {
  iana: string;
  label: string;
  region: string;
}

export const TIMEZONE_OPTIONS: TimezoneOption[] = [
  { iana: 'America/Los_Angeles', label: 'Los Angeles / SF', region: 'Americas' },
  { iana: 'America/Denver', label: 'Denver', region: 'Americas' },
  { iana: 'America/Chicago', label: 'Chicago', region: 'Americas' },
  { iana: 'America/New_York', label: 'New York / Toronto', region: 'Americas' },
  { iana: 'America/Mexico_City', label: 'Mexico City', region: 'Americas' },
  { iana: 'America/Sao_Paulo', label: 'São Paulo', region: 'Americas' },
  { iana: 'Europe/London', label: 'London', region: 'Europe' },
  { iana: 'Europe/Lisbon', label: 'Lisbon', region: 'Europe' },
  { iana: 'Europe/Paris', label: 'Paris / Rome / Berlin', region: 'Europe' },
  { iana: 'Europe/Amsterdam', label: 'Amsterdam', region: 'Europe' },
  { iana: 'Europe/Athens', label: 'Athens', region: 'Europe' },
  { iana: 'Europe/Istanbul', label: 'Istanbul', region: 'Europe' },
  { iana: 'Asia/Dubai', label: 'Dubai', region: 'Asia & Middle East' },
  { iana: 'Asia/Kolkata', label: 'Mumbai / Delhi', region: 'Asia & Middle East' },
  { iana: 'Asia/Dhaka', label: 'Dhaka', region: 'Asia & Middle East' },
  { iana: 'Asia/Bangkok', label: 'Bangkok / Hanoi', region: 'Asia & Middle East' },
  { iana: 'Asia/Singapore', label: 'Singapore', region: 'Asia & Middle East' },
  { iana: 'Asia/Makassar', label: 'Bali (Denpasar)', region: 'Asia & Middle East' },
  { iana: 'Asia/Tokyo', label: 'Tokyo / Kyoto', region: 'Asia & Middle East' },
  { iana: 'Asia/Seoul', label: 'Seoul', region: 'Asia & Middle East' },
  { iana: 'Australia/Sydney', label: 'Sydney / Melbourne', region: 'Oceania' },
  { iana: 'Pacific/Auckland', label: 'Auckland', region: 'Oceania' },
  { iana: 'Pacific/Honolulu', label: 'Honolulu', region: 'Americas' },
  { iana: 'UTC', label: 'UTC', region: 'Universal' },
];

const CITY_TIMEZONE_KEYWORDS: Array<{ keywords: string[]; tz: string }> = [
  { keywords: ['kyoto', 'tokyo', 'hakone', 'osaka', 'sapporo', 'japan', 'fukuoka', 'hiroshima'], tz: 'Asia/Tokyo' },
  { keywords: ['seoul', 'busan', 'jeju', 'korea'], tz: 'Asia/Seoul' },
  { keywords: ['paris', 'nice', 'lyon', 'rome', 'milan', 'florence', 'venice', 'barcelona', 'madrid', 'berlin', 'munich', 'prague', 'vienna', 'zurich', 'italy', 'france', 'spain', 'germany', 'swiss'], tz: 'Europe/Paris' },
  { keywords: ['amsterdam', 'rotterdam', 'netherlands'], tz: 'Europe/Amsterdam' },
  { keywords: ['london', 'edinburgh', 'uk', 'england', 'scotland', 'dublin'], tz: 'Europe/London' },
  { keywords: ['lisbon', 'porto', 'portugal', 'reykjavik', 'iceland'], tz: 'Europe/Lisbon' },
  { keywords: ['athens', 'santorini', 'mykonos', 'greece'], tz: 'Europe/Athens' },
  { keywords: ['istanbul', 'cappadocia', 'turkey'], tz: 'Europe/Istanbul' },
  { keywords: ['dubai', 'abu dhabi', 'uae'], tz: 'Asia/Dubai' },
  { keywords: ['dhaka', 'coxs bazar', 'sylhet', 'bangladesh'], tz: 'Asia/Dhaka' },
  { keywords: ['mumbai', 'delhi', 'goa', 'bangalore', 'jaipur', 'india'], tz: 'Asia/Kolkata' },
  { keywords: ['bangkok', 'phuket', 'chiang mai', 'thailand', 'hanoi', 'ho chi minh', 'vietnam'], tz: 'Asia/Bangkok' },
  { keywords: ['singapore'], tz: 'Asia/Singapore' },
  { keywords: ['bali', 'ubud', 'canggu', 'denpasar', 'lombok'], tz: 'Asia/Makassar' },
  { keywords: ['sydney', 'melbourne', 'brisbane', 'australia'], tz: 'Australia/Sydney' },
  { keywords: ['auckland', 'queenstown', 'new zealand'], tz: 'Pacific/Auckland' },
  { keywords: ['honolulu', 'maui', 'hawaii', 'oahu'], tz: 'Pacific/Honolulu' },
  { keywords: ['new york', 'nyc', 'boston', 'miami', 'toronto', 'montreal', 'orlando'], tz: 'America/New_York' },
  { keywords: ['chicago', 'austin', 'nashville', 'new orleans', 'dallas'], tz: 'America/Chicago' },
  { keywords: ['denver', 'aspen', 'salt lake', 'banff'], tz: 'America/Denver' },
  { keywords: ['los angeles', 'san francisco', 'seattle', 'portland', 'san diego', 'vancouver', 'vegas', 'california', 'big sur'], tz: 'America/Los_Angeles' },
  { keywords: ['mexico city', 'cancun', 'tulum', 'oaxaca', 'mexico'], tz: 'America/Mexico_City' },
];

export function isValidIanaTimezone(tz: string): boolean {
  if (!tz || typeof tz !== 'string') return false;
  try {
    Intl.DateTimeFormat(undefined, { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

export function detectLocalTimezone(): string {
  try {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    if (detected && isValidIanaTimezone(detected)) {
      return detected;
    }
  } catch {
    // Ignore restricted environments
  }
  return 'UTC';
}

export function getTimezoneLabel(tz: string): string {
  const match = TIMEZONE_OPTIONS.find((opt) => opt.iana === tz);
  if (match) return match.label;
  const parts = tz.split('/');
  return (parts[parts.length - 1] ?? tz).replace(/_/g, ' ');
}

export function guessDestinationTimezone(trip: TripState): string {
  const haystackParts = [
    trip.tripName,
    ...(trip.milestones ?? []).map((m) => `${m.city ?? ''} ${m.location ?? ''}`),
    ...trip.expenses.map((e) => `${e.location?.city ?? ''} ${e.location?.country ?? ''}`),
  ];
  const haystack = haystackParts.join(' ').toLowerCase();

  for (const entry of CITY_TIMEZONE_KEYWORDS) {
    if (entry.keywords.some((kw) => haystack.includes(kw))) {
      return entry.tz;
    }
  }

  switch (trip.currency) {
    case 'JPY':
      return 'Asia/Tokyo';
    case 'GBP':
      return 'Europe/London';
    case 'EUR':
      return 'Europe/Paris';
    case 'AUD':
      return 'Australia/Sydney';
    case 'CAD':
      return 'America/Toronto';
    default:
      return 'America/New_York';
  }
}

export function getTimezoneOffsetMinutes(tz: string, date: Date): number {
  const safeTz = isValidIanaTimezone(tz) ? tz : 'UTC';
  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });
  const parts = formatter.formatToParts(date);
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const hourRaw = get('hour');
  const hour = hourRaw === 24 ? 0 : hourRaw;
  const asUtcMs = Date.UTC(get('year'), get('month') - 1, get('day'), hour, get('minute'), get('second'));
  return Math.round((asUtcMs - date.getTime()) / 60_000);
}

export function formatUtcOffsetLabel(offsetMinutes: number): string {
  if (offsetMinutes === 0) return 'UTC';
  const sign = offsetMinutes > 0 ? '+' : '-';
  const abs = Math.abs(offsetMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  return mins === 0 ? `GMT${sign}${hours}` : `GMT${sign}${hours}:${String(mins).padStart(2, '0')}`;
}

export function formatOffsetDifferenceLabel(diffMinutes: number): string {
  if (diffMinutes === 0) return 'Same time';
  const sign = diffMinutes > 0 ? '+' : '-';
  const abs = Math.abs(diffMinutes);
  const hours = Math.floor(abs / 60);
  const mins = abs % 60;
  const amount = mins === 0 ? `${hours}h` : `${hours}h ${mins}m`;
  return `${sign}${amount} ${diffMinutes > 0 ? 'ahead' : 'behind'}`;
}

export type DayPeriod = 'morning' | 'afternoon' | 'evening' | 'night';

export interface ClockFaceData {
  iana: string;
  label: string;
  timeText: string;
  dateText: string;
  offsetLabel: string;
  hour24: number;
  dayPeriod: DayPeriod;
  isQuietHours: boolean;
}

export interface DualClockSnapshot {
  home: ClockFaceData;
  dest: ClockFaceData;
  offsetDiffMinutes: number;
  offsetDiffLabel: string;
  isSameTimezone: boolean;
  dayShiftLabel: string | null; // "+1 day" / "-1 day" / null
}

function buildClockFace(date: Date, tz: string, use24Hour: boolean): ClockFaceData {
  const safeTz = isValidIanaTimezone(tz) ? tz : 'UTC';
  const timeText = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: '2-digit',
    minute: '2-digit',
    hour12: !use24Hour,
  }).format(date);
  const dateText = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  }).format(date);
  const hourStr = new Intl.DateTimeFormat('en-US', {
    timeZone: safeTz,
    hour: '2-digit',
    hour12: false,
  }).format(date);
  const rawHour = Number(hourStr);
  const hour24 = Number.isFinite(rawHour) ? rawHour % 24 : 12;

  const dayPeriod: DayPeriod =
    hour24 >= 5 && hour24 < 12
      ? 'morning'
      : hour24 >= 12 && hour24 < 17
        ? 'afternoon'
        : hour24 >= 17 && hour24 < 22
          ? 'evening'
          : 'night';

  const offsetMinutes = getTimezoneOffsetMinutes(safeTz, date);

  return {
    iana: safeTz,
    label: getTimezoneLabel(safeTz),
    timeText,
    dateText,
    offsetLabel: formatUtcOffsetLabel(offsetMinutes),
    hour24,
    dayPeriod,
    isQuietHours: hour24 >= 22 || hour24 < 7,
  };
}

function isoDateInTz(date: Date, tz: string): string {
  const safeTz = isValidIanaTimezone(tz) ? tz : 'UTC';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: safeTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(date);
}

export function formatDualClockSnapshot(
  now: Date,
  homeTz: string,
  destTz: string,
  use24Hour = false,
): DualClockSnapshot {
  const home = buildClockFace(now, homeTz, use24Hour);
  const dest = buildClockFace(now, destTz, use24Hour);
  const homeOff = getTimezoneOffsetMinutes(home.iana, now);
  const destOff = getTimezoneOffsetMinutes(dest.iana, now);
  const offsetDiffMinutes = destOff - homeOff;

  const homeDay = isoDateInTz(now, home.iana);
  const destDay = isoDateInTz(now, dest.iana);
  const dayShiftLabel =
    destDay > homeDay ? '+1 day' : destDay < homeDay ? '-1 day' : null;

  return {
    home,
    dest,
    offsetDiffMinutes,
    offsetDiffLabel: formatOffsetDifferenceLabel(offsetDiffMinutes),
    isSameTimezone: offsetDiffMinutes === 0,
    dayShiftLabel,
  };
}
