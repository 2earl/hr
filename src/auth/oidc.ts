import { loginSignOutUrl, resolveLang } from '../lang';
import { Hono, type MiddlewareHandler } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { createLocalJWKSet, type JSONWebKeySet, jwtVerify } from 'jose';
import { systemClock } from '../adapters/system';
import { b64u, newId, safeEqual, sha256 } from '../crypto';
import { HR_SCOPES } from '../domain/authz-manifest';
import { type AppEnv, problem } from '../http';
import { type AuthServerBinding, validateBearerRequest } from './token';

export const CONSOLE_SCOPE = 'hr:console';
const LOGIN_COOKIE = 'hr_login';
const SESSION_COOKIE = 'hr_session';
const SESSION_TTL_S = 60 * 60 * 12; // 12 hours
const BACKCHANNEL_EVENT = 'http://schemas.openid.net/event/backchannel-logout';
const SAFE_NEXT = /^\/(app|careers)(\/[A-Za-z0-9._~/-]*)?(\?org=org_[A-Za-z0-9_-]{1,60})?$/;

export const oidcAuth = new Hono<AppEnv>();

export const clientId = (origin: string) => `${origin}/auth/client.json`;
const redirectUri = (origin: string) => `${origin}/auth/callback`;
const backchannelLogoutUri = (origin: string) => `${origin}/auth/backchannel-logout`;

function safeNext(v: string | undefined): string {
  if (!v || v.includes('//') || v.includes('..') || !SAFE_NEXT.test(v)) return '/app';
  return v;
}

const randomToken = () => b64u.enc(crypto.getRandomValues(new Uint8Array(32)));

interface SessionRow {
  id: string;
  user_id: string;
  sid: string | null;
  area: 'tenant' | 'staff';
  org_id: string | null;
  aal2_at: number | null;
  csrf_token: string;
  expires_at: number;
}

/** Client ID Metadata Document for OAuth 2.1 / OIDC public client with PKCE. */
oidcAuth.get('/client.json', (c) =>
  c.json(
    {
      client_id: clientId(c.env.ORIGIN),
      client_name: '2earl HR',
      redirect_uris: [redirectUri(c.env.ORIGIN)],
      grant_types: ['authorization_code'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
      scope: HR_SCOPES.join(' '),
      backchannel_logout_uri: backchannelLogoutUri(c.env.ORIGIN),
      backchannel_logout_session_required: true,
    },
    200,
    { 'cache-control': 'public, max-age=300' },
  ),
);

oidcAuth.get('/login', async (c) => {
  const area: 'tenant' | 'staff' = c.req.query('area') === 'staff' ? 'staff' : 'tenant';
  const org = c.req.query('org');
  const state = randomToken();
  const verifier = randomToken();
  const challenge = b64u.enc(await sha256(verifier));

  setCookie(
    c,
    LOGIN_COOKIE,
    JSON.stringify({
      s: state,
      v: verifier,
      a: area,
      o: org && /^org_[A-Za-z0-9_-]{1,60}$/.test(org) ? org : null,
      n: safeNext(c.req.query('next')),
    }),
    {
      prefix: 'host',
      httpOnly: true,
      secure: true,
      sameSite: 'Lax',
      path: '/',
      maxAge: 600,
    },
  );

  const url = new URL('/authorize', c.env.LOGIN_ORIGIN);
  const q = url.searchParams;
  q.set('response_type', 'code');
  q.set('client_id', clientId(c.env.ORIGIN));
  q.set('redirect_uri', redirectUri(c.env.ORIGIN));
  q.set('scope', CONSOLE_SCOPE);
  q.set('state', state);
  q.set('code_challenge', challenge);
  q.set('code_challenge_method', 'S256');
  q.set('resource', c.env.RESOURCE);
  if (org && /^org_[A-Za-z0-9_-]{1,60}$/.test(org)) q.set('organization', org);
  if (area === 'staff' || c.req.query('aal2') === '1') q.set('acr_values', 'urn:2earl:aal2');
  // login.2earl.com shows its pages in the same language (OpenID Connect ui_locales).
  q.set('ui_locales', await resolveLang(c, null));

  return c.redirect(url.toString(), 302);
});

oidcAuth.get('/callback', async (c) => {
  const rawCookie = getCookie(c, LOGIN_COOKIE, 'host');
  deleteCookie(c, LOGIN_COOKIE, { prefix: 'host', path: '/', secure: true });
  if (!rawCookie) return problem(c, 400, 'invalid_login_state');

  let parsed: { s: string; v: string; a: 'tenant' | 'staff'; o: string | null; n: string };
  try {
    parsed = JSON.parse(rawCookie) as typeof parsed;
  } catch {
    return problem(c, 400, 'invalid_login_state');
  }

  const state = c.req.query('state') ?? '';
  const code = c.req.query('code') ?? '';
  const iss = c.req.query('iss');
  const oauthError = c.req.query('error');
  if (!state || !safeEqual(state, parsed.s)) {
    return problem(c, 400, 'invalid_login_state');
  }
  // RFC 9207 issuer check
  if (iss && iss !== c.env.LOGIN_ORIGIN) {
    return problem(c, 400, 'invalid_issuer');
  }
  if (oauthError) {
    return problem(c, 400, 'sign_in_refused');
  }
  if (!code) {
    return problem(c, 400, 'invalid_login_state');
  }

  const authServer = c.env.AUTH_SERVER as unknown as AuthServerBinding;
  const body = new URLSearchParams({
    grant_type: 'authorization_code',
    code,
    redirect_uri: redirectUri(c.env.ORIGIN),
    client_id: clientId(c.env.ORIGIN),
    code_verifier: parsed.v,
    resource: c.env.RESOURCE,
  });

  let tokenRes: Response;
  try {
    tokenRes = await authServer.fetch('https://login.2earl.com/oauth/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }

  if (!tokenRes.ok) return problem(c, 401, 'token_exchange_failed');
  const tokenJson = await tokenRes.json<{ access_token?: string }>();
  if (!tokenJson.access_token) return problem(c, 401, 'token_exchange_failed');

  let validated: Awaited<ReturnType<AuthServerBinding['validateToken']>>;
  try {
    validated = await authServer.validateToken(c.env.RESOURCE, tokenJson.access_token);
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }
  if (!validated) return problem(c, 401, 'invalid_token');

  const now = systemClock.now();
  const sessionId = newId('hrs');
  const csrfToken = randomToken();
  const aal2At = typeof validated.props?.aal2At === 'number' ? validated.props.aal2At : null;
  const sid = typeof validated.props?.sid === 'string' ? validated.props.sid : null;
  const orgId = typeof validated.props?.org === 'string' ? validated.props.org : parsed.o;

  await c.env.DB.prepare(
    `INSERT INTO console_sessions
       (id, user_id, sid, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      sessionId,
      validated.userId,
      sid,
      parsed.a,
      orgId,
      aal2At,
      csrfToken,
      now,
      now,
      now + SESSION_TTL_S,
    )
    .run();

  setCookie(c, SESSION_COOKIE, sessionId, {
    prefix: 'host',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_S,
  });

  return c.redirect(parsed.n, 302);
});

oidcAuth.post('/logout', async (c) => {
  const sid = getCookie(c, SESSION_COOKIE, 'host');
  if (sid) {
    await c.env.DB.prepare('DELETE FROM console_sessions WHERE id = ?').bind(sid).run();
  }
  deleteCookie(c, SESSION_COOKIE, { prefix: 'host', path: '/', secure: true });
  // Then login's sign-out screen: only hr, every 2earl app in this browser, or everywhere (login
  // DESIGN §4.11). The console's form goes there; a plain form post is sent there.
  const endSession = loginSignOutUrl(
    c.env.LOGIN_ORIGIN,
    clientId(c.env.ORIGIN),
    `${c.env.ORIGIN}/`,
  );
  const type = c.req.header('content-type') ?? '';
  if (
    type.startsWith('application/x-www-form-urlencoded') ||
    type.startsWith('multipart/form-data')
  ) {
    return c.redirect(endSession, 303);
  }
  return c.json({ ok: true, end_session: endSession });
});

/** OIDC Back-Channel Logout 1.0 */
oidcAuth.post('/backchannel-logout', async (c) => {
  const form = await c.req.parseBody();
  const logoutToken = typeof form.logout_token === 'string' ? form.logout_token : '';
  if (!logoutToken) return problem(c, 400, 'invalid_logout_token');

  const authServer = c.env.AUTH_SERVER as unknown as AuthServerBinding;
  let jwks: JSONWebKeySet;
  try {
    const res = await authServer.fetch('https://login.2earl.com/.well-known/jwks.json');
    if (!res.ok) return problem(c, 503, 'auth_unavailable');
    jwks = await res.json<JSONWebKeySet>();
  } catch {
    return problem(c, 503, 'auth_unavailable');
  }

  try {
    const keySet = createLocalJWKSet(jwks);
    const { payload } = await jwtVerify(logoutToken, keySet, {
      issuer: c.env.LOGIN_ORIGIN,
      audience: clientId(c.env.ORIGIN),
    });
    const events = payload.events as Record<string, unknown> | undefined;
    if (!events || !(BACKCHANNEL_EVENT in events)) {
      return problem(c, 400, 'invalid_logout_token');
    }
    const sub = payload.sub;
    const sid = typeof payload.sid === 'string' ? payload.sid : null;
    if (!sub) return problem(c, 400, 'invalid_logout_token');

    if (sid) {
      await c.env.DB.prepare('DELETE FROM console_sessions WHERE user_id = ? AND sid = ?')
        .bind(sub, sid)
        .run();
    } else {
      await c.env.DB.prepare('DELETE FROM console_sessions WHERE user_id = ?').bind(sub).run();
    }
    return c.json({ ok: true });
  } catch {
    return problem(c, 400, 'invalid_logout_token');
  }
});

oidcAuth.get('/me', async (c) => {
  const sessionId = getCookie(c, SESSION_COOKIE, 'host');
  if (!sessionId) return problem(c, 401, 'unauthorized');
  const now = systemClock.now();
  const row = await c.env.DB.prepare(
    'SELECT id, user_id, area, org_id, aal2_at, expires_at FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, now)
    .first<SessionRow>();
  if (!row) return problem(c, 401, 'unauthorized');
  return c.json({
    user_id: row.user_id,
    area: row.area,
    org_id: row.org_id,
    aal2_at: row.aal2_at,
  });
});

/**
 * Authenticates requests via either:
 * 1. `Authorization: Bearer ...` or `DPoP ...` validated with `AUTH_SERVER`, OR
 * 2. `__Host-hr_session` cookie (with CSRF header check on unsafe HTTP methods).
 */
export const requireAuth: MiddlewareHandler<AppEnv> = async (c, next) => {
  const authHeader = c.req.header('authorization');
  if (authHeader) {
    const res = await validateBearerRequest(c);
    if (res instanceof Response) return res;
    c.set('auth', res);
    await next();
    return;
  }

  const sessionId = getCookie(c, SESSION_COOKIE, 'host');
  if (!sessionId) return problem(c, 401, 'unauthorized');

  const now = systemClock.now();
  const row = await c.env.DB.prepare(
    'SELECT * FROM console_sessions WHERE id = ? AND expires_at > ?',
  )
    .bind(sessionId, now)
    .first<SessionRow>();
  if (!row) return problem(c, 401, 'unauthorized');

  const method = c.req.method.toUpperCase();
  if (method !== 'GET' && method !== 'HEAD' && method !== 'OPTIONS') {
    const csrf = c.req.header('x-csrf-token') ?? '';
    if (!safeEqual(csrf, row.csrf_token)) return problem(c, 403, 'invalid_csrf');
  }

  await c.env.DB.prepare('UPDATE console_sessions SET last_seen_at = ? WHERE id = ?')
    .bind(now, row.id)
    .run();

  c.set('auth', {
    subject: { type: 'user', id: row.user_id },
    orgId: row.org_id,
    scopes: [CONSOLE_SCOPE],
    aal2At: row.aal2_at,
    ip: c.req.header('cf-connecting-ip') ?? null,
    isServiceAccount: false,
    sessionId: row.id,
  });
  await next();
};
