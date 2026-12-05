import { countWorkingLeaveDays } from './holidays';

export type Currency = 'TRY' | 'EUR' | 'USD' | 'GBP';

export const CURRENCIES: readonly Currency[] = ['TRY', 'EUR', 'USD', 'GBP'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** The largest monthly amount accepted, in major units (10 million). */
const MAX_MONTHLY_MAJOR = 10_000_000;

/**
 * Money is kept and computed in integer minor units (kuruş, cents, pence): no floating-point
 * drift in what a person is paid (WP-14). All four currencies have two decimal places.
 */
export interface CompensationInput {
  currency: Currency;
  monthly_amount_minor: number;
  payment_day: number;
  effective_from: string;
}

/** Major-unit amount (as a person writes it, e.g. 90000.5) to minor units, if exact. */
export function toMinorUnits(amount: number): number | null {
  if (!Number.isFinite(amount) || amount < 0 || amount > MAX_MONTHLY_MAJOR) return null;
  const minor = Math.round(amount * 100);
  // More than two decimal places is not an amount of money in these currencies.
  if (Math.abs(minor - amount * 100) > 1e-6) return null;
  return minor;
}

/** Minor units to major units for display (exact to two decimal places). */
export function toMajorUnits(minor: number): number {
  return minor / 100;
}

export function validateCompensationInput(
  raw: Record<string, unknown>,
): { ok: true; data: CompensationInput } | { ok: false; error: string } {
  const currency = typeof raw.currency === 'string' ? raw.currency.toUpperCase() : 'TRY';
  const paymentDay = raw.payment_day ?? 1;
  const effectiveFrom = typeof raw.effective_from === 'string' ? raw.effective_from.trim() : '';

  if (!CURRENCIES.includes(currency as Currency)) return { ok: false, error: 'invalid_currency' };

  // Either `monthly_amount_minor` (integer minor units) or `monthly_amount` (major units, at
  // most two decimal places).
  let minor: number | null = null;
  if (raw.monthly_amount_minor !== undefined) {
    const m = raw.monthly_amount_minor;
    if (
      typeof m === 'number' &&
      Number.isSafeInteger(m) &&
      m >= 0 &&
      m <= MAX_MONTHLY_MAJOR * 100
    ) {
      minor = m;
    }
  } else if (typeof raw.monthly_amount === 'number') {
    minor = toMinorUnits(raw.monthly_amount);
  }
  if (minor === null) return { ok: false, error: 'invalid_monthly_amount' };

  if (
    typeof paymentDay !== 'number' ||
    !Number.isInteger(paymentDay) ||
    paymentDay < 1 ||
    paymentDay > 28
  ) {
    return { ok: false, error: 'invalid_payment_day' };
  }
  if (!DATE_RE.test(effectiveFrom)) return { ok: false, error: 'invalid_effective_from' };

  return {
    ok: true,
    data: {
      currency: currency as Currency,
      monthly_amount_minor: minor,
      payment_day: paymentDay,
      effective_from: effectiveFrom,
    },
  };
}

export function isValidMonth(month: string): boolean {
  return MONTH_RE.test(month);
}

/** First and last calendar day of a `YYYY-MM` month. */
export function monthBounds(month: string): { first: string; last: string } {
  const m = MONTH_RE.exec(month);
  if (!m) throw new Error('invalid_month');
  const year = Number(m[1]);
  const mon = Number(m[2]);
  // Day 0 of the next month is the last day of this one.
  const lastDay = new Date(Date.UTC(year, mon, 0)).getUTCDate();
  return { first: `${month}-01`, last: `${month}-${String(lastDay).padStart(2, '0')}` };
}

export interface ApprovedLeave {
  person_id: string;
  leave_type: string;
  start_date: string;
  end_date: string;
  /** Working days approved for the whole request. */
  days: number;
}

/**
 * The approved leave days that fall in the month. A request inside the month counts as
 * approved. A request that crosses into another month counts only its working days inside this
 * month (weekends and the organization's holidays excluded), never more than were approved.
 */
export function leaveDaysInMonth(
  leave: ApprovedLeave,
  month: { first: string; last: string },
  holidayDates: ReadonlySet<string>,
): number {
  if (leave.end_date < month.first || leave.start_date > month.last) return 0;
  if (leave.start_date >= month.first && leave.end_date <= month.last) return leave.days;
  const from = leave.start_date > month.first ? leave.start_date : month.first;
  const to = leave.end_date < month.last ? leave.end_date : month.last;
  return Math.min(leave.days, countWorkingLeaveDays(from, to, holidayDates));
}

export interface CompensationTerm {
  person_id: string;
  currency: Currency;
  monthly_amount_minor: number;
  payment_day: number;
  effective_from: string;
}

export interface PayrollPersonSummary {
  person_id: string;
  full_name: string;
  employment_type: string;
  currency: Currency;
  base_amount_minor: number;
  net_payable_minor: number;
  /** Major units for display, derived from the minor-unit amounts. */
  base_amount: number;
  net_payable: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  payment_day: number;
  /** Zero riba / compounding penalties by design. */
  riba_or_late_fee: 0;
}

/**
 * The month's payroll summary. Unpaid leave is deducted at a thirtieth of the monthly amount
 * per day (the 30-day month used for Turkish payroll), rounded to the nearest minor unit, and
 * never more than the monthly amount.
 */
export function buildMonthlyPayrollSummary(input: {
  month: string;
  people: { id: string; full_name: string; employment_type: string }[];
  terms: CompensationTerm[];
  approvedLeaves: ApprovedLeave[];
  holidayDates?: ReadonlySet<string>;
}): {
  month: string;
  entries: PayrollPersonSummary[];
  totals_minor_by_currency: Record<string, number>;
  totals_by_currency: Record<string, number>;
} {
  const bounds = monthBounds(input.month);
  const holidays = input.holidayDates ?? new Set<string>();

  // The term in force for the month: the latest one effective by the month's last day.
  const termByPerson = new Map<string, CompensationTerm>();
  for (const term of input.terms) {
    if (term.effective_from > bounds.last) continue;
    const prev = termByPerson.get(term.person_id);
    if (!prev || term.effective_from > prev.effective_from) termByPerson.set(term.person_id, term);
  }

  const paidByPerson = new Map<string, number>();
  const unpaidByPerson = new Map<string, number>();
  for (const lr of input.approvedLeaves) {
    const days = leaveDaysInMonth(lr, bounds, holidays);
    if (days <= 0) continue;
    const into = lr.leave_type === 'unpaid' ? unpaidByPerson : paidByPerson;
    into.set(lr.person_id, (into.get(lr.person_id) ?? 0) + days);
  }

  const entries: PayrollPersonSummary[] = [];
  const totalsMinor: Record<string, number> = {};

  for (const p of input.people) {
    const term = termByPerson.get(p.id);
    if (!term) continue;
    const base = term.monthly_amount_minor;
    const paidDays = paidByPerson.get(p.id) ?? 0;
    const unpaidDays = unpaidByPerson.get(p.id) ?? 0;
    const deduction = Math.min(base, Math.round((base * unpaidDays) / 30));
    const net = base - deduction;

    entries.push({
      person_id: p.id,
      full_name: p.full_name,
      employment_type: p.employment_type,
      currency: term.currency,
      base_amount_minor: base,
      net_payable_minor: net,
      base_amount: toMajorUnits(base),
      net_payable: toMajorUnits(net),
      paid_leave_days: paidDays,
      unpaid_leave_days: unpaidDays,
      payment_day: term.payment_day,
      riba_or_late_fee: 0,
    });
    totalsMinor[term.currency] = (totalsMinor[term.currency] ?? 0) + net;
  }

  const totals: Record<string, number> = {};
  for (const [currency, minor] of Object.entries(totalsMinor)) {
    totals[currency] = toMajorUnits(minor);
  }

  return {
    month: input.month,
    entries,
    totals_minor_by_currency: totalsMinor,
    totals_by_currency: totals,
  };
}
