import { dueCheckins } from './trust-ledger';

/**
 * The weekday email (WP-38): what each person owes others today — late answers to candidates,
 * leave to decide, check-ins due, covenants to accept. Promises, never scores: it lists what is
 * owed and to whom, and is sent only when something is.
 */
export type DigestItem =
  | { kind: 'late_candidates'; job: string; count: number }
  | { kind: 'leave_to_decide'; name: string }
  | { kind: 'checkin_due'; name: string; milestone: string; due: string; late: boolean }
  | { kind: 'covenant_to_accept' }
  | { kind: 'covenant_for_report'; name: string }
  | { kind: 'review_due'; job: string; count: number };

export interface DigestPerson {
  id: string;
  user_id: string | null;
  email: string;
  full_name: string;
  manager_id: string | null;
  start_date: string;
  status: string;
  digest_opt_out: number;
}

export interface DigestInput {
  today: string;
  people: readonly DigestPerson[];
  jobs: readonly {
    id: string;
    title: string;
    created_by: string;
    hiring_manager_id: string | null;
  }[];
  lateCandidates: readonly { job_id: string; count: number }[];
  pendingLeave: readonly { person_id: string }[];
  checkinsRecorded: ReadonlySet<string>;
  covenants: readonly { person_id: string; manager_ack: boolean; person_ack: boolean }[];
  /** Interviews named but not yet reviewed, per interviewer and opening. */
  reviewsDue?: readonly { person_id: string; job: string; count: number }[];
}

/** Recipients (person IDs) and what they owe; people without a linked account or who opted out get nothing. */
export function buildDigests(input: DigestInput): Map<string, DigestItem[]> {
  const out = new Map<string, DigestItem[]>();
  const active = input.people.filter((p) => p.status !== 'terminated');
  const byId = new Map(active.map((p) => [p.id, p]));
  const byUser = new Map(active.filter((p) => p.user_id).map((p) => [p.user_id ?? '', p]));
  const add = (personId: string | undefined, item: DigestItem) => {
    if (!personId) return;
    const p = byId.get(personId);
    if (!p?.user_id || p.digest_opt_out === 1) return;
    const list = out.get(personId) ?? [];
    list.push(item);
    out.set(personId, list);
  };

  const late = new Map(input.lateCandidates.map((l) => [l.job_id, l.count]));
  for (const job of input.jobs) {
    const count = late.get(job.id) ?? 0;
    if (!count) continue;
    const owners = new Set<string>();
    const creator = byUser.get(job.created_by);
    if (creator) owners.add(creator.id);
    if (job.hiring_manager_id) {
      const hm = byId.get(job.hiring_manager_id) ?? byUser.get(job.hiring_manager_id);
      if (hm) owners.add(hm.id);
    }
    for (const id of owners) add(id, { kind: 'late_candidates', job: job.title, count });
  }

  for (const lr of input.pendingLeave) {
    const p = byId.get(lr.person_id);
    if (p?.manager_id) add(p.manager_id, { kind: 'leave_to_decide', name: p.full_name });
  }

  for (const p of active) {
    if (!p.manager_id) continue;
    const recorded = new Set(
      ['day_30', 'day_60', 'day_90'].filter((m) => input.checkinsRecorded.has(`${p.id}:${m}`)),
    );
    for (const due of dueCheckins(p.start_date, input.today, recorded, 3)) {
      add(p.manager_id, {
        kind: 'checkin_due',
        name: p.full_name,
        milestone: due.milestone,
        due: due.due,
        late: due.late,
      });
    }
  }

  for (const cv of input.covenants) {
    const p = byId.get(cv.person_id);
    if (!p) continue;
    if (!cv.person_ack) add(p.id, { kind: 'covenant_to_accept' });
    if (!cv.manager_ack && p.manager_id)
      add(p.manager_id, { kind: 'covenant_for_report', name: p.full_name });
  }
  for (const r of input.reviewsDue ?? []) {
    add(r.person_id, { kind: 'review_due', job: r.job, count: r.count });
  }
  return out;
}
