import { Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { holds, requirePermission, requireStepUp } from '../authz';
import { newId } from '../crypto';
import {
  ASYMMETRIC_PROMPTS,
  buildShuraMirror,
  validateFirasahMarkers,
  validateTouchpointInput,
} from '../domain/firasah';
import { defaultOnboardingTasks } from '../domain/people';
import {
  canTransitionCandidateStage,
  JOB_STATUSES,
  validateFeedbackInput,
  validateJobInput,
} from '../domain/recruiting';
import {
  CANDIDATE_MESSAGE_KINDS,
  type CandidateMessageKind,
  computeSlaDueAt,
  isSlaOverdue,
  redactCandidateForBlindReview,
  renderCandidateTemplate,
} from '../domain/stewardship';
import type { CandidateStage, JobStatus, PeopleEmploymentType } from '../domain/types';
import { type AppEnv, getAuth, problem, readJson } from '../http';
import {
  mayReadOthersReviews,
  parseCriteria,
  readRatings,
  validateCriteria,
} from '../domain/scorecard';
import { mailText } from '../i18n';
import { readAccountLocale } from '../lang';
import { sendMail } from '../mail';

export const jobRoutes = new Hono<AppEnv>();

jobRoutes.use('/v1/orgs/:orgId/jobs*', requireAuth);
jobRoutes.use('/v1/orgs/:orgId/candidates*', requireAuth);
jobRoutes.use('/v1/orgs/:orgId/firasah*', requireAuth);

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
  blind_review: number;
  hiring_manager_id: string | null;
  criteria_json?: string;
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
  last_responded_at: number | null;
  sla_due_at: number | null;
  closure_reason: string | null;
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

/** Whether the account is a named interviewer of the candidate, and has reviewed them. */
async function interviewerState(
  db: D1Database,
  orgId: string,
  candidateId: string,
  userId: string,
): Promise<{ isInterviewer: boolean; hasReviewed: boolean }> {
  const row = await db
    .prepare(
      `SELECT
         EXISTS (SELECT 1 FROM candidate_interviewers ci JOIN people p ON p.id = ci.person_id AND p.org_id = ci.org_id
                 WHERE ci.org_id = ? AND ci.candidate_id = ? AND p.user_id = ?) AS is_interviewer,
         EXISTS (SELECT 1 FROM candidate_feedback f
                 WHERE f.org_id = ? AND f.candidate_id = ? AND f.author_id = ?) AS has_reviewed`,
    )
    .bind(orgId, candidateId, userId, orgId, candidateId, userId)
    .first<{ is_interviewer: number; has_reviewed: number }>();
  return { isInterviewer: row?.is_interviewer === 1, hasReviewed: row?.has_reviewed === 1 };
}

/** A hiring manager is someone in the organization's HR record who is still here. */
async function isPersonHere(db: D1Database, orgId: string, personId: string): Promise<boolean> {
  const row = await db
    .prepare("SELECT id FROM people WHERE id = ? AND org_id = ? AND status != 'terminated'")
    .bind(personId, orgId)
    .first<{ id: string }>();
  return row !== null;
}

jobRoutes.post('/v1/orgs/:orgId/jobs', requirePermission('hr:jobs.write'), async (c) => {
  const orgId = c.req.param('orgId');
  const auth = getAuth(c);
  const body = await readJson(c);
  if (!body) return problem(c, 400, 'invalid_json');

  const parsed = validateJobInput(body);
  if (!parsed.ok) return problem(c, 422, parsed.error);
  if (parsed.data.hiring_manager_id === '') parsed.data.hiring_manager_id = null;
  if (
    parsed.data.hiring_manager_id &&
    !(await isPersonHere(c.env.DB, orgId, parsed.data.hiring_manager_id))
  ) {
    return problem(c, 422, 'invalid_hiring_manager');
  }

  const now = systemClock.now();
  const id = newId('job');
  const d = parsed.data;
  const slug = d.slug ?? id;
  const status: JobStatus = body.publish === true ? 'published' : 'draft';
  const publishedAt = status === 'published' ? now : null;
  const orgRow = await c.env.DB.prepare('SELECT blind_review_default FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ blind_review_default: number }>();
  const blindReview =
    typeof body.blind_review === 'boolean'
      ? body.blind_review
        ? 1
        : 0
      : (orgRow?.blind_review_default ?? 0);

  await c.env.DB.prepare(
    `INSERT INTO jobs
       (id, org_id, slug, title, department, location, employment_type, remote_policy,
        description, requirements, values_prompt, status, blind_review, hiring_manager_id,
        published_at, created_by, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
      blindReview,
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
    detail: { status, blind_review: blindReview === 1 },
  });

  return c.json(
    {
      id,
      org_id: orgId,
      slug,
      status,
      blind_review: blindReview === 1,
      published_at: publishedAt,
      created_at: now,
    },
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
    const blindReview =
      typeof body.blind_review === 'boolean' ? (body.blind_review ? 1 : 0) : existing.blind_review;
    // Who answers for this opening: a person here, or nobody (empty or null clears it).
    let hiringManager = existing.hiring_manager_id;
    if (body.hiring_manager_id === null || body.hiring_manager_id === '') hiringManager = null;
    else if (typeof body.hiring_manager_id === 'string') {
      if (!(await isPersonHere(c.env.DB, orgId, body.hiring_manager_id))) {
        return problem(c, 422, 'invalid_hiring_manager');
      }
      hiringManager = body.hiring_manager_id;
    }

    // What the opening looks for: the criteria every interviewer rates (WP-42).
    let criteriaJson = existing.criteria_json ?? '[]';
    if (body.criteria !== undefined) {
      const criteria = validateCriteria(body.criteria);
      if (!criteria.ok) return problem(c, 422, criteria.error);
      criteriaJson = JSON.stringify(criteria.data);
    }

    await c.env.DB.prepare(
      `UPDATE jobs SET title = ?, description = ?, status = ?, blind_review = ?, hiring_manager_id = ?,
              criteria_json = ?, published_at = ?, updated_at = ?
       WHERE id = ? AND org_id = ?`,
    )
      .bind(
        title,
        description,
        nextStatus,
        blindReview,
        hiringManager,
        criteriaJson,
        publishedAt,
        now,
        jobId,
        orgId,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'job.updated',
      target_type: 'job',
      target_id: jobId,
      detail: {
        status: nextStatus,
        blind_review: blindReview === 1,
        hiring_manager_changed: hiringManager !== existing.hiring_manager_id,
      },
    });

    return c.json({
      id: jobId,
      status: nextStatus,
      hiring_manager_id: hiringManager,
      blind_review: blindReview === 1,
      published_at: publishedAt,
      updated_at: now,
    });
  },
);

jobRoutes.get(
  '/v1/orgs/:orgId/jobs/:jobId/candidates',
  requirePermission('hr:candidates.read', { type: 'job', param: 'jobId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const jobId = c.req.param('jobId');
    const stage = c.req.query('stage');
    const jobRow = await c.env.DB.prepare(
      'SELECT blind_review FROM jobs WHERE id = ? AND org_id = ?',
    )
      .bind(jobId, orgId)
      .first<{ blind_review: number }>();
    const blind = jobRow?.blind_review === 1;
    const now = systemClock.now();

    const stmt = stage
      ? c.env.DB.prepare(
          'SELECT * FROM candidates WHERE org_id = ? AND job_id = ? AND stage = ? ORDER BY created_at DESC',
        ).bind(orgId, jobId, stage)
      : c.env.DB.prepare(
          'SELECT * FROM candidates WHERE org_id = ? AND job_id = ? ORDER BY created_at DESC',
        ).bind(orgId, jobId);

    const rows = await stmt.all<CandidateRow>();
    return c.json({
      candidates: rows.results.map((cand) => ({
        ...redactCandidateForBlindReview(cand, blind),
        sla_overdue: isSlaOverdue(cand.sla_due_at, cand.last_responded_at, cand.stage, now),
      })),
    });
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
    const auth = getAuth(c);
    const rows = await c.env.DB.prepare(
      'SELECT * FROM candidate_feedback WHERE org_id = ? AND candidate_id = ? ORDER BY created_at DESC',
    )
      .bind(orgId, candidateId)
      .all<{ author_id: string }>();
    // An interviewer reads the others' reviews only after writing their own.
    const viewer = await interviewerState(c.env.DB, orgId, candidateId, auth.subject.id);
    if (!mayReadOthersReviews(viewer)) {
      return c.json({
        feedback: rows.results.filter((r) => r.author_id === auth.subject.id),
        hidden: rows.results.length,
      });
    }
    return c.json({ feedback: rows.results });
  },
);

jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/feedback',
  // Recruiters (candidates.write) and the candidate's named interviewers write reviews.
  requirePermission('hr:candidates.read', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);

    const candidate = await c.env.DB.prepare(
      `SELECT c.id, j.criteria_json FROM candidates c JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(candidateId, orgId)
      .first<{ id: string; criteria_json: string }>();
    if (!candidate) return problem(c, 404, 'candidate_not_found');
    const viewer = await interviewerState(c.env.DB, orgId, candidateId, auth.subject.id);
    if (!viewer.isInterviewer) {
      let writer: boolean;
      try {
        writer = await holds(c.env, auth, orgId, 'hr:candidates.write', {
          type: 'candidate',
          id: candidateId,
        });
      } catch {
        return problem(c, 503, 'auth_unavailable');
      }
      if (!writer) return problem(c, 403, 'forbidden');
    }

    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');
    const parsed = validateFeedbackInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);
    const markers = validateFirasahMarkers(body);
    if (!markers.ok) return problem(c, 422, markers.error);
    const ratings = readRatings(parseCriteria(candidate.criteria_json), body);
    if (!ratings.ok) return problem(c, 422, ratings.error);

    const now = systemClock.now();
    const id = newId('fb');
    const d = parsed.data;
    const m = markers.data;

    await c.env.DB.prepare(
      `INSERT INTO candidate_feedback
         (id, org_id, candidate_id, author_id, stage, score, recommendation, notes,
          credit_posture, blame_posture, correction_response, ghiba_restraint, ratings_json, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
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
        m.credit_posture ?? null,
        m.blame_posture ?? null,
        m.correction_response ?? null,
        m.ghiba_restraint ?? null,
        JSON.stringify(ratings.data),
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
      detail: {
        stage: d.stage,
        recommendation: d.recommendation,
        score: d.score,
        criteria_rated: Object.keys(ratings.data).length,
      },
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
    // Hiring follows an interview or an offer, never straight from an application.
    if (cand.stage !== 'interview' && cand.stage !== 'offer') {
      return problem(c, 409, 'not_ready_to_hire');
    }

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
  requireStepUp(),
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

/** List active candidates whose No-Ghosting SLA is overdue */
jobRoutes.get(
  '/v1/orgs/:orgId/candidates/overdue',
  requirePermission('hr:candidates.read'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const now = systemClock.now();
    const rows = await c.env.DB.prepare(
      `SELECT id, job_id, stage, sla_due_at, last_responded_at, created_at
       FROM candidates
       WHERE org_id = ? AND stage NOT IN ('hired', 'archived')
         AND sla_due_at IS NOT NULL AND sla_due_at < ?
         AND (last_responded_at IS NULL OR last_responded_at < sla_due_at)
       ORDER BY sla_due_at ASC`,
    )
      .bind(orgId, now)
      .all();

    return c.json({ candidates: rows.results });
  },
);

/** Send a dignified bilingual (TR/EN) response to a candidate and satisfy No-Ghosting SLA */
jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/respond',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body) return problem(c, 400, 'invalid_json');

    const kind = body.kind;
    if (
      typeof kind !== 'string' ||
      !CANDIDATE_MESSAGE_KINDS.includes(kind as CandidateMessageKind)
    ) {
      return problem(c, 422, 'invalid_message_kind');
    }
    const lang: 'tr' | 'en' = body.lang === 'en' ? 'en' : 'tr';
    const customNote = typeof body.note === 'string' ? body.note.slice(0, 2000) : undefined;

    const row = await c.env.DB.prepare(
      `SELECT c.id, c.stage, c.email, j.title AS job_title, o.name AS org_name, o.response_sla_days
       FROM candidates c
       JOIN jobs j ON j.id = c.job_id
       JOIN orgs o ON o.id = c.org_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(candidateId, orgId)
      .first<{
        id: string;
        stage: CandidateStage;
        email: string;
        job_title: string;
        org_name: string;
        response_sla_days: number;
      }>();
    if (!row) return problem(c, 404, 'candidate_not_found');

    const template = renderCandidateTemplate(
      kind as CandidateMessageKind,
      lang,
      customNote !== undefined
        ? { orgName: row.org_name, jobTitle: row.job_title, customNote }
        : { orgName: row.org_name, jobTitle: row.job_title },
    );

    const now = systemClock.now();
    const msgId = newId('cmsg');
    const nextSla =
      kind === 'dignified_closure' ? null : computeSlaDueAt(now, row.response_sla_days);
    const nextStage: CandidateStage =
      kind === 'dignified_closure' && body.archive !== false ? 'archived' : row.stage;

    await c.env.DB.batch([
      c.env.DB.prepare(
        `INSERT INTO candidate_messages
           (id, org_id, candidate_id, author_id, kind, lang, subject, body, sent_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      ).bind(
        msgId,
        orgId,
        candidateId,
        auth.subject.id,
        kind,
        lang,
        template.subject,
        template.body,
        now,
      ),
      c.env.DB.prepare(
        `UPDATE candidates
         SET last_responded_at = ?, sla_due_at = ?, stage = ?, updated_at = ?
         WHERE id = ? AND org_id = ?`,
      ).bind(now, nextSla, nextStage, now, candidateId, orgId),
    ]);

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.responded',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { kind, lang, stage: nextStage },
    });

    // What is written to a candidate reaches them: by email, and on their status page.
    const mt = mailText(lang);
    const emailed = await sendMail(c.env, {
      to: row.email,
      fromName: row.org_name,
      subject: template.subject,
      paragraphs: [template.body, mt.replyFooter],
      footer: mt.footer(row.org_name),
    });

    return c.json(
      {
        id: msgId,
        candidate_id: candidateId,
        kind,
        lang,
        stage: nextStage,
        subject: template.subject,
        body: template.body,
        sent_at: now,
        emailed,
      },
      201,
    );
  },
);

jobRoutes.get(
  '/v1/orgs/:orgId/candidates/:candidateId/messages',
  requirePermission('hr:candidates.read', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const rows = await c.env.DB.prepare(
      'SELECT * FROM candidate_messages WHERE org_id = ? AND candidate_id = ? ORDER BY sent_at DESC',
    )
      .bind(orgId, candidateId)
      .all();
    return c.json({ messages: rows.results });
  },
);

/** Internal Asymmetric Dilemma Prompt Library (never exposed on public feeds) */
jobRoutes.get('/v1/orgs/:orgId/firasah/prompts', requirePermission('hr:jobs.read'), (c) =>
  c.json({ prompts: ASYMMETRIC_PROMPTS }),
);

/** Log coordinator / admin Adab Touchpoint Note or micro-commitment observation */
jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/touchpoints',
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
    const parsed = validateTouchpointInput(body);
    if (!parsed.ok) return problem(c, 422, parsed.error);

    const now = systemClock.now();
    const id = newId('ftp');
    const d = parsed.data;
    const promiseVal = d.promise_kept === null ? null : d.promise_kept ? 1 : 0;

    await c.env.DB.prepare(
      `INSERT INTO firasah_touchpoints
         (id, org_id, candidate_id, observer_id, context, promise_kept, adab_signal, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        orgId,
        candidateId,
        auth.subject.id,
        d.context,
        promiseVal,
        d.adab_signal,
        d.note,
        now,
      )
      .run();

    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'firasah.touchpoint_logged',
      target_type: 'candidate',
      target_id: candidateId,
      detail: { context: d.context, adab_signal: d.adab_signal, promise_kept: d.promise_kept },
    });

    return c.json({ id, candidate_id: candidateId, created_at: now }, 201);
  },
);

/** Cross-stage Shura synthesis mirror for human-only deliberation */
jobRoutes.get(
  '/v1/orgs/:orgId/candidates/:candidateId/shura-mirror',
  requirePermission('hr:candidates.read', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');

    const cand = await c.env.DB.prepare(
      'SELECT id, stage, meet_first_note FROM candidates WHERE id = ? AND org_id = ?',
    )
      .bind(candidateId, orgId)
      .first<{ id: string; stage: string; meet_first_note: string }>();
    if (!cand) return problem(c, 404, 'candidate_not_found');

    const [fbRes, tpRes] = await c.env.DB.batch([
      c.env.DB.prepare(
        `SELECT credit_posture, blame_posture, correction_response, ghiba_restraint
         FROM candidate_feedback WHERE org_id = ? AND candidate_id = ?`,
      ).bind(orgId, candidateId),
      c.env.DB.prepare(
        'SELECT promise_kept, adab_signal FROM firasah_touchpoints WHERE org_id = ? AND candidate_id = ?',
      ).bind(orgId, candidateId),
    ]);

    const mirror = buildShuraMirror({
      candidate_id: cand.id,
      stage: cand.stage,
      meet_first_note: cand.meet_first_note,
      feedback: (fbRes?.results ?? []) as {
        credit_posture: string | null;
        blame_posture: string | null;
        correction_response: string | null;
        ghiba_restraint: string | null;
      }[],
      touchpoints: (tpRes?.results ?? []) as {
        promise_kept: number | null;
        adab_signal: string;
      }[],
    });

    return c.json({ mirror });
  },
);

/**
 * Named interviewers (WP-42): each is told by email, writes a review, and sees the others' only
 * after their own. The email says which opening, never who the candidate is.
 */
jobRoutes.post(
  '/v1/orgs/:orgId/candidates/:candidateId/interviewers',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);
    const body = (await readJson(c)) ?? {};
    const personId = typeof body.person_id === 'string' ? body.person_id : '';
    const row = await c.env.DB.prepare(
      `SELECT j.title AS job_title, o.name AS org_name, p.email, p.user_id
       FROM candidates c
       JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       JOIN orgs o ON o.id = c.org_id
       LEFT JOIN people p ON p.id = ? AND p.org_id = c.org_id AND p.status != 'terminated'
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(personId, candidateId, orgId)
      .first<{
        job_title: string;
        org_name: string;
        email: string | null;
        user_id: string | null;
      }>();
    if (!row) return problem(c, 404, 'candidate_not_found');
    if (!row.email) return problem(c, 422, 'invalid_interviewer');
    const now = systemClock.now();
    const res = await c.env.DB.prepare(
      `INSERT OR IGNORE INTO candidate_interviewers (org_id, candidate_id, person_id, assigned_by, assigned_at)
       VALUES (?, ?, ?, ?, ?)`,
    )
      .bind(orgId, candidateId, personId, auth.subject.id, now)
      .run();
    if (res.meta.changes > 0) {
      await appendAudit(c.env.DB, {
        org_id: orgId,
        at: now,
        actor_type: auth.subject.type,
        actor_id: auth.subject.id,
        action: 'candidate.interviewer_assigned',
        target_type: 'candidate',
        target_id: candidateId,
      });
      const lang = row.user_id
        ? ((await readAccountLocale(c.env.AUTH_SERVER, row.user_id)) ?? 'tr')
        : 'tr';
      const mt = mailText(lang);
      await sendMail(c.env, {
        to: row.email,
        fromName: row.org_name,
        subject: mt.interviewSubject(row.job_title),
        paragraphs: mt.interviewBody(row.job_title),
        action: {
          label: mt.open,
          url: `${c.env.ORIGIN}/app?tab=jobs&candidate=${encodeURIComponent(candidateId)}`,
        },
        footer: mt.footer(row.org_name),
      });
    }
    return c.json(
      { candidate_id: candidateId, person_id: personId },
      res.meta.changes > 0 ? 201 : 200,
    );
  },
);

jobRoutes.delete(
  '/v1/orgs/:orgId/candidates/:candidateId/interviewers/:personId',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const candidateId = c.req.param('candidateId');
    const auth = getAuth(c);
    const res = await c.env.DB.prepare(
      'DELETE FROM candidate_interviewers WHERE org_id = ? AND candidate_id = ? AND person_id = ?',
    )
      .bind(orgId, candidateId, c.req.param('personId'))
      .run();
    if (res.meta.changes === 0) return problem(c, 404, 'interviewer_not_found');
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: systemClock.now(),
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: 'candidate.interviewer_removed',
      target_type: 'candidate',
      target_id: candidateId,
    });
    return c.json({ ok: true });
  },
);
