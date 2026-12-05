import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { buildMonthlyPayrollSummary } from '../src/domain/payroll';
import { buildDigests } from '../src/domain/digest';
import { runDailyUpkeep, sendDailyDigests } from '../src/upkeep';

/** WP-37 leaving, WP-38 the weekday email, WP-39 the full export. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(a: string): Promise<void>;
};
const mail = (env as unknown as { MAIL_RELAY: Fetcher }).MAIL_RELAY;
const sent = async () =>
  (await (await mail.fetch('https://mail.test/__sent')).json()) as {
    to: string;
    subject: string;
    text: string;
  }[];

const ORG = 'org_leave';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined && method === 'POST' ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const now = Math.floor(Date.now() / 1000);
const iso = (days: number) => new Date((now + days * 86_400) * 1000).toISOString().slice(0, 10);

let mehmet = '';
let ayse = '';

beforeEach(async () => {
  await login.testReset();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM calendar_feeds; DELETE FROM console_sessions; DELETE FROM amanah_covenants; DELETE FROM shura_checkins; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Veda A.Ş.', slug: 'veda' });
  const add = async (body: Record<string, unknown>) =>
    ((await (await call(ADMIN, `/v1/orgs/${ORG}/people`, body)).json()) as { id: string }).id;
  mehmet = await add({
    full_name: 'Mehmet Demir',
    email: 'mehmet@veda.com',
    start_date: '2024-01-01',
    user_id: 'usr_admin',
  });
  ayse = await add({
    full_name: 'Ayşe Kaya',
    email: 'ayse@veda.com',
    start_date: iso(-28),
    user_id: 'usr_ayse',
    manager_id: mehmet,
  });
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
});

describe('leaving', () => {
  it('starts with a last day and a reason category, adds leaving tasks, and can be undone', async () => {
    expect(
      (
        await call(ADMIN, `/v1/orgs/${ORG}/people/${ayse}/offboarding`, {
          end_date: iso(20),
          reason: 'gossip',
        })
      ).status,
    ).toBe(422);
    expect(
      (
        await call(ADMIN, `/v1/orgs/${ORG}/people/${ayse}/offboarding`, {
          end_date: '2020-01-01',
          reason: 'resignation',
        })
      ).status,
    ).toBe(422);
    const res = await call(ADMIN, `/v1/orgs/${ORG}/people/${ayse}/offboarding`, {
      end_date: iso(20),
      reason: 'resignation',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'offboarding', reason: 'resignation' });
    const tasks = await env.DB.prepare(
      "SELECT title FROM onboarding_tasks WHERE person_id = ? AND phase = 'offboarding'",
    )
      .bind(ayse)
      .all<{ title: string }>();
    expect(tasks.results.map((t) => t.title).join(' ')).toContain('Çalışma belgesi');

    const cookie = await consoleCookie('usr_admin', ORG);
    const page = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=people&person=${ayse}`, {
        headers: { cookie },
      })
    ).text();
    expect(page).toContain('Ayrılış görevleri');
    const cert = await exports.default.fetch(
      `https://hr.2earl.com/app/people/${ayse}/certificate`,
      { headers: { cookie } },
    );
    expect(cert.status).toBe(200);
    const certHtml = await cert.text();
    expect(certHtml).toContain('ÇALIŞMA BELGESİ');
    expect(certHtml).toContain('Ayşe Kaya');
    expect(certHtml).not.toContain('İstifa'); // never why

    expect(
      (await call(ADMIN, `/v1/orgs/${ORG}/people/${ayse}/offboarding`, {}, 'DELETE')).status,
    ).toBe(200);
    const after = await env.DB.prepare('SELECT status, end_date FROM people WHERE id = ?')
      .bind(ayse)
      .first();
    expect(after).toEqual({ status: 'active', end_date: null });
  });

  it('closes the record after the last day and stops the calendar link', async () => {
    await call(ADMIN, `/v1/orgs/${ORG}/people/${ayse}/offboarding`, {
      end_date: iso(1),
      reason: 'end_of_contract',
    });
    await env.DB.prepare(
      "INSERT INTO calendar_feeds (id, org_id, person_id, user_id, token_hash, created_at) VALUES ('cal_1', ?, ?, 'usr_ayse', 'h', 1)",
    )
      .bind(ORG, ayse)
      .run();
    await runDailyUpkeep(env, now + 3 * 86_400);
    expect(
      await env.DB.prepare('SELECT status FROM people WHERE id = ?').bind(ayse).first(),
    ).toEqual({ status: 'terminated' });
    expect(await env.DB.prepare('SELECT COUNT(*) AS n FROM calendar_feeds').first()).toEqual({
      n: 0,
    });
  });

  it('pays a leaver to their last day, plus unused annual leave at a thirtieth per day', () => {
    const entry = buildMonthlyPayrollSummary({
      month: '2027-04',
      people: [
        {
          id: 'a',
          full_name: 'A',
          employment_type: 'full_time',
          start_date: '2025-01-01',
          end_date: '2027-04-10',
        },
      ],
      terms: [
        {
          person_id: 'a',
          currency: 'TRY',
          monthly_amount_minor: 30_000_00,
          payment_day: 1,
          effective_from: '2025-01-01',
        },
      ],
      approvedLeaves: [],
      unusedAnnualLeave: new Map([['a', 5]]),
    }).entries[0];
    expect(entry?.payable_days).toBe(10);
    expect(entry?.leave_payout_days).toBe(5);
    expect(entry?.net_payable_minor).toBe(10_000_00 + 5_000_00);
  });
});

describe('the weekday email', () => {
  it('lists what each person owes others, only when something is owed', () => {
    const digests = buildDigests({
      today: '2027-03-10',
      people: [
        {
          id: 'm',
          user_id: 'u_m',
          email: 'm@x',
          full_name: 'Mehmet',
          manager_id: null,
          start_date: '2020-01-01',
          status: 'active',
          digest_opt_out: 0,
        },
        {
          id: 'a',
          user_id: 'u_a',
          email: 'a@x',
          full_name: 'Ayşe',
          manager_id: 'm',
          start_date: '2027-02-08',
          status: 'active',
          digest_opt_out: 0,
        },
        {
          id: 'z',
          user_id: 'u_z',
          email: 'z@x',
          full_name: 'Zeki',
          manager_id: null,
          start_date: '2020-01-01',
          status: 'active',
          digest_opt_out: 1,
        },
      ],
      jobs: [
        { id: 'j1', title: 'Muhasebeci', created_by: 'u_m', hiring_manager_id: null },
        { id: 'j2', title: 'Tasarımcı', created_by: 'u_z', hiring_manager_id: null },
      ],
      lateCandidates: [
        { job_id: 'j1', count: 2 },
        { job_id: 'j2', count: 1 },
      ],
      pendingLeave: [{ person_id: 'a' }],
      checkinsRecorded: new Set(),
      covenants: [{ person_id: 'a', manager_ack: false, person_ack: false }],
    });
    expect(digests.get('m')?.map((i) => i.kind)).toEqual([
      'late_candidates',
      'leave_to_decide',
      'checkin_due',
      'covenant_for_report',
    ]);
    expect(digests.get('a')).toEqual([{ kind: 'covenant_to_accept' }]);
    expect(digests.has('z')).toBe(false); // turned off
  });

  it('sends it, and the person can turn it off', async () => {
    const policy = await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
      .bind(ORG)
      .first<{ id: string }>();
    await env.DB.prepare(
      "INSERT INTO leave_requests (id, org_id, person_id, policy_id, start_date, end_date, days, status, reason, created_at, updated_at) VALUES ('lr1', ?, ?, ?, '2027-05-03', '2027-05-04', 2, 'pending', 'özel', 1, 1)",
    )
      .bind(ORG, ayse, policy?.id)
      .run();
    expect(await sendDailyDigests(env, now)).toBe(1);
    const box = await sent();
    expect(box[0]?.to).toBe('mehmet@veda.com');
    expect(box[0]?.text).toContain('Ayşe Kaya');
    expect(box[0]?.text).not.toContain('özel');

    expect((await call(ADMIN, `/v1/orgs/${ORG}/me/digest`, { enabled: false })).status).toBe(200);
    await mail.fetch('https://mail.test/__reset', { method: 'POST' });
    expect(await sendDailyDigests(env, now)).toBe(0);
  });
});

describe('the full export', () => {
  it('gives admins every record after a strong sign-in, without secrets, and audits it', async () => {
    expect(
      (await call(`Bearer w:usr_admin:${ORG}:hr:console`, `/v1/orgs/${ORG}/export`)).status,
    ).toBe(403);
    const res = await call(ADMIN, `/v1/orgs/${ORG}/export`);
    expect(res.status).toBe(200);
    expect(res.headers.get('content-disposition')).toContain('attachment');
    const data = (await res.json()) as Record<string, unknown[]>;
    expect(data.people).toHaveLength(2);
    expect(Object.keys(data)).toContain('audit_log');
    expect(JSON.stringify(data)).not.toContain('status_token_hash');
    const audit = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM audit_logs WHERE org_id = ? AND action = 'org.exported'",
    )
      .bind(ORG)
      .first();
    expect(audit).toEqual({ n: 1 });
    await login.testDeny('hr:org.admin');
    expect((await call(ADMIN, `/v1/orgs/${ORG}/export`)).status).toBe(403);
  });
});
