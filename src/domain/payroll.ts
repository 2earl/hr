export type Currency = 'TRY' | 'EUR' | 'USD' | 'GBP';

export const CURRENCIES: readonly Currency[] = ['TRY', 'EUR', 'USD', 'GBP'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MONTH_RE = /^\d{4}-\d{2}$/;

export interface CompensationInput {
  currency: Currency;
  monthly_amount: number;
  payment_day: number;
  effective_from: string;
}

export function validateCompensationInput(
  raw: Record<string, unknown>,
): { ok: true; data: CompensationInput } | { ok: false; error: string } {
  const currency = typeof raw.currency === 'string' ? raw.currency.toUpperCase() : 'TRY';
  const amount = raw.monthly_amount;
  const paymentDay = raw.payment_day ?? 1;
  const effectiveFrom = typeof raw.effective_from === 'string' ? raw.effective_from.trim() : '';

  if (!CURRENCIES.includes(currency as Currency)) return { ok: false, error: 'invalid_currency' };
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0 || amount > 10_000_000) {
    return { ok: false, error: 'invalid_monthly_amount' };
  }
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
      monthly_amount: Math.round(amount * 100) / 100,
      payment_day: paymentDay,
      effective_from: effectiveFrom,
    },
  };
}

export function isValidMonth(month: string): boolean {
  return MONTH_RE.test(month);
}

export interface PayrollPersonSummary {
  person_id: string;
  full_name: string;
  employment_type: string;
  currency: Currency;
  base_amount: number;
  paid_leave_days: number;
  unpaid_leave_days: number;
  net_payable: number;
  payment_day: number;
  /** Zero riba / compounding penalties by design. */
  riba_or_late_fee: 0;
}

export function buildMonthlyPayrollSummary(input: {
  month: string;
  people: {
    id: string;
    full_name: string;
    employment_type: string;
  }[];
  terms: {
    person_id: string;
    currency: Currency;
    monthly_amount: number;
    payment_day: number;
    effective_from: string;
  }[];
  approvedLeaves: {
    person_id: string;
    leave_type: string;
    days: number;
  }[];
}): {
  month: string;
  entries: PayrollPersonSummary[];
  totals_by_currency: Record<string, number>;
} {
  const monthEnd = `${input.month}-31`;
  const termByPerson = new Map<
    string,
    { currency: Currency; monthly_amount: number; payment_day: number; effective_from: string }
  >();

  for (const term of input.terms) {
    if (term.effective_from > monthEnd) continue;
    const prev = termByPerson.get(term.person_id);
    if (!prev || term.effective_from > prev.effective_from) {
      termByPerson.set(term.person_id, term);
    }
  }

  const paidByPerson = new Map<string, number>();
  const unpaidByPerson = new Map<string, number>();
  for (const lr of input.approvedLeaves) {
    if (lr.leave_type === 'unpaid') {
      unpaidByPerson.set(lr.person_id, (unpaidByPerson.get(lr.person_id) ?? 0) + lr.days);
    } else {
      paidByPerson.set(lr.person_id, (paidByPerson.get(lr.person_id) ?? 0) + lr.days);
    }
  }

  const entries: PayrollPersonSummary[] = [];
  const totals: Record<string, number> = {};

  for (const p of input.people) {
    const term = termByPerson.get(p.id);
    if (!term) continue;
    const paidDays = paidByPerson.get(p.id) ?? 0;
    const unpaidDays = unpaidByPerson.get(p.id) ?? 0;
    const dailyRate = term.monthly_amount / 30;
    const deduction = Math.min(term.monthly_amount, unpaidDays * dailyRate);
    const net = Math.round((term.monthly_amount - deduction) * 100) / 100;

    entries.push({
      person_id: p.id,
      full_name: p.full_name,
      employment_type: p.employment_type,
      currency: term.currency,
      base_amount: term.monthly_amount,
      paid_leave_days: paidDays,
      unpaid_leave_days: unpaidDays,
      net_payable: net,
      payment_day: term.payment_day,
      riba_or_late_fee: 0,
    });
    totals[term.currency] = Math.round(((totals[term.currency] ?? 0) + net) * 100) / 100;
  }

  return { month: input.month, entries, totals_by_currency: totals };
}
