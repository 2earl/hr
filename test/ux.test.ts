import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';

/** UX pass: choosing and setting up, first steps, own record, replies, messages for forms. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testMemberships(list: unknown[]): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
};
const ORG = 'org_ux';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
const page = async (cookie: string, q = '') =>
  (await exports.default.fetch(`https://hr.2earl.com/app${q}`, { headers: { cookie } })).text();

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs; DELETE FROM rate_limits;',
  );
});

describe('choosing and setting up', () => {
  it('lists the organizations HR can serve, with the person’s role and HR’s state', async () => {
    await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Kurulu A.Ş.', slug: 'kurulu' });
    await login.testMemberships([
      { orgId: 'org_new', name: 'Yeni A.Ş.', role: 'owner', team: null },
      { orgId: ORG, name: 'Kurulu A.Ş.', role: 'admin', team: null },
      { orgId: 'org_kyc_team', name: '2earl KYC team', role: 'owner', team: 'kyc' },
    ]);
    const html = await page(await consoleCookie('usr_admin', null), '');
    expect(html).toContain('Hangi kurumu açmak istiyorsunuz?');
    expect(html).not.toContain('2earl KYC team');
    expect(html.indexOf('Kurulu A.Ş.')).toBeLessThan(html.indexOf('Yeni A.Ş.'));
    expect(html).toContain('İK açık');
    expect(html).toContain('İK henüz kurulmadı');
    expect(html).toContain('Yönetici');
    expect(html).toContain('id="hr-ui"');
  });

  it('prefills the setup with login’s name and a free careers address', async () => {
    await call('Bearer t:usr_admin:org_taken:hr:console', '/v1/orgs', {
      id: 'org_taken',
      name: 'Ali Kırtasiye',
      slug: 'ali-kirtasiye',
    });
    await login.testMemberships([
      { orgId: 'org_fresh', name: 'Ali Kırtasiye', role: 'owner', team: null },
    ]);
    const html = await page(await consoleCookie('usr_admin', 'org_fresh'), '');
    expect(html).toContain('value="Ali Kırtasiye"');
    expect(html).toContain('value="ali-kirtasiye-2"');
    expect(html).toContain('14 günlük yıllık izin');
  });

  it('tells a member who can’t set HR up whom to ask', async () => {
    await login.testOrgRole('member');
    const html = await page(await consoleCookie('usr_member', 'org_fresh'), '');
    expect(html).toContain('kurumun sahibi ya da yöneticisi');
    expect(html).not.toContain('data-api="/v1/orgs"');
  });
});

describe('first steps', () => {
  beforeEach(async () => {
    await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Başlangıç A.Ş.', slug: 'baslangic' });
  });

  it('shows the getting-started steps until they are done, and lets the owner create their record', async () => {
    const cookie = await consoleCookie('usr_admin', ORG);
    const today = await page(cookie);
    expect(today).toContain('Başlarken');
    expect(today).toContain('Kendi kaydınızı oluşturun');
    const me = await page(cookie, '?tab=me');
    expect(me).toContain('Kendi kaydımı oluştur');
    expect(me).toContain('&quot;user_id&quot;:&quot;usr_admin&quot;');

    await call(ADMIN, `/v1/orgs/${ORG}/people`, {
      full_name: 'Ferhat',
      email: 'f@b.org',
      start_date: '2024-01-01',
      user_id: 'usr_admin',
    });
    const after = await page(cookie);
    expect(after).toContain('Giriş yapan: <strong>Ferhat</strong>');
    expect(after).toMatch(/class="done"[\s\S]*Kendi kaydınızı oluşturun/);
  });

  it('shows the exact reply before it goes, and lets a note be added', async () => {
    const job = (await (
      await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Analist',
        department: 'Finans',
        location: 'İzmir',
        employment_type: 'full_time',
        remote_policy: 'hybrid',
        description: 'Verilere emanet gözüyle bakan bir analist.',
      })
    ).json()) as { id: string };
    await call(ADMIN, `/v1/orgs/${ORG}/jobs/${job.id}`, { status: 'published' }, 'PATCH');
    const cand = (await (
      await call('', `/v1/public/orgs/baslangic/jobs/${job.id}/apply`, {
        full_name: 'Elif',
        email: 'elif@example.org',
        consent: true,
      })
    ).json()) as { id: string };
    const html = await page(
      await consoleCookie('usr_admin', ORG),
      `?tab=jobs&candidate=${cand.id}`,
    );
    expect(html).toContain('Adaya gidecek metni görün');
    expect(html).toContain('Başlangıç A.Ş.: Analist');
    expect(html).toContain('name="note"');
    const board = await page(await consoleCookie('usr_admin', ORG), `?tab=jobs&job=${job.id}`);
    expect(board).toContain('İlanı düzenle');
    expect(board).toContain('Verilere emanet gözüyle bakan bir analist.');
  });

  it('lets a person ask for leave on the time-off page', async () => {
    await call(ADMIN, `/v1/orgs/${ORG}/people`, {
      full_name: 'Ferhat',
      email: 'f@b.org',
      start_date: '2024-01-01',
      user_id: 'usr_admin',
    });
    const html = await page(await consoleCookie('usr_admin', ORG), '?tab=leave');
    expect(html).toContain('İzin iste');
    expect(html).toContain('/leave/requests"');
  });

  it('gives forms the messages to show beside the right field', async () => {
    const html = await page(await consoleCookie('usr_admin', ORG), '?tab=people');
    const json = /<script type="application\/json" id="hr-ui">([\s\S]*?)<\/script>/.exec(html)?.[1];
    const ui = JSON.parse(json!) as { errors: Record<string, string[]> };
    expect(ui.errors.invalid_email).toEqual(['Geçerli bir e-posta adresi yazın.', 'email']);
    const js = await (await exports.default.fetch('https://hr.2earl.com/assets/forms.js')).text();
    expect(js).toContain('field-error');
    expect(js).toContain('hr-flash');
  });
});
