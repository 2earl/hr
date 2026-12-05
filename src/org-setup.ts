import { type AuditActorType, appendAudit } from './audit';
import { newId } from './crypto';
import { DEFAULT_LEAVE_POLICIES, DEFAULT_TR_HIJRI_HOLIDAYS } from './domain/holidays';

/**
 * The HR record of an organization login already knows: the record, the holiday calendar and an
 * annual leave type from day one. Used by `POST /v1/orgs` and by the verified setup (WP-44).
 */
export async function createHrOrg(
  db: D1Database,
  input: {
    id: string;
    name: string;
    slug: string;
    actor: { type: AuditActorType; id: string };
    now: number;
    contactEmail?: string;
    via?: 'api' | 'verified_setup';
  },
): Promise<{ ok: true } | { ok: false; error: 'org_already_exists' | 'slug_taken' }> {
  const { id, name, slug, now } = input;
  const taken = await db
    .prepare('SELECT id FROM orgs WHERE slug = ? AND id != ?')
    .bind(slug, id)
    .first<{ id: string }>();
  if (taken) return { ok: false, error: 'slug_taken' };
  try {
    await db
      .prepare(
        `INSERT INTO orgs (id, name, slug, status, contact_email, contact_verified_at, created_at, updated_at)
         VALUES (?, ?, ?, 'active', ?, ?, ?, ?)`,
      )
      .bind(id, name, slug, input.contactEmail ?? null, input.contactEmail ? now : null, now, now)
      .run();
  } catch {
    return { ok: false, error: 'org_already_exists' };
  }
  // Eids and national holidays are in the calendar from day one, so leave never counts them.
  // So is an annual leave type, so people can ask for leave on day one.
  await db.batch([
    ...DEFAULT_TR_HIJRI_HOLIDAYS.map((h) =>
      db
        .prepare(
          `INSERT OR IGNORE INTO org_holidays (id, org_id, date, name, kind, created_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
        )
        .bind(newId('hol'), id, h.date, h.name, h.kind, now),
    ),
    ...DEFAULT_LEAVE_POLICIES.map((p) =>
      db
        .prepare(
          `INSERT INTO leave_policies (id, org_id, name, leave_type, annual_days, requires_approval, created_at)
           VALUES (?, ?, ?, ?, ?, 1, ?)`,
        )
        .bind(newId('lp'), id, p.name, p.leave_type, p.annual_days, now),
    ),
  ]);
  await appendAudit(db, {
    org_id: id,
    at: now,
    actor_type: input.actor.type,
    actor_id: input.actor.id,
    action: 'org.enrolled',
    target_type: 'org',
    target_id: id,
    detail: { slug, via: input.via ?? 'api', contact_verified: Boolean(input.contactEmail) },
  });
  return { ok: true };
}
