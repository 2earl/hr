import { appendAudit } from './audit';

/**
 * Daily upkeep (cron, wrangler.jsonc): what the privacy notice promises happens by itself.
 * - Archived applications are erased once the organization's retention period has passed
 *   (with their messages, reviews and observations).
 * - Expired console sessions and spent rate-limit windows are removed.
 */
export async function runDailyUpkeep(env: Env, now: number): Promise<{ purged: number }> {
  const orgs = await env.DB.prepare(
    "SELECT id, retention_days FROM orgs WHERE status = 'active'",
  ).all<{ id: string; retention_days: number }>();
  let purged = 0;
  for (const org of orgs.results) {
    const cutoff = now - org.retention_days * 86_400;
    const old =
      "SELECT id FROM candidates WHERE org_id = ? AND stage = 'archived' AND updated_at < ?";
    const results = await env.DB.batch([
      env.DB.prepare(
        `DELETE FROM candidate_messages WHERE org_id = ? AND candidate_id IN (${old})`,
      ).bind(org.id, org.id, cutoff),
      env.DB.prepare(
        `DELETE FROM candidate_feedback WHERE org_id = ? AND candidate_id IN (${old})`,
      ).bind(org.id, org.id, cutoff),
      env.DB.prepare(
        `DELETE FROM firasah_touchpoints WHERE org_id = ? AND candidate_id IN (${old})`,
      ).bind(org.id, org.id, cutoff),
      env.DB.prepare(
        "DELETE FROM candidates WHERE org_id = ? AND stage = 'archived' AND updated_at < ?",
      ).bind(org.id, cutoff),
    ]);
    const count = results[3]?.meta.changes ?? 0;
    if (count > 0) {
      purged += count;
      await appendAudit(env.DB, {
        org_id: org.id,
        at: now,
        actor_type: 'system',
        actor_id: 'hr:daily-upkeep',
        action: 'compliance.retention_executed',
        target_type: 'org',
        target_id: org.id,
        detail: { purged_candidates: count, automatic: true },
      });
    }
  }
  await env.DB.batch([
    env.DB.prepare('DELETE FROM console_sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(now),
  ]);
  return { purged };
}
