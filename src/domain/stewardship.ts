import type { CandidateStage } from './types';

export type CandidateMessageKind =
  'acknowledgement' | 'status_update' | 'meet_first_invite' | 'dignified_closure';

export const CANDIDATE_MESSAGE_KINDS: readonly CandidateMessageKind[] = [
  'acknowledgement',
  'status_update',
  'meet_first_invite',
  'dignified_closure',
];

export function computeSlaDueAt(fromUnixS: number, slaDays: number): number {
  const days = Math.min(Math.max(1, Math.floor(slaDays)), 30);
  return fromUnixS + days * 86400;
}

export function isSlaOverdue(
  slaDueAt: number | null,
  lastRespondedAt: number | null,
  stage: CandidateStage,
  nowUnixS: number,
): boolean {
  if (stage === 'hired' || stage === 'archived') return false;
  if (slaDueAt === null) return false;
  if (lastRespondedAt !== null && lastRespondedAt >= slaDueAt) return false;
  return nowUnixS > slaDueAt;
}

export function renderCandidateTemplate(
  kind: CandidateMessageKind,
  lang: 'tr' | 'en',
  ctx: { orgName: string; jobTitle: string; customNote?: string },
): { subject: string; body: string } {
  const note = ctx.customNote?.trim();
  if (lang === 'en') {
    switch (kind) {
      case 'acknowledgement':
        return {
          subject: `${ctx.orgName}: Your application for ${ctx.jobTitle}`,
          body: `Thank you for taking the time to introduce yourself for ${ctx.jobTitle} at ${ctx.orgName}. A real person on our team is reviewing your note with care, and we will follow up within our response commitment.${note ? `\n\n${note}` : ''}`,
        };
      case 'meet_first_invite':
        return {
          subject: `${ctx.orgName}: Let's meet first (${ctx.jobTitle})`,
          body: `We appreciated reading your introduction for ${ctx.jobTitle}. Before any formal assessment, we would love to have a calm, mutual conversation to get to know each other.${note ? `\n\n${note}` : ''}`,
        };
      case 'status_update':
        return {
          subject: `${ctx.orgName}: Update on ${ctx.jobTitle}`,
          body: `We wanted to share a respectful update regarding your ${ctx.jobTitle} application at ${ctx.orgName} so you are never left waiting without clarity.${note ? `\n\n${note}` : ''}`,
        };
      case 'dignified_closure':
        return {
          subject: `${ctx.orgName}: Following up on ${ctx.jobTitle}`,
          body: `Thank you sincerely for sharing your time and thoughtfulness with ${ctx.orgName} for ${ctx.jobTitle}. While we are moving forward with another path for this specific role, we value the dignity of your effort and wish you every success.${note ? `\n\n${note}` : ''}`,
        };
    }
  }

  switch (kind) {
    case 'acknowledgement':
      return {
        subject: `${ctx.orgName}: ${ctx.jobTitle} başvurunuz hakkında`,
        body: `${ctx.orgName} bünyesindeki ${ctx.jobTitle} pozisyonu için ayırdığınız zaman ve samimi tanıtımınız için teşekkür ederiz. Başvurunuz ekibimiz tarafından bizzat ve özenle incelenmektedir; taahhüt ettiğimiz süre içinde size mutlaka dönüş yapacağız.${note ? `\n\n${note}` : ''}`,
      };
    case 'meet_first_invite':
      return {
        subject: `${ctx.orgName}: Önce tanışalım (${ctx.jobTitle})`,
        body: `${ctx.jobTitle} pozisyonu için paylaştığınız düşünceler için teşekkür ederiz. Herhangi bir teknik değerlendirmeden önce karşılıklı tanışmak ve değerlerimizi konuşmak için sizinle kısa bir sohbet gerçekleştirmek isteriz.${note ? `\n\n${note}` : ''}`,
      };
    case 'status_update':
      return {
        subject: `${ctx.orgName}: ${ctx.jobTitle} süreciniz hakkında bilgilendirme`,
        body: `${ctx.orgName} ${ctx.jobTitle} başvurunuzun güncel durumu hakkında sizi belirsizlikte bırakmamak adına bilgilendirmek istedik.${note ? `\n\n${note}` : ''}`,
      };
    case 'dignified_closure':
      return {
        subject: `${ctx.orgName}: ${ctx.jobTitle} başvurunuzun sonucu`,
        body: `${ctx.orgName} ekibimizdeki ${ctx.jobTitle} pozisyonuna gösterdiğiniz ilgi ve emeğiniz için içtenlikle teşekkür ederiz. Bu rol için farklı bir adayla ilerleme kararı aldık; ancak ayırdığınız vakte saygımız sonsuz ve gelecek çalışmalarınızda başarılar dileriz.${note ? `\n\n${note}` : ''}`,
      };
  }
}

export function redactCandidateForBlindReview<
  T extends {
    id: string;
    full_name: string;
    email: string;
    phone: string | null;
    linkedin_url: string | null;
    portfolio_url: string | null;
    stage: CandidateStage;
  },
>(candidate: T, blindReview: boolean): T {
  if (!blindReview) return candidate;
  if (candidate.stage !== 'applied' && candidate.stage !== 'meet_first') return candidate;
  return {
    ...candidate,
    full_name: `Candidate ${candidate.id.slice(-6)}`,
    email: 'redacted@blind-review',
    phone: null,
    linkedin_url: null,
    portfolio_url: null,
  };
}
