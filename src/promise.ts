import { buildPromiseReport } from './domain/promise-report';

/** The window and the smallest number of settled applications a public figure rests on. */
export const PUBLIC_WINDOW_DAYS = 180;
export const PUBLIC_MIN_SETTLED = 5;

export interface PublicPromise {
  percent: number;
  settled: number;
  medianDays: number | null;
  windowDays: number;
}

/**
 * How well an organization kept its answer promise to candidates (WP-41), for its careers pages:
 * only when it chose to publish, and only from enough applications that one person can't be read
 * out of it.
 */
export async function publicPromise(
  db: D1Database,
  org: { id: string; response_sla_days: number; publish_promises?: number },
  now: number,
): Promise<PublicPromise | null> {
  if (org.publish_promises !== 1) return null;
  const since = now - PUBLIC_WINDOW_DAYS * 86_400;
  const rows = await db
    .prepare(
      `SELECT c.created_at, c.stage,
              (SELECT MIN(m.sent_at) FROM candidate_messages m
                WHERE m.org_id = c.org_id AND m.candidate_id = c.id) AS first_answer
       FROM candidates c WHERE c.org_id = ? AND c.created_at >= ?`,
    )
    .bind(org.id, since)
    .all<{ created_at: number; stage: string; first_answer: number | null }>();
  const report = buildPromiseReport({
    now,
    windowDays: PUBLIC_WINDOW_DAYS,
    slaDays: org.response_sla_days,
    leaveDecisionDays: 3,
    candidates: rows.results.map((r) => ({
      createdAt: r.created_at,
      firstAnswerAt: r.first_answer,
      open: r.stage !== 'hired' && r.stage !== 'archived',
    })),
    closures: [],
    checkins: [],
    checkinVerdicts: [],
    covenants: [],
    leave: [],
  });
  const kept = report.candidates.answeredInTime;
  if (kept.percent === null || kept.of < PUBLIC_MIN_SETTLED) return null;
  return {
    percent: kept.percent,
    settled: kept.of,
    medianDays: report.candidates.medianDaysToAnswer,
    windowDays: PUBLIC_WINDOW_DAYS,
  };
}
