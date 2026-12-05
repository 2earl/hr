import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  buildMonthlyPayrollSummary,
  leaveDaysInMonth,
  monthBounds,
  toMinorUnits,
  validateCompensationInput,
} from '../src/domain/payroll';

/** WP-14: what a person is paid is exact to the minor unit, and leave counts in its own month. */

describe('payroll rules', () => {
  it('keeps money in exact minor units', () => {
    expect(toMinorUnits(90000.07)).toBe(9_000_007);
    expect(toMinorUnits(0.29)).toBe(29);
    expect(toMinorUnits(10.005)).toBeNull();
    expect(toMinorUnits(-1)).toBeNull();
    expect(
      validateCompensationInput({ monthly_amount: 1.234, effective_from: '2026-12-01' }),
    ).toEqual({ ok: false, error: 'invalid_monthly_amount' });
    expect(
      validateCompensationInput({ monthly_amount_minor: 1.5, effective_from: '2026-12-01' }),
    ).toEqual({ ok: false, error: 'invalid_monthly_amount' });
    const ok = validateCompensationInput({
      monthly_amount_minor: 12_345,
      currency: 'eur',
      effective_from: '2026-12-01',
    });
    expect(ok).toEqual({
      ok: true,
      data: {
        currency: 'EUR',
        monthly_amount_minor: 12_345,
        payment_day: 1,
        effective_from: '2026-12-01',
      },
    });
  });

  it('knows how long each month is', () => {
    expect(monthBounds('2026-02')).toEqual({ first: '2026-02-01', last: '2026-02-28' });
    expect(monthBounds('2028-02').last).toBe('2028-02-29');
    expect(monthBounds('2026-12').last).toBe('2026-12-31');
    expect(() => monthBounds('2026-13')).toThrow();
  });

  it('counts leave that crosses months only where it falls', () => {
    // Mon 28 Dec 2026 – Tue 5 Jan 2027, 1 Jan a holiday: 4 working days in December, 2 in January.
    const leave = {
      person_id: 'p',
      leave_type: 'annual',
      start_date: '2026-12-28',
      end_date: '2027-01-05',
      days: 6,
    };
    const holidays = new Set(['2027-01-01']);
    expect(leaveDaysInMonth(leave, monthBounds('2026-12'), holidays)).toBe(4);
    expect(leaveDaysInMonth(leave, monthBounds('2027-01'), holidays)).toBe(2);
    expect(leaveDaysInMonth(leave, monthBounds('2027-02'), holidays)).toBe(0);
    // Inside one month, the approved count stands.
    expect(
      leaveDaysInMonth(
        { ...leave, start_date: '2026-12-10', end_date: '2026-12-12', days: 3 },
        monthBounds('2026-12'),
        holidays,
      ),
    ).toBe(3);
  });

  it('deducts unpaid leave at a thirtieth per day, rounded to the minor unit', () => {
    const summary = buildMonthlyPayrollSummary({
      month: '2026-12',
      people: [
        { id: 'a', full_name: 'A', employment_type: 'full_time' },
        { id: 'b', full_name: 'B', employment_type: 'full_time' },
        { id: 'c', full_name: 'C', employment_type: 'full_time' },
      ],
      terms: ['a', 'b', 'c'].map((person_id) => ({
        person_id,
        currency: 'TRY' as const,
        monthly_amount_minor: 3_333_333,
        payment_day: 1,
        effective_from: '2026-01-01',
      })),
      approvedLeaves: [
        {
          person_id: 'a',
          leave_type: 'unpaid',
          start_date: '2026-12-14',
          end_date: '2026-12-14',
          days: 1,
        },
      ],
    });
    const a = summary.entries.find((e) => e.person_id === 'a');
    // 33,333.33 / 30 = 1,111.111 → 1,111.11
    expect(a?.net_payable_minor).toBe(3_333_333 - 111_111);
    expect(a?.net_payable).toBe(32222.22);
    expect(summary.totals_minor_by_currency['TRY']).toBe(3 * 3_333_333 - 111_111);
    expect(summary.totals_by_currency['TRY']).toBe(98888.88);
  });

  it('never deducts more than the month', () => {
    const summary = buildMonthlyPayrollSummary({
      month: '2026-12',
      people: [{ id: 'a', full_name: 'A', employment_type: 'full_time' }],
      terms: [
        {
          person_id: 'a',
          currency: 'EUR',
          monthly_amount_minor: 100_00,
          payment_day: 1,
          effective_from: '2026-01-01',
        },
      ],
      approvedLeaves: [
        {
          person_id: 'a',
          leave_type: 'unpaid',
          start_date: '2026-12-01',
          end_date: '2026-12-31',
          days: 40,
        },
      ],
    });
    expect(summary.entries[0]?.net_payable_minor).toBe(0);
  });
});

describe('the 30-day basis', () => {
  const term = (amount: number, from: string) => ({
    person_id: 'a',
    currency: 'TRY' as const,
    monthly_amount_minor: amount,
    payment_day: 1,
    effective_from: from,
  });
  const run = (
    month: string,
    start: string,
    terms: ReturnType<typeof term>[],
    unpaid?: [string, string],
  ) =>
    buildMonthlyPayrollSummary({
      month,
      people: [{ id: 'a', full_name: 'A', employment_type: 'full_time', start_date: start }],
      terms,
      approvedLeaves: unpaid
        ? [
            {
              person_id: 'a',
              leave_type: 'unpaid',
              start_date: unpaid[0],
              end_date: unpaid[1],
              days: 1,
            },
          ]
        : [],
    }).entries[0];

  it('pays a full month as 30 days in February and in 31-day months', () => {
    expect(run('2027-02', '2026-01-01', [term(30_000_00, '2026-01-01')])?.net_payable_minor).toBe(
      30_000_00,
    );
    expect(run('2026-12', '2026-01-01', [term(30_000_00, '2026-01-01')])?.payable_days).toBe(30);
  });

  it('pays a mid-month joiner the calendar days to the month’s end', () => {
    const dec = run('2026-12', '2026-12-15', [term(30_000_00, '2026-01-01')]);
    expect(dec?.payable_days).toBe(17);
    expect(dec?.net_payable_minor).toBe(17_000_00);
    expect(run('2027-02', '2027-02-15', [term(30_000_00, '2027-01-01')])?.payable_days).toBe(14);
    expect(run('2027-01', '2027-02-01', [term(30_000_00, '2027-01-01')])).toBeUndefined();
  });

  it('applies a raise from its effective day', () => {
    // 1–15 April at 30,000; 16–30 April at 36,000: 15,000 + 18,000.
    const april = run('2027-04', '2026-01-01', [
      term(30_000_00, '2026-01-01'),
      term(36_000_00, '2027-04-16'),
    ]);
    expect(april?.net_payable_minor).toBe(33_000_00);
    expect(april?.base_amount_minor).toBe(36_000_00);
    // A first term mid-month pays from its day only.
    expect(run('2027-04', '2026-01-01', [term(30_000_00, '2027-04-21')])?.net_payable_minor).toBe(
      10_000_00,
    );
  });

  it('deducts unpaid leave as calendar days, after a mid-month start too', () => {
    const r = run(
      '2027-04',
      '2027-04-11',
      [term(30_000_00, '2026-01-01')],
      ['2027-04-01', '2027-04-14'],
    );
    // Employed 11–30 April = 20 days; unpaid 11–14 = 4 days → 16 days.
    expect(r?.payable_days).toBe(16);
    expect(r?.net_payable_minor).toBe(16_000_00);
  });
});

describe('payroll API', () => {
  const token = 'Bearer t:usr_admin:org_pay:hr:console';
  const call = (path: string, body?: unknown) =>
    exports.default.fetch(`https://hr.2earl.com/v1/orgs/org_pay${path}`, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { authorization: token, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });

  beforeEach(async () => {
    await (env.AUTHZ as unknown as { testReset(): Promise<void> }).testReset();
    await env.DB.exec(
      'DELETE FROM compensation_terms; DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs;',
    );
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: token, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'org_pay', name: 'Pay Org', slug: 'pay-org' }),
    });
  });

  it('stores minor units and splits a leave across months', async () => {
    const person = (await (
      await call('/people', {
        full_name: 'Ali Veli',
        email: 'ali@pay.org',
        start_date: '2026-01-01',
      })
    ).json()) as { id: string };

    const comp = await call(`/people/${person.id}/compensation`, {
      currency: 'TRY',
      monthly_amount: 33333.33,
      effective_from: '2026-01-01',
    });
    expect(comp.status).toBe(201);
    expect(await comp.json()).toMatchObject({ monthly_amount_minor: 3_333_333 });
    const row = await env.DB.prepare(
      'SELECT monthly_amount_minor, typeof(monthly_amount_minor) AS t FROM compensation_terms',
    ).first<{ monthly_amount_minor: number; t: string }>();
    expect(row).toEqual({ monthly_amount_minor: 3_333_333, t: 'integer' });

    expect(
      (
        await call(`/people/${person.id}/compensation`, {
          monthly_amount: 1.001,
          effective_from: '2026-01-01',
        })
      ).status,
    ).toBe(422);

    const policy = (await (
      await call('/leave/policies', { name: 'Unpaid', leave_type: 'unpaid', annual_days: 30 })
    ).json()) as { id: string };
    await env.DB.prepare(
      `INSERT INTO leave_requests (id, org_id, person_id, policy_id, start_date, end_date, days, reason, status, created_at, updated_at)
       VALUES ('lr_x', 'org_pay', ?, ?, '2026-12-28', '2027-01-05', 6, '', 'approved', 0, 0)`,
    )
      .bind(person.id, policy.id)
      .run();
    await env.DB.prepare(
      "INSERT OR IGNORE INTO org_holidays (id, org_id, date, name, kind, created_at) VALUES ('h1', 'org_pay', '2027-01-01', 'Yılbaşı', 'national', 0)",
    ).run();

    const dec = (await (await call('/payroll/summary?month=2026-12')).json()) as {
      entries: { unpaid_leave_days: number; net_payable_minor: number }[];
    };
    const jan = (await (await call('/payroll/summary?month=2027-01')).json()) as typeof dec;
    expect(dec.entries[0]?.unpaid_leave_days).toBe(4);
    // Calendar days (SGK eksik gün): 1–5 January, holiday and weekend inside included.
    expect(jan.entries[0]?.unpaid_leave_days).toBe(5);
    expect(jan.entries[0]?.net_payable_minor).toBe(Math.round((3_333_333 * 25) / 30));
    expect(dec.entries[0]?.net_payable_minor).toBe(3_333_333 - 444_444);

    expect((await call('/payroll/summary?month=2026-13')).status).toBe(422);
  });
});
