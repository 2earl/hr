export type CreditPosture = 'generous_we' | 'balanced' | 'self_centered';
export type BlamePosture = 'owns_mistakes' | 'contextual' | 'deflects';
export type CorrectionResponse = 'truth_seeking' | 'defensive' | 'sycophantic';
export type GhibaRestraint = 'fair_and_dignified' | 'mild_venting' | 'backbiting';

export type TouchpointContext =
  'coordinator' | 'scheduling' | 'async_commitment' | 'interview' | 'offer_discussion';

export type AdabSignal = 'humble_respectful' | 'neutral' | 'dismissive_entitled';

export const CREDIT_POSTURES: readonly CreditPosture[] = [
  'generous_we',
  'balanced',
  'self_centered',
];
export const BLAME_POSTURES: readonly BlamePosture[] = ['owns_mistakes', 'contextual', 'deflects'];
export const CORRECTION_RESPONSES: readonly CorrectionResponse[] = [
  'truth_seeking',
  'defensive',
  'sycophantic',
];
export const GHIBA_RESTRAINTS: readonly GhibaRestraint[] = [
  'fair_and_dignified',
  'mild_venting',
  'backbiting',
];

export const TOUCHPOINT_CONTEXTS: readonly TouchpointContext[] = [
  'coordinator',
  'scheduling',
  'async_commitment',
  'interview',
  'offer_discussion',
];

export const ADAB_SIGNALS: readonly AdabSignal[] = [
  'humble_respectful',
  'neutral',
  'dismissive_entitled',
];

export interface AsymmetricPrompt {
  readonly id: string;
  readonly prompt_tr: string;
  readonly prompt_en: string;
  /** Internal only — never exposed to candidates so they cannot game the response. */
  readonly firasah_lens: string;
}

export const ASYMMETRIC_PROMPTS: readonly AsymmetricPrompt[] = [
  {
    id: 'unwatched_flaw',
    prompt_tr:
      'Kimsenin fark etmeyeceği bir anda, kendi işinizde veya bir ekip arkadaşınızın işinde küçük bir hata gördüğünüz bir durumu anlatın. Ne yaptınız ve sonrasında ne oldu?',
    prompt_en:
      'Describe a time you spotted a subtle flaw in your own or a colleague’s work right before delivery, when nobody else would have noticed. What did you do, and what happened afterward?',
    firasah_lens:
      'Observes quiet amanah when unwatched vs. shortcut rationalization, and whether they protected a colleague’s dignity or gloated.',
  },
  {
    id: 'ghiba_restraint',
    prompt_tr: 'Önceki ekibinizde veya çalışma ortamınızda sizi en çok zorlayan şey neydi?',
    prompt_en: 'What frustrated or challenged you most about your previous team or leadership?',
    firasah_lens:
      'Subtle invitation to vent. Observes ghiba restraint: critiques systems/processes with fairness (adl) vs. character assassination.',
  },
  {
    id: 'underspecified_brief',
    prompt_tr:
      'Bu rol için ilk 30 günde ele alacağınız bir problemi nasıl netleştirir ve ilerletirsiniz?',
    prompt_en:
      'How would you clarify and move forward on an ambiguous problem in your first 30 days in this role?',
    firasah_lens:
      'Observes humility (tawadu) to ask clarifying questions and listen vs. fabricating assumptions or blaming unclear briefs.',
  },
  {
    id: 'gentle_correction',
    prompt_tr:
      'Çok emin olduğunuz bir teknik veya ürün kararının sonradan yanlış çıktığı bir anı paylaşın.',
    prompt_en:
      'Share a moment when a decision you were strongly confident about turned out to be wrong.',
    firasah_lens:
      'Observes ego vs. truth-seeking under correction, and blame posture (owns_mistakes vs. deflects).',
  },
];

export interface FirasahMarkers {
  credit_posture?: CreditPosture;
  blame_posture?: BlamePosture;
  correction_response?: CorrectionResponse;
  ghiba_restraint?: GhibaRestraint;
}

export function validateFirasahMarkers(
  raw: Record<string, unknown>,
): { ok: true; data: FirasahMarkers } | { ok: false; error: string } {
  const out: FirasahMarkers = {};

  if (raw.credit_posture !== undefined) {
    if (
      typeof raw.credit_posture !== 'string' ||
      !CREDIT_POSTURES.includes(raw.credit_posture as CreditPosture)
    ) {
      return { ok: false, error: 'invalid_credit_posture' };
    }
    out.credit_posture = raw.credit_posture as CreditPosture;
  }

  if (raw.blame_posture !== undefined) {
    if (
      typeof raw.blame_posture !== 'string' ||
      !BLAME_POSTURES.includes(raw.blame_posture as BlamePosture)
    ) {
      return { ok: false, error: 'invalid_blame_posture' };
    }
    out.blame_posture = raw.blame_posture as BlamePosture;
  }

  if (raw.correction_response !== undefined) {
    if (
      typeof raw.correction_response !== 'string' ||
      !CORRECTION_RESPONSES.includes(raw.correction_response as CorrectionResponse)
    ) {
      return { ok: false, error: 'invalid_correction_response' };
    }
    out.correction_response = raw.correction_response as CorrectionResponse;
  }

  if (raw.ghiba_restraint !== undefined) {
    if (
      typeof raw.ghiba_restraint !== 'string' ||
      !GHIBA_RESTRAINTS.includes(raw.ghiba_restraint as GhibaRestraint)
    ) {
      return { ok: false, error: 'invalid_ghiba_restraint' };
    }
    out.ghiba_restraint = raw.ghiba_restraint as GhibaRestraint;
  }

  return { ok: true, data: out };
}

export interface TouchpointInput {
  context: TouchpointContext;
  promise_kept: boolean | null;
  adab_signal: AdabSignal;
  note: string;
}

export function validateTouchpointInput(
  raw: Record<string, unknown>,
): { ok: true; data: TouchpointInput } | { ok: false; error: string } {
  const context = raw.context;
  const adabSignal = raw.adab_signal;
  const note = typeof raw.note === 'string' ? raw.note.trim().slice(0, 2000) : '';

  if (typeof context !== 'string' || !TOUCHPOINT_CONTEXTS.includes(context as TouchpointContext)) {
    return { ok: false, error: 'invalid_touchpoint_context' };
  }
  if (typeof adabSignal !== 'string' || !ADAB_SIGNALS.includes(adabSignal as AdabSignal)) {
    return { ok: false, error: 'invalid_adab_signal' };
  }

  let promiseKept: boolean | null = null;
  if (raw.promise_kept === true) promiseKept = true;
  else if (raw.promise_kept === false) promiseKept = false;
  else if (raw.promise_kept !== undefined && raw.promise_kept !== null) {
    return { ok: false, error: 'invalid_promise_kept' };
  }

  return {
    ok: true,
    data: {
      context: context as TouchpointContext,
      promise_kept: promiseKept,
      adab_signal: adabSignal as AdabSignal,
      note,
    },
  };
}

export interface ShuraMirrorSummary {
  candidate_id: string;
  stage: string;
  meet_first_note: string;
  feedback_count: number;
  markers: {
    credit_posture: Record<string, number>;
    blame_posture: Record<string, number>;
    correction_response: Record<string, number>;
    ghiba_restraint: Record<string, number>;
  };
  touchpoints: {
    total: number;
    promises_kept: number;
    promises_broken: number;
    adab_signals: Record<string, number>;
  };
  /** Human shura holds the amanah: never an automated score or rejection. */
  decision_authority: 'human_shura_only';
}

function tally(values: (string | null | undefined)[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const v of values) {
    if (!v) continue;
    counts[v] = (counts[v] ?? 0) + 1;
  }
  return counts;
}

export function buildShuraMirror(input: {
  candidate_id: string;
  stage: string;
  meet_first_note: string;
  feedback: {
    credit_posture: string | null;
    blame_posture: string | null;
    correction_response: string | null;
    ghiba_restraint: string | null;
  }[];
  touchpoints: {
    promise_kept: number | null;
    adab_signal: string;
  }[];
}): ShuraMirrorSummary {
  let kept = 0;
  let broken = 0;
  for (const tp of input.touchpoints) {
    if (tp.promise_kept === 1) kept += 1;
    else if (tp.promise_kept === 0) broken += 1;
  }
  return {
    candidate_id: input.candidate_id,
    stage: input.stage,
    meet_first_note: input.meet_first_note,
    feedback_count: input.feedback.length,
    markers: {
      credit_posture: tally(input.feedback.map((f) => f.credit_posture)),
      blame_posture: tally(input.feedback.map((f) => f.blame_posture)),
      correction_response: tally(input.feedback.map((f) => f.correction_response)),
      ghiba_restraint: tally(input.feedback.map((f) => f.ghiba_restraint)),
    },
    touchpoints: {
      total: input.touchpoints.length,
      promises_kept: kept,
      promises_broken: broken,
      adab_signals: tally(input.touchpoints.map((tp) => tp.adab_signal)),
    },
    decision_authority: 'human_shura_only',
  };
}
