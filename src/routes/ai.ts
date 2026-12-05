import { type Context, Hono } from 'hono';
import { systemClock } from '../adapters/system';
import { aiConfigured, complete } from '../ai/claude';
import { appendAudit } from '../audit';
import { requireAuth } from '../auth/oidc';
import { requirePermission, requireStepUp } from '../authz';
import {
  AI_ORG_DAILY_LIMIT,
  AI_USER_HOURLY_LIMIT,
  type AiFeature,
  type AiLang,
  type AiPrompt,
  boundedText,
  candidateNotePrompt,
  counselTonePrompt,
  inclusiveCheckPrompt,
  interviewKitPrompt,
  jobAdPrompt,
  redactPersonalData,
} from '../domain/ai';
import { CANDIDATE_MESSAGE_KINDS } from '../domain/stewardship';
import { type AppEnv, getAuth, problem, readJson } from '../http';
import { resolveLang } from '../lang';
import { withinLimit } from '../rate-limit';

/**
 * Hikmat Assist (docs/AI.md): drafts for people to edit, never decisions. Off until an
 * organization admin turns it on; personal details are removed before a request leaves; only
 * counts of use are kept.
 */
export const aiRoutes = new Hono<AppEnv>();

aiRoutes.use('/v1/orgs/:orgId/ai/*', requireAuth);

const isLang = (v: unknown): v is AiLang => v === 'tr' || v === 'en';

/** Whether the organization has AI on, and the service has a key. */
export async function aiAvailable(env: Env, orgId: string): Promise<boolean> {
  if (!aiConfigured(env)) return false;
  const row = await env.DB.prepare('SELECT ai_enabled FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ ai_enabled: number }>();
  return row?.ai_enabled === 1;
}

/**
 * Runs one AI request for `feature` once the organization allows it and the caller is within
 * the limits, and counts it. `subject` is the caller's account or service-account ID.
 */
export async function runAi(
  c: Context<AppEnv>,
  orgId: string,
  subject: string,
  feature: AiFeature,
  prompt: AiPrompt,
): Promise<Response> {
  if (!aiConfigured(c.env)) return problem(c, 503, 'ai_unavailable');
  const org = await c.env.DB.prepare('SELECT ai_enabled FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ ai_enabled: number }>();
  if (!org) return problem(c, 404, 'org_not_found');
  if (org.ai_enabled !== 1) return problem(c, 403, 'ai_off');

  const now = systemClock.now();
  const day = new Date(now * 1000).toISOString().slice(0, 10);
  const [orgOk, userOk] = await Promise.all([
    withinLimit(c.env.DB, `ai:org:${orgId}:${day}`, AI_ORG_DAILY_LIMIT, 86_400, now),
    withinLimit(c.env.DB, `ai:user:${orgId}:${subject}`, AI_USER_HOURLY_LIMIT, 3_600, now),
  ]);
  if (!orgOk || !userOk) return problem(c, 429, 'ai_rate_limited');

  const result = await complete(c.env, prompt);
  if (!result.ok) return problem(c, 503, result.error);

  await c.env.DB.prepare(
    `INSERT INTO ai_usage (org_id, month, feature, count) VALUES (?, ?, ?, 1)
     ON CONFLICT (org_id, month, feature) DO UPDATE SET count = count + 1`,
  )
    .bind(orgId, day.slice(0, 7), feature)
    .run();
  return c.json({ text: result.text, ai: true });
}

async function langFor(c: Context<AppEnv>, body: Record<string, unknown>): Promise<AiLang> {
  if (isLang(body.lang)) return body.lang;
  const auth = getAuth(c);
  return resolveLang(c, auth.subject.type === 'user' ? auth.subject.id : null);
}

/** Turn AI on or off for the organization (admin, strong sign-in). */
aiRoutes.post(
  '/v1/orgs/:orgId/ai/settings',
  requirePermission('hr:org.admin'),
  requireStepUp(),
  async (c) => {
    const orgId = c.req.param('orgId');
    const auth = getAuth(c);
    const body = await readJson(c);
    if (!body || typeof body.enabled !== 'boolean') return problem(c, 400, 'invalid_json');
    const now = systemClock.now();
    const res = await c.env.DB.prepare(
      'UPDATE orgs SET ai_enabled = ?, ai_changed_at = ?, updated_at = ? WHERE id = ?',
    )
      .bind(body.enabled ? 1 : 0, now, now, orgId)
      .run();
    if (res.meta.changes === 0) return problem(c, 404, 'org_not_found');
    await appendAudit(c.env.DB, {
      org_id: orgId,
      at: now,
      actor_type: auth.subject.type,
      actor_id: auth.subject.id,
      action: body.enabled ? 'ai.enabled' : 'ai.disabled',
      target_type: 'org',
      target_id: orgId,
    });
    return c.json({ enabled: body.enabled, configured: aiConfigured(c.env) });
  },
);

/** A job posting draft from the role's basics and the team's notes. */
aiRoutes.post('/v1/orgs/:orgId/ai/job-ad', requirePermission('hr:jobs.write'), async (c) => {
  const orgId = c.req.param('orgId');
  const body = (await readJson(c)) ?? {};
  const title = boundedText(body.title, 140);
  if (title.length < 2) return problem(c, 422, 'invalid_title');
  const lang = await langFor(c, body);
  const org = await c.env.DB.prepare('SELECT name FROM orgs WHERE id = ?')
    .bind(orgId)
    .first<{ name: string }>();
  const prompt = jobAdPrompt(lang, {
    title: redactPersonalData(title, [], lang),
    department: redactPersonalData(boundedText(body.department, 80), [], lang),
    location: redactPersonalData(boundedText(body.location, 120), [], lang),
    notes: redactPersonalData(boundedText(body.notes), [], lang),
    orgName: org?.name ?? '',
  });
  return runAi(c, orgId, getAuth(c).subject.id, 'job_ad', prompt);
});

/** Wording in a posting that may exclude people, with fairer alternatives. */
aiRoutes.post(
  '/v1/orgs/:orgId/ai/inclusive-check',
  requirePermission('hr:jobs.write'),
  async (c) => {
    const orgId = c.req.param('orgId');
    const body = (await readJson(c)) ?? {};
    const text = boundedText(body.description ?? body.text, 20_000);
    if (text.length < 10) return problem(c, 422, 'invalid_description');
    const lang = await langFor(c, body);
    return runAi(
      c,
      orgId,
      getAuth(c).subject.id,
      'inclusive_check',
      inclusiveCheckPrompt(lang, redactPersonalData(text, [], lang)),
    );
  },
);

/** The same job-related questions and written criteria for every candidate of an opening. */
aiRoutes.post(
  '/v1/orgs/:orgId/ai/jobs/:jobId/interview-kit',
  requirePermission('hr:jobs.read', { type: 'job', param: 'jobId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const job = await c.env.DB.prepare(
      'SELECT title, description, requirements FROM jobs WHERE id = ? AND org_id = ?',
    )
      .bind(c.req.param('jobId'), orgId)
      .first<{ title: string; description: string; requirements: string | null }>();
    if (!job) return problem(c, 404, 'job_not_found');
    const body = (await readJson(c)) ?? {};
    const lang = await langFor(c, body);
    return runAi(
      c,
      orgId,
      getAuth(c).subject.id,
      'interview_kit',
      interviewKitPrompt(lang, {
        title: job.title,
        description: redactPersonalData(boundedText(job.description, 12_000), [], lang),
        requirements: redactPersonalData(boundedText(job.requirements ?? '', 6_000), [], lang),
      }),
    );
  },
);

/**
 * A personal note for a reply to a candidate, from what the recruiter wants to say. Only the
 * role, the message's purpose and the recruiter's words are sent — with the candidate's name and
 * contact details removed; never the application itself.
 */
aiRoutes.post(
  '/v1/orgs/:orgId/ai/candidates/:candidateId/note',
  requirePermission('hr:candidates.write', { type: 'candidate', param: 'candidateId' }),
  async (c) => {
    const orgId = c.req.param('orgId');
    const body = (await readJson(c)) ?? {};
    const kind = typeof body.kind === 'string' ? body.kind : '';
    if (!(CANDIDATE_MESSAGE_KINDS as readonly string[]).includes(kind)) {
      return problem(c, 422, 'invalid_kind');
    }
    const cand = await c.env.DB.prepare(
      `SELECT c.full_name, j.title AS job_title, o.name AS org_name
       FROM candidates c
       JOIN jobs j ON j.id = c.job_id AND j.org_id = c.org_id
       JOIN orgs o ON o.id = c.org_id
       WHERE c.id = ? AND c.org_id = ?`,
    )
      .bind(c.req.param('candidateId'), orgId)
      .first<{ full_name: string; job_title: string; org_name: string }>();
    if (!cand) return problem(c, 404, 'candidate_not_found');
    const lang = await langFor(c, body);
    const notes = redactPersonalData(boundedText(body.notes, 2000), [cand.full_name], lang);
    return runAi(
      c,
      orgId,
      getAuth(c).subject.id,
      'candidate_note',
      candidateNotePrompt(lang, {
        kind,
        jobTitle: cand.job_title,
        orgName: cand.org_name,
        notes,
      }),
    );
  },
);

/** Counsel rewritten to be specific, kind and free of labels; the meaning stays the writer's. */
aiRoutes.post('/v1/orgs/:orgId/ai/counsel-tone', requirePermission('hr:people.read'), async (c) => {
  const orgId = c.req.param('orgId');
  const body = (await readJson(c)) ?? {};
  const text = boundedText(body.text);
  if (text.length < 10) return problem(c, 422, 'invalid_text');
  const names: string[] = [];
  if (typeof body.person_id === 'string') {
    const person = await c.env.DB.prepare(
      'SELECT full_name FROM people WHERE id = ? AND org_id = ?',
    )
      .bind(body.person_id, orgId)
      .first<{ full_name: string }>();
    if (person) names.push(person.full_name);
  }
  const lang = await langFor(c, body);
  return runAi(
    c,
    orgId,
    getAuth(c).subject.id,
    'counsel_tone',
    counselTonePrompt(lang, redactPersonalData(text, names, lang)),
  );
});
