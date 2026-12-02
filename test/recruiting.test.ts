import { env, exports } from 'cloudflare:workers';
import { beforeEach, describe, expect, it } from 'vitest';

const authzTest = env.AUTHZ as unknown as { testReset(): Promise<void> };

describe('Recruiting & ATS (multi-tenant, public feed, Meet First, pipeline)', () => {
  const tokenA = 'Bearer t:usr_a:org_alpha:hr:console';
  const tokenB = 'Bearer t:usr_b:org_beta:hr:console';

  beforeEach(async () => {
    await authzTest.testReset();
    await env.DB.exec(
      'DELETE FROM candidate_feedback; DELETE FROM candidates; DELETE FROM jobs; DELETE FROM orgs; DELETE FROM audit_logs;',
    );
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: tokenA, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'org_alpha', name: '2earl', slug: '2earl' }),
    });
    await exports.default.fetch('https://hr.2earl.com/v1/orgs', {
      method: 'POST',
      headers: { authorization: tokenB, 'content-type': 'application/json' },
      body: JSON.stringify({ id: 'org_beta', name: 'Beta Corp', slug: 'beta' }),
    });
  });

  it('publishes jobs to public JSON/HTML feeds and supports Meet First candidate pipeline + feedback', async () => {
    const createJob = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_alpha/jobs', {
      method: 'POST',
      headers: { authorization: tokenA, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Founding Systems Engineer',
        department: 'Engineering',
        location: 'Istanbul / Remote',
        employment_type: 'full_time',
        remote_policy: 'remote',
        description: 'Build distributed identity and HR infrastructure on Cloudflare Workers.',
        values_prompt: 'Tell us about a system you simplified.',
        publish: true,
      }),
    });
    expect(createJob.status).toBe(201);
    const job = (await createJob.json()) as { id: string; status: string };
    expect(job.status).toBe('published');

    const feedRes = await exports.default.fetch('https://hr.2earl.com/v1/public/orgs/2earl/jobs');
    expect(feedRes.status).toBe(200);
    expect(feedRes.headers.get('access-control-allow-origin')).toBe('*');
    const feed = (await feedRes.json()) as { jobs: { id: string; title: string }[] };
    expect(feed.jobs).toHaveLength(1);
    expect(feed.jobs[0]?.title).toBe('Founding Systems Engineer');

    const htmlRes = await exports.default.fetch('https://hr.2earl.com/careers/2earl');
    expect(htmlRes.status).toBe(200);
    const html = await htmlRes.text();
    expect(html).toContain('lang="tr"');
    expect(html).toContain('#ed1c24');
    expect(html).toContain('Founding Systems Engineer');

    const noConsent = await exports.default.fetch(
      `https://hr.2earl.com/v1/public/orgs/2earl/jobs/${job.id}/apply`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Deniz Yilmaz',
          email: 'deniz@example.com',
          meet_first_note: 'I love building clean, minimal systems.',
          consent: false,
        }),
      },
    );
    expect(noConsent.status).toBe(422);

    const applyRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/public/orgs/2earl/jobs/${job.id}/apply`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Deniz Yilmaz',
          email: 'deniz@example.com',
          meet_first_note: 'I love building clean, minimal systems.',
          consent: true,
        }),
      },
    );
    expect(applyRes.status).toBe(201);
    const cand = (await applyRes.json()) as { id: string; stage: string };
    expect(cand.stage).toBe('meet_first');

    const crossTenant = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/jobs/${job.id}/candidates`,
      { headers: { authorization: tokenB } },
    );
    expect(crossTenant.status).toBe(403);

    const moveRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/stage`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({ stage: 'interview' }),
      },
    );
    expect(moveRes.status).toBe(200);

    const fbRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/feedback`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({
          stage: 'interview',
          score: 5,
          recommendation: 'strong_yes',
          notes: 'Strong systems thinking and values alignment.',
        }),
      },
    );
    expect(fbRes.status).toBe(201);

    // Hire candidate -> creates person + onboarding tasks
    const hireRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/hire`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({ start_date: '2026-12-15' }),
      },
    );
    expect(hireRes.status).toBe(201);
    const hired = (await hireRes.json()) as { person_id: string; stage: string };
    expect(hired.stage).toBe('hired');
    expect(hired.person_id).toMatch(/^emp_/);

    // GDPR/KVKK right-to-erasure for candidate
    const eraseRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}`,
      { method: 'DELETE', headers: { authorization: tokenA } },
    );
    expect(eraseRes.status).toBe(200);
  });
});
