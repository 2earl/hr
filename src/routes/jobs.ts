import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission } from '../authz';
import { newId } from '../crypto';
import { defaultOnboardingTasks } from '../domain/people';
import {
  canTransitionCandidateStage,
  JOB_STATUSES,
  validateFeedbackInput,
  validateJobInput,
} from '../domain/recruiting';
import type { CandidateStage, JobStatus, PeopleEmploymentType } from '../domain/types';
import { type AppEnv, getAuth, problem, readJson } from '../http';

export const jobRoutes = new Hono<AppEnv>();

jobRoutes.use('/v1/orgs/:orgId/jobs*', requireAuth);
jobRoutes.use('/v1/orgs/:orgId/candidates*', requireAuth);

interface JobRow {
  id: string;
  org_id: string;
  slug: string;
  title: string;
  department: string;
  location: string;
  employment_type: string;
  remote_policy: string;
  description: string;
  requirements: string;
  values_prompt: string;
  status: JobStatus;
  hiring_manager_id: string | null;
  published_at: number | null;
  created_by: string;
  created_at: number;
  updated_at: number;
}

interface CandidateRow {
  id: string;
  org_id: string;
  job_id: string;
  full_name: string;
  email: string;
  phone: string | null;
  linkedin_url: string | null;
  portfolio_url: string | null;
  meet_first_note: string;
  stage: CandidateStage;
  source: string;
  consent_at: number;
  created_at: number;
  updated_at: number;
}

jobRoutes.get('/v1/orgs/:orgId/jobs', requirePermission('hr:jobs.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const status = c.req.query('status');
  const query = status
    ? c.env.DB.prepare(
        'SELECT * FROM jobs WHERE org_id = ? AND status = ? ORDER BY created_at DESC',
      ).bind(orgId, status)
    : c.env.DB.prepare('SELECT * FROM jobs WHERE org_id = ? ORDER BY created_at DESC').bind(orgId);

  const rows = await query.all<JobRow>();
  return c.json({ jobs: rows.results });
});

jobRoutes.post('/v1/orgs/:orgId/jobs', requirePermission('hr:jobs.write'), async (c) => {
  const orgId = c.req.param('orgId');
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');

  const parsed = validateJobInput(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);

  const now = systemClock.now();
  const id = newId('job');
  const d = parsed.data;
  const slug = d.slug ?? id;
  const status: JobStatus = body.publish === true ? 'published' : 'draft';
  const publishedAt = status === 'published' ? now : null;

  await c.env.DB.prepare(
    `INSERT INTO jobs
       (id, org_id, slug, title, department, location, employment_type, remote_policy,
        description, requirements, values_prompt, status, hiring_manager_id, published_at,
        created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      orgId,
      slug,
      d.title,
      d.department,
      d.location,
      d.employment_type,
      d.remote_policy,
      d.description,
      d.requirements ?? '',
      d.values_prompt ?? '',
      status,
      d.hiring_manager_id ?? null,
      publishedAt,
      auth.subject.id,
      now,
      now,
    )
    .run();

  await appendAudit(c.env.DB, {
    org_id: orgId,
    at: now,
    actor_type: auth.subject.type,
    actor_id: auth.subject.id,
    action: 'job.created',
    target_type: 'job',
    target_id: id,
    detail: { status },
  });

  return c.json(
    { id, org_id: orgId, slug, status, published_at: publishedAt, created_at: now },
    201,
  );
});

jobRoutes.patch(
  '/v1/orgs/:orgId/jobs/:jobId',
  requirePermission('hr:jobs.write', { type: 'job', param: 'jobId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const jobId = c.req.param('jobId');
    const auth = getAuth(c);

    const existing = await c.env.DB.prepare('SELECT * FROM jobs WHERE id = ? AND org_id = ?')
      .bind(jobId, orgId)
      .first<JobRow>();
    if (!existing) return problem(c, 404, 'job_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const nextStatus =
      typeof body.status === 'string' && JOB_STATUSES.includes(body.status as JobStatus)
        ? (body.status as JobStatus)
        : existing.status;

    const now = systemClock.now();
    const publishedAt =
      nextStatus === 'published' && existing.published_at === null ? now : existing.published_at;

    const title = typeof body.title === 'string' ? body.title.trim() : existing.title;
    const description =
      typeof body.description === 'string' ? body.description.trim() : existing.description;

    await c.env.DB.prepare(
      `UPDATE jobs SET title = ?, description = ?, status = ?, published_at = ?, updated_at = ?
       WHERE id = ? AND org_id = ?`,
    )
      .bind(title, description, nextStatus, publishedAt, now, jobId, orgId)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'job.updated',
      target_type: 'job',
      target_id: jobId,
      detail: { status: nextStatus },
    });

    return c.json({ id: jobId, status: nextStatus, published_at: publishedAt, updated_at: now });
  },
);

jobRoutes.get(
  '/v1/orgs/:orgId/jobs/:jobId/candidates',
  requirePermission('hr:candidates.read', { type: 'job', param: 'jobId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const jobId = c.req.param('jobId');
    const stage = c.req.query('stage');

    const stmt = stage
      ? c.env.DB.prepare(
          'SELECT * FROM candidates WHERE org_id = ? AND job_id = ? AND stage = ? ORDER BY created_at DESC',
        ).bind(orgId, jobId, stage)
      : c.env.DB.prepare(
          'SELECT * FROM candidates WHERE org_id = ? AND job_id = ? ORDER BY created_at DESC',
        ).bind(orgId, jobId);

    const rows = await stmt.all<CandidateRow>();
    return c.json({ candidates: rows.results });
  },
);

jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/stage',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);

    const existing = await c.env.DB.prepare(
      'SELECT id, stage FROM candidates WHERE id = ? AND org_id = ?',
    )
      .bind(candidateId, orgId)
      .first<{ id: string; stage: CandidateStage }>();
    if (!existing) return problem(c, 404, 'candidate_not_found');

    const body = await readJson(c);
    if (!body || typeof body.stage !== 'string') return problem(c, 400, 'invalid_stage');

    const nextStage = body.stage as CandidateStage;
    if (!canTransitionCandidateStage(existing.stage, nextStage)) {
      return problem(c, 422, 'invalid_stage_transition');
    }

    const now = systemClock.now();
    await c.env.DB.prepare(
      'UPDATE candidates SET stage = ?, updated_at = ? WHERE id = ? AND org_id = ?',
    )
      .bind(nextStage, now, candidateId, orgId)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.stage_changed',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { from: existing.stage, to: nextStage },
    });

    return c.json({ id: candidateId, stage: nextStage, updated_at: now });
  },
);

jobRoutes.get(
  '/v1/orgs/:orgId/candidates/:candidateId/feedback',
  requirePermission('hr:candidates.read', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM candidate_feedback WHERE org_id = ? AND candidate_id = ? ORDER BY created_at DESC',
    )
      .bind(orgId, candidateId)
      .all();
    return c.json({ feedback: rows.results });
  },
);

jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/feedback',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);

    const candidate = await c.env.DB.prepare(
      'SELECT id FROM candidates WHERE id = ? AND org_id = ?',
    )
      .bind(candidateId, orgId)
      .first<{ id: string }>();
    if (!candidate) return problem(c, 404, 'candidate_not_found');

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');
    const parsed = validateFeedbackInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('fb');
    const d = parsed.data;

    await c.env.DB.prepare(
      `INSERT INTO candidate_feedback
         (id, org_id, candidate_id, author_id, stage, score, recommendation, notes, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        candidateId,
        auth.subject.id,
        d.stage,
        d.score,
        d.recommendation,
        d.notes,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.feedback_added',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { stage: d.stage, recommendation: d.recommendation, score: d.score },
    });

    return c.json({ id, candidate_id: candidateId, created_at: now }, 201);
  },
);

/** Convert a candidate into an employee/contractor in People Directory with onboarding tasks */
jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/hire',
  requirePermission('hr:people.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);

    const cand = await c.env.DB.prepare(
      `SELECT c.id, c.full_name, c.email, c.stage, j.title AS job_title, j.department, j.employment_type
       FROM candidates c
       JOIN jobs j ON j.id = c.job_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(candidateId, orgId)
      .first<{
        id: string;
        full_name: string;
        email: string;
        stage: CandidateStage;
        job_title: string;
        department: string;
        employment_type: string;
      }>();
    if (!cand) return problem(c, 404, 'candidate_not_found');

    const body = (await readJson(c)) ?? {};
    const startDate =
      typeof body.start_date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.start_date)
        ? body.start_date
        : new Date(systemClock.now() * 1000).toISOString().slice(0, 10);
    const empType: PeopleEmploymentType =
      cand.employment_type === 'contract'
        ? 'contractor'
        : (cand.employment_type as PeopleEmploymentType);

    const now = systemClock.now();
    const personId = newId('emp');

    try {
      await c.env.DB.prepare(
        `INSERT INTO people
           (id, org_id, full_name, email, title, department, employment_type, start_date, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'onboarding', ?, ?)`,
      )
        .bind(
          personId,
          orgId,
          cand.full_name,
          cand.email,
          cand.job_title,
          cand.department,
          empType,
          startDate,
          now,
          now,
        )
        .run();
    } catch {
      return problem(c, 409, 'person_already_exists');
    }

    const tasks = defaultOnboardingTasks(empType);
    if (tasks.length > 0) {
      await c.env.DB.batch(
        tasks.map((task) =>
          c.env.DB.prepare(
            `INSERT INTO onboarding_tasks
               (id, org_id, person_id, title, category, due_date, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
          ).bind(newId('task'), orgId, personId, task.title, task.category, startDate, now),
        ),
      );
    }

    await c.env.DB.prepare(
      "UPDATE candidates SET stage = 'hired', updated_at = ? WHERE id = ? AND org_id = ?",
    )
      .bind(now, candidateId, orgId)
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.hired',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { person_id: personId, tasks_created: tasks.length },
    });

    return c.json(
      {
        candidate_id: candidateId,
        person_id: personId,
        stage: 'hired',
        onboarding_tasks: tasks.length,
      },
      201,
    );
  },
);

/** GDPR / KVKK right-to-erasure for a candidate */
jobRoutes.delete(
  '/v1/orgs/:orgId/candidates/:candidateId',
  requirePermission('hr:org.admin', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);
    const now = systemClock.now();

    const res = await c.env.DB.prepare('DELETE FROM candidates WHERE id = ? AND org_id = ?')
      .bind(candidateId, orgId)
      .run();
    if (!res.meta.changes) return problem(c, 404, 'candidate_not_found');

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.erased',
      target_type: 'candidate',
      target_id: candidateId,
    });

    return c.json({ ok: true, id: candidateId });
  },
);
