export type Lang = 'tr' | 'en';

export interface Dictionary {
  brandName: string;
  tagline: string;
  signIn: string;
  signOut: string;
  careersTitle: string;
  careersSubtitle: string;
  noOpenRoles: string;
  applyNow: string;
  meetFirstHeading: string;
  meetFirstHint: string;
  consentLabel: string;
  submitApplication: string;
  applicationReceived: string;
  remote: string;
  hybrid: string;
  onsite: string;
  full_time: string;
  part_time: string;
  contract: string;
  intern: string;
  euHostedNotice: string;
}

const TR: Dictionary = {
  brandName: '2earl İK',
  tagline: 'İşe alım, ekip rehberi ve izin yönetimi — AB barındırmalı, KVKK ve GDPR uyumlu.',
  signIn: '2earl Login ile Giriş Yap',
  signOut: 'Çıkış Yap',
  careersTitle: 'Açık Pozisyonlar',
  careersSubtitle: 'Önce tanışalım — değerlerimizi ve çalışma biçimimizi paylaşın.',
  noOpenRoles: 'Şu anda açık pozisyon bulunmuyor.',
  applyNow: 'Başvur',
  meetFirstHeading: 'Önce Tanışalım (Meet First)',
  meetFirstHint:
    'Sizi neyin heyecanlandırdığını ve bu rolde nasıl bir etki yaratmak istediğinizi kısaca paylaşın.',
  consentLabel: 'KVKK ve GDPR kapsamında başvuru verilerimin işlenmesini onaylıyorum.',
  submitApplication: 'Başvuruyu Gönder',
  applicationReceived: 'Başvurunuz alındı. En kısa sürede dönüş yapacağız.',
  remote: 'Uzaktan',
  hybrid: 'Hibrit',
  onsite: 'Ofisten',
  full_time: 'Tam Zamanlı',
  part_time: 'Yarı Zamanlı',
  contract: 'Sözleşmeli',
  intern: 'Stajyer',
  euHostedNotice: 'AB bölgesinde barındırılır · KVKK & GDPR uyumlu',
};

const EN: Dictionary = {
  brandName: '2earl HR',
  tagline: 'Recruiting, people directory, and leave management — EU-hosted, GDPR & KVKK compliant.',
  signIn: 'Sign in with 2earl Login',
  signOut: 'Sign out',
  careersTitle: 'Open Roles',
  careersSubtitle: 'Meet first — share what drives you and how you want to contribute.',
  noOpenRoles: 'No open roles at this time.',
  applyNow: 'Apply',
  meetFirstHeading: 'Meet First',
  meetFirstHint: 'Share what excites you and the kind of impact you want to make in this role.',
  consentLabel: 'I consent to the processing of my application data under GDPR & KVKK.',
  submitApplication: 'Submit Application',
  applicationReceived: 'Application received. We will be in touch soon.',
  remote: 'Remote',
  hybrid: 'Hybrid',
  onsite: 'On-site',
  full_time: 'Full-time',
  part_time: 'Part-time',
  contract: 'Contract',
  intern: 'Intern',
  euHostedNotice: 'EU-hosted · GDPR & KVKK compliant',
};

export function pickLang(acceptOrQuery?: string | null): Lang {
  if (!acceptOrQuery) return 'tr';
  const lower = acceptOrQuery.toLowerCase();
  if (lower === 'en' || lower.startsWith('en-')) return 'en';
  if (lower === 'tr' || lower.startsWith('tr-')) return 'tr';
  return lower.includes('en') && !lower.includes('tr') ? 'en' : 'tr';
}

export function t(lang: Lang): Dictionary {
  return lang === 'en' ? EN : TR;
}
