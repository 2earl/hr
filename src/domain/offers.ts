import { type Currency, validateCompensationInput } from './payroll';
import type { PeopleEmploymentType } from './types';

/**
 * Written offers (WP-43): what is offered is written down once, read by the candidate in full,
 * and accepted or declined by them — no verbal promises that drift. The offer holds the pay, the
 * start date, the way of working and what the organization promises in return.
 */
export const OFFER_STATUSES = ['sent', 'accepted', 'declined', 'withdrawn', 'expired'] as const;
export type OfferStatus = (typeof OFFER_STATUSES)[number];
const EMPLOYMENT: readonly PeopleEmploymentType[] = [
  'full_time',
  'part_time',
  'contractor',
  'intern',
];
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface OfferInput {
  employment_type: PeopleEmploymentType;
  start_date: string;
  currency: Currency;
  monthly_amount_minor: number;
  payment_day: number;
  promises: string;
  expires_on: string;
}

function addDays(iso: string, days: number): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/** An offer from a form or API body; `today` is `YYYY-MM-DD`. */
export function validateOfferInput(
  raw: Record<string, unknown>,
  today: string,
): { ok: true; data: OfferInput } | { ok: false; error: string } {
  const start = typeof raw.start_date === 'string' ? raw.start_date.trim() : '';
  if (!DATE_RE.test(start) || Number.isNaN(Date.parse(`${start}T00:00:00Z`))) {
    return { ok: false, error: 'invalid_start_date' };
  }
  if (start < today) return { ok: false, error: 'offer_start_in_past' };
  const employment = typeof raw.employment_type === 'string' ? raw.employment_type : '';
  if (!(EMPLOYMENT as readonly string[]).includes(employment)) {
    return { ok: false, error: 'invalid_employment_type' };
  }
  const amount =
    typeof raw.monthly_amount === 'string' ? Number(raw.monthly_amount) : raw.monthly_amount;
  const pay = validateCompensationInput({
    currency: raw.currency,
    monthly_amount: amount,
    ...(raw.monthly_amount_minor !== undefined
      ? { monthly_amount_minor: raw.monthly_amount_minor }
      : {}),
    payment_day: raw.payment_day === undefined ? 1 : Number(raw.payment_day),
    effective_from: start,
  });
  if (!pay.ok) return pay;
  if (pay.data.monthly_amount_minor <= 0) return { ok: false, error: 'invalid_monthly_amount' };
  const days = raw.expires_in_days === undefined ? 7 : Number(raw.expires_in_days);
  if (!Number.isInteger(days) || days < 3 || days > 30) {
    return { ok: false, error: 'invalid_expiry' };
  }
  const promises = typeof raw.promises === 'string' ? raw.promises.trim() : '';
  if (promises.length > 3000) return { ok: false, error: 'invalid_promises' };
  return {
    ok: true,
    data: {
      employment_type: employment as PeopleEmploymentType,
      start_date: start,
      currency: pay.data.currency,
      monthly_amount_minor: pay.data.monthly_amount_minor,
      payment_day: pay.data.payment_day,
      promises,
      expires_on: addDays(today, days),
    },
  };
}

/** Whether a candidate can still answer an offer on `today`. */
export function offerOpen(offer: { status: string; expires_on: string }, today: string): boolean {
  return offer.status === 'sent' && offer.expires_on >= today;
}

/** Money for people: grouped thousands, two decimals, in the reader's language. */
export function formatMoney(minor: number, currency: string, lang: 'tr' | 'en'): string {
  return new Intl.NumberFormat(lang === 'en' ? 'en-GB' : 'tr-TR', {
    style: 'currency',
    currency,
    minimumFractionDigits: 2,
  }).format(minor / 100);
}
