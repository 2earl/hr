import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';

/** WP-16–19: home page, careers application form, organization setup, console actions, leave rules. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
};

const ORG = 'org_product';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const AYSE = `Bearer t:usr_ayse:${ORG}:hr:console`;
const get = (path: string, headers: Record<string, string> = {}) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, { headers });
const send = (token: string, path: string, body: unknown, ip = '203.0.113.7') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { authorization: token, 'content-type': 'application/json', 'cf-connecting-ip': ip },
    body: JSON.stringify(body),
  });

async function session(userId: string, orgId = ORG): Promise<string> {
  return consoleCookie(userId, orgId);
}

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM rate_limits; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM leave_requests; DELETE FROM leave_balances; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
});

describe('home page', () => {
  it('says what 2earl HR is, in Turkish first, and how to start', async () => {
    const res = await get('/', { 'accept-language': 'tr-TR,tr;q=0.9' });
    expect(res.status).toBe(200);
    const html = await res.text();
    expect(html).toContain('<html lang="tr">');
    expect(html).toContain('İnsanı emanet bilen kurumlar için İK');
    expect(html).toContain('Gözetleme yok');
    expect(html).toContain('href="/auth/login"');
    expect(html).toContain('<meta name="description"');
    expect(html).toContain('information@2earl.com');
    const en = await (await get('/?lang=en')).text();
    expect(en).toContain('HR for organizations that treat people as a trust');
  });

  it('sends someone already signed in to the console', async () => {
    const html = await (await get('/', { cookie: '__Host-hr_session=x' })).text();
    expect(html).toContain('href="/app"');
  });
});

describe('setting up and running an organization from the console', () => {
  it('offers setup when HR has no record, and seeds the holiday calendar', async () => {
    const cookie = await session('usr_admin');
    const html = await (await get('/app', { cookie })).text();
    expect(html).toContain('İK’yı kurumunuz için kurun');
    // The setup proves an email first (WP-44); the API path for integrations stays.
    expect(html).toContain('data-api="/v1/onboarding/start"');
    expect(html).toContain(`&quot;org_id&quot;:&quot;${ORG}&quot;`);

    const made = await send(ADMIN, '/v1/orgs', { id: ORG, name: 'Ürün A.Ş.', slug: 'urun' });
    expect(made.status).toBe(201);
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM org_holidays WHERE org_id = ?')
      .bind(ORG)
      .first<{ n: number }>();
    expect(n?.n).toBeGreaterThan(5);
    expect(await (await get('/app?tab=jobs', { cookie })).text()).toContain('Yeni ilan');
  });

  it('runs an opening end to end: draft, publish, apply on the careers page, answer', async () => {
    await send(ADMIN, '/v1/orgs', { id: ORG, name: 'Ürün A.Ş.', slug: 'urun' });
    const job = (await (
      await send(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Ürün Tasarımcısı',
        department: 'Tasarım',
        location: 'İstanbul',
        employment_type: 'full_time',
        remote_policy: 'hybrid',
        description: 'Ekibimizle birlikte ürün tasarlayacak birini arıyoruz.',
        values_prompt: 'Önceki ekibinizde sizi en çok zorlayan şey neydi?',
      })
    ).json()) as { id: string };
    const cookie = await session('usr_admin');
    const jobs = await (await get('/app?tab=jobs', { cookie })).text();
    expect(jobs).toContain('Yayımla');
    expect(jobs).toContain('data-method="PATCH"');

    const pub = await exports.default.fetch(`https://hr.2earl.com/v1/orgs/${ORG}/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { authorization: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'published' }),
    });
    expect(pub.status).toBe(200);

    const list = await (await get('/careers/urun')).text();
    expect(list).toContain('Ürün Tasarımcısı');
    expect(list).toContain('7 gün içinde');
    const slug = /href="\/careers\/urun\/([a-z0-9-]+)"/.exec(list)?.[1];
    expect(slug).toBeTruthy();
    const careers = await (await get(`/careers/urun/${slug}`)).text();
    expect(careers).toContain(`data-api="/v1/public/orgs/urun/jobs/${job.id}/apply"`);
    expect(careers).toContain('"@type":"JobPosting"');
    expect(careers).toContain('"employmentType":"FULL_TIME"');
    expect(careers).toContain('<link rel="canonical"');
    expect(careers).toContain('name="consent"');
    expect(careers).toContain('7 gün içinde');
    expect(careers).toContain('<script src="/assets/forms.js" defer></script>');

    const applied = await send('', `/v1/public/orgs/urun/jobs/${job.id}/apply`, {
      full_name: 'Zeynep Ak',
      email: 'zeynep@example.org',
      meet_first_note: 'Süreçleri suçlamadan konuşmayı öğrendim.',
      consent: true,
    });
    expect(applied.status).toBe(201);
    const cand = (await applied.json()) as { id: string };

    const board = await (await get(`/app?tab=jobs&job=${job.id}`, { cookie })).text();
    expect(board).toContain('Zeynep Ak');
    expect(board).toContain(`candidate=${cand.id}`);
    const view = await (await get(`/app?tab=jobs&candidate=${cand.id}`, { cookie })).text();
    expect(view).toContain('Zeynep Ak');
    expect(view).toContain('Nazik ret');
    expect(view).toContain(`/candidates/${cand.id}/stage`);

    // Blind review hides who they are until the interview.
    await exports.default.fetch(`https://hr.2earl.com/v1/orgs/${ORG}/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { authorization: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ blind_review: true }),
    });
    for (const path of [`/app?tab=jobs&job=${job.id}`, `/app?tab=jobs&candidate=${cand.id}`]) {
      const blind = await (await get(path, { cookie })).text();
      expect(blind).not.toContain('Zeynep Ak');
      expect(blind).not.toContain('zeynep@example.org');
    }
  });

  it('limits applications from one address', async () => {
    await send(ADMIN, '/v1/orgs', { id: ORG, name: 'Ürün A.Ş.', slug: 'urun' });
    const job = (await (
      await send(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Geliştirici',
        department: 'Mühendislik',
        location: 'Uzaktan',
        employment_type: 'full_time',
        remote_policy: 'remote',
        description: 'Uzaktan çalışacak bir geliştirici arıyoruz.',
      })
    ).json()) as { id: string };
    await exports.default.fetch(`https://hr.2earl.com/v1/orgs/${ORG}/jobs/${job.id}`, {
      method: 'PATCH',
      headers: { authorization: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ status: 'published' }),
    });
    const apply = (ip: string, i: number) =>
      send(
        '',
        `/v1/public/orgs/urun/jobs/${job.id}/apply`,
        {
          full_name: `Aday ${i}`,
          email: `aday${i}@example.org`,
          consent: true,
        },
        ip,
      );
    for (let i = 0; i < 5; i++) expect((await apply('198.51.100.1', i)).status).toBe(201);
    expect((await apply('198.51.100.1', 6)).status).toBe(429);
    expect((await apply('198.51.100.2', 7)).status).toBe(201);
    const keys = await env.DB.prepare('SELECT key FROM rate_limits').all<{ key: string }>();
    for (const k of keys.results) expect(k.key).not.toContain('198.51.100');
  });
});

describe('leave rules', () => {
  let ayse: string;
  let zeynep: string;
  let policy: string;

  beforeEach(async () => {
    await send(ADMIN, '/v1/orgs', { id: ORG, name: 'Ürün A.Ş.', slug: 'urun' });
    const add = async (full_name: string, email: string, user_id: string) =>
      (
        (await (
          await send(ADMIN, `/v1/orgs/${ORG}/people`, {
            full_name,
            email,
            user_id,
            start_date: '2026-01-01',
          })
        ).json()) as { id: string }
      ).id;
    ayse = await add('Ayşe Kaya', 'ayse@urun.org', 'usr_ayse');
    zeynep = await add('Zeynep Ak', 'zeynep@urun.org', 'usr_zeynep');
    policy = (
      (await (
        await send(ADMIN, `/v1/orgs/${ORG}/leave/policies`, {
          name: 'Yıllık izin',
          leave_type: 'annual',
          annual_days: 14,
        })
      ).json()) as { id: string }
    ).id;
  });

  it('lets a member ask for their own leave, not someone else’s', async () => {
    await login.testDeny('hr:leave.approve');
    const own = await send(AYSE, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: ayse,
      policy_id: policy,
      start_date: '2026-12-14',
      end_date: '2026-12-15',
    });
    expect(own.status).toBe(201);
    const other = await send(AYSE, `/v1/orgs/${ORG}/leave/requests`, {
      person_id: zeynep,
      policy_id: policy,
      start_date: '2026-12-14',
      end_date: '2026-12-15',
    });
    expect(other.status).toBe(403);
    // Nor withdraw someone else's.
    const zeynepsOwn = (await (
      await send(`Bearer t:usr_zeynep:${ORG}:hr:console`, `/v1/orgs/${ORG}/leave/requests`, {
        person_id: zeynep,
        policy_id: policy,
        start_date: '2026-12-21',
        end_date: '2026-12-21',
      })
    ).json()) as { id: string };
    const cancel = await send(AYSE, `/v1/orgs/${ORG}/leave/requests/${zeynepsOwn.id}/cancel`, {});
    expect(cancel.status).toBe(403);
  });

  it('never lets anyone approve their own leave', async () => {
    const adminId = (
      (await (
        await send(ADMIN, `/v1/orgs/${ORG}/people`, {
          full_name: 'Yönetici',
          email: 'admin@urun.org',
          user_id: 'usr_admin',
          start_date: '2026-01-01',
        })
      ).json()) as { id: string }
    ).id;
    const req = (await (
      await send(ADMIN, `/v1/orgs/${ORG}/leave/requests`, {
        person_id: adminId,
        policy_id: policy,
        start_date: '2026-12-14',
        end_date: '2026-12-14',
      })
    ).json()) as { id: string };
    const decided = await send(ADMIN, `/v1/orgs/${ORG}/leave/requests/${req.id}/decision`, {
      decision: 'approved',
    });
    expect(decided.status).toBe(403);
    expect(await decided.json()).toEqual({ error: 'own_leave' });

    // The admin's own request is not among those they decide.
    const html = await (await get('/app?tab=leave', { cookie: await session('usr_admin') })).text();
    expect(html).not.toContain(`/leave/requests/${req.id}/decision`);
  });

  it('shows the person a leave form on their own record', async () => {
    const html = await (await get('/app?tab=me', { cookie: await session('usr_ayse') })).text();
    expect(html).toContain('İzin iste');
    expect(html).toContain('Yıllık izin');
    expect(html).toContain(`&quot;person_id&quot;:&quot;${ayse}&quot;`);
  });
});
