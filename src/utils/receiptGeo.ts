import type { CurrencyCode } from '../types/trip.ts';
import { CURRENCIES } from './currency.ts';

export type GeoCoordinateSource = 'exif' | 'device';

export interface GeoCoordinates {
  lat: number;
  lng: number;
  source: GeoCoordinateSource;
}

export interface DetectedReceiptLocation {
  city?: string;
  country?: string;
  countryCode?: string;
  address?: string;
}

export interface WorldCurrencyMeta {
  code: string;
  symbol: string;
  name: string;
  decimals: 0 | 2;
}

export type CurrencyResolutionSource =
  | 'symbol-and-code'
  | 'code'
  | 'symbol'
  | 'receipt-location'
  | 'exif-gps'
  | 'device-gps'
  | 'trip-default';

export interface ResolvedCurrencyLocation {
  currencyCode: string;
  currencySymbol: string;
  currencyName: string;
  currencyDecimals: 0 | 2;
  printedSymbol: string | null;
  isSupportedLedgerCurrency: boolean;
  ledgerCurrency: CurrencyCode | null;
  resolutionSource: CurrencyResolutionSource;
  confidence: 'high' | 'medium' | 'low';
  note: string;
  locationLabel: string | null;
  locationSource: 'receipt' | 'exif' | 'device' | null;
  countryCode: string | null;
  countryName: string | null;
  coordinates: GeoCoordinates | null;
}

export const WORLD_CURRENCIES: Record<string, WorldCurrencyMeta> = {
  USD: { code: 'USD', symbol: '$', name: 'US Dollar', decimals: 2 },
  EUR: { code: 'EUR', symbol: '€', name: 'Euro', decimals: 2 },
  GBP: { code: 'GBP', symbol: '£', name: 'British Pound', decimals: 2 },
  JPY: { code: 'JPY', symbol: '¥', name: 'Japanese Yen', decimals: 0 },
  CAD: { code: 'CAD', symbol: 'CA$', name: 'Canadian Dollar', decimals: 2 },
  AUD: { code: 'AUD', symbol: 'A$', name: 'Australian Dollar', decimals: 2 },
  CHF: { code: 'CHF', symbol: 'CHF', name: 'Swiss Franc', decimals: 2 },
  KRW: { code: 'KRW', symbol: '₩', name: 'South Korean Won', decimals: 0 },
  THB: { code: 'THB', symbol: '฿', name: 'Thai Baht', decimals: 2 },
  SGD: { code: 'SGD', symbol: 'S$', name: 'Singapore Dollar', decimals: 2 },
  MXN: { code: 'MXN', symbol: 'MX$', name: 'Mexican Peso', decimals: 2 },
  NZD: { code: 'NZD', symbol: 'NZ$', name: 'New Zealand Dollar', decimals: 2 },
  HKD: { code: 'HKD', symbol: 'HK$', name: 'Hong Kong Dollar', decimals: 2 },
  TWD: { code: 'TWD', symbol: 'NT$', name: 'Taiwan Dollar', decimals: 0 },
  CNY: { code: 'CNY', symbol: '¥', name: 'Chinese Yuan', decimals: 2 },
  INR: { code: 'INR', symbol: '₹', name: 'Indian Rupee', decimals: 2 },
  SEK: { code: 'SEK', symbol: 'kr', name: 'Swedish Krona', decimals: 2 },
  NOK: { code: 'NOK', symbol: 'kr', name: 'Norwegian Krone', decimals: 2 },
  DKK: { code: 'DKK', symbol: 'kr', name: 'Danish Krone', decimals: 2 },
  ISK: { code: 'ISK', symbol: 'kr', name: 'Icelandic Króna', decimals: 0 },
  PLN: { code: 'PLN', symbol: 'zł', name: 'Polish Złoty', decimals: 2 },
  CZK: { code: 'CZK', symbol: 'Kč', name: 'Czech Koruna', decimals: 2 },
  HUF: { code: 'HUF', symbol: 'Ft', name: 'Hungarian Forint', decimals: 0 },
  BRL: { code: 'BRL', symbol: 'R$', name: 'Brazilian Real', decimals: 2 },
  TRY: { code: 'TRY', symbol: '₺', name: 'Turkish Lira', decimals: 2 },
  IDR: { code: 'IDR', symbol: 'Rp', name: 'Indonesian Rupiah', decimals: 0 },
  MYR: { code: 'MYR', symbol: 'RM', name: 'Malaysian Ringgit', decimals: 2 },
  PHP: { code: 'PHP', symbol: '₱', name: 'Philippine Peso', decimals: 2 },
  VND: { code: 'VND', symbol: '₫', name: 'Vietnamese Dong', decimals: 0 },
  ZAR: { code: 'ZAR', symbol: 'R', name: 'South African Rand', decimals: 2 },
  ILS: { code: 'ILS', symbol: '₪', name: 'Israeli Shekel', decimals: 2 },
  AED: { code: 'AED', symbol: 'د.إ', name: 'UAE Dirham', decimals: 2 },
};

export interface CountryCurrencyInfo {
  code: string;
  name: string;
  currency: string;
}

export const COUNTRY_CURRENCY_MAP: Record<string, CountryCurrencyInfo> = {
  US: { code: 'US', name: 'United States', currency: 'USD' },
  CA: { code: 'CA', name: 'Canada', currency: 'CAD' },
  MX: { code: 'MX', name: 'Mexico', currency: 'MXN' },
  BR: { code: 'BR', name: 'Brazil', currency: 'BRL' },
  GB: { code: 'GB', name: 'United Kingdom', currency: 'GBP' },
  IE: { code: 'IE', name: 'Ireland', currency: 'EUR' },
  FR: { code: 'FR', name: 'France', currency: 'EUR' },
  DE: { code: 'DE', name: 'Germany', currency: 'EUR' },
  IT: { code: 'IT', name: 'Italy', currency: 'EUR' },
  ES: { code: 'ES', name: 'Spain', currency: 'EUR' },
  PT: { code: 'PT', name: 'Portugal', currency: 'EUR' },
  NL: { code: 'NL', name: 'Netherlands', currency: 'EUR' },
  BE: { code: 'BE', name: 'Belgium', currency: 'EUR' },
  AT: { code: 'AT', name: 'Austria', currency: 'EUR' },
  GR: { code: 'GR', name: 'Greece', currency: 'EUR' },
  FI: { code: 'FI', name: 'Finland', currency: 'EUR' },
  EU: { code: 'EU', name: 'Eurozone', currency: 'EUR' },
  CH: { code: 'CH', name: 'Switzerland', currency: 'CHF' },
  SE: { code: 'SE', name: 'Sweden', currency: 'SEK' },
  NO: { code: 'NO', name: 'Norway', currency: 'NOK' },
  DK: { code: 'DK', name: 'Denmark', currency: 'DKK' },
  IS: { code: 'IS', name: 'Iceland', currency: 'ISK' },
  PL: { code: 'PL', name: 'Poland', currency: 'PLN' },
  CZ: { code: 'CZ', name: 'Czechia', currency: 'CZK' },
  HU: { code: 'HU', name: 'Hungary', currency: 'HUF' },
  TR: { code: 'TR', name: 'Türkiye', currency: 'TRY' },
  JP: { code: 'JP', name: 'Japan', currency: 'JPY' },
  KR: { code: 'KR', name: 'South Korea', currency: 'KRW' },
  CN: { code: 'CN', name: 'China', currency: 'CNY' },
  HK: { code: 'HK', name: 'Hong Kong', currency: 'HKD' },
  TW: { code: 'TW', name: 'Taiwan', currency: 'TWD' },
  TH: { code: 'TH', name: 'Thailand', currency: 'THB' },
  SG: { code: 'SG', name: 'Singapore', currency: 'SGD' },
  MY: { code: 'MY', name: 'Malaysia', currency: 'MYR' },
  ID: { code: 'ID', name: 'Indonesia', currency: 'IDR' },
  PH: { code: 'PH', name: 'Philippines', currency: 'PHP' },
  VN: { code: 'VN', name: 'Vietnam', currency: 'VND' },
  IN: { code: 'IN', name: 'India', currency: 'INR' },
  AU: { code: 'AU', name: 'Australia', currency: 'AUD' },
  NZ: { code: 'NZ', name: 'New Zealand', currency: 'NZD' },
  ZA: { code: 'ZA', name: 'South Africa', currency: 'ZAR' },
  IL: { code: 'IL', name: 'Israel', currency: 'ILS' },
  AE: { code: 'AE', name: 'United Arab Emirates', currency: 'AED' },
};

const COUNTRY_NAME_ALIASES: Record<string, string> = {
  usa: 'US',
  'u.s.': 'US',
  'u.s.a.': 'US',
  'united states': 'US',
  'united states of america': 'US',
  canada: 'CA',
  mexico: 'MX',
  brazil: 'BR',
  brasil: 'BR',
  uk: 'GB',
  'u.k.': 'GB',
  'united kingdom': 'GB',
  england: 'GB',
  scotland: 'GB',
  wales: 'GB',
  'great britain': 'GB',
  ireland: 'IE',
  france: 'FR',
  germany: 'DE',
  deutschland: 'DE',
  italy: 'IT',
  italia: 'IT',
  spain: 'ES',
  espana: 'ES',
  'españa': 'ES',
  portugal: 'PT',
  netherlands: 'NL',
  holland: 'NL',
  belgium: 'BE',
  austria: 'AT',
  greece: 'GR',
  finland: 'FI',
  switzerland: 'CH',
  schweiz: 'CH',
  suisse: 'CH',
  svizzera: 'CH',
  sweden: 'SE',
  sverige: 'SE',
  norway: 'NO',
  norge: 'NO',
  denmark: 'DK',
  danmark: 'DK',
  iceland: 'IS',
  poland: 'PL',
  polska: 'PL',
  czechia: 'CZ',
  'czech republic': 'CZ',
  hungary: 'HU',
  turkey: 'TR',
  'türkiye': 'TR',
  japan: 'JP',
  '日本': 'JP',
  korea: 'KR',
  'south korea': 'KR',
  'republic of korea': 'KR',
  china: 'CN',
  'hong kong': 'HK',
  taiwan: 'TW',
  thailand: 'TH',
  singapore: 'SG',
  malaysia: 'MY',
  indonesia: 'ID',
  philippines: 'PH',
  vietnam: 'VN',
  'viet nam': 'VN',
  india: 'IN',
  australia: 'AU',
  'new zealand': 'NZ',
  'south africa': 'ZA',
  israel: 'IL',
  uae: 'AE',
  'united arab emirates': 'AE',
  dubai: 'AE',
};

interface SymbolRule {
  patterns: string[];
  candidates: string[];
}

// Ordered from most specific to most ambiguous so e.g. CA$ / S$ / NT$ match before $
const SYMBOL_RULES: SymbolRule[] = [
  { patterns: ['CA$', 'CAD$', 'C$'], candidates: ['CAD'] },
  { patterns: ['A$', 'AU$', 'AUD$'], candidates: ['AUD'] },
  { patterns: ['NZ$', 'NZD$'], candidates: ['NZD'] },
  { patterns: ['MX$', 'MXN$'], candidates: ['MXN'] },
  { patterns: ['S$', 'SG$', 'SGD$'], candidates: ['SGD'] },
  { patterns: ['HK$', 'HKD$'], candidates: ['HKD'] },
  { patterns: ['NT$', 'TWD$'], candidates: ['TWD'] },
  { patterns: ['US$', 'USD$'], candidates: ['USD'] },
  { patterns: ['R$'], candidates: ['BRL'] },
  { patterns: ['CHF', 'FR.', 'SFR'], candidates: ['CHF'] },
  { patterns: ['€', 'EUR'], candidates: ['EUR'] },
  { patterns: ['£', 'GBP'], candidates: ['GBP'] },
  { patterns: ['₩', 'KRW'], candidates: ['KRW'] },
  { patterns: ['฿', 'THB'], candidates: ['THB'] },
  { patterns: ['₹', 'INR', 'RS.', 'RS'], candidates: ['INR'] },
  { patterns: ['₱', 'PHP'], candidates: ['PHP'] },
  { patterns: ['₫', 'VND'], candidates: ['VND'] },
  { patterns: ['₺', 'TRY'], candidates: ['TRY'] },
  { patterns: ['₪', 'ILS'], candidates: ['ILS'] },
  { patterns: ['ZŁ', 'ZL', 'PLN'], candidates: ['PLN'] },
  { patterns: ['KČ', 'KC', 'CZK'], candidates: ['CZK'] },
  { patterns: ['FT', 'HUF'], candidates: ['HUF'] },
  { patterns: ['RM', 'MYR'], candidates: ['MYR'] },
  { patterns: ['RP', 'IDR'], candidates: ['IDR'] },
  { patterns: ['円', 'JPY'], candidates: ['JPY'] },
  { patterns: ['CNY', 'RMB', '元'], candidates: ['CNY'] },
  { patterns: ['¥', '￥'], candidates: ['JPY', 'CNY'] },
  { patterns: ['KR.', 'KR'], candidates: ['SEK', 'NOK', 'DKK', 'ISK'] },
  { patterns: ['$'], candidates: ['USD', 'CAD', 'AUD', 'SGD', 'NZD', 'MXN', 'HKD', 'TWD'] },
];

interface CountryBounds {
  countryCode: string;
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

// Ordered from smaller/more specific territories to broader regions to prevent overlap shadowing
const COUNTRY_BOUNDS: CountryBounds[] = [
  { countryCode: 'SG', minLat: 1.15, maxLat: 1.48, minLng: 103.6, maxLng: 104.1 },
  { countryCode: 'HK', minLat: 22.15, maxLat: 22.58, minLng: 113.8, maxLng: 114.45 },
  { countryCode: 'TW', minLat: 21.85, maxLat: 25.35, minLng: 120.0, maxLng: 122.05 },
  { countryCode: 'KR', minLat: 33.1, maxLat: 38.65, minLng: 125.0, maxLng: 129.6 },
  { countryCode: 'JP', minLat: 24.0, maxLat: 45.6, minLng: 122.9, maxLng: 146.0 },
  { countryCode: 'CH', minLat: 45.8, maxLat: 47.82, minLng: 5.95, maxLng: 10.5 },
  { countryCode: 'IE', minLat: 51.4, maxLat: 55.4, minLng: -10.5, maxLng: -5.95 },
  { countryCode: 'GB', minLat: 49.85, maxLat: 60.9, minLng: -8.65, maxLng: 1.8 },
  { countryCode: 'IS', minLat: 63.3, maxLat: 66.6, minLng: -24.55, maxLng: -13.45 },
  { countryCode: 'DK', minLat: 54.55, maxLat: 57.8, minLng: 8.05, maxLng: 15.2 },
  { countryCode: 'CZ', minLat: 48.55, maxLat: 51.06, minLng: 12.09, maxLng: 18.87 },
  { countryCode: 'HU', minLat: 45.73, maxLat: 48.59, minLng: 16.11, maxLng: 22.9 },
  { countryCode: 'PL', minLat: 49.0, maxLat: 54.85, minLng: 14.12, maxLng: 24.15 },
  { countryCode: 'NL', minLat: 50.75, maxLat: 53.56, minLng: 3.36, maxLng: 7.23 },
  { countryCode: 'BE', minLat: 49.49, maxLat: 51.51, minLng: 2.54, maxLng: 6.41 },
  { countryCode: 'AT', minLat: 46.37, maxLat: 49.02, minLng: 9.53, maxLng: 17.16 },
  { countryCode: 'PT', minLat: 36.96, maxLat: 42.15, minLng: -9.5, maxLng: -6.19 },
  { countryCode: 'DE', minLat: 47.27, maxLat: 55.06, minLng: 5.87, maxLng: 15.04 },
  { countryCode: 'FR', minLat: 41.33, maxLat: 51.12, minLng: -5.14, maxLng: 9.56 },
  { countryCode: 'IT', minLat: 35.49, maxLat: 47.09, minLng: 6.62, maxLng: 18.52 },
  { countryCode: 'ES', minLat: 36.0, maxLat: 43.79, minLng: -9.3, maxLng: 4.33 },
  { countryCode: 'GR', minLat: 34.8, maxLat: 41.75, minLng: 19.37, maxLng: 29.65 },
  { countryCode: 'SE', minLat: 55.33, maxLat: 69.06, minLng: 11.1, maxLng: 24.17 },
  { countryCode: 'NO', minLat: 57.95, maxLat: 71.2, minLng: 4.5, maxLng: 31.1 },
  { countryCode: 'FI', minLat: 59.8, maxLat: 70.1, minLng: 19.5, maxLng: 31.59 },
  { countryCode: 'TR', minLat: 35.8, maxLat: 42.11, minLng: 25.66, maxLng: 44.82 },
  { countryCode: 'IL', minLat: 29.45, maxLat: 33.35, minLng: 34.25, maxLng: 35.9 },
  { countryCode: 'AE', minLat: 22.63, maxLat: 26.08, minLng: 51.5, maxLng: 56.4 },
  { countryCode: 'TH', minLat: 5.6, maxLat: 20.47, minLng: 97.34, maxLng: 105.64 },
  { countryCode: 'VN', minLat: 8.17, maxLat: 23.39, minLng: 102.14, maxLng: 109.47 },
  { countryCode: 'MY', minLat: 0.85, maxLat: 7.36, minLng: 99.64, maxLng: 119.27 },
  { countryCode: 'ID', minLat: -11.0, maxLat: 6.08, minLng: 95.01, maxLng: 141.02 },
  { countryCode: 'PH', minLat: 4.58, maxLat: 21.12, minLng: 116.92, maxLng: 126.6 },
  { countryCode: 'IN', minLat: 6.75, maxLat: 35.5, minLng: 68.1, maxLng: 97.4 },
  { countryCode: 'CN', minLat: 18.15, maxLat: 53.55, minLng: 73.5, maxLng: 134.77 },
  { countryCode: 'ZA', minLat: -34.84, maxLat: -22.13, minLng: 16.45, maxLng: 32.89 },
  { countryCode: 'BR', minLat: -33.75, maxLat: 5.27, minLng: -73.99, maxLng: -34.79 },
  { countryCode: 'MX', minLat: 14.53, maxLat: 32.72, minLng: -118.4, maxLng: -86.71 },
  // Southern Ontario & Quebec metro bands (Toronto, Ottawa, Montreal) before US box
  { countryCode: 'CA', minLat: 43.3, maxLat: 49.0, minLng: -82.5, maxLng: -74.0 },
  { countryCode: 'CA', minLat: 45.0, maxLat: 49.0, minLng: -74.5, maxLng: -66.5 },
  { countryCode: 'US', minLat: 24.5, maxLat: 49.38, minLng: -124.8, maxLng: -66.9 },
  { countryCode: 'US', minLat: 51.2, maxLat: 71.5, minLng: -179.2, maxLng: -129.9 }, // Alaska
  { countryCode: 'US', minLat: 18.9, maxLat: 22.3, minLng: -160.3, maxLng: -154.8 }, // Hawaii
  { countryCode: 'CA', minLat: 49.0, maxLat: 83.11, minLng: -141.0, maxLng: -52.62 },
  { countryCode: 'AU', minLat: -43.65, maxLat: -10.68, minLng: 113.15, maxLng: 153.64 },
  { countryCode: 'NZ', minLat: -47.29, maxLat: -34.39, minLng: 166.43, maxLng: 178.57 },
  // Broad Eurozone fallback for smaller EU states (Luxembourg, Slovenia, Baltics, etc.)
  { countryCode: 'EU', minLat: 35.0, maxLat: 70.1, minLng: -10.5, maxLng: 31.59 },
];

export function isValidCoordinates(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === 'number' &&
    typeof lng === 'number' &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

export function isLedgerCurrency(code: string): code is CurrencyCode {
  return Object.prototype.hasOwnProperty.call(CURRENCIES, code);
}

export function getWorldCurrencyMeta(code: string): WorldCurrencyMeta {
  const normalized = code.trim().toUpperCase();
  return (
    WORLD_CURRENCIES[normalized] ?? {
      code: normalized,
      symbol: normalized,
      name: normalized,
      decimals: 2,
    }
  );
}

export function normalizeWorldCurrencyCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw.trim().toUpperCase();
  if (!/^[A-Z]{3}$/.test(cleaned)) return null;
  return cleaned;
}

export function normalizeCountryCode(
  rawCode?: unknown,
  rawCountryName?: unknown,
): string | null {
  if (typeof rawCode === 'string') {
    const code = rawCode.trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(code) && COUNTRY_CURRENCY_MAP[code]) {
      return code;
    }
  }
  if (typeof rawCountryName === 'string') {
    const key = rawCountryName.trim().toLowerCase().replace(/\s+/g, ' ');
    if (COUNTRY_NAME_ALIASES[key]) {
      return COUNTRY_NAME_ALIASES[key];
    }
    for (const [alias, code] of Object.entries(COUNTRY_NAME_ALIASES)) {
      if (alias.length >= 4 && key.includes(alias)) {
        return code;
      }
    }
  }
  return null;
}

export function inferCountryFromCoordinates(
  lat: number,
  lng: number,
): CountryCurrencyInfo | null {
  if (!isValidCoordinates(lat, lng)) return null;
  for (const box of COUNTRY_BOUNDS) {
    if (
      lat >= box.minLat &&
      lat <= box.maxLat &&
      lng >= box.minLng &&
      lng <= box.maxLng
    ) {
      return COUNTRY_CURRENCY_MAP[box.countryCode] ?? null;
    }
  }
  return null;
}

export function formatCoordinatesShort(lat: number, lng: number): string {
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(3)}°${latDir}, ${Math.abs(lng).toFixed(3)}°${lngDir}`;
}

export function detectCurrencyCandidatesFromSymbol(rawSymbol: string): string[] {
  const trimmed = rawSymbol.trim();
  if (!trimmed) return [];
  const upper = trimmed.toUpperCase();

  for (const rule of SYMBOL_RULES) {
    for (const pattern of rule.patterns) {
      if (upper === pattern.toUpperCase() || upper.includes(pattern.toUpperCase())) {
        return [...rule.candidates];
      }
    }
  }
  return [];
}

function readRational(
  view: DataView,
  offset: number,
  littleEndian: boolean,
): number | null {
  if (offset < 0 || offset + 8 > view.byteLength) return null;
  const num = view.getUint32(offset, littleEndian);
  const den = view.getUint32(offset + 4, littleEndian);
  if (den === 0) return null;
  return num / den;
}

function readDmsCoordinate(
  view: DataView,
  tiffStart: number,
  valueOffset: number,
  littleEndian: boolean,
): number | null {
  const base = tiffStart + valueOffset;
  const deg = readRational(view, base, littleEndian);
  const min = readRational(view, base + 8, littleEndian);
  const sec = readRational(view, base + 16, littleEndian);
  if (deg === null || min === null || sec === null) return null;
  return deg + min / 60 + sec / 3600;
}

function readAsciiRef(
  view: DataView,
  offset: number,
  maxBytes: number,
): string {
  if (offset < 0 || offset >= view.byteLength) return '';
  const end = Math.min(view.byteLength, offset + maxBytes);
  let out = '';
  for (let i = offset; i < end; i++) {
    const ch = view.getUint8(i);
    if (ch === 0) break;
    out += String.fromCharCode(ch);
  }
  return out.trim().toUpperCase();
}

/**
 * Extracts GPS latitude/longitude from a JPEG image buffer's EXIF APP1 segment.
 * Safe against truncated, non-JPEG, or EXIF-less buffers; returns null if absent.
 */
export function extractJpegExifGps(
  buffer: ArrayBuffer | Uint8Array,
): GeoCoordinates | null {
  const bytes =
    buffer instanceof Uint8Array
      ? buffer
      : new Uint8Array(buffer);
  if (bytes.byteLength < 12) return null;
  // JPEG SOI marker 0xFFD8
  if (bytes[0] !== 0xff || bytes[1] !== 0xd8) return null;

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 2;

  while (offset + 4 <= view.byteLength) {
    if (view.getUint8(offset) !== 0xff) break;
    const marker = view.getUint8(offset + 1);
    // Start of Scan or End of Image -> no APP1 EXIF ahead
    if (marker === 0xda || marker === 0xd9) break;
    // Standalone markers without length
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      offset += 2;
      continue;
    }

    const segmentLength = view.getUint16(offset + 2, false);
    if (segmentLength < 2 || offset + 2 + segmentLength > view.byteLength) break;

    if (marker === 0xe1 && segmentLength >= 16) {
      const app1Start = offset + 4;
      // Check "Exif\0\0" header
      const isExif =
        view.getUint8(app1Start) === 0x45 &&
        view.getUint8(app1Start + 1) === 0x78 &&
        view.getUint8(app1Start + 2) === 0x69 &&
        view.getUint8(app1Start + 3) === 0x66 &&
        view.getUint8(app1Start + 4) === 0x00 &&
        view.getUint8(app1Start + 5) === 0x00;

      if (isExif) {
        const tiffStart = app1Start + 6;
        if (tiffStart + 8 > view.byteLength) return null;

        const endianTag = view.getUint16(tiffStart, false);
        const littleEndian = endianTag === 0x4949;
        if (!littleEndian && endianTag !== 0x4d4d) return null;
        if (view.getUint16(tiffStart + 2, littleEndian) !== 0x002a) return null;

        const ifd0Offset = view.getUint32(tiffStart + 4, littleEndian);
        const ifd0Start = tiffStart + ifd0Offset;
        if (ifd0Start + 2 > view.byteLength) return null;

        const entryCount = view.getUint16(ifd0Start, littleEndian);
        let gpsIfdOffset: number | null = null;

        for (let i = 0; i < entryCount; i++) {
          const entryOffset = ifd0Start + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          const tag = view.getUint16(entryOffset, littleEndian);
          if (tag === 0x8825) {
            gpsIfdOffset = view.getUint32(entryOffset + 8, littleEndian);
            break;
          }
        }

        if (gpsIfdOffset === null) return null;
        const gpsStart = tiffStart + gpsIfdOffset;
        if (gpsStart + 2 > view.byteLength) return null;

        const gpsCount = view.getUint16(gpsStart, littleEndian);
        let latRef = '';
        let lngRef = '';
        let latVal: number | null = null;
        let lngVal: number | null = null;

        for (let i = 0; i < gpsCount; i++) {
          const entryOffset = gpsStart + 2 + i * 12;
          if (entryOffset + 12 > view.byteLength) break;
          const tag = view.getUint16(entryOffset, littleEndian);
          const count = view.getUint32(entryOffset + 4, littleEndian);

          if (tag === 0x0001) {
            latRef = readAsciiRef(view, entryOffset + 8, Math.min(count || 2, 4));
          } else if (tag === 0x0002 && count === 3) {
            const valOffset = view.getUint32(entryOffset + 8, littleEndian);
            latVal = readDmsCoordinate(view, tiffStart, valOffset, littleEndian);
          } else if (tag === 0x0003) {
            lngRef = readAsciiRef(view, entryOffset + 8, Math.min(count || 2, 4));
          } else if (tag === 0x0004 && count === 3) {
            const valOffset = view.getUint32(entryOffset + 8, littleEndian);
            lngVal = readDmsCoordinate(view, tiffStart, valOffset, littleEndian);
          }
        }

        if (latVal === null || lngVal === null) return null;
        const lat = latRef === 'S' ? -Math.abs(latVal) : Math.abs(latVal);
        const lng = lngRef === 'W' ? -Math.abs(lngVal) : Math.abs(lngVal);

        if (!isValidCoordinates(lat, lng)) return null;
        // Ignore null-island (0, 0) uninitialized GPS tags
        if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return null;

        return {
          lat: Number(lat.toFixed(6)),
          lng: Number(lng.toFixed(6)),
          source: 'exif',
        };
      }
    }

    offset += 2 + segmentLength;
  }

  return null;
}

export function formatLocationLabel(
  location?: DetectedReceiptLocation | null,
  geoCountry?: CountryCurrencyInfo | null,
): string | null {
  const city = location?.city?.trim();
  const country = location?.country?.trim() || geoCountry?.name;
  if (city && country) {
    return `${city}, ${country}`;
  }
  if (country) return country;
  if (city) return city;
  if (location?.address?.trim()) return location.address.trim();
  return null;
}

export function resolveReceiptCurrencyAndLocation(input: {
  extractedCurrencyCode?: string | null;
  currencySymbol?: string | null;
  detectedLocation?: DetectedReceiptLocation | null;
  geoHint?: GeoCoordinates | null;
  fallbackCurrency: CurrencyCode;
}): ResolvedCurrencyLocation {
  const codeFromModel = normalizeWorldCurrencyCode(input.extractedCurrencyCode);
  const printedSymbol = input.currencySymbol?.trim() || null;
  const symbolCandidates = printedSymbol
    ? detectCurrencyCandidatesFromSymbol(printedSymbol)
    : [];

  const receiptCountryCode = normalizeCountryCode(
    input.detectedLocation?.countryCode,
    input.detectedLocation?.country,
  );
  const receiptCountry = receiptCountryCode
    ? COUNTRY_CURRENCY_MAP[receiptCountryCode] ?? null
    : null;

  const validCoords =
    input.geoHint && isValidCoordinates(input.geoHint.lat, input.geoHint.lng)
      ? input.geoHint
      : null;
  const geoCountry = validCoords
    ? inferCountryFromCoordinates(validCoords.lat, validCoords.lng)
    : null;

  const preferredCountry = receiptCountry ?? geoCountry;
  const preferredCountryLabel = receiptCountry
    ? formatLocationLabel(input.detectedLocation, receiptCountry)
    : geoCountry
      ? `${geoCountry.name} (${validCoords?.source === 'exif' ? 'photo GPS' : 'device GPS'})`
      : null;

  let resolvedCode: string = input.fallbackCurrency;
  let resolutionSource: CurrencyResolutionSource = 'trip-default';
  let confidence: 'high' | 'medium' | 'low' = 'low';
  let note = `Using trip currency (${input.fallbackCurrency})`;

  const makeMeta = (code: string) => getWorldCurrencyMeta(code);

  // 1. Disambiguate multi-country symbols (¥, $, kr) using receipt location or GPS first
  if (
    symbolCandidates.length > 1 &&
    preferredCountry &&
    symbolCandidates.includes(preferredCountry.currency)
  ) {
    resolvedCode = preferredCountry.currency;
    resolutionSource = receiptCountry
      ? 'receipt-location'
      : validCoords?.source === 'exif'
        ? 'exif-gps'
        : 'device-gps';
    confidence = 'high';
    const sourceLabel = receiptCountry
      ? preferredCountry.name
      : validCoords?.source === 'exif'
        ? `${preferredCountry.name} photo GPS`
        : `${preferredCountry.name} device GPS`;
    note = `"${printedSymbol}" resolved to ${resolvedCode} via ${sourceLabel}`;
  } else if (codeFromModel && symbolCandidates.length > 0 && symbolCandidates.includes(codeFromModel)) {
    resolvedCode = codeFromModel;
    resolutionSource = 'symbol-and-code';
    confidence = 'high';
    note = printedSymbol
      ? `Detected ${printedSymbol} (${resolvedCode}) on receipt`
      : `Detected ${resolvedCode} on receipt`;
  } else if (symbolCandidates.length === 1) {
    resolvedCode = symbolCandidates[0];
    resolutionSource = 'symbol';
    confidence = 'high';
    note = `Detected symbol "${printedSymbol}" (${resolvedCode})`;
  } else if (codeFromModel) {
    resolvedCode = codeFromModel;
    resolutionSource = 'code';
    confidence = 'high';
    note = `Detected ${resolvedCode} code on receipt`;
  } else if (symbolCandidates.length > 1) {
    // No location context; pick most common candidate (e.g. ¥ -> JPY, $ -> fallback if matching else USD)
    resolvedCode = symbolCandidates.includes(input.fallbackCurrency)
      ? input.fallbackCurrency
      : symbolCandidates[0];
    resolutionSource = 'symbol';
    confidence = 'medium';
    note = `Detected ambiguous symbol "${printedSymbol}" → ${resolvedCode} (confirm below)`;
  } else if (receiptCountry) {
    resolvedCode = receiptCountry.currency;
    resolutionSource = 'receipt-location';
    confidence = 'medium';
    note = `Inferred ${resolvedCode} from receipt location (${receiptCountry.name})`;
  } else if (geoCountry && validCoords) {
    resolvedCode = geoCountry.currency;
    resolutionSource = validCoords.source === 'exif' ? 'exif-gps' : 'device-gps';
    confidence = 'medium';
    note = `Inferred ${resolvedCode} from ${
      validCoords.source === 'exif' ? 'photo GPS' : 'device GPS'
    } (${geoCountry.name})`;
  }

  const meta = makeMeta(resolvedCode);
  const ledgerCurrency = isLedgerCurrency(resolvedCode) ? resolvedCode : null;
  const receiptLocationLabel = formatLocationLabel(
    input.detectedLocation,
    receiptCountry ?? null,
  );
  let locationLabel: string | null = null;
  let locationSource: 'receipt' | 'exif' | 'device' | null = null;

  if (receiptLocationLabel) {
    locationLabel = receiptLocationLabel;
    locationSource = 'receipt';
  } else if (geoCountry && validCoords) {
    locationLabel = geoCountry.name;
    locationSource = validCoords.source;
  } else if (validCoords) {
    locationLabel = formatCoordinatesShort(validCoords.lat, validCoords.lng);
    locationSource = validCoords.source;
  }

  return {
    currencyCode: meta.code,
    currencySymbol: meta.symbol,
    currencyName: meta.name,
    currencyDecimals: meta.decimals,
    printedSymbol,
    isSupportedLedgerCurrency: ledgerCurrency !== null,
    ledgerCurrency,
    resolutionSource,
    confidence,
    note,
    locationLabel: locationLabel ?? preferredCountryLabel,
    locationSource,
    countryCode: receiptCountry?.code ?? geoCountry?.code ?? null,
    countryName: receiptCountry?.name ?? geoCountry?.name ?? null,
    coordinates: validCoords,
  };
}

export function formatWorldAmount(amount: number, currencyCode: string): string {
  const meta = getWorldCurrencyMeta(currencyCode);
  const abs = Math.abs(amount);
  const formatted = abs.toLocaleString('en-US', {
    minimumFractionDigits: meta.decimals,
    maximumFractionDigits: meta.decimals,
  });
  const prefix = meta.symbol.length > 1 && /[A-Za-z]$/.test(meta.symbol)
    ? `${meta.symbol} `
    : meta.symbol;
  return amount < 0 ? `-${prefix}${formatted}` : `${prefix}${formatted}`;
}

export function convertRawAmountByRate(
  amount: number,
  rate: number,
  targetCurrency: CurrencyCode,
): number {
  const { decimals } = CURRENCIES[targetCurrency];
  const factor = decimals === 0 ? 1 : 100;
  return Math.round(amount * rate * factor) / factor;
}
