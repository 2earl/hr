import type {
  CandidateStage,
  EmploymentType,
  FeedbackRecommendation,
  JobStatus,
  RemotePolicy,
} from './types';

export const CANDIDATE_STAGES: readonly CandidateStage[] = [
  'applied',
  'meet_first',
  'interview',
  'offer',
  'hired',
  'archived',
];

export const JOB_STATUSES: readonly JobStatus[] = ['draft', 'published', 'closed', 'archived'];

export const EMPLOYMENT_TYPES: readonly EmploymentType[] = [
  'full_time',
  'part_time',
  'contract',
  'intern',
];

export const REMOTE_POLICIES: readonly RemotePolicy[] = ['remote', 'hybrid', 'onsite'];

export const FEEDBACK_RECOMMENDATIONS: readonly FeedbackRecommendation[] = [
  'strong_yes',
  'yes',
  'neutral',
  'no',
  'strong_no',
];

const STAGE_TRANSITIONS: Readonly<Record<CandidateStage, readonly CandidateStage[]>> = {
  applied: ['meet_first', 'interview', 'archived'],
  meet_first: ['interview', 'offer', 'archived'],
  interview: ['offer', 'hired', 'archived'],
  offer: ['hired', 'archived'],
  hired: ['archived'],
  archived: ['applied', 'meet_first', 'interview'],
};

export function canTransitionCandidateStage(from: CandidateStage, to: CandidateStage): boolean {
  if (from === to) return true;
  return STAGE_TRANSITIONS[from].includes(to);
}

/** Letters a slug spells out rather than drops ("Kıdemli Muhasebeci" → "kidemli-muhasebeci"). */
const TRANSLITERATE: Record<string, string> = {
  ı: 'i',
  İ: 'i',
  I: 'i',
  ş: 's',
  Ş: 's',
  ğ: 'g',
  Ğ: 'g',
  ü: 'u',
  Ü: 'u',
  ö: 'o',
  Ö: 'o',
  ç: 'c',
  Ç: 'c',
  â: 'a',
  Â: 'a',
  î: 'i',
  Î: 'i',
  û: 'u',
  Û: 'u',
  ä: 'a',
  Ä: 'a',
  ß: 'ss',
  é: 'e',
  è: 'e',
  ê: 'e',
  á: 'a',
  à: 'a',
  ñ: 'n',
};

export function slugify(input: string): string {
  return input
    .replace(/[ıİIşŞğĞüÜöÖçÇâÂîÎûÛäÄßéèêáàñ]/g, (ch) => TRANSLITERATE[ch] ?? '')
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

export interface JobInput {
  title: string;
  department: string;
  location: string;
  employment_type: EmploymentType;
  remote_policy: RemotePolicy;
  description: string;
  requirements?: string;
  values_prompt?: string;
  slug?: string;
  hiring_manager_id?: string | null;
}

export function validateJobInput(
  raw: Record<string, unknown>,
): { ok: true; data: JobInput } | { ok: false; error: string } {
  const title = typeof raw.title === 'string' ? raw.title.trim() : '';
  const department = typeof raw.department === 'string' ? raw.department.trim() : '';
  const location = typeof raw.location === 'string' ? raw.location.trim() : '';
  const description = typeof raw.description === 'string' ? raw.description.trim() : '';
  const employmentType = raw.employment_type;
  const remotePolicy = raw.remote_policy;

  if (title.length < 2 || title.length > 140) return { ok: false, error: 'invalid_title' };
  if (department.length < 2 || department.length > 80)
    return { ok: false, error: 'invalid_department' };
  if (location.length < 2 || location.length > 120) return { ok: false, error: 'invalid_location' };
  if (description.length < 10 || description.length > 20000)
    return { ok: false, error: 'invalid_description' };
  if (
    typeof employmentType !== 'string' ||
    !EMPLOYMENT_TYPES.includes(employmentType as EmploymentType)
  ) {
    return { ok: false, error: 'invalid_employment_type' };
  }
  if (typeof remotePolicy !== 'string' || !REMOTE_POLICIES.includes(remotePolicy as RemotePolicy)) {
    return { ok: false, error: 'invalid_remote_policy' };
  }

  const slug =
    typeof raw.slug === 'string' && raw.slug.trim().length > 0 ? slugify(raw.slug) : slugify(title);
  if (slug.length < 2) return { ok: false, error: 'invalid_slug' };

  const out: JobInput = {
    title,
    department,
    location,
    employment_type: employmentType as EmploymentType,
    remote_policy: remotePolicy as RemotePolicy,
    description,
    slug,
  };
  if (typeof raw.requirements === 'string')
    out.requirements = raw.requirements.trim().slice(0, 10000);
  if (typeof raw.values_prompt === 'string')
    out.values_prompt = raw.values_prompt.trim().slice(0, 2000);
  if (typeof raw.hiring_manager_id === 'string') out.hiring_manager_id = raw.hiring_manager_id;
  if (raw.hiring_manager_id === null) out.hiring_manager_id = null;

  return { ok: true, data: out };
}

export interface CandidateApplicationInput {
  full_name: string;
  email: string;
  phone?: string;
  linkedin_url?: string;
  portfolio_url?: string;
  meet_first_note: string;
  consent: boolean;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateCandidateApplication(
  raw: Record<string, unknown>,
): { ok: true; data: CandidateApplicationInput } | { ok: false; error: string } {
  const fullName = typeof raw.full_name === 'string' ? raw.full_name.trim() : '';
  const email = typeof raw.email === 'string' ? raw.email.trim().toLowerCase() : '';
  const meetFirstNote = typeof raw.meet_first_note === 'string' ? raw.meet_first_note.trim() : '';
  const consent = raw.consent === true;

  if (fullName.length < 2 || fullName.length > 120) return { ok: false, error: 'invalid_name' };
  if (!EMAIL_RE.test(email) || email.length > 180) return { ok: false, error: 'invalid_email' };
  if (!consent) return { ok: false, error: 'consent_required' };
  if (meetFirstNote.length > 4000) return { ok: false, error: 'invalid_meet_first_note' };

  const out: CandidateApplicationInput = {
    full_name: fullName,
    email,
    meet_first_note: meetFirstNote,
    consent: true,
  };
  if (typeof raw.phone === 'string' && raw.phone.trim()) out.phone = raw.phone.trim().slice(0, 40);
  if (typeof raw.linkedin_url === 'string' && raw.linkedin_url.trim())
    out.linkedin_url = raw.linkedin_url.trim().slice(0, 300);
  if (typeof raw.portfolio_url === 'string' && raw.portfolio_url.trim())
    out.portfolio_url = raw.portfolio_url.trim().slice(0, 300);

  return { ok: true, data: out };
}

export interface FeedbackInput {
  stage: CandidateStage;
  score: number;
  recommendation: FeedbackRecommendation;
  notes: string;
}

export function validateFeedbackInput(
  raw: Record<string, unknown>,
): { ok: true; data: FeedbackInput } | { ok: false; error: string } {
  const stage = raw.stage;
  const score = raw.score;
  const recommendation = raw.recommendation;
  const notes = typeof raw.notes === 'string' ? raw.notes.trim() : '';

  if (typeof stage !== 'string' || !CANDIDATE_STAGES.includes(stage as CandidateStage)) {
    return { ok: false, error: 'invalid_stage' };
  }
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5) {
    return { ok: false, error: 'invalid_score' };
  }
  if (
    typeof recommendation !== 'string' ||
    !FEEDBACK_RECOMMENDATIONS.includes(recommendation as FeedbackRecommendation)
  ) {
    return { ok: false, error: 'invalid_recommendation' };
  }
  if (notes.length > 5000) return { ok: false, error: 'invalid_notes' };

  return {
    ok: true,
    data: {
      stage: stage as CandidateStage,
      score,
      recommendation: recommendation as FeedbackRecommendation,
      notes,
    },
  };
}
