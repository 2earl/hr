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
  /** Calendar days of unpaid leave in the month. */
  unpaid_leave_days: number;
  /** Days paid on the 30-day basis (30 for a full month). */
  payable_days: number;
  /** Unused annual leave paid out in the leaving month (included in the net). */
  leave_payout_days: number;
  leave_payout_minor: number;
  payment_day: number;
  /** Zero riba / compounding penalties by design. */
  riba_or_late_fee: 0;
}

/** Calendar days from `from` to `to`, both included (0 when `to` is earlier). */
function calendarDays(from: string, to: string): number {
  if (to < from) return 0;
  return (
    Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000) + 1
  );
}

function addDay(iso: string): string {
  return new Date(Date.parse(`${iso}T00:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
}

/**
 * The month's payroll summary, on the 30-day basis of Turkish payroll (İş Kanunu md. 49; SGK
 * prim günü), decided 2026-12-05:
 * - A full month is 30 payable days, whatever its length (28–31).
 * - Someone who starts during the month is paid for the calendar days from their first day to
 *   the month's end (never more than 30).
 * - Unpaid leave removes calendar days (weekends and holidays inside it included, as SGK
 *   "eksik gün"), never below zero.
 * - A raise or a new term during the month applies from its effective day: the payable days are
 *   shared out over the days each term was in force. Days before the first term are not paid.
 * - Someone leaving is paid to their last day (calendar days; 30 when they stay to the month's
 *   end), and in that month their unused annual leave at a thirtieth per day (md. 59).
 * Amounts are integer minor units; the month is rounded once, to the nearest minor unit.
 */
export function buildMonthlyPayrollSummary(input: {
  month: string;
  people: {
    id: string;
    full_name: string;
    employment_type: string;
    start_date?: string;
    end_date?: string | null;
  }[];
  terms: CompensationTerm[];
  approvedLeaves: ApprovedLeave[];
  holidayDates?: ReadonlySet<string>;
  /** Unused annual leave days, paid out in the month of the last day (İş Kanunu md. 59). */
  unusedAnnualLeave?: ReadonlyMap<string, number>;
}): {
  month: string;
  entries: PayrollPersonSummary[];
  totals_minor_by_currency: Record<string, number>;
  totals_by_currency: Record<string, number>;
} {
  const bounds = monthBounds(input.month);
  const holidays = input.holidayDates ?? new Set<string>();

  const termsByPerson = new Map<string, CompensationTerm[]>();
  for (const term of input.terms) {
    if (term.effective_from > bounds.last) continue;
    const list = termsByPerson.get(term.person_id) ?? [];
    list.push(term);
    termsByPerson.set(term.person_id, list);
  }
  for (const list of termsByPerson.values()) {
    list.sort((x, y) => (x.effective_from < y.effective_from ? -1 : 1));
  }
  const termOn = (list: CompensationTerm[], day: string) => {
    let found: CompensationTerm | undefined;
    for (const t of list) if (t.effective_from <= day) found = t;
    return found;
  };

  // Unpaid leave as calendar days inside the month.
  const unpaidDaysByPerson = new Map<string, Set<string>>();
  const paidByPerson = new Map<string, number>();
  for (const lr of input.approvedLeaves) {
    if (lr.leave_type === 'unpaid') {
      const from = lr.start_date > bounds.first ? lr.start_date : bounds.first;
      const to = lr.end_date < bounds.last ? lr.end_date : bounds.last;
      const set = unpaidDaysByPerson.get(lr.person_id) ?? new Set<string>();
      for (let d = from; d <= to; d = addDay(d)) set.add(d);
      unpaidDaysByPerson.set(lr.person_id, set);
      continue;
    }
    const days = leaveDaysInMonth(lr, bounds, holidays);
    if (days > 0) paidByPerson.set(lr.person_id, (paidByPerson.get(lr.person_id) ?? 0) + days);
  }

  const entries: PayrollPersonSummary[] = [];
  const totalsMinor: Record<string, number> = {};

  for (const p of input.people) {
    const list = termsByPerson.get(p.id);
    if (!list?.length) continue;
    const firstTerm = list[0]?.effective_from ?? bounds.first;
    // Employed and under a term: from the later of the start date and the first term.
    let from = bounds.first;
    if (p.start_date && p.start_date > from) from = p.start_date;
    if (firstTerm > from) from = firstTerm;
    if (from > bounds.last) continue;
    const to = p.end_date && p.end_date < bounds.last ? p.end_date : bounds.last;
    if (to < from) continue;
    const employedDays =
      to === bounds.last
        ? from === bounds.first
          ? 30
          : Math.min(30, calendarDays(from, bounds.last))
        : Math.min(30, calendarDays(from, to));
    const unpaid = unpaidDaysByPerson.get(p.id) ?? new Set<string>();
    let unpaidDays = 0;
    for (const d of unpaid) if (d >= from && d <= to) unpaidDays += 1;
    const payable = Math.max(0, employedDays - unpaidDays);

    // Share the payable days over the calendar days actually paid, at each day's term.
    const monthEndTerm = termOn(list, bounds.last) ?? list[list.length - 1];
    if (!monthEndTerm) continue;
    let numerator = 0;
    let paidCalendarDays = 0;
    for (let d = from; d <= to; d = addDay(d)) {
      if (unpaid.has(d)) continue;
      const t = termOn(list, d);
      const amount =
        t && t.currency === monthEndTerm.currency
          ? t.monthly_amount_minor
          : monthEndTerm.monthly_amount_minor;
      numerator += amount;
      paidCalendarDays += 1;
    }
    const base = monthEndTerm.monthly_amount_minor;
    const leaving = Boolean(p.end_date && p.end_date >= bounds.first && p.end_date <= bounds.last);
    const payoutDays = leaving ? Math.max(0, input.unusedAnnualLeave?.get(p.id) ?? 0) : 0;
    const lastTerm = termOn(list, to) ?? monthEndTerm;
    const leavePayout = Math.round((lastTerm.monthly_amount_minor * payoutDays) / 30);
    const net =
      (paidCalendarDays === 0 ? 0 : Math.round((numerator * payable) / (paidCalendarDays * 30))) +
      leavePayout;
    const paidDays = paidByPerson.get(p.id) ?? 0;
    const term = monthEndTerm;
    const payableDays = payable;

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
      payable_days: payableDays,
      leave_payout_days: payoutDays,
      leave_payout_minor: leavePayout,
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
