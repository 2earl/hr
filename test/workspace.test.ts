import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';

/** The redesigned console: Today, hiring board, team calendar, settings, audit. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};
const ORG = 'org_ws';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const page = async (cookie: string, q: string) =>
  exports.default.fetch(`https://hr.2earl.com/app${q}`, { headers: { cookie } });
const isoDay = (n: number) => new Date(Date.now() + n * 86_400_000).toISOString().slice(0, 10);
const nextWeekday = (n: number) => {
  const d = new Date(Date.now() + n * 86_400_000);
  while (d.getUTCDay() === 0 || d.getUTCDay() === 6) d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};

let ayse: string;
let mehmet: string;

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs; DELETE FROM rate_limits;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Çalışma A.Ş.', slug: 'calisma' });
  const add = async (body: Record<string, unknown>) =>
    ((await (await call(ADMIN, `/v1/orgs/${ORG}/people`, body)).json()) as { id: string }).id;
  mehmet = await add({
    full_name: 'Mehmet',
    email: 'm@w.org',
    start_date: '2024-01-01',
    user_id: 'usr_mehmet',
  });
  ayse = await add({
    full_name: 'Ayşe Kaya',
    email: 'a@w.org',
    start_date: isoDay(-31),
    user_id: 'usr_ayse',
    manager_id: mehmet,
  });
});

describe('Today', () => {
  it('opens by default and lists what the reader owes: their reports’ leave and check-ins', async () => {
    const policy = (await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
      .bind(ORG)
      .first<{ id: string }>())!.id;
    const leaveDay = nextWeekday(3);
    await call(`Bearer t:usr_ayse:${ORG}:hr:console`, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: ayse,
      policy_id: policy,
      start_date: leaveDay,
      end_date: leaveDay,
      reason: 'Özel bir sebep',
    });
    await login.testDeny('hr:people.write');
    const html = await (await page(await consoleCookie('usr_mehmet', ORG), '')).text();
    expect(html).toContain('Sizi bekleyenler');
    expect(html).toContain('Ayşe Kaya izin istiyor');
    expect(html).toContain('Ayşe Kaya ile 30. gün istişaresi');
    expect(html).toContain('aria-current="page"');
  });

  it('shows a colleague neither the leave nor its reason', async () => {
    const policy = (await env.DB.prepare('SELECT id FROM leave_policies WHERE org_id = ?')
      .bind(ORG)
      .first<{ id: string }>())!.id;
    const leaveDay = nextWeekday(3);
    await call(`Bearer t:usr_ayse:${ORG}:hr:console`, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: ayse,
      policy_id: policy,
      start_date: leaveDay,
      end_date: leaveDay,
      reason: 'Özel bir sebep',
    });
    for (const p of ['hr:leave.approve', 'hr:people.write', 'hr:candidates.read']) {
      await login.testDeny(p);
    }
    const cookie = await consoleCookie('usr_zeynep', ORG);
    const today = await (await page(cookie, '')).text();
    expect(today).not.toContain('izin istiyor');
    const leave = await (await page(cookie, '?tab=leave')).text();
    expect(leave).not.toContain('Özel bir sebep');
    expect(leave).not.toContain('Yıllık izin ·');
  });
});

describe('sections', () => {
  it('keep hiring from those who can’t read candidates', async () => {
    await login.testDeny('hr:candidates.read');
    const cookie = await consoleCookie('usr_admin', ORG);
    expect((await page(cookie, '?tab=jobs&job=job_x')).status).toBe(403);
    expect((await page(cookie, '?tab=jobs&candidate=cand_x')).status).toBe(403);
  });

  it('ask for a strong sign-in before organization settings, and verify the audit chain', async () => {
    const weak = await consoleCookie('usr_admin', ORG, { strong: false, secret: 'weak' });
    const settings = await (await page(weak, '?tab=settings')).text();
    expect(settings).toContain('aal2=1');
    expect(settings).toContain('İzin türleri');
    const strong = await consoleCookie('usr_admin', ORG);
    expect(await (await page(strong, '?tab=settings')).text()).toContain('response_sla_days');
    const audit = await (await page(strong, '?tab=audit')).text();
    expect(audit).toContain('Zincir sağlam');
  });

  it('show a team calendar with holidays and the month to move through', async () => {
    const html = await (
      await page(await consoleCookie('usr_admin', ORG), '?tab=leave&month=2027-03')
    ).text();
    expect(html).toContain('Ramazan Bayramı 1. Gün');
    expect(html).toContain('month=2027-02');
    expect(html).toContain('month=2027-04');
  });
});
