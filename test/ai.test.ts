import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';
import { consoleCookie } from './helpers';
import { redactPersonalData } from '../src/domain/ai';

/** Hikmat Assist: AI drafts that never decide, off by default, personal details removed. */
const login = env.AUTHZ as unknown as {
  testReset(): Promise<void>;
  testDeny(action: string): Promise<void>;
};
const claude = (env as unknown as { CLAUDE: Fetcher }).CLAUDE;
const lastSent = async () =>
  (await (await claude.fetch('https://claude.test/__last')).json()) as {
    headers: { key: string; version: string };
    body: { model: string; system: string; messages: { content: string }[] };
  } | null;
const sentText = async () => {
  const last = await lastSent();
  return last ? `${last.body.system}\n${last.body.messages.map((m) => m.content).join('\n')}` : '';
};

const ORG = 'org_ai';
const ADMIN = `Bearer t:usr_admin:${ORG}:hr:console`;
const WEAK = `Bearer w:usr_admin:${ORG}:hr:console`;
const AYSE = `Bearer t:usr_ayse:${ORG}:hr:console`;
const call = (token: string, path: string, body: unknown = {}) =>
  exports.default.fetch(`https://hr.2earl.com${path}`, {
    method: 'POST',
    headers: { authorization: token, 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
const turnOn = () => call(ADMIN, `/v1/orgs/${ORG}/ai/settings`, { enabled: true });

let jobId = '';
let ayseId = '';

beforeEach(async () => {
  await login.testReset();
  await claude.fetch('https://claude.test/__reset', { method: 'POST' });
  await env.DB.exec(
    'DELETE FROM ai_usage; DELETE FROM rate_limits; DELETE FROM console_sessions; DELETE FROM candidate_messages; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM naseehah_reviews; DELETE FROM leave_balances; DELETE FROM leave_requests; DELETE FROM leave_policies; DELETE FROM org_holidays; DELETE FROM onboarding_tasks; DELETE FROM people; DELETE FROM orgs; DELETE FROM audit_logs;',
  );
  await call(ADMIN, '/v1/orgs', { id: ORG, name: 'Hikmet A.Ş.', slug: 'hikmet' });
  const job = await call(ADMIN, `/v1/orgs/${ORG}/jobs`, {
    title: 'Ürün Tasarımcısı',
    department: 'Tasarım',
    location: 'İstanbul / Uzaktan',
    employment_type: 'full_time',
    remote_policy: 'hybrid',
    description: 'Kullanıcıların işini kolaylaştıran ekranlar tasarlayacaksınız.',
    publish: true,
  });
  jobId = ((await job.json()) as { id: string }).id;
  const person = await call(ADMIN, `/v1/orgs/${ORG}/people`, {
    full_name: 'Ayşe Kaya',
    email: 'ayse@hikmet.com',
    start_date: '2026-01-05',
    user_id: 'usr_ayse',
  });
  ayseId = ((await person.json()) as { id: string }).id;
});

describe('removing personal details', () => {
  it('replaces emails, phone and ID numbers, IBANs, links and the names given', () => {
    const out = redactPersonalData(
      'AYŞE Kaya (ayse.kaya@ornek.com, +90 532 123 45 67, TC 12345678901, TR33 0006 1005 1978 6457 8413 26) https://linkedin.com/in/ayse — Ayşe canlı bir ekip istiyor; 3 yıl, 2026.',
      ['Ayşe Kaya'],
    );
    expect(out).not.toMatch(/ayşe|ayse|kaya|@|532|12345678901|TR33|linkedin/i);
    expect(out).toContain('[ad] [ad]');
    expect(out).toContain('canlı'); // "Can"-like words are not names unless given
    expect(out).toContain('3 yıl, 2026');
  });
});

describe('turning AI on', () => {
  it('is off by default, needs an admin with a strong sign-in, and is audited', async () => {
    const off = await call(ADMIN, `/v1/orgs/${ORG}/ai/job-ad`, { title: 'Tasarımcı' });
    expect(off.status).toBe(403);
    expect(((await off.json()) as { error: string }).error).toBe('ai_off');
    expect(await lastSent()).toBeNull();

    expect((await call(WEAK, `/v1/orgs/${ORG}/ai/settings`, { enabled: true })).status).toBe(403);
    await login.testDeny('hr:org.admin');
    expect((await turnOn()).status).toBe(403);
    await login.testReset();
    const on = await turnOn();
    expect(on.status).toBe(200);
    expect(await on.json()).toEqual({ enabled: true, configured: true });
    const audit = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM audit_logs WHERE org_id = ? AND action = 'ai.enabled'",
    )
      .bind(ORG)
      .first<{ n: number }>();
    expect(audit?.n).toBe(1);
  });
});

describe('drafting with AI', () => {
  it('drafts a posting without the contact details typed into the notes', async () => {
    await turnOn();
    const res = await call(ADMIN, `/v1/orgs/${ORG}/ai/job-ad`, {
      title: 'Ürün Tasarımcısı',
      department: 'Tasarım',
      notes: 'Sorular için mehmet@hikmet.com ya da 0532 111 22 33.',
      lang: 'tr',
    });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ text: 'Taslak metin.', ai: true });
    const last = await lastSent();
    expect(last?.headers).toEqual({ key: 'test-key', version: '2023-06-01' });
    expect(last?.body.model).toBe('claude-sonnet-5-5');
    const text = await sentText();
    expect(text).toContain('Ürün Tasarımcısı');
    expect(text).not.toContain('mehmet@hikmet.com');
    expect(text).not.toContain('111 22 33');
    expect(text).toMatch(/Never judge, rank, score/);

    const usage = await env.DB.prepare('SELECT feature, count FROM ai_usage WHERE org_id = ?')
      .bind(ORG)
      .all();
    expect(usage.results).toEqual([{ feature: 'job_ad', count: 1 }]);
    const auditDetail = await env.DB.prepare(
      "SELECT COUNT(*) AS n FROM audit_logs WHERE org_id = ? AND action LIKE 'ai.%'",
    )
      .bind(ORG)
      .first<{ n: number }>();
    expect(auditDetail?.n).toBe(1); // turning on only; drafts are counted, not logged
  });

  it('writes a candidate note from the recruiter’s words only — never the application or the name', async () => {
    await turnOn();
    await env.DB.prepare(
      `INSERT INTO candidates (id, org_id, job_id, full_name, email, phone, meet_first_note, stage, consent_at, created_at, updated_at)
       VALUES ('cand_1', ?, ?, 'Zeynep Arslan', 'zeynep@posta.com', '05551234567', 'GIZLI BASVURU METNI', 'interview', 1, 1, 1)`,
    )
      .bind(ORG, jobId)
      .run();
    const res = await call(ADMIN, `/v1/orgs/${ORG}/ai/candidates/cand_1/note`, {
      kind: 'dignified_closure',
      notes: 'Zeynep Hanım çok iyiydi ama daha deneyimli birini seçtik.',
      lang: 'tr',
    });
    expect(res.status).toBe(200);
    const text = await sentText();
    expect(text).not.toMatch(/Zeynep|Arslan|zeynep@|05551234567|GIZLI BASVURU/);
    expect(text).toContain('daha deneyimli');
    expect(text).toContain('Ürün Tasarımcısı');

    expect(
      (await call(ADMIN, `/v1/orgs/${ORG}/ai/candidates/cand_1/note`, { kind: 'rank_them' }))
        .status,
    ).toBe(422);
    await login.testDeny('hr:candidates.write');
    expect(
      (await call(ADMIN, `/v1/orgs/${ORG}/ai/candidates/cand_1/note`, { kind: 'status_update' }))
        .status,
    ).toBe(403);
  });

  it('answers “Ask HR” from the organization’s arrangements and the asker’s own leave only', async () => {
    await turnOn();
    await call(ADMIN, `/v1/orgs/${ORG}/people`, {
      full_name: 'Başka Biri',
      email: 'baska@hikmet.com',
      start_date: '2026-01-05',
    });
    const res = await call(AYSE, `/v1/orgs/${ORG}/me/ask`, {
      question: 'Kaç gün yıllık iznim var? (ayse@hikmet.com)',
    });
    expect(res.status).toBe(200);
    const text = await sentText();
    expect(text).toContain('Yıllık izin');
    expect(text).toContain('Kurban Bayramı');
    expect(text).not.toMatch(/Başka Biri|baska@|ayse@hikmet\.com|Ayşe/);

    // Someone without an HR record of their own gets nothing from the model.
    await claude.fetch('https://claude.test/__reset', { method: 'POST' });
    expect((await call(ADMIN, `/v1/orgs/${ORG}/me/ask`, { question: 'İzin?' })).status).toBe(404);
    expect(await lastSent()).toBeNull();
  });

  it('rewrites counsel without the person’s name, and checks postings and interview guides', async () => {
    await turnOn();
    const tone = await call(ADMIN, `/v1/orgs/${ORG}/ai/counsel-tone`, {
      text: 'Ayşe toplantılara hep geç kalıyor, sorumsuz biri.',
      person_id: ayseId,
    });
    expect(tone.status).toBe(200);
    expect(await sentText()).not.toMatch(/Ayşe/);

    expect(
      (
        await call(ADMIN, `/v1/orgs/${ORG}/ai/inclusive-check`, {
          description: 'Genç ve dinamik, askerliğini yapmış erkek adaylar arıyoruz.',
        })
      ).status,
    ).toBe(200);
    expect((await call(ADMIN, `/v1/orgs/${ORG}/ai/jobs/${jobId}/interview-kit`)).status).toBe(200);
    expect(await sentText()).toContain('Kullanıcıların işini kolaylaştıran');
    expect((await call(ADMIN, `/v1/orgs/${ORG}/ai/jobs/job_nope/interview-kit`)).status).toBe(404);
  });

  it('says AI is unavailable when the model fails, and counts nothing', async () => {
    await turnOn();
    await claude.fetch('https://claude.test/__fail', { method: 'POST', body: 'on' });
    const res = await call(ADMIN, `/v1/orgs/${ORG}/ai/job-ad`, { title: 'Tasarımcı' });
    expect(res.status).toBe(503);
    expect(((await res.json()) as { error: string }).error).toBe('ai_unavailable');
    const usage = await env.DB.prepare('SELECT COUNT(*) AS n FROM ai_usage WHERE org_id = ?')
      .bind(ORG)
      .first<{ n: number }>();
    expect(usage?.n).toBe(0);
  });
});

describe('AI in the console', () => {
  it('shows the helpers only once the organization turned AI on, and the switch in Settings', async () => {
    const cookie = await consoleCookie('usr_admin', ORG);
    const page = async (q: string) =>
      (await exports.default.fetch(`https://hr.2earl.com/app${q}`, { headers: { cookie } })).text();
    expect(await page('?tab=jobs')).not.toContain('/ai/job-ad');
    expect(await page('?tab=settings')).toContain(`/v1/orgs/${ORG}/ai/settings`);
    await turnOn();
    expect(await page('?tab=jobs')).toContain('/ai/job-ad');
    const board = await page(`?tab=jobs&job=${jobId}`);
    expect(board).toContain('/interview-kit');
    expect(board).toContain('data-fill="edit-job-description"');
    const ayse = await consoleCookie('usr_ayse', ORG);
    const today = await (
      await exports.default.fetch('https://hr.2earl.com/app', { headers: { cookie: ayse } })
    ).text();
    expect(today).toContain(`/v1/orgs/${ORG}/me/ask`);
  });
});
