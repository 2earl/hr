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
    const feed = (await feedRes.json()) as {
      org: { careers_url: string };
      jobs: { id: string; title: string; apply_url: string }[];
    };
    expect(feed.org.careers_url).toBe('https://hr.2earl.com/careers/2earl');
    expect(feed.jobs).toHaveLength(1);
    expect(feed.jobs[0]?.title).toBe('Founding Systems Engineer');
    expect(feed.jobs[0]?.apply_url).toContain('/v1/public/orgs/2earl/jobs/');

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

  it('enforces blind review redaction, tracks No-Ghosting SLA, and sends dignified TR/EN responses (WP-05)', async () => {
    const jobRes = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_alpha/jobs', {
      method: 'POST',
      headers: { authorization: tokenA, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Product Steward',
        department: 'Product',
        location: 'Remote',
        employment_type: 'full_time',
        remote_policy: 'remote',
        description: 'Steward human-centered products with adab and clarity.',
        blind_review: true,
        publish: true,
      }),
    });
    expect(jobRes.status).toBe(201);
    const job = (await jobRes.json()) as { id: string; blind_review: boolean };
    expect(job.blind_review).toBe(true);

    const applyRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/public/orgs/2earl/jobs/${job.id}/apply`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Zeynep Demir',
          email: 'zeynep@example.com',
          meet_first_note: 'I care deeply about building trustworthy tools.',
          consent: true,
        }),
      },
    );
    expect(applyRes.status).toBe(201);
    const cand = (await applyRes.json()) as { id: string; sla_due_at: number };
    expect(cand.sla_due_at).toBeGreaterThan(0);

    // Blind review redacts name and email in meet_first stage
    const listRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/jobs/${job.id}/candidates`,
      { headers: { authorization: tokenA } },
    );
    const { candidates } = (await listRes.json()) as {
      candidates: { id: string; full_name: string; email: string; sla_overdue: boolean }[];
    };
    expect(candidates[0]?.full_name).not.toBe('Zeynep Demir');
    expect(candidates[0]?.email).toBe('redacted@blind-review');
    expect(candidates[0]?.sla_overdue).toBe(false);

    // Simulate SLA passing -> candidate appears in /candidates/overdue
    await env.DB.prepare('UPDATE candidates SET sla_due_at = ? WHERE id = ?')
      .bind(1000, cand.id)
      .run();
    const overdueRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_alpha/candidates/overdue',
      { headers: { authorization: tokenA } },
    );
    expect(overdueRes.status).toBe(200);
    const overdue = (await overdueRes.json()) as { candidates: { id: string }[] };
    expect(overdue.candidates.map((c) => c.id)).toContain(cand.id);

    // Send dignified Turkish acknowledgement -> clears overdue
    const respondRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/respond`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'acknowledgement', lang: 'tr' }),
      },
    );
    expect(respondRes.status).toBe(201);
    const msg = (await respondRes.json()) as { subject: string; body: string };
    expect(msg.body).toContain('teşekkür ederiz');

    const overdueAfter = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_alpha/candidates/overdue',
      { headers: { authorization: tokenA } },
    );
    const overdueAfterJson = (await overdueAfter.json()) as { candidates: { id: string }[] };
    expect(overdueAfterJson.candidates).toHaveLength(0);

    // Dignified closure archives candidate
    const closeRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/respond`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({ kind: 'dignified_closure', lang: 'en' }),
      },
    );
    expect(closeRes.status).toBe(201);
    expect(await closeRes.json()).toMatchObject({ stage: 'archived' });
  });

  it('provides internal Firasah prompts, records behavioral markers & touchpoints, and builds Shura mirror (WP-06)', async () => {
    const promptsRes = await exports.default.fetch(
      'https://hr.2earl.com/v1/orgs/org_alpha/firasah/prompts',
      { headers: { authorization: tokenA } },
    );
    expect(promptsRes.status).toBe(200);
    const { prompts } = (await promptsRes.json()) as {
      prompts: { id: string; firasah_lens: string }[];
    };
    expect(prompts.map((p) => p.id)).toContain('unwatched_flaw');
    expect(prompts[0]?.firasah_lens.length).toBeGreaterThan(10);

    const jobRes = await exports.default.fetch('https://hr.2earl.com/v1/orgs/org_alpha/jobs', {
      method: 'POST',
      headers: { authorization: tokenA, 'content-type': 'application/json' },
      body: JSON.stringify({
        title: 'Trust Steward',
        department: 'Operations',
        location: 'Istanbul',
        employment_type: 'full_time',
        remote_policy: 'hybrid',
        description: 'Steward operations with amanah and hikmat.',
        publish: true,
      }),
    });
    const job = (await jobRes.json()) as { id: string };

    const applyRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/public/orgs/2earl/jobs/${job.id}/apply`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          full_name: 'Bilal Aydin',
          email: 'bilal@example.com',
          meet_first_note: 'I believe in quiet reliability and owning mistakes.',
          consent: true,
        }),
      },
    );
    const cand = (await applyRes.json()) as { id: string };

    // Record structured feedback with Firasah behavioral markers
    const fbRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/feedback`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({
          stage: 'meet_first',
          score: 5,
          recommendation: 'strong_yes',
          notes: 'Spoke fairly about previous team; owned a past mistake.',
          credit_posture: 'generous_we',
          blame_posture: 'owns_mistakes',
          correction_response: 'truth_seeking',
          ghiba_restraint: 'fair_and_dignified',
        }),
      },
    );
    expect(fbRes.status).toBe(201);

    // Log coordinator Adab touchpoint + kept micro-commitment
    const tpRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/touchpoints`,
      {
        method: 'POST',
        headers: { authorization: tokenA, 'content-type': 'application/json' },
        body: JSON.stringify({
          context: 'coordinator',
          promise_kept: true,
          adab_signal: 'humble_respectful',
          note: 'Courteous with scheduling coordinator and sent requested sample on time.',
        }),
      },
    );
    expect(tpRes.status).toBe(201);

    // Build human-only Shura mirror
    const mirrorRes = await exports.default.fetch(
      `https://hr.2earl.com/v1/orgs/org_alpha/candidates/${cand.id}/shura-mirror`,
      { headers: { authorization: tokenA } },
    );
    expect(mirrorRes.status).toBe(200);
    const { mirror } = (await mirrorRes.json()) as {
      mirror: {
        decision_authority: string;
        markers: { ghiba_restraint: Record<string, number> };
        touchpoints: { promises_kept: number; adab_signals: Record<string, number> };
      };
    };
    expect(mirror.decision_authority).toBe('human_shura_only');
    expect(mirror.markers.ghiba_restraint['fair_and_dignified']).toBe(1);
    expect(mirror.touchpoints.promises_kept).toBe(1);
    expect(mirror.touchpoints.adab_signals['humble_respectful']).toBe(1);
  });
});
