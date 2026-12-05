import { newId, sha256Hex } from './crypto';

export type AuditActorType = 'user' | 'service_account' | 'system' | 'public';

export interface AuditEntryInput {
  org_id: string;
  at: number;
  actor_type: AuditActorType;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  detail?: Record<string, string | number | boolean | null>;
}

export interface AuditRow {
  id: string;
  org_id: string;
  seq: number;
  at: number;
  actor_type: AuditActorType;
  actor_id: string;
  action: string;
  target_type: string;
  target_id: string;
  detail_json: string;
  prev_hash: string;
  hash: string;
}

const GENESIS_HASH = '0'.repeat(64);

async function computeAuditHash(row: Omit<AuditRow, 'hash'>): Promise<string> {
  const payload = JSON.stringify({
    id: row.id,
    org_id: row.org_id,
    seq: row.seq,
    at: row.at,
    actor_type: row.actor_type,
    actor_id: row.actor_id,
    action: row.action,
    target_type: row.target_type,
    target_id: row.target_id,
    detail_json: row.detail_json,
    prev_hash: row.prev_hash,
  });
  return sha256Hex(payload);
}

/**
 * Appends an immutable, hash-chained audit entry for an organization (or `'platform'`).
 * Never include PII (names, emails, phone numbers, free-text notes) in `detail`.
 *
 * Two writers can read the same last entry at once; `UNIQUE(org_id, seq)` refuses the second,
 * which then reads the new last entry and tries again, so no entry is lost and the chain holds.
 */
export async function appendAudit(db: D1Database, input: AuditEntryInput): Promise<AuditRow> {
  let lastError: unknown;
  for (let attempt = 0; attempt < 40; attempt++) {
    try {
      return await appendAuditOnce(db, input);
    } catch (err) {
      lastError = err;
      if (!/UNIQUE|constraint/i.test(err instanceof Error ? err.message : String(err))) throw err;
      // A short random pause, so writers that collided don't collide again.
      await new Promise((resolve) => setTimeout(resolve, Math.random() * 5 * (attempt + 1)));
    }
  }
  throw lastError;
}

async function appendAuditOnce(db: D1Database, input: AuditEntryInput): Promise<AuditRow> {
  const last = await db
    .prepare('SELECT seq, hash FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT 1')
    .bind(input.org_id)
    .first<{ seq: number; hash: string }>();

  const seq = (last?.seq ?? 0) + 1;
  const prevHash = last?.hash ?? GENESIS_HASH;
  const id = newId('aud');
  const detailJson = JSON.stringify(input.detail ?? {});

  const base: Omit<AuditRow, 'hash'> = {
    id,
    org_id: input.org_id,
    seq,
    at: input.at,
    actor_type: input.actor_type,
    actor_id: input.actor_id,
    action: input.action,
    target_type: input.target_type,
    target_id: input.target_id,
    detail_json: detailJson,
    prev_hash: prevHash,
  };
  const hash = await computeAuditHash(base);
  const full: AuditRow = { ...base, hash };

  await db
    .prepare(
      `INSERT INTO audit_logs
         (id, org_id, seq, at, actor_type, actor_id, action, target_type, target_id, detail_json, prev_hash, hash)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
    .bind(
      full.id,
      full.org_id,
      full.seq,
      full.at,
      full.actor_type,
      full.actor_id,
      full.action,
      full.target_type,
      full.target_id,
      full.detail_json,
      full.prev_hash,
      full.hash,
    )
    .run();

  return full;
}

export async function listAuditLogs(
  db: D1Database,
  orgId: string,
  limit = 100,
): Promise<AuditRow[]> {
  const safeLimit = Math.min(Math.max(1, limit), 500);
  const res = await db
    .prepare('SELECT * FROM audit_logs WHERE org_id = ? ORDER BY seq DESC LIMIT ?')
    .bind(orgId, safeLimit)
    .all<AuditRow>();
  return res.results;
}

export async function verifyAuditChain(
  db: D1Database,
  orgId: string,
): Promise<{ valid: boolean; count: number; brokenAtSeq?: number }> {
  const res = await db
    .prepare('SELECT * FROM audit_logs WHERE org_id = ? ORDER BY seq ASC')
    .bind(orgId)
    .all<AuditRow>();

  let expectedPrev = GENESIS_HASH;
  let expectedSeq = 1;
  for (const row of res.results) {
    if (row.seq !== expectedSeq || row.prev_hash !== expectedPrev) {
      return { valid: false, count: res.results.length, brokenAtSeq: row.seq };
    }
    const { hash, ...rest } = row;
    const recomputed = await computeAuditHash(rest);
    if (recomputed !== hash) {
      return { valid: false, count: res.results.length, brokenAtSeq: row.seq };
    }
    expectedPrev = hash;
    expectedSeq += 1;
  }
  return { valid: true, count: res.results.length };
}
