import { env } from 'cloudflare:workers';
import { sessionKey } from '../src/session';

/**
 * A console session for tests: stores it the way the app does (only the secret's hash) and
 * returns the cookie header. `strong` marks a recent AAL2 sign-in.
 */
export async function consoleCookie(
  userId: string,
  orgId: string | null,
  options: { secret?: string; strong?: boolean; csrf?: string } = {},
): Promise<string> {
  const secret = options.secret ?? `ses_${userId}_${orgId ?? 'none'}`;
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare(
    `INSERT OR REPLACE INTO console_sessions (id, user_id, area, org_id, aal2_at, csrf_token, created_at, last_seen_at, expires_at)
     VALUES (?, ?, 'tenant', ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      await sessionKey(secret),
      userId,
      orgId,
      options.strong === false ? null : now,
      options.csrf ?? 'csrf_ok',
      now,
      now,
      now + 3600,
    )
    .run();
  return `__Host-hr_session=${secret}`;
}
