import type { Context } from 'hono';
import { holds } from './authz';
import { type LedgerCapacities, ledgerCapacities, type LedgerViewer } from './domain/trust-ledger';
import { type AppEnv, getAuth } from './http';

export interface LedgerPersonRow {
  id: string;
  user_id: string | null;
  manager_user_id: string | null;
}

/** The person and their manager's login account, within one organization. */
export async function loadLedgerPerson(
  db: D1Database,
  orgId: string,
  personId: string,
): Promise<LedgerPersonRow | null> {
  return db
    .prepare(
      `SELECT p.id, p.user_id, m.user_id AS manager_user_id
       FROM people p
       LEFT JOIN people m ON m.id = p.manager_id AND m.org_id = p.org_id
       WHERE p.id = ? AND p.org_id = ?`,
    )
    .bind(personId, orgId)
    .first<LedgerPersonRow>();
}

/**
 * The caller's capacities on a person's ledger. Asks login whether the caller holds
 * `hr:people.write` for this person; throws `AuthzUnavailable` when login can't be asked.
 */
export async function capacitiesFor(
  c: Context<AppEnv>,
  orgId: string,
  person: LedgerPersonRow,
): Promise<{ viewer: LedgerViewer; capacities: LedgerCapacities }> {
  const auth = getAuth(c);
  const holdsPeopleWrite = await holds(c.env, auth, orgId, 'hr:people.write', {
    type: 'person',
    id: person.id,
  });
  const viewer: LedgerViewer = {
    subjectId: auth.subject.id,
    isUser: auth.subject.type === 'user',
    holdsPeopleWrite,
  };
  return {
    viewer,
    capacities: ledgerCapacities(viewer, {
      userId: person.user_id,
      managerUserId: person.manager_user_id,
    }),
  };
}
