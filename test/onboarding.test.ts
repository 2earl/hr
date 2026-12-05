import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import {
  codeFromBytes,
  loginOrgName,
  maskEmail,
  validateSetupInput,
} from '../src/domain/onboarding';

/** WP-44: setting HR up with any name and a verified email. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testOrgRole(role: string | null): Promise<void>;
  testMemberships(list: unknown[]): Promise<void>;
};
const provision = (
  env as unknown as {
    PROVISION: { testCreated(): Promise<{ ownerId: string; name: string; service: string }[]> };
  }
).PROVISION;
const mail = (env as unknown as { MAIL_RELAY: Fetcher }).MAIL_RELAY;
const sent = async () =>
  (await (await mail.fetch('https://mail.test/__sent')).json()) as {
    to: string;
    subject: string;
    text: string;
    replyTo?: string;
  }[];
const lastCode = async () => /(\d{6})/.exec((await sent()).at(-1)?.text ?? '')?.[1] ?? '';

const CSRF = 'csrf-onb';
let cookie = '';
const post = (path: string, body: unknown) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { cookie, 'x-csrf-token': CSRF, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const page = async (path: string) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, { headers: { cookie }, redirect: 'manual' });

beforeEach(async () => {
  await login.testReset();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM org_setups; DELETE FROM console_sessions; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  cookie = await consoleCookie('usr_new', null, { csrf: CSRF });
});

describe('setup rules', () => {
  it('takes any name but not a web address, and marks it for login', () => {
    expect(validateSetupInput({ name: '2earl', slug: '2earl', email: 'ferhat@2earl.com' }).ok).toBe(
      true,
    );
    expect(validateSetupInput({ name: '2earl.com', slug: 'x2', email: 'a@b.co' })).toEqual({
      ok: false,
      error: 'name_looks_like_address',
    });
    expect(validateSetupInput({ name: 'A'.repeat(56), slug: 'ab', email: 'a@b.co' })).toEqual({
      ok: false,
      error: 'invalid_name',
    });
    expect(validateSetupInput({ name: 'Ab', slug: 'ab', email: 'nope' })).toEqual({
      ok: false,
      error: 'invalid_email',
    });
    expect(loginOrgName('2earl')).toBe('2earl · HR');
    expect(maskEmail('ferhat@2earl.com')).toBe('fe•••@2earl.com');
    expect(codeFromBytes(new Uint8Array([0, 0, 0, 7]))).toBe('000007');
  });
});

describe('setting HR up for a new organization', () => {
  it('sends a code, makes "<name> · HR" in login only after it, opens the organization', async () => {
    const start = await post('/v1/onboarding/start', {
      mode: 'new',
      name: '2earl',
      slug: '2earl',
      email: 'Ferhat@2earl.com',
    });
    expect(start.status).toBe(201);
    const { setup_id, next } = (await start.json()) as { setup_id: string; next: string };
    expect(next).toBe(`/app/new/verify?s=${setup_id}`);
    expect((await sent())[0]?.to).toBe('ferhat@2earl.com');
    expect(await provision.testCreated()).toEqual([]); // nothing made yet

    const verifyPage = await (await page(next)).text();
    expect(verifyPage).toContain('fe•••@2earl.com');

    expect((await post(`/v1/onboarding/${setup_id}/verify`, { code: '000000' })).status).toBe(422);
    const ok = await post(`/v1/onboarding/${setup_id}/verify`, { code: await lastCode() });
    expect(ok.status).toBe(201);
    const made = (await ok.json()) as { org_id: string; next: string };
    expect(made.next).toBe('/app');
    expect(await provision.testCreated()).toEqual([
      { ownerId: 'usr_new', name: '2earl · HR', service: 'hr' },
    ]);
    const org = await env.DB.prepare('SELECT name, slug, contact_email FROM orgs WHERE id = ?')
      .bind(made.org_id)
      .first();
    expect(org).toEqual({ name: '2earl', slug: '2earl', contact_email: 'ferhat@2earl.com' });
    const session = await env.DB.prepare('SELECT org_id FROM console_sessions LIMIT 1').first();
    expect(session).toEqual({ org_id: made.org_id });
    // Once only.
    expect(
      (await post(`/v1/onboarding/${setup_id}/verify`, { code: await lastCode() })).status,
    ).toBe(404);
  });

  it('locks a setup after five wrong codes, refuses a taken careers address, and needs the session', async () => {
    const { setup_id } = (await (
      await post('/v1/onboarding/start', {
        name: 'Bereket',
        slug: 'bereket',
        email: 'a@bereket.com',
      })
    ).json()) as { setup_id: string };
    for (let i = 0; i < 5; i++) await post(`/v1/onboarding/${setup_id}/verify`, { code: '111111' });
    const locked = await post(`/v1/onboarding/${setup_id}/verify`, { code: await lastCode() });
    expect(((await locked.json()) as { error: string }).error).toBe('code_expired');
    const resend = await post(`/v1/onboarding/${setup_id}/resend`, {});
    expect(resend.status).toBe(200);
    expect(
      (await post(`/v1/onboarding/${setup_id}/verify`, { code: await lastCode() })).status,
    ).toBe(201);

    const taken = await post('/v1/onboarding/start', {
      name: 'Başka',
      slug: 'bereket',
      email: 'b@x.com',
    });
    expect(((await taken.json()) as { error: string }).error).toBe('slug_taken');

    const noCsrf = await exports.default.fetch('https://hr.2earl.com/v1/onboarding/start', {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/json' },
      body: JSON.stringify({ name: 'X Y', slug: 'xy', email: 'x@y.com' }),
    });
    expect(noCsrf.status).toBe(403);
  });
});

describe('setting HR up for an organization one already has', () => {
  it('needs its owner or admin and the code; a team is offered a new organization instead', async () => {
    await login.testOrgRole('member');
    expect(
      (
        await post('/v1/onboarding/start', {
          mode: 'existing',
          org_id: 'org_mine',
          name: 'Benim',
          slug: 'benim',
          email: 'a@b.com',
        })
      ).status,
    ).toBe(403);
    await login.testOrgRole('owner');
    const { setup_id } = (await (
      await post('/v1/onboarding/start', {
        mode: 'existing',
        org_id: 'org_mine',
        name: 'Benim',
        slug: 'benim',
        email: 'a@b.com',
      })
    ).json()) as { setup_id: string };
    const ok = await post(`/v1/onboarding/${setup_id}/verify`, { code: await lastCode() });
    expect(((await ok.json()) as { org_id: string }).org_id).toBe('org_mine');
    expect(await provision.testCreated()).toEqual([]);

    await login.testMemberships([
      { orgId: 'org_team', name: '2earl HR team', role: 'owner', team: 'hr' },
    ]);
    cookie = await consoleCookie('usr_new', 'org_team', { csrf: CSRF });
    const html = await (await page('/app')).text();
    expect(html).toContain('2earl ekip grubu');
    expect(html).toContain('href="/app/new"');
  });

  it('sends a newcomer with no organization straight to creating one', async () => {
    const res = await page('/app');
    expect(res.status).toBe(303);
    expect(res.headers.get('location')).toBe('/app/new');
  });
});
