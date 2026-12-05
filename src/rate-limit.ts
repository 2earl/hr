import { sha256Hex } from './crypto';

/**
 * A fixed-window counter in D1 (`rate_limits`). The key is hashed, so no address is kept in
 * clear. Returns whether this call is within `limit` for the current window.
 */
export async function withinLimit(
  db: D1Database,
  rawKey: string,
  limit: number,
  windowSeconds: number,
  now: number,
): Promise<boolean> {
  const key = await sha256Hex(rawKey);
  const resetAt = now + windowSeconds;
  const row = await db
    .prepare(
      `INSERT INTO rate_limits (key, count, reset_at) VALUES (?, 1, ?)
       ON CONFLICT(key) DO UPDATE SET
         count = CASE WHEN rate_limits.reset_at <= ? THEN 1 ELSE rate_limits.count + 1 END,
         reset_at = CASE WHEN rate_limits.reset_at <= ? THEN excluded.reset_at ELSE rate_limits.reset_at END
       RETURNING count`,
    )
    .bind(key, resetAt, now, now)
    .first<{ count: number }>();
  return (row?.count ?? 1) <= limit;
}
