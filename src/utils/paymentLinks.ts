import type {
  CurrencyCode,
  Friend,
  FriendPaymentHandles,
  PaymentHandleProvider,
} from '../types/trip.ts';
import { formatMinorUnitsInput } from './currency.ts';

export const PAYMENT_HANDLE_PROVIDERS: readonly PaymentHandleProvider[] = [
  'venmo',
  'paypal',
  'cashapp',
  'zelle',
  'upi',
] as const;

export interface PaymentProviderMeta {
  id: PaymentHandleProvider;
  label: string;
  placeholder: string;
  hint: string;
  settlementMethod: string;
  supportsDirectUrl: boolean;
}

export const PAYMENT_PROVIDER_META: Record<PaymentHandleProvider, PaymentProviderMeta> = {
  venmo: {
    id: 'venmo',
    label: 'Venmo',
    placeholder: '@username',
    hint: 'Venmo username',
    settlementMethod: 'Venmo',
    supportsDirectUrl: true,
  },
  paypal: {
    id: 'paypal',
    label: 'PayPal',
    placeholder: 'username',
    hint: 'PayPal.me handle',
    settlementMethod: 'PayPal',
    supportsDirectUrl: true,
  },
  cashapp: {
    id: 'cashapp',
    label: 'Cash App',
    placeholder: '$cashtag',
    hint: 'Cash App $cashtag',
    settlementMethod: 'Cash App',
    supportsDirectUrl: true,
  },
  zelle: {
    id: 'zelle',
    label: 'Zelle',
    placeholder: 'email or phone',
    hint: 'Zelle email or phone',
    settlementMethod: 'Zelle',
    supportsDirectUrl: false,
  },
  upi: {
    id: 'upi',
    label: 'UPI',
    placeholder: 'name@bank',
    hint: 'UPI VPA address',
    settlementMethod: 'Bank Transfer',
    supportsDirectUrl: true,
  },
};

export interface BuiltPaymentLink {
  provider: PaymentHandleProvider;
  label: string;
  handle: string;
  displayHandle: string;
  url: string | null;
  qrPayload: string;
  canOpenExternal: boolean;
  settlementMethod: string;
}

export function sanitizePaymentHandle(
  provider: PaymentHandleProvider,
  raw: unknown,
): string | undefined {
  if (typeof raw !== 'string') return undefined;
  let value = raw.trim().replace(/[<>'"]/g, '').slice(0, 80);
  if (!value) return undefined;

  if (provider === 'venmo') {
    value = value.replace(/^https?:\/\/(?:www\.)?venmo\.com\/(?:u\/)?/i, '');
    value = value.replace(/^@+/, '').split(/[/?#]/)[0]?.trim() ?? '';
    if (!/^[a-zA-Z0-9._-]{2,40}$/.test(value)) return undefined;
    return value;
  }

  if (provider === 'paypal') {
    value = value.replace(/^https?:\/\/(?:www\.)?paypal\.me\//i, '');
    value = value.replace(/^@+/, '').split(/[/?#]/)[0]?.trim() ?? '';
    if (!/^[a-zA-Z0-9._-]{2,40}$/.test(value)) return undefined;
    return value;
  }

  if (provider === 'cashapp') {
    value = value.replace(/^https?:\/\/(?:www\.)?cash\.app\/\$?/i, '');
    value = value.replace(/^\$+/, '').split(/[/?#]/)[0]?.trim() ?? '';
    if (!/^[a-zA-Z0-9._-]{1,32}$/.test(value)) return undefined;
    return value;
  }

  if (provider === 'upi') {
    value = value.replace(/\s+/g, '');
    if (!/^[a-zA-Z0-9._-]{2,64}@[a-zA-Z0-9.-]{2,32}$/.test(value)) {
      return undefined;
    }
    return value;
  }

  // Zelle accepts email, phone number, or short recipient identifier
  value = value.replace(/\s+/g, ' ').trim();
  if (value.length < 3 || value.length > 80) return undefined;
  if (/^javascript:/i.test(value) || /^data:/i.test(value)) return undefined;
  return value;
}

export function normalizeFriendPaymentHandles(
  raw: unknown,
): FriendPaymentHandles | undefined {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return undefined;
  const record = raw as Record<string, unknown>;
  const cleaned: FriendPaymentHandles = {};
  let count = 0;

  for (const provider of PAYMENT_HANDLE_PROVIDERS) {
    const sanitized = sanitizePaymentHandle(provider, record[provider]);
    if (sanitized) {
      cleaned[provider] = sanitized;
      count += 1;
    }
  }

  return count > 0 ? cleaned : undefined;
}

export function formatDisplayHandle(
  provider: PaymentHandleProvider,
  handle: string,
): string {
  if (provider === 'venmo') return `@${handle}`;
  if (provider === 'cashapp') return `$${handle}`;
  if (provider === 'paypal') return `paypal.me/${handle}`;
  return handle;
}

export function hasAnyPaymentHandle(
  friend?: Pick<Friend, 'paymentHandles'> | null,
): boolean {
  if (!friend?.paymentHandles) return false;
  return PAYMENT_HANDLE_PROVIDERS.some((p) => Boolean(friend.paymentHandles?.[p]));
}

export function formatCompactHandlesSummary(
  friend?: Pick<Friend, 'paymentHandles'> | null,
): string {
  if (!friend?.paymentHandles) return '';
  const parts: string[] = [];
  for (const provider of PAYMENT_HANDLE_PROVIDERS) {
    const handle = friend.paymentHandles[provider];
    if (!handle) continue;
    parts.push(`${PAYMENT_PROVIDER_META[provider].label} ${formatDisplayHandle(provider, handle)}`);
  }
  return parts.join(' · ');
}

export function buildPaymentLinksForTransfer(input: {
  recipient?: Pick<Friend, 'name' | 'paymentHandles'> | null;
  amountMinor: number;
  currency: CurrencyCode;
  note?: string;
}): BuiltPaymentLink[] {
  const { recipient, amountMinor, currency, note } = input;
  const normalized = normalizeFriendPaymentHandles(recipient?.paymentHandles);
  if (!normalized || amountMinor <= 0) return [];

  const amountStr = formatMinorUnitsInput(amountMinor, currency);
  const safeNote = (note?.trim() || 'Wayfare Split settlement').slice(0, 80);
  const recipientName = (recipient?.name?.trim() || 'Traveler').slice(0, 60);

  const links: BuiltPaymentLink[] = [];

  for (const provider of PAYMENT_HANDLE_PROVIDERS) {
    const handle = normalized[provider];
    if (!handle) continue;

    const meta = PAYMENT_PROVIDER_META[provider];
    const displayHandle = formatDisplayHandle(provider, handle);

    if (provider === 'venmo') {
      const url = `https://venmo.com/${encodeURIComponent(handle)}?txn=pay&amount=${encodeURIComponent(amountStr)}&note=${encodeURIComponent(safeNote)}`;
      links.push({
        provider,
        label: meta.label,
        handle,
        displayHandle,
        url,
        qrPayload: url,
        canOpenExternal: true,
        settlementMethod: meta.settlementMethod,
      });
    } else if (provider === 'paypal') {
      const url = `https://paypal.me/${encodeURIComponent(handle)}/${encodeURIComponent(`${amountStr}${currency}`)}`;
      links.push({
        provider,
        label: meta.label,
        handle,
        displayHandle,
        url,
        qrPayload: url,
        canOpenExternal: true,
        settlementMethod: meta.settlementMethod,
      });
    } else if (provider === 'cashapp') {
      const url = `https://cash.app/$${encodeURIComponent(handle)}/${encodeURIComponent(amountStr)}`;
      links.push({
        provider,
        label: meta.label,
        handle,
        displayHandle,
        url,
        qrPayload: url,
        canOpenExternal: true,
        settlementMethod: meta.settlementMethod,
      });
    } else if (provider === 'upi') {
      const url = `upi://pay?pa=${encodeURIComponent(handle)}&pn=${encodeURIComponent(recipientName)}&am=${encodeURIComponent(amountStr)}&cu=${encodeURIComponent(currency)}&tn=${encodeURIComponent(safeNote)}`;
      links.push({
        provider,
        label: meta.label,
        handle,
        displayHandle,
        url,
        qrPayload: url,
        canOpenExternal: true,
        settlementMethod: meta.settlementMethod,
      });
    } else {
      links.push({
        provider,
        label: meta.label,
        handle,
        displayHandle,
        url: null,
        qrPayload: handle,
        canOpenExternal: false,
        settlementMethod: meta.settlementMethod,
      });
    }
  }

  return links;
}

export function buildPaymentReminderMessage(input: {
  fromName: string;
  toName: string;
  amountMinor: number;
  currency: CurrencyCode;
  tripName?: string;
  recipient?: Pick<Friend, 'name' | 'paymentHandles'> | null;
  formatAmount: (minor: number, currency: CurrencyCode) => string;
}): string {
  const { fromName, toName, amountMinor, currency, tripName, recipient, formatAmount } = input;
  const amountLabel = formatAmount(amountMinor, currency);
  const safeTrip = tripName?.trim();
  const intro = safeTrip
    ? `Hey ${fromName} — for our ${safeTrip}, your balance to settle is ${amountLabel} to ${toName}.`
    : `Hey ${fromName} — your balance to settle is ${amountLabel} to ${toName}.`;

  const handleSummary = formatCompactHandlesSummary(recipient);
  if (handleSummary) {
    return `${intro} You can send it via ${handleSummary}. Thanks!`;
  }
  return `${intro} Let me know once you send it and I'll mark it settled!`;
}

