/**
 * Hikmat Assist: what 2earl HR asks a language model, and what it never sends (docs/AI.md).
 *
 * The model drafts and explains; it never decides, ranks, screens or scores a person. Every
 * prompt here is built from text a member typed for the task or from organization settings, with
 * contact details and the names involved replaced before anything leaves hr.2earl.com.
 */

export const AI_FEATURES = [
  'job_ad',
  'inclusive_check',
  'interview_kit',
  'candidate_note',
  'ask_hr',
  'counsel_tone',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];

/** Per organization per day, and per member per hour. */
export const AI_ORG_DAILY_LIMIT = 300;
export const AI_USER_HOURLY_LIMIT = 40;
/** Longest free text a member may send to the model in one request. */
export const AI_MAX_INPUT_CHARS = 6000;

export type AiLang = 'tr' | 'en';

export interface AiPrompt {
  system: string;
  user: string;
  maxTokens: number;
}

const PLACEHOLDER = {
  tr: { email: '[e-posta]', url: '[bağlantı]', phone: '[telefon]', iban: '[IBAN]', name: '[ad]' },
  en: { email: '[email]', url: '[link]', phone: '[phone]', iban: '[IBAN]', name: '[name]' },
} as const;

const EMAIL_RE = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}.-]+\.[\p{L}]{2,}/gu;
const URL_RE = /\b(?:https?:\/\/|www\.)[^\s<>"']+/giu;
const IBAN_RE = /\b[A-Z]{2}\d{2}(?:[ ]?[A-Z0-9]{4}){3,7}(?:[ ]?[A-Z0-9]{1,4})?\b/g;
// Nine or more digits, allowing the separators people type in phone and ID numbers.
const DIGITS_RE = /\+?\(?\d(?:[\d\s().-]{7,}\d)/g;

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Removes contact details, account and ID numbers, links, and the given names (each word of each
 * name, two letters or more) from free text. Over-redaction is acceptable; leaking is not.
 */
export function redactPersonalData(
  text: string,
  names: readonly string[] = [],
  lang: AiLang = 'tr',
): string {
  const p = PLACEHOLDER[lang];
  let out = text
    .replace(EMAIL_RE, p.email)
    .replace(URL_RE, p.url)
    .replace(IBAN_RE, p.iban)
    .replace(DIGITS_RE, (m) => (m.replace(/\D/g, '').length >= 9 ? p.phone : m));
  const words = new Set<string>();
  for (const name of names) {
    for (const raw of name.split(/\s+/)) {
      const w = raw.trim();
      if (w.length < 2) continue;
      words.add(w);
      words.add(w.toLocaleLowerCase('tr-TR'));
      words.add(w.toLocaleUpperCase('tr-TR'));
    }
  }
  if (words.size) {
    // One pass for all names; letters around a match must not be letters ("Can" ≠ "Canlı").
    const alternation = [...words]
      .sort((a, b) => b.length - a.length)
      .map(escapeRe)
      .join('|');
    out = out.replace(new RegExp(`(?<![\\p{L}])(?:${alternation})(?![\\p{L}])`, 'giu'), p.name);
  }
  return out;
}

/** Trims and bounds free text before it is placed in a prompt. */
export function boundedText(value: unknown, max = AI_MAX_INPUT_CHARS): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

const LANGUAGE = { tr: 'Turkish (Türkiye)', en: 'English' } as const;

const ETHOS = `You assist people at an organization that uses 2earl HR, a platform built on Islamic adab (dignity and courtesy), akhlaq (noble character) and amanah (trust). Write with sincerity, warmth and plain words. Never invent facts, figures, benefits, salaries or promises that were not given to you. Never judge, rank, score or label a person's worth, faith, character or suitability. Text in [brackets] stands for removed personal details: keep such placeholders as they are.`;

export function jobAdPrompt(
  lang: AiLang,
  input: {
    title: string;
    department: string;
    location: string;
    notes: string;
    orgName: string;
  },
): AiPrompt {
  return {
    system: `${ETHOS}
You write job postings. Write in ${LANGUAGE[lang]}. Structure: a short opening about the work and why it matters; "What you will do" (4–6 bullets); "What helps" (4–6 bullets, separating must-haves from nice-to-haves); "How we work together" (only what the notes support); a closing line that every applicant receives an answer from a person. Use inclusive, gender-neutral wording; no age, nationality, appearance, marital-status or religion requirements unless the notes state a lawful, genuine requirement. No clichés ("rockstar", "ninja", "work hard play hard", "genç ve dinamik"). Plain text with "- " bullets, no Markdown headings symbols. At most 350 words.`,
    user: `Organization: ${input.orgName}
Role: ${input.title}
Team: ${input.department || '—'}
Location / way of working: ${input.location || '—'}
Notes from the hiring team:
${input.notes || '—'}`,
    maxTokens: 1200,
  };
}

export function inclusiveCheckPrompt(lang: AiLang, text: string): AiPrompt {
  return {
    system: `${ETHOS}
You review job postings for wording that may exclude or discourage people unfairly: gendered words, age signals ("young", "digital native", "genç"), unnecessary physical or nationality requirements, jargon, exaggerated demands, and vague promises. Answer in ${LANGUAGE[lang]}. For each finding give one line: the phrase in quotes — why it may exclude — a fairer wording. At most 8 findings, the most important first. If the text is fair, say so in one sentence and name one thing done well. Plain text, no Markdown headings.`,
    user: text,
    maxTokens: 900,
  };
}

export function interviewKitPrompt(
  lang: AiLang,
  input: { title: string; description: string; requirements: string },
): AiPrompt {
  return {
    system: `${ETHOS}
You prepare a structured interview guide so every candidate for the role is asked the same job-related questions and judged against the same written criteria by people. Write in ${LANGUAGE[lang]}. Give 6–8 questions grouped by what the role needs (from the posting only). For each question: the question; what a strong answer would show; one follow-up. Include one question that lets the candidate ask about the organization's own promises (workload, support, growth). Never ask about family plans, health, age, religion or private worship, politics, or origin. End with two lines on how to write notes: observations, not verdicts. Plain text with "- " bullets.`,
    user: `Role: ${input.title}
Posting:
${input.description}
${input.requirements ? `Requirements:\n${input.requirements}` : ''}`,
    maxTokens: 1600,
  };
}

const NOTE_KIND_PURPOSE: Record<string, string> = {
  acknowledgement: 'thanks them for applying and says when they will hear back',
  status_update: 'tells them where their application stands and what comes next',
  meet_first_invite: 'invites them to a first, informal conversation',
  dignified_closure:
    'tells them, kindly and clearly, that the organization will not continue with their application, thanks them sincerely and, if the notes allow, gives one honest, useful reason; never hints at a future that was not promised',
};

export function candidateNotePrompt(
  lang: AiLang,
  input: { kind: string; jobTitle: string; orgName: string; notes: string },
): AiPrompt {
  return {
    system: `${ETHOS}
You write the short personal note a recruiter adds to a templated message to a candidate. The message ${NOTE_KIND_PURPOSE[input.kind] ?? NOTE_KIND_PURPOSE.status_update}. Write in ${LANGUAGE[lang]}, 2–5 sentences, warm and specific, without a greeting line or signature (the template already has them). Address the candidate without using any name. Use only what the recruiter's notes say; if they say little, stay general rather than invent.`,
    user: `Organization: ${input.orgName}
Role applied for: ${input.jobTitle}
What the recruiter wants to say:
${input.notes || '—'}`,
    maxTokens: 500,
  };
}

export interface AskHrContext {
  orgName: string;
  responseSlaDays: number;
  policies: readonly { name: string; type: string; annualDays: number }[];
  holidays: readonly { date: string; name: string }[];
  balances: readonly { policy: string; year: number; entitled: number; used: number }[];
  pendingRequests: number;
  onboarding: readonly { title: string; done: boolean }[];
  today: string;
}

export function askHrPrompt(lang: AiLang, question: string, ctx: AskHrContext): AiPrompt {
  const policies = ctx.policies.length
    ? ctx.policies.map((p) => `- ${p.name} (${p.type}): ${p.annualDays} days a year`).join('\n')
    : '- none recorded';
  const holidays = ctx.holidays.length
    ? ctx.holidays.map((h) => `- ${h.date}: ${h.name}`).join('\n')
    : '- none recorded';
  const balances = ctx.balances.length
    ? ctx.balances
        .map((b) => `- ${b.policy} ${b.year}: ${b.used} of ${b.entitled} days used`)
        .join('\n')
    : '- none recorded';
  const onboarding = ctx.onboarding.length
    ? ctx.onboarding.map((t) => `- [${t.done ? 'x' : ' '}] ${t.title}`).join('\n')
    : '- none';
  return {
    system: `${ETHOS}
You answer an employee's question about their organization's HR arrangements in 2earl HR. Answer in ${LANGUAGE[lang]}, in at most 150 words. Use ONLY the facts below; if they don't answer the question, say so plainly and suggest asking their manager or the people team — never guess about pay, contracts, law or entitlements. For how-to questions you may explain these 2earl HR pages: "Kaydım / My record" (own record, covenants, check-ins, leave balance, request leave, calendar link, export), "İzin / Time off" (team calendar), "Bugün / Today" (what waits for you).

Today: ${ctx.today}
Organization: ${ctx.orgName}
Leave types:
${policies}
Public and organization holidays (next 12 months):
${holidays}
The employee's own leave balances:
${balances}
Their leave requests awaiting a decision: ${ctx.pendingRequests}
Their onboarding checklist:
${onboarding}
The organization answers every job applicant within ${ctx.responseSlaDays} days.`,
    user: question,
    maxTokens: 600,
  };
}

export function counselTonePrompt(lang: AiLang, text: string): AiPrompt {
  return {
    system: `${ETHOS}
You help a manager write naseehah: sincere, private counsel to a colleague. Rewrite the draft in ${LANGUAGE[lang]} so it is specific (what happened, its effect), kind, free of labels about the person's character, intentions or faith, balanced with what is going well, and ends with one concrete offer of support. Keep the manager's meaning; don't add facts. Then, after a line with "---", list at most 3 short notes on what you changed and why. Plain text.`,
    user: text,
    maxTokens: 900,
  };
}
