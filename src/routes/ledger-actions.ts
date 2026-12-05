import type { Context } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import {
  type CovenantParty,
  validateCheckinResponse,
  validateReflection,
} from '../domain/trust-ledger';
import { type AppEnv, getAuth, problem, readJson } from '../http';

/**
 * Ledger actions shared by the steward routes (`/people/:personId/...`) and the person's own
 * routes (`/me/...`). Callers decide who may act; these only act and audit (no personal data in
 * the audit detail).
 */

export async function acknowledgeCovenant(
  c: Context<AppEnv>,
  orgId: string,
  personId: string,
  covenantId: string,
  party: CovenantParty,
): Promise<Response> {
  const auth = getAuth(c);
  const now = systemClock.now();
  const col = party === 'manager' ? 'manager_acknowledged_at' : 'person_acknowledged_at';
  const res = await c.env.DB.prepare(
    `UPDATE amanah_covenants SET ${col} = ?, updated_at = ? WHERE id = ? AND person_id = ? AND org_id = ?`,
  )
    .bind(now, now, covenantId, personId, orgId)
    .run();
  if (!res.meta.changes) return problem(c, 404, 'covenant_not_found');

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'covenant.acknowledged',
    target_type: 'person',
    target_id: personId,
    detail: { covenant_id: covenantId, party },
  });
  return c.json({ id: covenantId, party, acknowledged_at: now });
}

export async function reflectOnNaseehah(
  c: Context<AppEnv>,
  orgId: string,
  personId: string,
  reviewId: string,
): Promise<Response> {
  const auth = getAuth(c);
  const body = (await readJson(c)) ?? {};
  const parsed = validateReflection(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);

  const now = systemClock.now();
  const res = await c.env.DB.prepare(
    `UPDATE naseehah_reviews
     SET person_reflection = ?, acknowledged_at = ?, updated_at = ?
     WHERE id = ? AND person_id = ? AND org_id = ?`,
  )
    .bind(parsed.data.person_reflection, now, now, reviewId, personId, orgId)
    .run();
  if (!res.meta.changes) return problem(c, 404, 'review_not_found');

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'naseehah.reflected',
    target_type: 'person',
    target_id: personId,
    detail: { review_id: reviewId },
  });
  return c.json({ id: reviewId, acknowledged_at: now });
}

/** The person's side of a check-in: did the organization keep its promises to them? */
export async function respondToCheckin(
  c: Context<AppEnv>,
  orgId: string,
  personId: string,
  checkinId: string,
): Promise<Response> {
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');
  const parsed = validateCheckinResponse(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);

  const now = systemClock.now();
  const res = await c.env.DB.prepare(
    `UPDATE shura_checkins
     SET person_org_kept_promises = ?, person_note = ?, person_responded_at = ?
     WHERE id = ? AND person_id = ? AND org_id = ?`,
  )
    .bind(parsed.data.org_kept_promises ? 1 : 0, parsed.data.note, now, checkinId, personId, orgId)
    .run();
  if (!res.meta.changes) return problem(c, 404, 'checkin_not_found');

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'shura.person_responded',
    target_type: 'person',
    target_id: personId,
    detail: { checkin_id: checkinId, org_kept_promises: parsed.data.org_kept_promises },
  });
  return c.json({
    id: checkinId,
    org_kept_promises: parsed.data.org_kept_promises,
    responded_at: now,
  });
}

/** Everything HR keeps about one person (GDPR Art. 15/20, KVKK Art. 11). */
export async function exportPersonRecord(
  db: D1Database,
  orgId: string,
  person: { id: string },
): Promise<Record<string, unknown>> {
  const q = (table: string) =>
    db.prepare(`SELECT * FROM ${table} WHERE org_id = ? AND person_id = ?`).bind(orgId, person.id);
  const [tasks, balances, requests, covenants, checkins, naseehah, compensation] = await db.batch([
    q('onboarding_tasks'),
    q('leave_balances'),
    q('leave_requests'),
    q('amanah_covenants'),
    q('shura_checkins'),
    q('naseehah_reviews'),
    q('compensation_terms'),
  ]);
  return {
    person,
    onboarding_tasks: tasks?.results ?? [],
    leave_balances: balances?.results ?? [],
    leave_requests: requests?.results ?? [],
    amanah_covenants: covenants?.results ?? [],
    shura_checkins: checkins?.results ?? [],
    naseehah_reviews: naseehah?.results ?? [],
    compensation_terms: compensation?.results ?? [],
  };
}
