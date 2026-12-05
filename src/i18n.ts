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

/** The signed-in console at `/app` (WP-15). */
export interface ConsoleText {
  tabs: Record<'me' | 'jobs' | 'people' | 'leave' | 'audit', string>;
  noOrg: string;
  notMember: string;
  forbiddenTab: string;
  authUnavailable: string;
  empty: Record<'jobs' | 'people' | 'leave' | 'audit', string>;
  noPersonRecord: string;
  exportMine: string;
  nothingYet: string;
  saveFailed: string;
  send: string;
  covenants: string;
  roleStewardship: string;
  workingNorms: string;
  orgCommitments: string;
  acknowledge: string;
  youAccepted: string;
  managerAccepted: string;
  awaitingManager: string;
  checkins: string;
  orgView: string;
  orgKept: string;
  orgNotKept: string;
  keptQuestion: string;
  yes: string;
  notYet: string;
  yourNote: string;
  yourView: string;
  naseehah: string;
  quwwahGrowth: string;
  amanahStewardship: string;
  supportNeeded: string;
  yourReflection: string;
  markRead: string;
  leaveBalances: string;
  daysOf: (used: number, entitled: number) => string;
  /** Status and milestone codes shown as words. */
  labels: Record<string, string>;
}

const CONSOLE_TR: ConsoleText = {
  tabs: { me: 'Kaydım', jobs: 'İlanlar', people: 'Ekip', leave: 'İzinler', audit: 'Denetim kaydı' },
  noOrg: 'Bu oturum bir kuruma bağlı değil. 2earl Login’de bir kurum seçip yeniden giriş yapın.',
  notMember: 'Bu kurumun üyesi görünmüyorsunuz.',
  forbiddenTab: 'Bu bölümü görme yetkiniz yok.',
  authUnavailable:
    '2earl Login şu anda yanıt vermiyor. Güvenliğiniz için kimseye erişim açmıyoruz; birazdan tekrar deneyin.',
  empty: {
    jobs: 'Henüz ilan yok.',
    people: 'Henüz kişi kaydı yok.',
    leave: 'Henüz izin talebi yok.',
    audit: 'Henüz denetim kaydı yok.',
  },
  noPersonRecord:
    'İK kaydınız henüz bu hesaba bağlanmamış. İK yöneticinizden kaydınızı hesabınıza bağlamasını isteyin.',
  exportMine: 'Tüm verilerimi indir (JSON)',
  nothingYet: 'Henüz kayıt yok.',
  saveFailed: 'Kaydedilemedi. Lütfen tekrar deneyin.',
  send: 'Gönder',
  covenants: 'Emanet sözleşmeleri',
  roleStewardship: 'Rolün emaneti',
  workingNorms: 'Çalışma ilkeleri',
  orgCommitments: 'Kurumun size sözleri',
  acknowledge: 'Okudum, kabul ediyorum',
  youAccepted: 'Kabul ettiniz',
  managerAccepted: 'Kurum adına kabul edildi',
  awaitingManager: 'Kurum adına kabul bekleniyor',
  checkins: 'İstişare görüşmeleri',
  orgView: 'Kurumun görüşü',
  orgKept: 'Sözler tutuldu',
  orgNotKept: 'Sözler henüz tutulmadı',
  keptQuestion: 'Kurum size verdiği sözleri tuttu mu?',
  yes: 'Evet',
  notYet: 'Henüz değil',
  yourNote: 'Notunuz (isteğe bağlı)',
  yourView: 'Sizin görüşünüz',
  naseehah: 'Nasihat görüşmeleri',
  quwwahGrowth: 'Yetkinlikte gelişim',
  amanahStewardship: 'Emanete riayet',
  supportNeeded: 'İhtiyaç duyulan destek',
  yourReflection: 'Sizin değerlendirmeniz (isteğe bağlı)',
  markRead: 'Okudum',
  leaveBalances: 'İzin hakları',
  daysOf: (used, entitled) => `${entitled} günün ${used} günü kullanıldı`,
  labels: {
    day_30: '30. gün',
    day_60: '60. gün',
    day_90: '90. gün',
    periodic: 'Dönemsel',
    draft: 'Taslak',
    published: 'Yayında',
    closed: 'Kapandı',
    archived: 'Arşivde',
    onboarding: 'Uyum sürecinde',
    active: 'Aktif',
    on_leave: 'İzinde',
    offboarding: 'Ayrılıyor',
    terminated: 'Ayrıldı',
    pending: 'Bekliyor',
    approved: 'Onaylandı',
    rejected: 'Reddedildi',
    cancelled: 'İptal edildi',
  },
};

const CONSOLE_EN: ConsoleText = {
  tabs: { me: 'My record', jobs: 'Jobs', people: 'People', leave: 'Leave', audit: 'Audit log' },
  noOrg: 'This session isn’t tied to an organization. Choose one in 2earl Login and sign in again.',
  notMember: 'You don’t appear to be a member of this organization.',
  forbiddenTab: 'You don’t have access to this section.',
  authUnavailable:
    '2earl Login isn’t answering right now. To keep your data safe we don’t open anything meanwhile; please try again shortly.',
  empty: {
    jobs: 'No job openings yet.',
    people: 'No people records yet.',
    leave: 'No leave requests yet.',
    audit: 'No audit entries yet.',
  },
  noPersonRecord: 'Your HR record isn’t linked to this account yet. Ask your HR admin to link it.',
  exportMine: 'Download all my data (JSON)',
  nothingYet: 'Nothing yet.',
  saveFailed: 'Could not save. Please try again.',
  send: 'Send',
  covenants: 'Amanah covenants',
  roleStewardship: 'Stewardship of the role',
  workingNorms: 'Working norms',
  orgCommitments: 'What the organization promises you',
  acknowledge: 'I have read and accept',
  youAccepted: 'You accepted',
  managerAccepted: 'Accepted for the organization',
  awaitingManager: 'Awaiting acceptance for the organization',
  checkins: 'Shura check-ins',
  orgView: 'The organization’s view',
  orgKept: 'Promises kept',
  orgNotKept: 'Promises not yet kept',
  keptQuestion: 'Did the organization keep its promises to you?',
  yes: 'Yes',
  notYet: 'Not yet',
  yourNote: 'Your note (optional)',
  yourView: 'Your view',
  naseehah: 'Naseehah conversations',
  quwwahGrowth: 'Growth in craft',
  amanahStewardship: 'Stewardship of trust',
  supportNeeded: 'Support needed',
  yourReflection: 'Your reflection (optional)',
  markRead: 'I have read it',
  leaveBalances: 'Leave entitlements',
  daysOf: (used, entitled) => `${used} of ${entitled} days used`,
  labels: {
    day_30: 'Day 30',
    day_60: 'Day 60',
    day_90: 'Day 90',
    periodic: 'Periodic',
    draft: 'Draft',
    published: 'Published',
    closed: 'Closed',
    archived: 'Archived',
    onboarding: 'Onboarding',
    active: 'Active',
    on_leave: 'On leave',
    offboarding: 'Leaving',
    terminated: 'Left',
    pending: 'Pending',
    approved: 'Approved',
    rejected: 'Rejected',
    cancelled: 'Cancelled',
  },
};

export function consoleText(lang: Lang): ConsoleText {
  return lang === 'en' ? CONSOLE_EN : CONSOLE_TR;
}
