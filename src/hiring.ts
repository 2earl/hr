import { type AuditActorType, appendAudit } from './audit';
import { newId } from './crypto';
import { defaultOnboardingTasks } from './domain/people';
import type { PeopleEmploymentType } from './domain/types';

/**
 * A candidate becomes a person: the HR record, the onboarding tasks and, with an accepted offer,
 * the pay terms — the same way from "Hire" and from an accepted offer.
 */
export async function hireCandidate(
  db: D1Database,
  input: {
    orgId: string;
    candidateId: string;
    fullName: string;
    email: string;
    title: string;
    department: string;
    employmentType: PeopleEmploymentType;
    startDate: string;
    actor: { type: AuditActorType; id: string };
    now: number;
    pay?: { currency: string; monthly_amount_minor: number; payment_day: number };
  },
): Promise<
  { ok: true; personId: string; tasks: number } | { ok: false; error: 'person_already_exists' }
> {
  const { orgId, now } = input;
  const personId = newId('emp');
  try {
    await db
      .prepare(
        `INSERT INTO people
           (id, org_id, full_name, email, title, department, employment_type, start_date, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'onboarding', ?, ?)`,
      )
      .bind(
        personId,
        orgId,
        input.fullName,
        input.email,
        input.title,
        input.department,
        input.employmentType,
        input.startDate,
        now,
        now,
      )
      .run();
  } catch {
    return { ok: false, error: 'person_already_exists' };
  }
  const tasks = defaultOnboardingTasks(input.employmentType);
  await db.batch([
    ...tasks.map((task) =>
      db
        .prepare(
          `INSERT INTO onboarding_tasks (id, org_id, person_id, title, category, due_date, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(newId('task'), orgId, personId, task.title, task.category, input.startDate, now),
    ),
    ...(input.pay
      ? [
          db
            .prepare(
              `INSERT INTO compensation_terms
                 (id, org_id, person_id, currency, monthly_amount_minor, payment_day, effective_from, created_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            )
            .bind(
              newId('comp'),
              orgId,
              personId,
              input.pay.currency,
              input.pay.monthly_amount_minor,
              input.pay.payment_day,
              input.startDate,
              now,
            ),
        ]
      : []),
    db
      .prepare("UPDATE candidates SET stage = 'hired', updated_at = ? WHERE id = ? AND org_id = ?")
      .bind(now, input.candidateId, orgId),
  ]);
  await appendAudit(db, {
    org_id: orgId,
    at: now,
    actor_type: input.actor.type,
    actor_id: input.actor.id,
    action: 'candidate.hired',
    target_type: 'candidate',
    target_id: input.candidateId,
    detail: { person_id: personId, tasks_created: tasks.length, with_offer: Boolean(input.pay) },
  });
  return { ok: true, personId, tasks: tasks.length };
}
