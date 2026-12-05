import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';

/** WP-40 hiring managers by name, WP-41 the public answer track record. */
const login = env.AUTHZ as unknown as { testReset(): Promise<void> };
const ORG = 'org_pub';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const call = (path: string, body: unknown, method = 'POST') =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method,
    headers: { authorization: ADMIN, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const now = Math.floor(Date.now() / 1000);
let jobId = '';
let mehmet = '';

beforeEach(async () => {
  await login.testReset();
  await env.DB.exec(
    'DELETE FROM console_sessions; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call('/v1/orgs', { id: ORG, name: 'Sicil A.Ş.', slug: 'sicil' });
  mehmet = (
    (await (
      await call(`/v1/orgs/${ORG}/people`, {
        full_name: 'Mehmet Demir',
        email: 'm@sicil.com',
        start_date: '2025-01-01',
      })
    ).json()) as { id: string }
  ).id;
  const job = await call(`/v1/orgs/${ORG}/jobs`, {
    title: 'Muhasebeci',
    department: 'Finans',
    location: 'Ankara',
    employment_type: 'full_time',
    remote_policy: 'onsite',
    description: 'Hesapları düzenli ve dürüst tutacaksınız.',
    publish: true,
    hiring_manager_id: mehmet,
  });
  expect(job.status).toBe(201);
  jobId = ((await job.json()) as { id: string }).id;
});

describe('hiring managers by name', () => {
  it('accepts only someone here, can be changed or cleared, and shows on the board', async () => {
    expect(
      (
        await call(`/v1/orgs/${ORG}/jobs`, {
          title: 'X Pozisyon',
          department: 'Finans',
          location: 'Ankara',
          employment_type: 'full_time',
          remote_policy: 'onsite',
          description: 'Bir açıklama metni.',
          hiring_manager_id: 'person_elsewhere',
        })
      ).status,
    ).toBe(422);
    const cookie = await consoleCookie('usr_admin', ORG);
    const board = await (
      await exports.default.fetch(`https://hr.2earl.com/app?tab=jobs&job=${jobId}`, {
        headers: { cookie },
      })
    ).text();
    expect(board).toContain('İşe alım sorumlusu: Mehmet Demir');
    expect(board).toContain('name="hiring_manager_id"');

    expect(
      (await call(`/v1/orgs/${ORG}/jobs/${jobId}`, { hiring_manager_id: 'nobody' }, 'PATCH'))
        .status,
    ).toBe(422);
    const cleared = await call(`/v1/orgs/${ORG}/jobs/${jobId}`, { hiring_manager_id: '' }, 'PATCH');
    expect(
      ((await cleared.json()) as { hiring_manager_id: string | null }).hiring_manager_id,
    ).toBeNull();
  });
});

describe('the public answer track record', () => {
  const addCandidates = async (n: number, answeredInDays: number | null) => {
    for (let i = 0; i < n; i++) {
      const id = `cand_${answeredInDays ?? 'x'}_${i}`;
      const created = now - 30 * 86_400;
      await env.DB.prepare(
        `INSERT INTO candidates (id, org_id, job_id, full_name, email, stage, consent_at, sla_due_at, created_at, updated_at)
         VALUES (?, ?, ?, 'Aday', ?, 'applied', 1, ?, ?, ?)`,
      )
        .bind(id, ORG, jobId, `${id}@ornek.com`, created + 7 * 86_400, created, created)
        .run();
      if (answeredInDays !== null) {
        await env.DB.prepare(
          `INSERT INTO candidate_messages (id, org_id, candidate_id, author_id, kind, lang, subject, body, sent_at)
           VALUES (?, ?, ?, 'usr_admin', 'status_update', 'tr', 's', 'b', ?)`,
        )
          .bind(`m_${id}`, ORG, id, created + answeredInDays * 86_400)
          .run();
      }
    }
  };
  const careers = async () =>
    (await exports.default.fetch('https://hr.2earl.com/careers/sicil')).text();

  it('stays hidden until the organization publishes it and has enough applications', async () => {
    await addCandidates(3, 2);
    expect(await careers()).not.toContain('Bu söz tutuluyor mu?');
    await call(`/v1/orgs/${ORG}/settings`, { publish_promises: true }, 'PATCH');
    expect(await careers()).not.toContain('Bu söz tutuluyor mu?'); // only 3 settled

    await addCandidates(1, 10); // late
    await addCandidates(1, null); // never answered, past due
    const html = await careers();
    expect(html).toContain(
      'yanıt süresi dolan 5 başvuruda, 7 gün içinde yanıt verilme oranı: %60.',
    );
    expect(html).toContain('2 gün');
    const job = await (
      await exports.default.fetch(`https://hr.2earl.com/careers/sicil/${jobId}`)
    ).text();
    expect(job).toContain('Bu söz tutuluyor mu?');
  });
});
