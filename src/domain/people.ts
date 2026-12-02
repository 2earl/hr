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

export function defaultOnboardingTasks(
  employmentType: PeopleEmploymentType,
): OnboardingTaskTemplate[] {
  const base: OnboardingTaskTemplate[] = [
    { title: 'Complete KVKK / GDPR employee privacy notice', category: 'compliance' },
    { title: 'Verify 2earl Login & passkey / MFA setup', category: 'it' },
    { title: '1:1 welcome meeting with manager', category: 'team' },
  ];
  if (employmentType === 'contractor') {
    base.push({ title: 'Upload signed service agreement & NDA', category: 'compliance' });
  } else {
    base.push({ title: 'Review handbook and leave policy', category: 'general' });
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
