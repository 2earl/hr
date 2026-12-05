import { describe, expect, it } from 'vitest';
import { nodeClock, nodeRandom } from '../src/adapters/node';
import {
  ASYMMETRIC_PROMPTS,
  buildMonthlyPayrollSummary,
  buildShuraMirror,
  countWorkingLeaveDays,
  HR_SERVICE_MANIFEST,
  renderCandidateTemplate,
} from '../src/domain';

describe('WP-12: Pure domain portability & on-premises adapters', () => {
  it('runs domain engine with nodeClock and nodeRandom without Cloudflare bindings', () => {
    expect(nodeClock.now()).toBeGreaterThan(1_700_000_000);
    expect(nodeRandom.bytes(16)).toHaveLength(16);

    expect(HR_SERVICE_MANIFEST.id).toBe('hr');
    expect(ASYMMETRIC_PROMPTS.length).toBeGreaterThanOrEqual(4);

    const tpl = renderCandidateTemplate('acknowledgement', 'tr', {
      orgName: '2earl',
      jobTitle: 'Mühendis',
    });
    expect(tpl.subject).toContain('2earl');

    const workingDays = countWorkingLeaveDays('2026-03-19', '2026-03-23', new Set(['2026-03-20']));
    expect(workingDays).toBe(2);

    const mirror = buildShuraMirror({
      candidate_id: 'cand_1',
      stage: 'meet_first',
      meet_first_note: 'Quiet reliability.',
      feedback: [],
      touchpoints: [{ promise_kept: 1, adab_signal: 'humble_respectful' }],
    });
    expect(mirror.decision_authority).toBe('human_shura_only');

    const payroll = buildMonthlyPayrollSummary({
      month: '2026-12',
      people: [{ id: 'emp_1', full_name: 'Ali', employment_type: 'full_time' }],
      terms: [
        {
          person_id: 'emp_1',
          currency: 'TRY',
          monthly_amount_minor: 6_000_000,
          payment_day: 1,
          effective_from: '2026-12-01',
        },
      ],
      approvedLeaves: [],
    });
    expect(payroll.totals_by_currency['TRY']).toBe(60000);
  });
});
