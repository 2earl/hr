export interface Clock {
  now(): number; // unix seconds
}

export interface RandomSource {
  bytes(n: number): Uint8Array;
}

export type EmploymentType = 'full_time' | 'part_time' | 'contract' | 'intern';
export type PeopleEmploymentType = 'full_time' | 'part_time' | 'contractor' | 'intern';
export type RemotePolicy = 'remote' | 'hybrid' | 'onsite';
export type JobStatus = 'draft' | 'published' | 'closed' | 'archived';

export type CandidateStage =
  'applied' | 'meet_first' | 'interview' | 'offer' | 'hired' | 'archived';

export type FeedbackRecommendation = 'strong_yes' | 'yes' | 'neutral' | 'no' | 'strong_no';

export type PersonStatus = 'onboarding' | 'active' | 'on_leave' | 'offboarding' | 'terminated';
export type OnboardingCategory = 'general' | 'it' | 'compliance' | 'team';

export type LeaveType = 'annual' | 'sick' | 'parental' | 'unpaid' | 'other';
export type LeaveRequestStatus = 'pending' | 'approved' | 'rejected' | 'cancelled';

export interface OrgRecord {
  id: string;
  name: string;
  slug: string;
  status: 'active' | 'suspended';
  scim_enabled: number;
  sso_enforced: number;
  retention_days: number;
  response_sla_days: number;
  blind_review_default: number;
  /** Show candidates the answer track record on the careers pages (WP-41). */
  publish_promises?: number;
  /** The verified HR contact (WP-44): reply-to on email to candidates. */
  contact_email?: string | null;
  created_at: number;
  updated_at: number;
}
