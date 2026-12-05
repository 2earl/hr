import { WorkerEntrypoint } from 'cloudflare:workers';
import { systemClock } from './adapters/system';
import { appendAudit } from './audit';

const USER_ID_RE = /^[\x21-\x7e]{1,128}$/;
const ORG_ID_RE = /^org_[A-Za-z0-9_-]{1,60}$/;

/**
 * Handles `AccountEvents` RPC calls from `login.2earl.com`:
 * - `deleteUser(userId)`
 * - `exportUser(userId)`
 * - `deleteOrganization(orgId)`
 */
export async function deleteUserData(env: Env, userId: string, now: number): Promise<void> {
  if (!USER_ID_RE.test(userId)) return;
  await env.DB.batch([
    env.DB.prepare('DELETE FROM console_sessions WHERE user_id = ?').bind(userId),
    env.DB.prepare('DELETE FROM calendar_feeds WHERE user_id = ?').bind(userId),
    env.DB.prepare('UPDATE people SET user_id = NULL, updated_at = ? WHERE user_id = ?').bind(
      now,
      userId,
    ),
  ]);
  await appendAudit(env.DB, {
    org_id: 'platform',
    at: now,
    actor_type: 'system',
    actor_id: 'login:account-events',
    action: 'account.deleted',
    target_type: 'user',
    target_id: 'redacted',
  });
}

export async function exportUserData(env: Env, userId: string): Promise<unknown> {
  if (!USER_ID_RE.test(userId)) return { service: 'hr', console_sessions: [], people: [] };
  const [sessions, profiles] = await env.DB.batch([
    env.DB.prepare(
      'SELECT area, org_id, created_at, last_seen_at, expires_at FROM console_sessions WHERE user_id = ?',
    ).bind(userId),
    env.DB.prepare(
      'SELECT id, org_id, full_name, email, title, department, employment_type, start_date, status FROM people WHERE user_id = ?',
    ).bind(userId),
  ]);
  return {
    service: 'hr',
    console_sessions: sessions?.results ?? [],
    people: profiles?.results ?? [],
  };
}

export async function deleteOrganizationData(env: Env, orgId: string, now: number): Promise<void> {
  if (!ORG_ID_RE.test(orgId)) return;
  await env.DB.batch([
    env.DB.prepare("UPDATE orgs SET status = 'suspended', updated_at = ? WHERE id = ?").bind(
      now,
      orgId,
    ),
    env.DB.prepare("UPDATE jobs SET status = 'archived', updated_at = ? WHERE org_id = ?").bind(
      now,
      orgId,
    ),
    env.DB.prepare('DELETE FROM console_sessions WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM calendar_feeds WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM ai_usage WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM offers WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM candidate_messages WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM firasah_touchpoints WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM candidate_feedback WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM candidates WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM amanah_covenants WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM shura_checkins WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM naseehah_reviews WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM compensation_terms WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM onboarding_tasks WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM leave_requests WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM leave_balances WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM leave_policies WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM org_holidays WHERE org_id = ?').bind(orgId),
    env.DB.prepare('DELETE FROM people WHERE org_id = ?').bind(orgId),
  ]);
  await appendAudit(env.DB, {
    org_id: orgId,
    at: now,
    actor_type: 'system',
    actor_id: 'login:account-events',
    action: 'organization.deleted',
    target_type: 'org',
    target_id: orgId,
  });
}

export class AccountEvents extends WorkerEntrypoint<Env> {
  async deleteUser(userId: string): Promise<void> {
    await deleteUserData(this.env, userId, systemClock.now());
  }

  async exportUser(userId: string): Promise<unknown> {
    return exportUserData(this.env, userId);
  }

  async deleteOrganization(orgId: string): Promise<void> {
    await deleteOrganizationData(this.env, orgId, systemClock.now());
  }
}
