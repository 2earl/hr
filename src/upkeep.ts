import { appendAudit } from './audit';
import { dateText } from './console/forms';
import { buildDigests, type DigestPerson } from './domain/digest';
import { mailText } from './i18n';
import { readAccountLocale } from './lang';
import { sendMail } from './mail';

/** Weekday mornings (09:17 in Türkiye): the email of what each person owes today. */
export const DIGEST_CRON = '17 6 * * 1-5';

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
      env.DB.prepare(`DELETE FROM offers WHERE org_id = ? AND candidate_id IN (${old})`).bind(
        org.id,
        org.id,
        cutoff,
      ),
      env.DB.prepare(
        `DELETE FROM candidate_interviewers WHERE org_id = ? AND candidate_id IN (${old})`,
      ).bind(org.id, org.id, cutoff),
      env.DB.prepare(
        "DELETE FROM candidates WHERE org_id = ? AND stage = 'archived' AND updated_at < ?",
      ).bind(org.id, cutoff),
    ]);
    const count = results[results.length - 1]?.meta.changes ?? 0;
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
  // After the last day: the record closes and the private calendar link stops.
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  await env.DB.batch([
    env.DB.prepare(
      "DELETE FROM calendar_feeds WHERE person_id IN (SELECT id FROM people WHERE status = 'offboarding' AND end_date < ?)",
    ).bind(today),
    env.DB.prepare(
      "UPDATE people SET status = 'terminated', updated_at = ? WHERE status = 'offboarding' AND end_date < ?",
    ).bind(now, today),
    // Offers not answered in time close; the candidate's link then says so.
    env.DB.prepare(
      "UPDATE offers SET status = 'expired', updated_at = ? WHERE status = 'sent' AND expires_on < ?",
    ).bind(now, today),
    env.DB.prepare('DELETE FROM console_sessions WHERE expires_at < ?').bind(now),
    env.DB.prepare('DELETE FROM rate_limits WHERE reset_at < ?').bind(now),
  ]);
  return { purged };
}

/**
 * The weekday email (WP-38): to each person with a linked account who owes something today and
 * hasn't turned it off. Returns how many were sent.
 */
export async function sendDailyDigests(env: Env, now: number): Promise<number> {
  const today = new Date(now * 1000).toISOString().slice(0, 10);
  const orgs = await env.DB.prepare("SELECT id, name FROM orgs WHERE status = 'active'").all<{
    id: string;
    name: string;
  }>();
  let sent = 0;
  for (const org of orgs.results) {
    const [people, jobs, late, leave, checkins, covenants, reviews] = await env.DB.batch([
      env.DB.prepare(
        `SELECT id, user_id, email, full_name, manager_id, start_date, status, digest_opt_out
         FROM people WHERE org_id = ? AND status != 'terminated'`,
      ).bind(org.id),
      env.DB.prepare(
        "SELECT id, title, created_by, hiring_manager_id FROM jobs WHERE org_id = ? AND status IN ('published', 'closed')",
      ).bind(org.id),
      env.DB.prepare(
        `SELECT job_id, COUNT(*) AS count FROM candidates
         WHERE org_id = ? AND stage NOT IN ('hired', 'archived') AND sla_due_at IS NOT NULL AND sla_due_at < ?
           AND (last_responded_at IS NULL OR last_responded_at < sla_due_at)
         GROUP BY job_id`,
      ).bind(org.id, now),
      env.DB.prepare(
        "SELECT person_id FROM leave_requests WHERE org_id = ? AND status = 'pending'",
      ).bind(org.id),
      env.DB.prepare(
        "SELECT DISTINCT person_id, milestone FROM shura_checkins WHERE org_id = ? AND milestone != 'periodic'",
      ).bind(org.id),
      // The latest covenant of each person.
      env.DB.prepare(
        `SELECT person_id, manager_acknowledged_at, person_acknowledged_at FROM amanah_covenants c
         WHERE org_id = ? AND created_at = (SELECT MAX(created_at) FROM amanah_covenants d
                                            WHERE d.org_id = c.org_id AND d.person_id = c.person_id)`,
      ).bind(org.id),
      // Named interviews not yet reviewed, for candidates still in the process.
      env.DB.prepare(
        `SELECT ci.person_id, j.title AS job, COUNT(*) AS count
         FROM candidate_interviewers ci
         JOIN candidates c ON c.id = ci.candidate_id AND c.org_id = ci.org_id
         JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
         JOIN people p ON p.id = ci.person_id AND p.org_id = ci.org_id
         WHERE ci.org_id = ? AND c.stage IN ('meet_first', 'interview', 'offer')
           AND NOT EXISTS (SELECT 1 FROM candidate_feedback f
                           WHERE f.org_id = ci.org_id AND f.candidate_id = ci.candidate_id AND f.author_id = p.user_id)
         GROUP BY ci.person_id, j.id`,
      ).bind(org.id),
    ]);
    const list = (people?.results ?? []) as DigestPerson[];
    const digests = buildDigests({
      today,
      people: list,
      jobs: (jobs?.results ?? []) as {
        id: string;
        title: string;
        created_by: string;
        hiring_manager_id: string | null;
      }[],
      lateCandidates: (late?.results ?? []) as { job_id: string; count: number }[],
      pendingLeave: (leave?.results ?? []) as { person_id: string }[],
      checkinsRecorded: new Set(
        ((checkins?.results ?? []) as { person_id: string; milestone: string }[]).map(
          (k) => `${k.person_id}:${k.milestone}`,
        ),
      ),
      covenants: (
        (covenants?.results ?? []) as {
          person_id: string;
          manager_acknowledged_at: number | null;
          person_acknowledged_at: number | null;
        }[]
      ).map((c) => ({
        person_id: c.person_id,
        manager_ack: c.manager_acknowledged_at !== null,
        person_ack: c.person_acknowledged_at !== null,
      })),
      reviewsDue: (reviews?.results ?? []) as { person_id: string; job: string; count: number }[],
    });
    const byId = new Map(list.map((p) => [p.id, p]));
    for (const [personId, items] of digests) {
      const p = byId.get(personId);
      if (!p?.user_id || !items.length) continue;
      const lang = (await readAccountLocale(env.AUTH_SERVER, p.user_id)) ?? 'tr';
      const mt = mailText(lang);
      const ok = await sendMail(env, {
        to: p.email,
        fromName: org.name,
        subject: mt.digestSubject(items.length),
        paragraphs: [
          mt.digestIntro,
          items.map((i) => `• ${mt.digestItem(i, (d) => dateText(lang, d))}`).join('\n'),
          mt.digestOptOut,
        ],
        action: { label: mt.open, url: `${env.ORIGIN}/app` },
        footer: mt.footer(org.name),
      });
      if (ok) sent += 1;
    }
  }
  return sent;
}
