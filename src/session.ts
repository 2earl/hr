import type { Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { systemClock } from './adapters/system';
import { b64u, sha256Hex } from './crypto';
import type { AppEnv } from './http';

/**
 * Console sessions (`__Host-hr_session`). The cookie holds a random secret; the database keeps
 * only its SHA-256, so a copy of the database (a backup, an export, a leak) opens no session.
 */
export const SESSION_COOKIE = 'hr_session';
export const SESSION_TTL_S = 60 * 60 * 12;

/** How recent a strong (AAL2) sign-in must be for pay, exports, erasure and credentials. */
export const STEP_UP_MAX_AGE_S = 60 * 60 * 12;

export interface SessionRow {
  id: string;
  user_id: string;
  sid: string | null;
  area: 'tenant' | 'staff';
  org_id: string | null;
  aal2_at: number | null;
  csrf_token: string;
  created_at: number;
  last_seen_at: number;
  expires_at: number;
}

export const sessionKey = (secret: string): Promise<string> => sha256Hex(`hr-session:${secret}`);

const randomSecret = () => b64u.enc(crypto.getRandomValues(new Uint8Array(32)));

/** Starts a session and sets its cookie. Returns the stored row's key. */
export async function startSession(
  c: Context<AppEnv>,
  row: Omit<SessionRow, 'id' | 'csrf_token' | 'created_at' | 'last_seen_at' | 'expires_at'>,
): Promise<string> {
  const secret = randomSecret();
  const key = await sessionKey(secret);
  const now = systemClock.now();
  await c.env.DB.prepare(
    `INSERT INTO console_sessions
       (id, user_id, sid, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      key,
      row.user_id,
      row.sid,
      row.area,
      row.org_id,
      row.aal2_at,
      randomSecret(),
      now,
      now,
      now + SESSION_TTL_S,
    )
    .run();
  setCookie(c, SESSION_COOKIE, secret, {
    prefix: 'host',
    httpOnly: true,
    secure: true,
    sameSite: 'Lax',
    path: '/',
    maxAge: SESSION_TTL_S,
  });
  return key;
}

/** The live session for this request's cookie, if any. */
export async function loadSession(c: Context<AppEnv>): Promise<SessionRow | null> {
  const secret = getCookie(c, SESSION_COOKIE, 'host');
  if (!secret || secret.length > 200) return null;
  return c.env.DB.prepare('SELECT * FROM console_sessions WHERE id = ? AND expires_at > ?')
    .bind(await sessionKey(secret), systemClock.now())
    .first<SessionRow>();
}

/** Ends this request's session, if any, and clears the cookie. */
export async function endSession(c: Context<AppEnv>): Promise<void> {
  const secret = getCookie(c, SESSION_COOKIE, 'host');
  if (secret && secret.length <= 200) {
    await c.env.DB.prepare('DELETE FROM console_sessions WHERE id = ?')
      .bind(await sessionKey(secret))
      .run();
  }
  deleteCookie(c, SESSION_COOKIE, { prefix: 'host', path: '/', secure: true });
}

/** Whether a strong sign-in (AAL2) happened recently enough for sensitive acts. */
export function recentStrongSignIn(aal2At: number | null, now = systemClock.now()): boolean {
  return aal2At !== null && now - aal2At <= STEP_UP_MAX_AGE_S && aal2At <= now + 60;
}
