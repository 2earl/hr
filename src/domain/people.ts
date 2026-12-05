import type { LeaveType, OnboardingCategory, PeopleEmploymentType, PersonStatus } from './types';

export const PEOPLE_EMPLOYMENT_TYPES: readonly PeopleEmploymentType[] = [
  'full_time',
  'part_time',
  'contractor',
  'intern',
];

export const PERSON_STATUSES: readonly PersonStatus[] = [
  'onboarding',
  'active',
  'on_leave',
  'offboarding',
  'terminated',
];

export const LEAVE_TYPES: readonly LeaveType[] = ['annual', 'sick', 'parental', 'unpaid', 'other'];

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export interface PersonInput {
  full_name: string;
  email: string;
  title: string;
  department: string;
  employment_type: PeopleEmploymentType;
  start_date: string;
  user_id?: string | null;
  manager_id?: string | null;
  scim_external_id?: string | null;
  scim_groups?: string[];
}

export function validatePersonInput(
  raw: Record<string, unknown>,
): { ok: true; data: PersonInput } | { ok: false; error: string } {
  const fullName = typeof raw.full_name === 'string' ? raw.full_name.trim() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const department = typeof raw.department === 'string' ? raw.department.trim() : '';
  const startDate = typeof raw.start_date === 'string' ? raw.start_date.trim() : '';
  const employmentType =
    typeof raw.employment_type === 'string' ? raw.employment_type : 'full_time';

  if (fullName.length < 2 || fullName.length > 120) return { ok: false, error: 'invalid_name' };
  if (!EMAIL_RE.test(email) || email.length > 180) return { ok: false, error: 'invalid_email' };
  if (!DATE_RE.test(startDate)) return { ok: false, error: 'invalid_start_date' };
  if (!PEOPLE_EMPLOYMENT_TYPES.includes(employmentType as PeopleEmploymentType)) {
    return { ok: false, error: 'invalid_employment_type' };
  }

  const out: PersonInput = {
    full_name: fullName,
    email,
    title: title.slice(0, 120),
    department: department.slice(0, 80),
    employment_type: employmentType as PeopleEmploymentType,
    start_date: startDate,
  };
  if (typeof raw.user_id === 'string' && raw.user_id.trim()) out.user_id = raw.user_id.trim();
  if (raw.user_id === null) out.user_id = null;
  if (typeof raw.manager_id === 'string' && raw.manager_id.trim())
    out.manager_id = raw.manager_id.trim();
  if (raw.manager_id === null) out.manager_id = null;
  if (typeof raw.scim_external_id === 'string' && raw.scim_external_id.trim())
    out.scim_external_id = raw.scim_external_id.trim();
  if (Array.isArray(raw.scim_groups)) {
    out.scim_groups = raw.scim_groups
      .filter((g): g is string => typeof g === 'string' && g.trim().length > 0)
      .map((g) => g.trim().slice(0, 80));
  }

  return { ok: true, data: out };
}

export interface OnboardingTaskTemplate {
  title: string;
  category: OnboardingCategory;
}

/** Default onboarding tasks, in Turkish (the default language for what a person sees). */
export function defaultOnboardingTasks(
  employmentType: PeopleEmploymentType,
): OnboardingTaskTemplate[] {
  const base: OnboardingTaskTemplate[] = [
    { title: 'KVKK / GDPR çalışan aydınlatma metnini okuyup onaylayın', category: 'compliance' },
    {
      title: '2earl Login hesabınızı ve geçiş anahtarı / iki adımlı doğrulamayı kurun',
      category: 'it',
    },
    { title: 'Yöneticinizle birebir tanışma görüşmesi', category: 'team' },
  ];
  if (employmentType === 'contractor') {
    base.push({
      title: 'İmzalı hizmet sözleşmesini ve gizlilik sözleşmesini yükleyin',
      category: 'compliance',
    });
  } else {
    base.push({ title: 'Çalışan el kitabını ve izin politikasını okuyun', category: 'general' });
  }
  return base;
}

export interface LeaveRequestInput {
  person_id: string;
  policy_id: string;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
}

export function validateLeaveRequestInput(
  raw: Record<string, unknown>,
): { ok: true; data: LeaveRequestInput } | { ok: false; error: string } {
  const personId = typeof raw.person_id === 'string' ? raw.person_id.trim() : '';
  const policyId = typeof raw.policy_id === 'string' ? raw.policy_id.trim() : '';
  const startDate = typeof raw.start_date === 'string' ? raw.start_date.trim() : '';
  const endDate = typeof raw.end_date === 'string' ? raw.end_date.trim() : '';
  const days = raw.days;
  const reason = typeof raw.reason === 'string' ? raw.reason.trim().slice(0, 1000) : '';

  if (!personId) return { ok: false, error: 'invalid_person_id' };
  if (!policyId) return { ok: false, error: 'invalid_policy_id' };
  if (!DATE_RE.test(startDate) || !DATE_RE.test(endDate) || endDate < startDate) {
    return { ok: false, error: 'invalid_dates' };
  }
  if (typeof days !== 'number' || !Number.isFinite(days) || days <= 0 || days > 365) {
    return { ok: false, error: 'invalid_days' };
  }

  return {
    ok: true,
    data: {
      person_id: personId,
      policy_id: policyId,
      start_date: startDate,
      end_date: endDate,
      days,
      reason,
    },
  };
}

export function computeRemainingLeaveDays(entitledDays: number, usedDays: number): number {
  return Math.max(0, Math.round((entitledDays - usedDays) * 100) / 100);
}

export type ShuraMilestone = 'day_30' | 'day_60' | 'day_90' | 'periodic';

export const SHURA_MILESTONES: readonly ShuraMilestone[] = [
  'day_30',
  'day_60',
  'day_90',
  'periodic',
];

export interface CovenantInput {
  role_stewardship: string;
  working_norms: string;
  org_commitments: string;
}

export function validateCovenantInput(
  raw: Record<string, unknown>,
): { ok: true; data: CovenantInput } | { ok: false; error: string } {
  const roleStewardship =
    typeof raw.role_stewardship === 'string' ? raw.role_stewardship.trim() : '';
  const workingNorms = typeof raw.working_norms === 'string' ? raw.working_norms.trim() : '';
  const orgCommitments = typeof raw.org_commitments === 'string' ? raw.org_commitments.trim() : '';

  if (roleStewardship.length < 5 || roleStewardship.length > 4000) {
    return { ok: false, error: 'invalid_role_stewardship' };
  }
  if (workingNorms.length < 5 || workingNorms.length > 4000) {
    return { ok: false, error: 'invalid_working_norms' };
  }
  if (orgCommitments.length < 5 || orgCommitments.length > 4000) {
    return { ok: false, error: 'invalid_org_commitments' };
  }

  return {
    ok: true,
    data: {
      role_stewardship: roleStewardship,
      working_norms: workingNorms,
      org_commitments: orgCommitments,
    },
  };
}

export interface ShuraCheckinInput {
  milestone: ShuraMilestone;
  org_kept_promises: boolean;
  person_stewardship_note: string;
  blockers_removed_note: string;
  naseehah_note: string;
}

export function validateShuraCheckinInput(
  raw: Record<string, unknown>,
): { ok: true; data: ShuraCheckinInput } | { ok: false; error: string } {
  const milestone = raw.milestone;
  const orgKeptPromises = raw.org_kept_promises;
  const personStewardshipNote =
    typeof raw.person_stewardship_note === 'string'
      ? raw.person_stewardship_note.trim().slice(0, 3000)
      : '';
  const blockersRemovedNote =
    typeof raw.blockers_removed_note === 'string'
      ? raw.blockers_removed_note.trim().slice(0, 3000)
      : '';
  const naseehahNote =
    typeof raw.naseehah_note === 'string' ? raw.naseehah_note.trim().slice(0, 3000) : '';

  if (typeof milestone !== 'string' || !SHURA_MILESTONES.includes(milestone as ShuraMilestone)) {
    return { ok: false, error: 'invalid_milestone' };
  }
  if (typeof orgKeptPromises !== 'boolean') {
    return { ok: false, error: 'invalid_org_kept_promises' };
  }

  return {
    ok: true,
    data: {
      milestone: milestone as ShuraMilestone,
      org_kept_promises: orgKeptPromises,
      person_stewardship_note: personStewardshipNote,
      blockers_removed_note: blockersRemovedNote,
      naseehah_note: naseehahNote,
    },
  };
}

export interface NaseehahInput {
  period: string;
  quwwah_growth: string;
  amanah_stewardship: string;
  support_needed: string;
}

export function validateNaseehahInput(
  raw: Record<string, unknown>,
): { ok: true; data: NaseehahInput } | { ok: false; error: string } {
  const period = typeof raw.period === 'string' ? raw.period.trim() : '';
  const quwwahGrowth = typeof raw.quwwah_growth === 'string' ? raw.quwwah_growth.trim() : '';
  const amanahStewardship =
    typeof raw.amanah_stewardship === 'string' ? raw.amanah_stewardship.trim() : '';
  const supportNeeded =
    typeof raw.support_needed === 'string' ? raw.support_needed.trim().slice(0, 3000) : '';

  if (period.length < 2 || period.length > 40) return { ok: false, error: 'invalid_period' };
  if (quwwahGrowth.length < 5 || quwwahGrowth.length > 4000) {
    return { ok: false, error: 'invalid_quwwah_growth' };
  }
  if (amanahStewardship.length < 5 || amanahStewardship.length > 4000) {
    return { ok: false, error: 'invalid_amanah_stewardship' };
  }

  return {
    ok: true,
    data: {
      period,
      quwwah_growth: quwwahGrowth,
      amanah_stewardship: amanahStewardship,
      support_needed: supportNeeded,
    },
  };
}
