import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { DEFAULT_TR_HIJRI_HOLIDAYS } from '../src/domain/holidays';
import { dueCheckins } from '../src/domain/trust-ledger';

/** WP-20–23: calendar and leave defaults, person page, payroll page and CSV, candidate reviews. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};

const ORG = 'org_ops';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const req = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const page = (cookie: string, query: string) =>
  exports.default.fetch(`https://hr.2earl.com/app${query}`, { headers: { cookie } });

async function session(userId: string): Promise<string> {
  const id = `ses_${userId}`;
  await env.DB.prepare(
    `INSERT OR REPLACE INTO console_sessions (id, user_id, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
     VALUES (?, ?, 'tenant', ?, NULL, 'csrf_ok', 0, 0, 4102444800)`,
  )
    .bind(id, userId, ORG)
    .run();
  return `__Host-hr_session=${id}`;
}

async function person(body: Record<string, unknown>) {
  const res = await req(ADMIN, `/v1/orgs/${ORG}/people`, body);
  return { status: res.status, id: ((await res.json()) as { id?: string }).id ?? '' };
}

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM candidate_feedback; DELETE FROM firasah_touchpoints; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM compensation_terms; DELETE FROM shura_checkins; DELETE FROM amanah_covenants; DELETE FROM naseehah_reviews; DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await req(ADMIN, '/v1/orgs', { id: ORG, name: 'Operasyon A.Ş.', slug: 'operasyon' });
});

describe('calendar and leave defaults', () => {
  it('starts every organization with 2026–2027 holidays and 14 days of annual leave', async () => {
    const days = await env.DB.prepare('SELECT date FROM org_holidays WHERE org_id = ?')
      .bind(ORG)
      .all<{ date: string }>();
    const set = new Set(days.results.map((d) => d.date));
    for (const d of ['2027-03-09', '2027-05-16', '2027-05-19', '2027-10-29']) {
      expect(set.has(d)).toBe(true);
    }
    expect(set.size).toBe(DEFAULT_TR_HIJRI_HOLIDAYS.length);
    const policies = await env.DB.prepare(
      'SELECT name, leave_type, annual_days FROM leave_policies WHERE org_id = ?',
    )
      .bind(ORG)
      .all();
    expect(policies.results).toEqual([
      { name: 'Yıllık izin', leave_type: 'annual', annual_days: 14 },
    ]);
  });
});

describe('person records', () => {
  it('refuses a manager from elsewhere and an account linked twice', async () => {
    const a = await person({
      full_name: 'Ali',
      email: 'ali@o.org',
      start_date: '2026-11-01',
      user_id: 'usr_ali',
    });
    expect(a.status).toBe(201);
    expect(
      (
        await person({
          full_name: 'Ali 2',
          email: 'ali2@o.org',
          start_date: '2026-11-01',
          user_id: 'usr_ali',
        })
      ).status,
    ).toBe(409);
    expect(
      (
        await person({
          full_name: 'Veli',
          email: 'veli@o.org',
          start_date: '2026-11-01',
          manager_id: 'emp_elsewhere',
        })
      ).status,
    ).toBe(422);
    const self = await req(ADMIN, `/v1/orgs/${ORG}/people/${a.id}`, { manager_id: a.id }, 'PATCH');
    expect(self.status).toBe(422);
    const audit = await env.DB.prepare(
      "SELECT detail_json FROM audit_logs WHERE org_id = ? AND action = 'person.updated'",
    )
      .bind(ORG)
      .all<{ detail_json: string }>();
    expect(audit.results).toEqual([]);
  });

  it('shows a steward the person page with ledger forms and pay, and owed check-ins', async () => {
    const start = new Date(Date.now() - 32 * 86_400_000).toISOString().slice(0, 10);
    const ayse = await person({
      full_name: 'Ayşe Kaya',
      email: 'ayse@o.org',
      start_date: start,
      user_id: 'usr_ayse',
    });
    const cookie = await session('usr_admin');
    const people = await (await page(cookie, '?tab=people')).text();
    expect(people).toContain('Yaklaşan istişareler');
    expect(people).toContain('30. gün');
    expect(people).toContain('gecikti');

    const html = await (await page(cookie, `?tab=people&person=${ayse.id}`)).text();
    expect(html).toContain('Emanet sözleşmesi yaz');
    expect(html).toContain('İstişare kaydet');
    expect(html).toContain('Nasihat görüşmesi yaz');
    expect(html).toContain('Uyum görevleri');
    expect(html).toContain(`/people/${ayse.id}/compensation`);
    expect(html).toContain('data-method="PATCH"');
  });

  it('keeps the ledger from a member who only reads the directory', async () => {
    const ayse = await person({
      full_name: 'Ayşe Kaya',
      email: 'ayse@o.org',
      start_date: '2026-11-01',
    });
    await login.testDeny('hr:people.write');
    await login.testDeny('hr:org.admin');
    const html = await (
      await page(await session('usr_zeynep'), `?tab=people&person=${ayse.id}`)
    ).text();
    expect(html).toContain('emanet kaydını görme yetkiniz yok');
    expect(html).not.toContain('/compensation');
  });
});

describe('payroll page', () => {
  it('shows the month and downloads a CSV safe to open in a spreadsheet', async () => {
    const p = await person({
      full_name: '=HYPERLINK("x")',
      email: 'h@o.org',
      start_date: '2026-01-01',
    });
    await req(ADMIN, `/v1/orgs/${ORG}/people/${p.id}/compensation`, {
      currency: 'TRY',
      monthly_amount: 45000.5,
      effective_from: '2026-01-01',
    });
    const html = await (
      await page(await session('usr_admin'), '?tab=payroll&month=2026-12')
    ).text();
    expect(html).toContain('Bordro');
    expect(html).toContain('45.000,50');
    expect(html).toContain('summary.csv?month=2026-12');

    const csv = await req(ADMIN, `/v1/orgs/${ORG}/payroll/summary.csv?month=2026-12`);
    expect(csv.status).toBe(200);
    expect(csv.headers.get('content-disposition')).toContain('payroll-2026-12.csv');
    const body = await csv.text();
    expect(body).toContain('"45000.50"');
    expect(body).toContain(`"'=HYPERLINK(""x"")"`);
  });

  it('is only for organization admins', async () => {
    await login.testDeny('hr:org.admin');
    const res = await page(await session('usr_admin'), '?tab=payroll');
    expect(res.status).toBe(403);
    expect((await req(ADMIN, `/v1/orgs/${ORG}/payroll/summary.csv`)).status).toBe(403);
  });
});

describe('candidate review', () => {
  it('lets reviewers record a review with observations, never shown on the careers page', async () => {
    const job = (await (
      await req(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Muhasebeci',
        department: 'Finans',
        location: 'Ankara',
        employment_type: 'full_time',
        remote_policy: 'onsite',
        description: 'Kayıtları emanet bilen bir muhasebeci arıyoruz.',
      })
    ).json()) as { id: string };
    await req(ADMIN, `/v1/orgs/${ORG}/jobs/${job.id}`, { status: 'published' }, 'PATCH');
    const cand = (await (
      await req('', `/v1/public/orgs/operasyon/jobs/${job.id}/apply`, {
        full_name: 'Elif Demir',
        email: 'elif@example.org',
        consent: true,
      })
    ).json()) as { id: string };
    const fb = await req(ADMIN, `/v1/orgs/${ORG}/candidates/${cand.id}/feedback`, {
      stage: 'applied',
      score: 4,
      recommendation: 'yes',
      notes: 'Eski ekibini suçlamadan anlattı.',
      ghiba_restraint: 'fair_and_dignified',
    });
    expect(fb.status).toBe(201);

    const html = await (await page(await session('usr_admin'), `?tab=jobs&job=${job.id}`)).text();
    expect(html).toContain('Değerlendirmeler (1)');
    expect(html).toContain('Adil ve vakur');
    expect(html).toContain('Temas notu ekle');
    const careers = await (
      await exports.default.fetch('https://hr.2earl.com/careers/operasyon')
    ).text();
    expect(careers).not.toContain('Adil ve vakur');
    expect(careers).not.toContain('Eski ekibini');
  });
});

describe('check-in schedule', () => {
  it('lists owed milestones within two weeks, marks late ones, forgets old ones', () => {
    expect(dueCheckins('2026-11-01', '2026-12-05', new Set())).toEqual([
      { milestone: 'day_30', due: '2026-12-01', late: true },
    ]);
    expect(dueCheckins('2026-11-01', '2026-12-05', new Set(['day_30']))).toEqual([]);
    expect(dueCheckins('2026-10-20', '2026-12-05', new Set(['day_30']))).toEqual([
      { milestone: 'day_60', due: '2026-12-19', late: false },
    ]);
    expect(dueCheckins('2024-01-01', '2026-12-05', new Set())).toEqual([]);
  });
});
