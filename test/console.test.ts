import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

/** WP-15: the `/app` console shows only what login allows, in Turkish first. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testSetDown(v: boolean): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
  testDeny(action: string): Promise<void>;
  testMemberships(
    list: { orgId: string; name: string; role: string; team: string | null }[],
  ): Promise<void>;
};

const ORG = 'org_console';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;

async function session(userId: string, id = `ses_${userId}`): Promise<string> {
  await env.DB.prepare(
    `INSERT INTO console_sessions (id, user_id, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
     VALUES (?, ?, 'tenant', ?, NULL, 'csrf_ok', 0, 0, 4102444800)`,
  )
    .bind(id, userId, ORG)
    .run();
  return `__Host-hr_session=${id}`;
}

const open = (cookie: string, query = '') =>
  exports.default.fetch(`https://hr.2earl.com/app${query}`, {
    headers: { cookie, 'accept-language': 'tr-TR' },
  });

const api = (token: string, path: string, body?: unknown) =>
  exports.default.fetch(`https://hr.2earl.com/v1/orgs/${ORG}${path}`, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });

describe('/app console', () => {
  let ayse: string;
  let checkin: string;

  beforeEach(async () => {
    await login.testReset();
    await env.DB.exec(
      'DELETE FROM console_sessions; DELETE FROM shura_checkins; DELETE FROM amanah_covenants; DELETE FROM naseehah_reviews; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
    );
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: ADMIN, 'content-type': 'application/json' },
      body: JSON.stringify({ id: ORG, name: 'Konsol A.Ş.', slug: 'konsol' }),
    });
    ayse = (
      (await (
        await api(ADMIN, '/people', {
          full_name: 'Ayşe Kaya',
          email: 'ayse@konsol.org',
          start_date: '2026-11-01',
          user_id: 'usr_ayse',
        })
      ).json()) as { id: string }
    ).id;
    await api(ADMIN, `/people/${ayse}/covenants`, {
      role_stewardship: 'Tasarım sistemini sahiplenmek',
      working_norms: 'Önce yazılı, akşam altıdan sonra toplantı yok',
      org_commitments: 'İki haftada bir mentorluk',
    });
    checkin = (
      (await (
        await api(ADMIN, `/people/${ayse}/checkins`, {
          milestone: 'day_30',
          org_kept_promises: true,
        })
      ).json()) as { id: string }
    ).id;
  });

  it('shows a member their own record in Turkish, with the forms and no staff tabs', async () => {
    // An ordinary member: no HR permission at all beyond being in the organization.
    for (const p of ['hr:jobs.read', 'hr:people.read', 'hr:leave.read', 'hr:audit.read']) {
      await login.testDeny(p);
    }
    const res = await open(await session('usr_ayse'));
    expect(res.status).toBe(200);
    expect(res.headers.get('cache-control')).toBe('no-store');
    const html = await res.text();
    expect(html).toContain('<html lang="tr">');
    // Sign out ends hr's session, then opens login's sign-out screen.
    expect(html).toContain(
      'data-redirect="https://login.2earl.com/oidc/logout?client_id=https%3A%2F%2Fhr.2earl.com%2Fauth%2Fclient.json&amp;post_logout_redirect_uri=https%3A%2F%2Fhr.2earl.com%2F"',
    );
    expect(html).toContain('Kaydım');
    expect(html).toContain('Tasarım sistemini sahiplenmek');
    expect(html).toContain('Okudum, kabul ediyorum');
    expect(html).toContain('Kurum size verdiği sözleri tuttu mu?');
    expect(html).toContain('<meta name="csrf-token" content="csrf_ok" />');
    expect(html).toContain('<script src="/assets/forms.js" defer></script>');
    expect(html).not.toContain('Denetim kaydı');
    expect(html).not.toContain('href="/app?tab=people"');

    const audit = await open(await session('usr_ayse', 'ses_2'), '?tab=audit');
    expect(audit.status).toBe(403);
    expect(await audit.text()).toContain('Bu bölümü görme yetkiniz yok.');
  });

  it('lets the person answer a check-in from the console with the session’s CSRF token', async () => {
    const cookie = await session('usr_ayse');
    const refused = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/${ORG}/me/checkins/${checkin}/respond`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json' },
        body: JSON.stringify({ org_kept_promises: false }),
      },
    );
    expect(refused.status).toBe(403);
    const ok = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/${ORG}/me/checkins/${checkin}/respond`,
      {
        method: 'POST',
        headers: { cookie, 'content-type': 'application/json', 'x-csrf-token': 'csrf_ok' },
        body: JSON.stringify({ org_kept_promises: false, note: 'Mentorluk başlamadı' }),
      },
    );
    expect(ok.status).toBe(200);
    const html = await (await open(cookie)).text();
    expect(html).toContain('Sizin görüşünüz');
    expect(html).toContain('Mentorluk başlamadı');
  });

  it('shows staff tabs only to those login allows, and names statuses in words', async () => {
    const html = await (await open(await session('usr_admin'), '?tab=people')).text();
    expect(html).toContain('href="/app?tab=audit"');
    expect(html).toContain('Ayşe Kaya');
    expect(html).toContain('Uyum sürecinde');
    // The admin has no HR record of their own.
    const mine = await (await open(await session('usr_admin', 'ses_3'))).text();
    expect(mine).toContain('İK kaydınız henüz bu hesaba bağlanmamış');
  });

  it('speaks English when asked', async () => {
    const res = await exports.default.fetch('https://hr.2earl.com/app?lang=en', {
      headers: { cookie: await session('usr_ayse') },
    });
    const html = await res.text();
    expect(html).toContain('<html lang="en">');
    expect(html).toContain('My record');
    expect(html).toContain('Did the organization keep its promises to you?');
  });

  it('fails closed and refuses non-members', async () => {
    const cookie = await session('usr_ayse');
    await login.testOrgRole(null);
    expect((await open(cookie)).status).toBe(403);
    await login.testOrgRole('member');
    await login.testSetDown(true);
    const down = await open(cookie);
    expect(down.status).toBe(503);
    expect(await down.text()).not.toContain('Tasarım sistemini');
  });

  it('serves the console script from its own origin', async () => {
    const res = await exports.default.fetch('https://hr.2earl.com/assets/forms.js');
    expect(res.status).toBe(200);
    expect(res.headers.get('content-type')).toContain('text/javascript');
    expect(await res.text()).toContain('x-csrf-token');
  });
});

describe('/app without an organization in the sign-in', () => {
  async function bare(userId: string): Promise<string> {
    await env.DB.prepare(
      `INSERT INTO console_sessions (id, user_id, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
       VALUES (?, ?, 'tenant', NULL, NULL, 'csrf_ok', 0, 0, 4102444800)`,
    )
      .bind(`ses_${userId}`, userId)
      .run();
    return `__Host-hr_session=ses_${userId}`;
  }
  const choose = (cookie: string, org: string, csrf = 'csrf_ok') =>
    exports.default.fetch('https://hr.2earl.com/app/org', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ org, csrf }),
      redirect: 'manual',
    });
  const orgOf = async (userId: string) =>
    (
      await env.DB.prepare('SELECT org_id FROM console_sessions WHERE id = ?')
        .bind(`ses_${userId}`)
        .first<{ org_id: string | null }>()
    )?.org_id ?? null;

  beforeEach(async () => {
    await login.testReset();
    await env.DB.exec('DELETE FROM console_sessions;');
  });

  it('opens the one organization the person is in', async () => {
    await login.testMemberships([{ orgId: ORG, name: 'Konsol A.Ş.', role: 'admin', team: null }]);
    const cookie = await bare('usr_solo');
    const res = await open(cookie);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('bağlı değil');
    expect(await orgOf('usr_solo')).toBe(ORG);
  });

  it('lets someone in several choose, checking the token and the membership', async () => {
    await login.testMemberships([
      { orgId: ORG, name: 'Konsol A.Ş.', role: 'admin', team: null },
      { orgId: 'org_other', name: 'Öteki Ltd.', role: 'member', team: null },
    ]);
    const cookie = await bare('usr_many');
    const page = await (await open(cookie)).text();
    expect(page).toContain('Hangi kurumu açmak istiyorsunuz?');
    expect(page).toContain('Öteki Ltd.');
    expect(await orgOf('usr_many')).toBeNull();

    expect((await choose(cookie, 'org_other', 'wrong')).status).toBe(403);
    await login.testOrgRole(null);
    expect((await choose(cookie, 'org_other')).status).toBe(403);
    await login.testOrgRole('member');
    const chosen = await choose(cookie, 'org_other');
    expect(chosen.status).toBe(303);
    expect(chosen.headers.get('location')).toBe('/app');
    expect(await orgOf('usr_many')).toBe('org_other');
  });

  it('tells someone in none where to make one, and fails closed when login is down', async () => {
    const cookie = await bare('usr_none');
    const page = await (await open(cookie)).text();
    expect(page).toContain('Henüz bir kurumun üyesi değilsiniz');
    expect(page).toContain('https://login.2earl.com/account/orgs');
    await login.testSetDown(true);
    expect((await open(cookie)).status).toBe(503);
  });
});

describe('one language and one sign-out screen for every 2earl app', () => {
  it('saves a language chosen in the console on the 2earl account, and follows it', async () => {
    const cookie = await session('lang-usr');
    const english = await open(cookie, '?lang=en');
    expect(await english.text()).toContain('<html lang="en">');
    // Another page, a Turkish browser, a Turkish cookie: the account says English.
    const next = await open(`${cookie}; __Host-lang=tr`);
    expect(await next.text()).toContain('<html lang="en">');
    expect(next.headers.getSetCookie().join()).toContain('__Host-lang=en');
  });

  it('signs out through login’s sign-out screen', async () => {
    const cookie = await session('usr_bye');
    const out = await exports.default.fetch('https://hr.2earl.com/auth/logout', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: '{}',
    });
    const body = await out.json<{ ok: boolean; end_session: string }>();
    expect(body.ok).toBe(true);
    const end = new URL(body.end_session);
    expect(end.origin + end.pathname).toBe('https://login.2earl.com/oidc/logout');
    expect(end.searchParams.get('client_id')).toBe('https://hr.2earl.com/auth/client.json');
    expect(end.searchParams.get('post_logout_redirect_uri')).toBe('https://hr.2earl.com/');
    expect(
      await env.DB.prepare("SELECT 1 FROM console_sessions WHERE id = 'ses_usr_bye'").first(),
    ).toBeNull();
  });
});
