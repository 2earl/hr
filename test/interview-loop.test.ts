import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import {
  mayReadOthersReviews,
  ratingSpread,
  readRatings,
  validateCriteria,
} from '../src/domain/scorecard';

/** WP-42: structured, independent interviews. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(a: string): Promise<void>;
};
const mail = (env as unknown as { MAIL_RELAY: Fetcher }).MAIL_RELAY;
const sent = async () =>
  (await (await mail.fetch('https://mail.test/__sent')).json()) as {
    to: string;
    subject: string;
    text: string;
  }[];

const ORG = 'org_iv';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const ZEYNEP = `Bearer t:usr_zeynep:${ORG}:hr:console`;
const call = (token: string, path: string, body?: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: body === undefined && method === 'POST' ? 'GET' : method,
    headers: { authorization: token, 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
let jobId = '';
let zeynep = '';
const CAND = 'cand_iv';
const base = `/v1/orgs/${ORG}/candidates/${CAND}`;
const review = (token: string, extra: Record<string, unknown> = {}) =>
  call(token, `${base}/feedback`, {
    stage: 'interview',
    score: 4,
    recommendation: 'yes',
    notes: 'Somut örnekler verdi.',
    ...extra,
  });

beforeEach(async () => {
  await login.testReset();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM candidate_interviewers; DELETE FROM candidate_feedback; DELETE FROM console_sessions; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Mülakat A.Ş.', slug: 'mulakat' });
  await call(ADMIN, `/v1/orgs/${ORG}/people`, {
    full_name: 'Ayşe Kaya',
    email: 'ayse@iv.com',
    start_date: '2025-01-01',
    user_id: 'usr_admin',
  });
  zeynep = (
    (await (
      await call(ADMIN, `/v1/orgs/${ORG}/people`, {
        full_name: 'Zeynep Ak',
        email: 'zeynep@iv.com',
        start_date: '2025-01-01',
        user_id: 'usr_zeynep',
      })
    ).json()) as { id: string }
  ).id;
  jobId = (
    (await (
      await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
        title: 'Muhasebeci',
        department: 'Finans',
        location: 'Ankara',
        employment_type: 'full_time',
        remote_policy: 'onsite',
        description: 'Hesapları düzenli tutacaksınız.',
        publish: true,
      })
    ).json()) as { id: string }
  ).id;
  await env.DB.prepare(
    "INSERT INTO candidates (id, org_id, job_id, full_name, email, stage, consent_at, created_at, updated_at) VALUES (?, ?, ?, 'Gizli Aday', 'aday@ornek.com', 'interview', 1, 1, 1)",
  )
    .bind(CAND, ORG, jobId)
    .run();
  await mail.fetch('https://mail.test/__reset', { method: 'POST' });
});

describe('scorecard rules', () => {
  it('cleans criteria, reads ratings by name or position, and spreads them per criterion', () => {
    expect(validateCriteria('Titizlik\n\nTitizlik\nVergi bilgisi')).toEqual({
      ok: true,
      data: ['Titizlik', 'Vergi bilgisi'],
    });
    expect(validateCriteria(Array.from({ length: 9 }, (_, i) => `Ölçüt ${i}`))).toEqual({
      ok: false,
      error: 'too_many_criteria',
    });
    const criteria = ['Titizlik', 'Vergi bilgisi'];
    expect(readRatings(criteria, { r_0: '4', r_1: '' })).toEqual({
      ok: true,
      data: { Titizlik: 4 },
    });
    expect(readRatings(criteria, { ratings: { Titizlik: 5 } })).toEqual({
      ok: false,
      error: 'invalid_ratings',
    });
    expect(readRatings(criteria, { ratings: { Uydurma: 2 } })).toEqual({
      ok: false,
      error: 'invalid_ratings',
    });
    expect(ratingSpread(criteria, [{ Titizlik: 4 }, { Titizlik: 2, 'Vergi bilgisi': 3 }])).toEqual([
      { criterion: 'Titizlik', counts: [0, 1, 0, 1], rated: 2 },
      { criterion: 'Vergi bilgisi', counts: [0, 0, 1, 0], rated: 1 },
    ]);
    expect(mayReadOthersReviews({ isInterviewer: true, hasReviewed: false })).toBe(false);
    expect(mayReadOthersReviews({ isInterviewer: false, hasReviewed: false })).toBe(true);
  });
});

describe('independent interviews', () => {
  it('names interviewers by email without the candidate, hides others’ reviews until theirs is in', async () => {
    expect(
      (
        await call(
          ADMIN,
          `/v1/orgs/${ORG}/jobs/${jobId}`,
          { criteria: 'Titizlik\nVergi bilgisi' },
          'PATCH',
        )
      ).status,
    ).toBe(200);
    expect((await call(ADMIN, `${base}/interviewers`, { person_id: 'nobody' })).status).toBe(422);
    expect((await call(ADMIN, `${base}/interviewers`, { person_id: zeynep })).status).toBe(201);
    expect((await call(ADMIN, `${base}/interviewers`, { person_id: zeynep })).status).toBe(200); // once
    const box = await sent();
    expect(box).toHaveLength(1);
    expect(box[0]?.to).toBe('zeynep@iv.com');
    expect(box[0]?.text).toContain('Muhasebeci');
    expect(box[0]?.text).not.toContain('Gizli Aday');

    // The recruiter reviews first, with ratings by criterion.
    expect((await review(ADMIN, { ratings: { Titizlik: 4 } })).status).toBe(201);

    // The interviewer can't see it yet — through the API or on the page.
    await login.testDeny('hr:candidates.write');
    const before = (await (await call(ZEYNEP, `${base}/feedback`)).json()) as {
      feedback: unknown[];
      hidden?: number;
    };
    expect(before).toEqual({ feedback: [], hidden: 1 });
    const cookie = await consoleCookie('usr_zeynep', ORG);
    const page = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=jobs&candidate=${CAND}`, {
        headers: { cookie },
      })
    ).text();
    expect(page).toContain('1 değerlendirme var. Kendi değerlendirmenizi yazdığınızda görünecek.');
    expect(page).not.toContain('Somut örnekler verdi.');
    expect(page).toContain('name="r_1"');

    // An interviewer may write their review without candidates.write; then they see all.
    expect((await review(ZEYNEP, { r_0: '2', r_1: '3', notes: 'Kendi gözlemim.' })).status).toBe(
      201,
    );
    const after = (await (await call(ZEYNEP, `${base}/feedback`)).json()) as {
      feedback: unknown[];
    };
    expect(after.feedback).toHaveLength(2);
    const page2 = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=jobs&candidate=${CAND}`, {
        headers: { cookie },
      })
    ).text();
    expect(page2).toContain('Görüşlerin dağılımı');
    expect(page2).toContain('Somut örnekler verdi.');
  });

  it('refuses reviews from someone who is neither an interviewer nor a recruiter', async () => {
    await login.testDeny('hr:candidates.write');
    expect((await review(ZEYNEP)).status).toBe(403);
  });

  it('puts unwritten reviews in the interviewer’s morning email', async () => {
    const { sendDailyDigests } = await import('../src/upkeep');
    await call(ADMIN, `${base}/interviewers`, { person_id: zeynep });
    await mail.fetch('https://mail.test/__reset', { method: 'POST' });
    await sendDailyDigests(env, Math.floor(Date.now() / 1000));
    const box = await sent();
    const mine = box.find((m) => m.to === 'zeynep@iv.com');
    expect(mine?.text).toContain('“Muhasebeci”: 1 görüşme değerlendirmeniz bekleniyor.');
  });
});
