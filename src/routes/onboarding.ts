import { type Context, Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { requireAuth } from '../auth/oidc';
import { AuthzUnavailable, createOrgInLogin, enrolOrgInLogin, orgRoleOf } from '../authz';
import { escHtml } from '../brand';
import { apiForm, input } from '../console/forms';
import { newId, sha256Hex } from '../crypto';
import {
  SETUP_CODE_TTL_S,
  SETUP_MAX_ATTEMPTS,
  SETUP_MAX_SENDS,
  SETUPS_PER_DAY,
  codeFromBytes,
  loginOrgName,
  maskEmail,
  validateSetupInput,
} from '../domain/onboarding';
import { slugify } from '../domain/recruiting';
import { type AppEnv, getAuth, problem, readJson } from '../http';
import { type Lang, consoleText, mailText, onboardingText } from '../i18n';
import { resolveLang } from '../lang';
import { sendMail } from '../mail';
import { createHrOrg } from '../org-setup';

/**
 * Setting HR up (WP-44). Two ways, both proven by a code sent to an email address:
 * - a new organization with any name: made in login as "<name> · HR", with the person as owner;
 * - an organization the person already owns or administers in login.
 * Nothing is made in login or here until the code is right.
 */
export const onboardingRoutes = new Hono<AppEnv>();

onboardingRoutes.use('/v1/onboarding/*', requireAuth);

const codeKey = (setupId: string, code: string) => sha256Hex(`hr-setup:${setupId}:${code}`);

interface SetupRow {
  id: string;
  user_id: string;
  mode: 'new' | 'existing';
  org_id: string | null;
  name: string;
  slug: string;
  email: string;
  code_hash: string;
  attempts: number;
  sends: number;
  expires_at: number;
  completed_at: number | null;
}

/** A free careers address from a name (`-2`, `-3`… when taken). */
export async function freeCareersSlug(db: D1Database, name: string): Promise<string> {
  const base = slugify(name) || 'kurum';
  for (let n = 1; n < 50; n++) {
    const candidate = n === 1 ? base : `${base}-${n}`;
    const taken = await db.prepare('SELECT 1 FROM orgs WHERE slug = ?').bind(candidate).first();
    if (!taken) return candidate;
  }
  return `${base}-${Date.now() % 100000}`;
}

async function sendCode(
  c: Context<AppEnv>,
  lang: Lang,
  setup: { id: string; email: string; name: string },
): Promise<string> {
  const code = codeFromBytes(crypto.getRandomValues(new Uint8Array(4)));
  const ot = onboardingText(lang);
  await sendMail(c.env, {
    to: setup.email,
    fromName: '2earl İK',
    subject: ot.mailSubject,
    paragraphs: ot.mailBody(code, setup.name),
    footer: mailText(lang).footer('2earl'),
  });
  return codeKey(setup.id, code);
}

/** Step 1: the details, checked, and a code sent. */
onboardingRoutes.post('/v1/onboarding/start', async (c) => {
  const auth = getAuth(c);
  if (auth.subject.type !== 'user' || !auth.sessionId) return problem(c, 403, 'forbidden');
  const body = (await readJson(c)) ?? {};
  const parsed = validateSetupInput(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);
  const d = parsed.data;
  const mode = body.mode === 'existing' ? 'existing' : 'new';
  const orgId = mode === 'existing' && typeof body.org_id === 'string' ? body.org_id : null;
  if (mode === 'existing') {
    if (!orgId || !/^org_[A-Za-z0-9_-]{1,60}$/.test(orgId))
      return problem(c, 422, 'invalid_org_id');
    let role: string | null;
    try {
      role = await orgRoleOf(c.env, orgId, auth.subject.id);
    } catch {
      return problem(c, 503, 'auth_unavailable');
    }
    if (role !== 'owner' && role !== 'admin') return problem(c, 403, 'not_org_admin');
    const exists = await c.env.DB.prepare('SELECT 1 FROM orgs WHERE id = ?').bind(orgId).first();
    if (exists) return problem(c, 409, 'org_already_exists');
  }
  if (await c.env.DB.prepare('SELECT 1 FROM orgs WHERE slug = ?').bind(d.slug).first()) {
    return problem(c, 409, 'slug_taken');
  }
  const now = systemClock.now();
  const recent = await c.env.DB.prepare(
    'SELECT COUNT(*) AS n FROM org_setups WHERE user_id = ? AND created_at > ?',
  )
    .bind(auth.subject.id, now - 86_400)
    .first<{ n: number }>();
  if ((recent?.n ?? 0) >= SETUPS_PER_DAY) return problem(c, 429, 'too_many_setups');

  const id = newId('setup');
  const lang = await resolveLang(c, auth.subject.id);
  const hash = await sendCode(c, lang, { id, email: d.email, name: d.name });
  await c.env.DB.prepare(
    `INSERT INTO org_setups (id, user_id, mode, org_id, name, slug, email, code_hash, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      auth.subject.id,
      mode,
      orgId,
      d.name,
      d.slug,
      d.email,
      hash,
      now + SETUP_CODE_TTL_S,
      now,
    )
    .run();
  return c.json({ setup_id: id, next: `/app/new/verify?s=${id}` }, 201);
});

async function ownSetup(c: Context<AppEnv>): Promise<SetupRow | null> {
  const auth = getAuth(c);
  return c.env.DB.prepare('SELECT * FROM org_setups WHERE id = ? AND user_id = ?')
    .bind(c.req.param('setupId'), auth.subject.id)
    .first<SetupRow>();
}

onboardingRoutes.post('/v1/onboarding/:setupId/resend', async (c) => {
  const setup = await ownSetup(c);
  if (!setup || setup.completed_at) return problem(c, 404, 'setup_not_found');
  if (setup.sends >= SETUP_MAX_SENDS) return problem(c, 429, 'too_many_sends');
  const lang = await resolveLang(c, setup.user_id);
  const hash = await sendCode(c, lang, setup);
  const now = systemClock.now();
  await c.env.DB.prepare(
    'UPDATE org_setups SET code_hash = ?, attempts = 0, sends = sends + 1, expires_at = ? WHERE id = ?',
  )
    .bind(hash, now + SETUP_CODE_TTL_S, setup.id)
    .run();
  return c.json({ ok: true, message: onboardingText(lang).resent });
});

/** Step 2: the code; then the organization in login (if new) and in HR, and it opens. */
onboardingRoutes.post('/v1/onboarding/:setupId/verify', async (c) => {
  const auth = getAuth(c);
  const setup = await ownSetup(c);
  if (!setup || setup.completed_at) return problem(c, 404, 'setup_not_found');
  const now = systemClock.now();
  if (setup.expires_at < now || setup.attempts >= SETUP_MAX_ATTEMPTS) {
    return problem(c, 422, 'code_expired');
  }
  const body = (await readJson(c)) ?? {};
  const code = typeof body.code === 'string' ? body.code.replace(/\s+/g, '') : '';
  await c.env.DB.prepare('UPDATE org_setups SET attempts = attempts + 1 WHERE id = ?')
    .bind(setup.id)
    .run();
  if (!/^\d{6}$/.test(code) || (await codeKey(setup.id, code)) !== setup.code_hash) {
    return problem(c, 422, 'code_wrong');
  }
  // Claim the setup so a double submit can't make two organizations.
  const claimed = await c.env.DB.prepare(
    'UPDATE org_setups SET completed_at = ? WHERE id = ? AND completed_at IS NULL',
  )
    .bind(now, setup.id)
    .run();
  if (claimed.meta.changes === 0) return problem(c, 404, 'setup_not_found');
  const release = () =>
    c.env.DB.prepare('UPDATE org_setups SET completed_at = NULL WHERE id = ?').bind(setup.id).run();

  let orgId = setup.org_id;
  try {
    if (setup.mode === 'new') {
      const made = await createOrgInLogin(c.env, auth.subject.id, loginOrgName(setup.name));
      if (!made.ok) {
        await release();
        return problem(
          c,
          made.reason === 'too_many' ? 429 : 409,
          made.reason === 'too_many' ? 'too_many_setups' : 'login_refused',
        );
      }
      orgId = made.orgId;
    } else if (orgId) {
      const enrolment = await enrolOrgInLogin(c.env, orgId, auth.subject.id);
      if (enrolment !== 'active') {
        await release();
        if (enrolment === 'not_allowed') return problem(c, 403, 'not_org_admin');
        if (enrolment === 'not_customer') return problem(c, 409, 'org_not_customer');
        return problem(c, 409, 'hr_suspended');
      }
    }
  } catch (err) {
    await release();
    if (err instanceof AuthzUnavailable) return problem(c, 503, 'auth_unavailable');
    throw err;
  }
  if (!orgId) return problem(c, 404, 'setup_not_found');

  const made = await createHrOrg(c.env.DB, {
    id: orgId,
    name: setup.name,
    slug: setup.slug,
    actor: { type: 'user', id: auth.subject.id },
    now,
    contactEmail: setup.email,
    via: 'verified_setup',
  });
  if (!made.ok) return problem(c, 409, made.error);
  if (auth.sessionId) {
    await c.env.DB.prepare('UPDATE console_sessions SET org_id = ? WHERE id = ?')
      .bind(orgId, auth.sessionId)
      .run();
  }
  const lang = await resolveLang(c, auth.subject.id);
  return c.json({ org_id: orgId, next: '/app', message: onboardingText(lang).done }, 201);
});

/** The form for a new organization, or for one the person already has (`?org=`). */
export function setupForm(
  lang: Lang,
  opts: { mode: 'new' | 'existing'; orgId?: string; name: string; slug: string },
): string {
  const ot = onboardingText(lang);
  const text = consoleText(lang);
  return `<header class="page-head"><div><h1>${escHtml(opts.mode === 'new' ? ot.newTitle : text.setupTitle)}</h1><p>${escHtml(
    opts.mode === 'new' ? ot.newLede : ot.existingLede(opts.name),
  )}</p></div></header>
    <section class="panel current"><div class="panel-body">
    <ul class="checks">${ot.newWill.map((l) => `<li>${escHtml(l)}</li>`).join('')}</ul>
    ${apiForm({
      api: '/v1/onboarding/start',
      extra:
        opts.mode === 'existing' ? { mode: 'existing', org_id: opts.orgId ?? '' } : { mode: 'new' },
      submit: ot.sendCode,
      error: text.setupFailed,
      inner: `${input('name', ot.name, 'text', `required minlength="2" maxlength="55" value="${escHtml(opts.name)}"`, ot.nameHint)}
        ${input('slug', ot.slug, 'text', `required pattern="[a-z0-9-]{2,64}" maxlength="64" value="${escHtml(opts.slug)}"`, ot.slugHint)}
        ${input('email', ot.email, 'email', 'required maxlength="254" autocomplete="email"', ot.emailHint)}`,
    })}
  </div></section>`;
}

/** Step 2's page: the code, a new code, or back to the details. */
export function verifyForm(lang: Lang, setup: { id: string; email: string }): string {
  const ot = onboardingText(lang);
  const text = consoleText(lang);
  return `<header class="page-head"><div><h1>${escHtml(ot.verifyTitle)}</h1><p>${escHtml(ot.verifyLede(maskEmail(setup.email)))}</p></div></header>
    <section class="panel current"><div class="panel-body">
    ${apiForm({
      api: `/v1/onboarding/${encodeURIComponent(setup.id)}/verify`,
      submit: ot.verify,
      error: text.setupFailed,
      inner: input(
        'code',
        ot.code,
        'text',
        'required inputmode="numeric" autocomplete="one-time-code" pattern="[0-9 ]{6,7}" maxlength="7"',
      ),
    })}
    <div class="inline-forms" style="margin-top:1rem">${apiForm({
      api: `/v1/onboarding/${encodeURIComponent(setup.id)}/resend`,
      submit: ot.resend,
      error: text.setupFailed,
      quiet: true,
    })}<a href="/app/new">${escHtml(ot.changeDetails)}</a></div>
  </div></section>`;
}

/** Loads the setup the verify page is for, if it is this person's and still open. */
export async function openSetupOf(
  db: D1Database,
  setupId: string | undefined,
  userId: string,
): Promise<{ id: string; email: string } | null> {
  if (!setupId) return null;
  return db
    .prepare(
      'SELECT id, email FROM org_setups WHERE id = ? AND user_id = ? AND completed_at IS NULL',
    )
    .bind(setupId, userId)
    .first<{ id: string; email: string }>();
}
