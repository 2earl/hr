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
  privacyLink: string;
  trackRecord: (percent: number, days: number, settled: number, window: number) => string;
  trackRecordMedian: (days: string) => string;
  fullName: string;
  email: string;
  phoneOptional: string;
  linkedinOptional: string;
  portfolioOptional: string;
  applyFailed: string;
  requirementsHeading: string;
  responseWithin: (days: number) => string;
  otherRoles: string;
  rolesCount: (n: number) => string;
  allDepartments: string;
  backToRoles: string;
  aboutRole: string;
  applyHeading: string;
  copyLink: string;
  termsLink: string;
  demoLink: string;
  orgNotFound: string;
  backToHome: string;
  copyBtn: string;
  themeToDark: string;
  themeToLight: string;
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
  privacyLink: 'Gizlilik ve aydınlatma metni',
  trackRecord: (percent, days, settled, window) =>
    `Bu söz tutuluyor mu? Son ${window} günde yanıt süresi dolan ${settled} başvuruda, ${days} gün içinde yanıt verilme oranı: %${percent}.`,
  trackRecordMedian: (days) => `İlk yanıta kadar geçen süre (ortanca): ${days}.`,
  fullName: 'Ad soyad',
  email: 'E-posta',
  phoneOptional: 'Telefon (isteğe bağlı)',
  linkedinOptional: 'LinkedIn (isteğe bağlı)',
  portfolioOptional: 'Portfolyo ya da web sitesi (isteğe bağlı)',
  applyFailed: 'Başvuru gönderilemedi. Bilgileri kontrol edip tekrar deneyin.',
  requirementsHeading: 'Aradıklarımız',
  responseWithin: (days) =>
    `Her başvuruya en geç ${days} gün içinde, olumlu ya da olumsuz, bir cevap veririz.`,
  otherRoles: 'Tüm açık pozisyonlar',
  rolesCount: (n) => (n ? `${n} açık pozisyon` : 'Açık pozisyon yok'),
  allDepartments: 'Tüm birimler',
  backToRoles: '← Tüm açık pozisyonlar',
  aboutRole: 'Pozisyon hakkında',
  applyHeading: 'Başvurun',
  copyLink: 'Bu ilanın adresi',
  termsLink: 'Kullanım koşulları',
  demoLink: 'Örnek kariyer',
  orgNotFound: 'Bu adreste bir kurum bulunamadı.',
  backToHome: '2earl İK ana sayfasına dön',
  copyBtn: 'Bağlantıyı kopyala',
  themeToDark: 'Koyu görünüme geç',
  themeToLight: 'Açık görünüme geç',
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
  privacyLink: 'Privacy notice',
  trackRecord: (percent, days, settled, window) =>
    `Is the promise kept? Of the ${settled} applications whose answer was due in the last ${window} days, ${percent}% were answered within ${days} days.`,
  trackRecordMedian: (days) => `Time to a first answer (median): ${days}.`,
  fullName: 'Full name',
  email: 'Email',
  phoneOptional: 'Phone (optional)',
  linkedinOptional: 'LinkedIn (optional)',
  portfolioOptional: 'Portfolio or website (optional)',
  applyFailed: 'Your application could not be sent. Please check the details and try again.',
  requirementsHeading: 'What we look for',
  responseWithin: (days) =>
    `We answer every application within ${days} days, whether the answer is yes or no.`,
  otherRoles: 'All open roles',
  rolesCount: (n) => (n ? `${n} open ${n === 1 ? 'role' : 'roles'}` : 'No open roles'),
  allDepartments: 'All departments',
  backToRoles: '← All open roles',
  aboutRole: 'About the role',
  applyHeading: 'Apply',
  copyLink: 'Link to this opening',
  termsLink: 'Terms of service',
  demoLink: 'Live demo',
  orgNotFound: 'Organization not found.',
  backToHome: 'Back to 2earl HR',
  copyBtn: 'Copy link',
  themeToDark: 'Switch to dark theme',
  themeToLight: 'Switch to light theme',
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
  /** Signed in, in no organization at all (or none yet). */
  noOrgYet: string;
  createOrg: string;
  /** Signed in, in more than one: which one to open. */
  chooseOrg: string;
  changeOrg: string;
  open: string;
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
  setupTitle: string;
  setupBody: string;
  setupName: string;
  setupSlug: string;
  setupSlugHint: string;
  setupSubmit: string;
  setupFailed: string;
  newJob: string;
  jobTitle: string;
  department: string;
  location: string;
  employmentType: string;
  remotePolicy: string;
  description: string;
  requirements: string;
  meetFirstPrompt: string;
  ownPrompt: string;
  createJob: string;
  publish: string;
  close: string;
  reopen: string;
  candidates: string;
  backToJobs: string;
  careersPage: string;
  noCandidates: string;
  overdue: string;
  moveTo: string;
  reply: string;
  messageKinds: Record<string, string>;
  addPerson: string;
  fullName: string;
  email: string;
  title: string;
  startDate: string;
  loginUserId: string;
  loginUserIdHint: string;
  save: string;
  approve: string;
  reject: string;
  requestLeave: string;
  leaveType: string;
  from: string;
  to: string;
  reason: string;
  cancel: string;
  myRequests: string;
  noPolicies: string;
  holidaysTitle: string;
  holidaysCount: (n: number) => string;
  seedHolidays: string;
  ownLeaveNote: string;
  addPolicy: string;
  policyName: string;
  annualDays: string;
  policies: string;
}

const CONSOLE_TR: ConsoleText = {
  tabs: { me: 'Kaydım', jobs: 'İlanlar', people: 'Ekip', leave: 'İzinler', audit: 'Denetim kaydı' },
  noOrg: 'Bu oturum bir kuruma bağlı değil. 2earl Login’de bir kurum seçip yeniden giriş yapın.',
  noOrgYet:
    'Henüz bir kurumun üyesi değilsiniz. 2earl Login’de bir kurum oluşturun ya da kurumunuzdan davet isteyin, sonra yeniden giriş yapın.',
  createOrg: '2earl Login’de kurumlarım',
  chooseOrg: 'Hangi kurumu açmak istiyorsunuz?',
  changeOrg: 'Kurum değiştir',
  open: 'Aç',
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
    annual: 'Yıllık',
    sick: 'Hastalık',
    parental: 'Ebeveyn',
    unpaid: 'Ücretsiz',
    other: 'Diğer',
  },
  setupTitle: 'İK’yı kurumunuz için kurun',
  setupBody:
    'Bu kurum için henüz İK kaydı yok. Kurumun sahibi ya da yöneticisiyseniz adını ve kariyer sayfası adresini seçerek başlayın; bayram ve resmî tatil takvimi hazır gelir.',
  setupName: 'Kurumun adı',
  setupSlug: 'Kariyer sayfası adresi',
  setupSlugHint: 'Küçük harf, rakam ve tire. Örnek: 2earl → hr.2earl.com/careers/2earl',
  setupSubmit: 'İK’yı kur',
  setupFailed:
    'Kurulamadı. Yalnızca kurumun sahibi ya da yöneticisi kurabilir; adres başka bir kurumda kullanılıyor da olabilir.',
  newJob: 'Yeni ilan',
  jobTitle: 'Pozisyon adı',
  department: 'Birim',
  location: 'Konum',
  employmentType: 'Çalışma şekli',
  remotePolicy: 'Çalışma yeri',
  description: 'Açıklama',
  requirements: 'Aradıklarımız (isteğe bağlı)',
  meetFirstPrompt: 'Önce Tanışalım sorusu',
  ownPrompt: 'Soru yok, adayın kendini anlatmasını isteyin',
  createJob: 'Taslak olarak kaydet',
  publish: 'Yayımla',
  close: 'Kapat',
  reopen: 'Yeniden yayımla',
  candidates: 'Adaylar',
  backToJobs: '← İlanlar',
  careersPage: 'Kariyer sayfası',
  noCandidates: 'Bu ilana henüz başvuru yok.',
  overdue: 'Cevap süresi geçti',
  moveTo: 'Şu aşamaya taşı:',
  reply: 'Cevap gönder:',
  messageKinds: {
    acknowledgement: 'Başvuru alındı',
    status_update: 'Durum bilgisi',
    meet_first_invite: 'Tanışma daveti',
    dignified_closure: 'Nazik ret',
    applied: 'Başvurdu',
    meet_first: 'Tanışma',
    interview: 'Görüşme',
    offer: 'Teklif',
    hired: 'İşe alındı',
  },
  addPerson: 'Kişi ekle',
  fullName: 'Ad soyad',
  email: 'E-posta',
  title: 'Unvan',
  startDate: 'Başlangıç tarihi',
  loginUserId: '2earl Login kullanıcı kimliği (isteğe bağlı)',
  loginUserIdHint: 'Bağlanırsa kişi “Kaydım” sayfasını görür.',
  save: 'Kaydet',
  approve: 'Onayla',
  reject: 'Reddet',
  requestLeave: 'İzin iste',
  leaveType: 'İzin türü',
  from: 'Başlangıç',
  to: 'Bitiş',
  reason: 'Not (isteğe bağlı)',
  cancel: 'Geri çek',
  myRequests: 'İzin taleplerim',
  noPolicies: 'Kurumunuzda henüz izin türü tanımlanmamış.',
  holidaysTitle: 'Tatil takvimi',
  holidaysCount: (n) => (n ? `Takvimde ${n} tatil günü var.` : 'Takvimde henüz tatil günü yok.'),
  seedHolidays: 'Türkiye bayram ve resmî tatillerini ekle',
  ownLeaveNote: 'Kendi izninizi siz onaylayamazsınız.',
  addPolicy: 'İzin türü ekle',
  policyName: 'Adı (ör. Yıllık izin)',
  annualDays: 'Yıllık gün',
  policies: 'İzin türleri',
};

const CONSOLE_EN: ConsoleText = {
  tabs: { me: 'My record', jobs: 'Jobs', people: 'People', leave: 'Leave', audit: 'Audit log' },
  noOrg: 'This session isn’t tied to an organization. Choose one in 2earl Login and sign in again.',
  noOrgYet:
    'You aren’t a member of an organization yet. Create one in 2earl Login or ask yours for an invitation, then sign in again.',
  createOrg: 'My organizations in 2earl Login',
  chooseOrg: 'Which organization do you want to open?',
  changeOrg: 'Change organization',
  open: 'Open',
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
    annual: 'Annual',
    sick: 'Sick',
    parental: 'Parental',
    unpaid: 'Unpaid',
    other: 'Other',
  },
  setupTitle: 'Set HR up for your organization',
  setupBody:
    'There’s no HR record for this organization yet. If you’re its owner or admin, choose its name and careers address to start; the Eid and public holiday calendar comes ready.',
  setupName: 'Organization name',
  setupSlug: 'Careers page address',
  setupSlugHint:
    'Lowercase letters, digits and dashes. Example: 2earl → hr.2earl.com/careers/2earl',
  setupSubmit: 'Set up HR',
  setupFailed:
    'Could not set it up. Only the organization’s owner or admin can, and the address may already be taken.',
  newJob: 'New opening',
  jobTitle: 'Role title',
  department: 'Department',
  location: 'Location',
  employmentType: 'Employment type',
  remotePolicy: 'Workplace',
  description: 'Description',
  requirements: 'What we look for (optional)',
  meetFirstPrompt: 'Meet First question',
  ownPrompt: 'No question, ask candidates to introduce themselves',
  createJob: 'Save as draft',
  publish: 'Publish',
  close: 'Close',
  reopen: 'Publish again',
  candidates: 'Candidates',
  backToJobs: '← Jobs',
  careersPage: 'Careers page',
  noCandidates: 'No applications for this opening yet.',
  overdue: 'Response overdue',
  moveTo: 'Move to:',
  reply: 'Send a reply:',
  messageKinds: {
    acknowledgement: 'Application received',
    status_update: 'Status update',
    meet_first_invite: 'Invite to meet',
    dignified_closure: 'Kind decline',
    applied: 'Applied',
    meet_first: 'Meet first',
    interview: 'Interview',
    offer: 'Offer',
    hired: 'Hired',
  },
  addPerson: 'Add a person',
  fullName: 'Full name',
  email: 'Email',
  title: 'Title',
  startDate: 'Start date',
  loginUserId: '2earl Login user ID (optional)',
  loginUserIdHint: 'Once linked, the person sees “My record”.',
  save: 'Save',
  approve: 'Approve',
  reject: 'Reject',
  requestLeave: 'Request leave',
  leaveType: 'Leave type',
  from: 'From',
  to: 'To',
  reason: 'Note (optional)',
  cancel: 'Withdraw',
  myRequests: 'My leave requests',
  noPolicies: 'Your organization has no leave types yet.',
  holidaysTitle: 'Holiday calendar',
  holidaysCount: (n) => (n ? `${n} holidays in the calendar.` : 'No holidays in the calendar yet.'),
  seedHolidays: 'Add Turkey’s Eid and public holidays',
  ownLeaveNote: 'You can’t approve your own leave.',
  addPolicy: 'Add a leave type',
  policyName: 'Name (e.g. Annual leave)',
  annualDays: 'Days per year',
  policies: 'Leave types',
};

export function consoleText(lang: Lang): ConsoleText {
  return lang === 'en' ? CONSOLE_EN : CONSOLE_TR;
}

/** The public home page at `/` (WP-16). */
export interface HomeText {
  metaDescription: string;
  switchLang: string;
  switchLangHref: string;
  heroEyebrow: string;
  heroTitle: string;
  heroLead: string;
  start: string;
  openConsole: string;
  seeHow: string;
  tryDemo: string;
  previewLabel: string;
  previewOrg: string;
  previewTabs: readonly {
    id: string;
    label: string;
    heading: string;
    badge: string;
    rows: readonly {
      title: string;
      meta: string;
      status: string;
      tone: 'good' | 'wait' | 'info';
    }[];
    promiseOrg: string;
    promisePerson: string;
    foot: string;
  }[];
  promisesTitle: string;
  promises: readonly { title: string; body: string }[];
  featuresTitle: string;
  features: readonly { title: string; body: string }[];
  glossaryTitle: string;
  glossaryLead: string;
  glossary: readonly { term: string; meaning: string; workflow: string }[];
  stepsTitle: string;
  steps: readonly { title: string; body: string }[];
  accessTitle: string;
  accessBody: string;
  accessPoints: readonly string[];
  forPeopleTitle: string;
  forPeopleBody: string;
  contactTitle: string;
  contactBody: string;
  contactEmail: string;
}

const HOME_TR: HomeText = {
  metaDescription:
    'İnsanı emanet bilen kurumlar için İK: işe alım, ekip, izin ve bordro. Takip yazılımı yok, yapay zekâ ile otomatik ret yok. AB’de barındırılır, KVKK ve GDPR uyumlu.',
  switchLang: 'English',
  switchLangHref: '/?lang=en',
  heroEyebrow: 'AB barındırmalı · KVKK & GDPR · Gözetleme yok',
  heroTitle: 'İnsanı emanet bilen kurumlar için İK',
  heroLead:
    'İşe alım, ekip rehberi, izin ve bordro tek yerde: adab, ahlak ve hikmet üzerine kurulu. Adaylara zamanında cevap, çalışanlara açık söz, verilere emanet gözüyle bakılır.',
  start: '2earl Login ile başla',
  openConsole: 'Konsola git',
  seeHow: 'Nasıl çalışır',
  tryDemo: 'Örnek kariyeri gör',
  previewLabel: '2earl İK çalışma alanı önizlemesi',
  previewOrg: 'Bereket Yazılım',
  previewTabs: [
    {
      id: 'today',
      label: 'Bugün & Emanet',
      heading: 'Sizi bekleyenler ve karşılıklı sözler',
      badge: 'İstişare',
      rows: [
        {
          title: 'Zeynep Aydın — 30. gün istişaresi',
          meta: 'Emanet sözleşmesi karşılıklı onaylandı',
          status: 'Söz tutuldu',
          tone: 'good',
        },
        {
          title: 'Emre Yılmaz — Kıdemli Ürün Tasarımcısı',
          meta: '7 günlük cevap süresine 2 gün kaldı',
          status: 'Cevap bekliyor',
          tone: 'wait',
        },
        {
          title: 'Mehmet Kaya — Yıllık izin talebi',
          meta: '12–16 Oca (5 iş günü · tatiller hariç)',
          status: 'Onayınızda',
          tone: 'info',
        },
      ],
      promiseOrg: 'Kurum: Tuttu',
      promisePerson: 'Kişi: Tuttu',
      foot: 'Sıralama ve gözetleme yok; yalnızca verilen sözler ve bekleyen sorumluluklar.',
    },
    {
      id: 'recruiting',
      label: 'Önce Tanışalım',
      heading: 'Cevapsız bırakmayan işe alım',
      badge: '%96 zamanında yanıt',
      rows: [
        {
          title: 'Aday #104 — Backend Mühendisi',
          meta: 'Kör değerlendirme açık · Önce Tanışalım notu yazıldı',
          status: 'Görüşme',
          tone: 'info',
        },
        {
          title: 'Bağımsız değerlendirme (3 görüşmeci)',
          meta: 'Herkes önce kendi gözlemini yazar; sonra ortak tablo açılır',
          status: '3 / 3 hazır',
          tone: 'good',
        },
        {
          title: 'Yazılı teklif bağlantısı',
          meta: 'Ücret, başlangıç günü ve kurumun sözleri tek sayfada',
          status: 'Aday kararında',
          tone: 'wait',
        },
      ],
      promiseOrg: 'Cevap sözü: 7 gün',
      promisePerson: 'Durum sayfası: Açık',
      foot: 'Hiçbir algoritma adayı reddetmez; her aday özel durum bağlantısıyla süreci görür.',
    },
    {
      id: 'people',
      label: 'İzin & Bordro',
      heading: 'Adil izin ve kuruşu kuruşuna bordro',
      badge: '30 gün esası',
      rows: [
        {
          title: 'Ramazan ve Kurban Bayramı takvimi',
          meta: 'Resmî tatiller ve bayramlar izinden düşmez',
          status: 'Hazır gelir',
          tone: 'good',
        },
        {
          title: 'Aralık 2026 bordro özeti',
          meta: 'Tam sayı kuruş hesabı · işe giriş ve zamlar gün esasıyla',
          status: '0 hata',
          tone: 'info',
        },
        {
          title: 'Tam veri dışa aktarımı (JSON)',
          meta: 'Her kişi kendi kaydını istediği an indirebilir',
          status: 'Kilitlenme yok',
          tone: 'good',
        },
      ],
      promiseOrg: 'Gecikme faizi: Yok',
      promisePerson: 'Kendi verisi: Açık',
      foot: 'İş Kanunu 30 gün esasına göre hesaplanır; kimse kendi iznini onaylamaz.',
    },
  ],
  promisesTitle: 'Sözlerimiz',
  promises: [
    {
      title: 'Gözetleme yok',
      body: 'Tuş vuruşu, ekran görüntüsü, kamera ya da “verimlilik puanı” yok. Güven, izlemeyle değil sözle kurulur.',
    },
    {
      title: 'Kararı insan verir',
      body: 'Hiçbir algoritma adayı reddetmez ya da insanları sıralamaz. Sistem gözlemleri önünüze koyar; karar istişareyle sizindir.',
    },
    {
      title: 'Kimse cevapsız kalmaz',
      body: 'Her başvurunun bir cevap süresi vardır. Süresi geçenler görünür olur; olumsuz cevap bile Türkçe ve İngilizce, saygıyla verilir.',
    },
    {
      title: 'Veri sizindir',
      body: 'Herkes kendi kaydının tamamını indirebilir; silme hakkı her zaman açıktır. Veri satılmaz, kiralanmaz, kilitlenmez.',
    },
  ],
  featuresTitle: 'Neler var',
  features: [
    {
      title: 'Önce Tanışalım ile işe alım',
      body: 'Herkese açık kariyer sayfası ve başvuru formu. Adaylar özgeçmişten önce kendilerini anlatır; aşamalar, geri bildirim ve kör değerlendirme.',
    },
    {
      title: 'Cevapsız bırakmayan aday iletişimi',
      body: 'Kurumunuzun cevap süresi, süresi geçen adaylar listesi ve hazır, nazik Türkçe/İngilizce yanıtlar.',
    },
    {
      title: 'Feraset, puan değil',
      body: 'Değerlendiricilere ezber cevap üretmeyen sorular ve gözlem notları. Etiketler adaya hiç gösterilmez, otomatik puana dönüşmez.',
    },
    {
      title: 'Emanet sözleşmeleri ve istişare',
      body: 'Rolün beklentileri ve kurumun sözleri baştan yazılır. 30, 60 ve 90. günlerde iki taraf da “sözler tutuldu mu?” sorusuna cevap verir.',
    },
    {
      title: 'Nasihat görüşmeleri',
      body: 'Sıralama ve puan olmadan gelişim konuşmaları. Yalnızca kişi, yazan ve İK görür; kişi kendi değerlendirmesini ekler.',
    },
    {
      title: 'Adil izin',
      body: 'Bayramlar ve resmî tatiller izinden düşmez. İzin günleri hafta sonu ve tatiller dışarıda bırakılarak hesaplanır; kimse kendi iznini onaylamaz.',
    },
    {
      title: 'Kuruşu kuruşuna bordro özeti',
      body: 'Ücretler tam sayı kuruş olarak tutulur; aylık özet ücretsiz izni ay ay ayırır. Gecikme faizi ya da ceza yoktur.',
    },
    {
      title: 'Denetim zinciri ve tek oturum',
      body: 'Her işlem, kişisel veri içermeyen ve zincirle doğrulanan bir denetim kaydı bırakır. Giriş, roller ve ekip senkronu 2earl Login ile.',
    },
  ],
  stepsTitle: 'Nasıl çalışır',
  glossaryTitle: 'Kavramlarımız ne anlama gelir?',
  glossaryLead:
    'Kullandığımız her kavram soyut bir slogan değil, yazılımda karşılığı olan somut bir çalışma biçimidir:',
  glossary: [
    {
      term: 'Emanet (Amanah)',
      meaning: 'Karşılıklı söz ve güven',
      workflow:
        'Rol beklentileri ve kurumun sözleri işe başlarken yazılı olarak kaydedilir; iki taraf da onaylar.',
    },
    {
      term: 'İstişare (Shura)',
      meaning: 'Ortak akıl ile karar',
      workflow:
        '30, 60 ve 90. günlerde hem kurum hem kişi sözlerin tutulup tutulmadığını yazar; görüşmeciler birbirini etkilemeden değerlendirir.',
    },
    {
      term: 'Feraset (Firasah)',
      meaning: 'Puan değil, insan gözlemi',
      workflow:
        'Ezber cevap üretmeyen sorular ve gizli gözlem notları. Otomatik skor ya da sıralama asla üretilmez.',
    },
    {
      term: 'Nasihat (Naseehah)',
      meaning: 'Samimi, özel gelişim konuşması',
      workflow:
        'Kişi, yönetici ve İK arasında kalır; çalışan kendi değerlendirmesini ekler, kimse puanlanmaz.',
    },
  ],
  steps: [
    {
      title: '2earl Login ile giriş yapın',
      body: 'Kurumunuzun sahibi ya da yöneticisi olarak giriş yaptığınızda İK’yı kurumunuz için açabilirsiniz.',
    },
    {
      title: 'Kurumu kurun',
      body: 'Adınızı ve kariyer sayfası adresinizi seçin. İlanlarınız hemen /careers/adresiniz sayfasında yayımlanabilir.',
    },
    {
      title: 'Ekibinizi ekleyin',
      body: 'Kişileri ekleyin ya da 2earl Login’den senkronlayın. Herkes “Kaydım” sayfasından kendi sözleşmesini, istişarelerini ve izinlerini görür.',
    },
  ],
  accessTitle: 'Erişim ve şeffaf kurallar',
  accessBody:
    '2earl İK, 2earl Login hesabınızla dakikalar içinde self-servis kurulur. Gizli ücret, veri satışı ya da ayrılma engeli yoktur.',
  accessPoints: [
    'Dakikalar içinde doğrulamalı kurum kurulumu — bekleme listesi yok',
    'Aday başına ücret, otomatik yenileme tuzağı ve gecikme faizi yok',
    'İstediğiniz an tüm kurum ve kişi verilerinizi JSON olarak dışa aktarın',
    'İsterseniz kendi sunucunuzda barındırabileceğiniz taşınabilir çekirdek',
  ],
  forPeopleTitle: 'Çalışanlar için',
  forPeopleBody:
    'Kurumunuz 2earl İK kullanıyorsa 2earl Login ile giriş yapın: kendi kaydınızı, size verilen sözleri ve izin haklarınızı görür, istişarelere kendi cevabınızı yazarsınız.',
  contactTitle: 'Konuşalım',
  contactBody:
    'Kurumunuz için 2earl İK’yı değerlendirmek, kurulumda yardım almak ya da sorularınız için yazın:',
  contactEmail: 'information@2earl.com',
};

const HOME_EN: HomeText = {
  metaDescription:
    'HR for organizations that treat people as a trust: recruiting, people, leave and payroll. No bossware, no automated AI rejection. EU-hosted, GDPR and KVKK compliant.',
  switchLang: 'Türkçe',
  switchLangHref: '/?lang=tr',
  heroEyebrow: 'EU-hosted · GDPR & KVKK · Zero surveillance',
  heroTitle: 'HR for organizations that treat people as a trust',
  heroLead:
    'Recruiting, people directory, leave and payroll in one place, built on adab, akhlaq and hikmat. Candidates get a timely answer, employees get clear promises, and data is held as an amanah.',
  start: 'Start with 2earl Login',
  openConsole: 'Open the console',
  seeHow: 'How it works',
  tryDemo: 'Explore live demo',
  previewLabel: '2earl HR workspace preview',
  previewOrg: 'Bereket Software',
  previewTabs: [
    {
      id: 'today',
      label: 'Today & Promises',
      heading: 'What awaits you and mutual promises',
      badge: 'Shura',
      rows: [
        {
          title: 'Zeynep Aydın — Day-30 shura check-in',
          meta: 'Amanah covenant acknowledged by both sides',
          status: 'Promise kept',
          tone: 'good',
        },
        {
          title: 'Emre Yılmaz — Senior Product Designer',
          meta: '2 days left on your 7-day response commitment',
          status: 'Awaiting reply',
          tone: 'wait',
        },
        {
          title: 'Mehmet Kaya — Annual leave request',
          meta: '12–16 Jan (5 working days · holidays excluded)',
          status: 'For your decision',
          tone: 'info',
        },
      ],
      promiseOrg: 'Organization: Kept',
      promisePerson: 'Person: Kept',
      foot: 'No rankings and no surveillance — only written promises and open responsibilities.',
    },
    {
      id: 'recruiting',
      label: 'Meet First',
      heading: 'Recruiting that never ghosts',
      badge: '96% answered on time',
      rows: [
        {
          title: 'Candidate #104 — Backend Engineer',
          meta: 'Blind review on · Meet First introduction shared',
          status: 'Interview',
          tone: 'info',
        },
        {
          title: 'Independent scorecards (3 interviewers)',
          meta: 'Each reviewer writes first; the spread opens afterward',
          status: '3 / 3 ready',
          tone: 'good',
        },
        {
          title: 'Written offer private link',
          meta: 'Pay, start date and written promises in one clear page',
          status: 'Candidate decides',
          tone: 'wait',
        },
      ],
      promiseOrg: 'Response promise: 7 days',
      promisePerson: 'Status page: Live',
      foot: 'No algorithm rejects a candidate; everyone gets a private status link to track replies.',
    },
    {
      id: 'people',
      label: 'Leave & Payroll',
      heading: 'Fair leave and cent-exact payroll',
      badge: '30-day basis',
      rows: [
        {
          title: 'Eid & national holiday calendar',
          meta: 'Public holidays and Eids never deduct from annual leave',
          status: 'Pre-seeded',
          tone: 'good',
        },
        {
          title: 'December 2026 payroll summary',
          meta: 'Integer minor units · joiners and raises pro-rated cleanly',
          status: 'Exact to cent',
          tone: 'info',
        },
        {
          title: 'Full data export (JSON)',
          meta: 'Every person can download their entire record anytime',
          status: 'Zero lock-in',
          tone: 'good',
        },
      ],
      promiseOrg: 'Late fees: None',
      promisePerson: 'Data ownership: Yours',
      foot: 'Calculated on a clean 30-day calendar basis; no one ever approves their own leave.',
    },
  ],
  promisesTitle: 'Our promises',
  promises: [
    {
      title: 'No surveillance',
      body: 'No keystrokes, screenshots, webcams or “productivity scores”. Trust is built on promises, not monitoring.',
    },
    {
      title: 'People decide',
      body: 'No algorithm rejects a candidate or ranks people. The system lays observations before you; the decision is yours, in shura.',
    },
    {
      title: 'No one is left waiting',
      body: 'Every application has a response deadline. Overdue ones are visible, and even a no is given respectfully, in Turkish and English.',
    },
    {
      title: 'Your data is yours',
      body: 'Everyone can download their whole record, and erasure is always available. Data is never sold, rented or locked in.',
    },
  ],
  featuresTitle: 'What’s inside',
  features: [
    {
      title: 'Meet First recruiting',
      body: 'A public careers page with an application form. Candidates introduce themselves before their CV; stages, feedback and blind review.',
    },
    {
      title: 'Candidate care without ghosting',
      body: 'Your organization’s response deadline, a list of overdue candidates, and ready, courteous Turkish/English replies.',
    },
    {
      title: 'Firasah, not scores',
      body: 'Questions that don’t invite rehearsed answers, and observation notes for reviewers. Tags are never shown to candidates or turned into a score.',
    },
    {
      title: 'Amanah covenants and shura',
      body: 'The role’s expectations and the organization’s promises are written down from day one. On days 30, 60 and 90 both sides answer “were the promises kept?”.',
    },
    {
      title: 'Naseehah conversations',
      body: 'Growth conversations with no ranking and no score. Only the person, the author and HR see them; the person adds their own reflection.',
    },
    {
      title: 'Fair leave',
      body: 'Eids and public holidays never come out of leave. Days are counted without weekends and holidays, and no one approves their own leave.',
    },
    {
      title: 'Payroll summary to the cent',
      body: 'Pay is kept in whole minor units, and the monthly summary splits unpaid leave month by month. No late fees, no penalties.',
    },
    {
      title: 'Audit chain and single sign-on',
      body: 'Every action leaves a hash-chained audit entry with no personal data. Sign-in, roles and team sync come from 2earl Login.',
    },
  ],
  stepsTitle: 'How it works',
  glossaryTitle: 'What our principles mean in practice',
  glossaryLead:
    'Each term we use maps directly to a concrete workflow in the product, never an empty label:',
  glossary: [
    {
      term: 'Amanah (Trust)',
      meaning: 'Written mutual commitments',
      workflow:
        'Role expectations and the organization’s promises are written down from day one and acknowledged by both sides.',
    },
    {
      term: 'Shura (Consultation)',
      meaning: 'Shared, unhurried judgment',
      workflow:
        'At days 30, 60 and 90 both sides answer whether promises were kept; interviewers write independent reviews before seeing others.',
    },
    {
      term: 'Firasah (Discernment)',
      meaning: 'Human observation, not scores',
      workflow:
        'Thoughtful prompts and private reviewer notes. Never turned into an automated rank or rejection.',
    },
    {
      term: 'Naseehah (Sincere counsel)',
      meaning: 'Private growth conversations',
      workflow:
        'Shared only with the person, reviewer and HR. No numerical rating; the person writes their own reflection.',
    },
  ],
  steps: [
    {
      title: 'Sign in with 2earl Login',
      body: 'As your organization’s owner or admin, you can turn HR on for it when you sign in.',
    },
    {
      title: 'Set up your organization',
      body: 'Choose your name and careers address. Your openings can go live at /careers/your-address right away.',
    },
    {
      title: 'Add your team',
      body: 'Add people or sync them from 2earl Login. Everyone sees their own covenant, check-ins and leave on “My record”.',
    },
  ],
  accessTitle: 'Access and transparent terms',
  accessBody:
    'Set up 2earl HR yourself in minutes with your 2earl Login account. No hidden fees, no data brokerage, and no lock-in.',
  accessPoints: [
    'Self-service verified setup in minutes — no waitlist required',
    'No per-candidate fees, dark-pattern renewals, or compounding late fees',
    'Full machine-readable JSON export for your organization and every employee',
    'Portable domain core ready for self-hosting if your team requires it',
  ],
  forPeopleTitle: 'For employees',
  forPeopleBody:
    'If your organization uses 2earl HR, sign in with 2earl Login to see your own record, the promises made to you and your leave, and to write your own answer to each check-in.',
  contactTitle: 'Talk to us',
  contactBody:
    'To try 2earl HR for your organization, get help setting up, or ask anything, write to:',
  contactEmail: 'information@2earl.com',
};

export function homeText(lang: Lang): HomeText {
  return lang === 'en' ? HOME_EN : HOME_TR;
}

/** Console text for people operations, payroll and candidate review (WP-21–23). */
export interface PeopleOpsText {
  leaving: string;
  startLeaving: string;
  lastDay: string;
  leavingReason: string;
  leavingReasons: Record<string, string>;
  confirmLeaving: string;
  leavingOn: (date: string, reason: string) => string;
  cancelLeaving: string;
  offboarding: string;
  certificate: string;
  certificateTitle: string;
  certificateBody: (name: string, title: string, start: string, end: string, org: string) => string;
  certificatePlace: string;
  print: string;
  payrollTab: string;
  backToPeople: string;
  open: string;
  edit: string;
  manager: string;
  noManager: string;
  status: string;
  onboarding: string;
  complete: string;
  done: string;
  ledger: string;
  ledgerHidden: string;
  ownRecordNote: string;
  recordCovenant: string;
  recordCheckin: string;
  recordNaseehah: string;
  milestone: string;
  orgKeptQuestion: string;
  stewardshipNote: string;
  blockersNote: string;
  naseehahNote: string;
  period: string;
  acknowledgeForOrg: string;
  personAnswer: string;
  personAccepted: string;
  stepUp: string;
  stepUpBody: string;
  newCompensation: string;
  orgCommitments: string;
  confirmClosure: string;
  awaitingPerson: string;
  notAnswered: string;
  dueCheckins: string;
  dueOn: (date: string) => string;
  late: string;
  compensation: string;
  currency: string;
  monthlyAmount: string;
  paymentDay: string;
  effectiveFrom: string;
  noCompensation: string;
  month: string;
  show: string;
  downloadCsv: string;
  person: string;
  basePay: string;
  paidLeave: string;
  unpaidLeave: string;
  payableDays: string;
  netPayable: string;
  total: string;
  noPayroll: string;
  payrollNote: string;
  feedback: string;
  writeReview: string;
  score: string;
  recommendation: string;
  notes: string;
  observationsHint: string;
  addTouchpoint: string;
  context: string;
  adabSignal: string;
  promiseKept: string;
  notApplicable: string;
  /** Option labels keyed `field.value` (recommendations, Firasah markers, touchpoints). */
  options: Record<string, string>;
  /** Field labels for Firasah markers. */
  markers: Record<
    'credit_posture' | 'blame_posture' | 'correction_response' | 'ghiba_restraint',
    string
  >;
}

const PEOPLE_OPS_TR: PeopleOpsText = {
  leaving: 'Ayrılış',
  startLeaving: 'Ayrılışı başlat',
  lastDay: 'Son çalışma günü',
  leavingReason: 'Neden (yalnızca tür; açıklama yazılmaz)',
  leavingReasons: {
    resignation: 'İstifa',
    end_of_contract: 'Sözleşme bitimi',
    mutual_agreement: 'Karşılıklı anlaşma (ikale)',
    dismissal: 'İşverenin feshi',
    retirement: 'Emeklilik',
    other: 'Diğer',
  },
  confirmLeaving:
    'Ayrılış başlatılsın mı? Kişinin durumu “ayrılıyor” olur, ayrılış görevleri eklenir; son günden sonra kayıt kapanır.',
  leavingOn: (date, reason) => `Son çalışma günü ${date} · ${reason}`,
  cancelLeaving: 'Ayrılışı geri al',
  offboarding: 'Ayrılış görevleri',
  certificate: 'Çalışma belgesi',
  certificateTitle: 'ÇALIŞMA BELGESİ',
  certificateBody: (name, title, start, end, org) =>
    `${name}, ${start} – ${end} tarihleri arasında ${org} bünyesinde ${title || 'çalışan'} olarak çalışmıştır. Bu belge, 4857 sayılı İş Kanunu’nun 28. maddesi uyarınca ilgilinin talebi üzerine verilmiştir.`,
  certificatePlace: 'Tarih ve imza / kaşe',
  print: 'Yazdır',
  payrollTab: 'Bordro',
  backToPeople: '← Ekip',
  open: 'Aç',
  edit: 'Bilgileri düzenle',
  manager: 'Yönetici',
  noManager: '— yok —',
  status: 'Durum',
  onboarding: 'Uyum görevleri',
  complete: 'Tamamla',
  done: 'Tamamlandı',
  ledger: 'Emanet kaydı',
  ledgerHidden: 'Bu kişinin emanet kaydını görme yetkiniz yok.',
  ownRecordNote:
    'Kendi kaydınız “Kaydım” sayfasında; kendinize sözleşme ya da nasihat yazamazsınız.',
  recordCovenant: 'Emanet sözleşmesi yaz',
  recordCheckin: 'İstişare kaydet',
  recordNaseehah: 'Nasihat görüşmesi yaz',
  milestone: 'Dönem',
  orgKeptQuestion: 'Kurumun görüşü: sözler tutuldu mu?',
  stewardshipNote: 'Kişinin emanete riayeti',
  blockersNote: 'Kaldırılan engeller',
  naseehahNote: 'Nasihat',
  period: 'Dönem (ör. 2026-H2)',
  acknowledgeForOrg: 'Kurum adına kabul et',
  personAnswer: 'Kişinin cevabı',
  personAccepted: 'Kişi kabul etti',
  stepUp: 'İki adımlı doğrulamayla giriş yap',
  stepUpBody:
    'Ücret bilgileri, son 12 saatte iki adımlı doğrulamayla (geçiş anahtarı ya da doğrulama kodu) giriş yapanlara gösterilir.',
  newCompensation: 'Yeni ücret tanımla',
  orgCommitments: 'Kurumun sözleri',
  confirmClosure: 'Adaya nazik bir ret mesajı gidecek ve başvurusu arşivlenecek. Devam edilsin mi?',
  awaitingPerson: 'Kişinin kabulü bekleniyor',
  notAnswered: 'Kişi henüz cevap vermedi.',
  dueCheckins: 'Yaklaşan istişareler',
  dueOn: (date) => `${date} tarihinde`,
  late: 'gecikti',
  compensation: 'Ücret',
  currency: 'Para birimi',
  monthlyAmount: 'Aylık tutar',
  paymentDay: 'Ödeme günü (1–28)',
  effectiveFrom: 'Geçerlilik başlangıcı',
  noCompensation: 'Ücret bilgisi yok.',
  month: 'Ay',
  show: 'Göster',
  downloadCsv: 'CSV olarak indir',
  person: 'Kişi',
  basePay: 'Aylık tutar',
  paidLeave: 'Ücretli izin',
  unpaidLeave: 'Ücretsiz izin',
  netPayable: 'Ödenecek',
  total: 'Toplam',
  noPayroll: 'Bu ay için ücret bilgisi olan kimse yok.',
  payrollNote:
    'Ay 30 gün üzerinden hesaplanır (İş Kanunu md. 49): tam ay 30 gün; ay içinde başlayan, başladığı günden ay sonuna kadarki takvim günleri kadar; ücretsiz izinde hafta sonu ve tatiller dahil takvim günü kadar düşülür; ay içindeki zam yürürlük gününden itibaren uygulanır. Gecikme faizi ya da ceza uygulanmaz.',
  payableDays: 'Ücretli gün',
  feedback: 'Değerlendirmeler',
  writeReview: 'Değerlendirme yaz',
  score: 'Puan (1–5)',
  recommendation: 'Öneri',
  notes: 'Notlar',
  observationsHint: 'Gözlemler (isteğe bağlı; adaya asla gösterilmez, puana dönüşmez)',
  addTouchpoint: 'Temas notu ekle',
  context: 'Nerede',
  adabSignal: 'Tavrı',
  promiseKept: 'Verdiği sözü tuttu mu?',
  notApplicable: 'Söz konusu değil',
  options: {
    'recommendation.strong_yes': 'Kesinlikle evet',
    'recommendation.yes': 'Evet',
    'recommendation.neutral': 'Kararsızım',
    'recommendation.no': 'Hayır',
    'recommendation.strong_no': 'Kesinlikle hayır',
    'credit_posture.generous_we': '“Biz” diyor',
    'credit_posture.balanced': 'Dengeli',
    'credit_posture.self_centered': 'Ben merkezli',
    'blame_posture.owns_mistakes': 'Hatasını sahipleniyor',
    'blame_posture.contextual': 'Bağlamı anlatıyor',
    'blame_posture.deflects': 'Başkasına yüklüyor',
    'correction_response.truth_seeking': 'Doğruyu arıyor',
    'correction_response.defensive': 'Savunmaya geçiyor',
    'correction_response.sycophantic': 'Hemen hak veriyor',
    'ghiba_restraint.fair_and_dignified': 'Adil ve vakur',
    'ghiba_restraint.mild_venting': 'Biraz yakınıyor',
    'ghiba_restraint.backbiting': 'Gıybet ediyor',
    'context.coordinator': 'Koordinatörle',
    'context.scheduling': 'Planlamada',
    'context.async_commitment': 'Verdiği bir sözde',
    'context.interview': 'Görüşmede',
    'context.offer_discussion': 'Teklif görüşmesinde',
    'adab_signal.humble_respectful': 'Mütevazı ve saygılı',
    'adab_signal.neutral': 'Olağan',
    'adab_signal.dismissive_entitled': 'Küçümseyici',
  },
  markers: {
    credit_posture: 'Başarıyı paylaşma',
    blame_posture: 'Hataya bakış',
    correction_response: 'Düzeltmeye tepki',
    ghiba_restraint: 'Gıybetten kaçınma',
  },
};

const PEOPLE_OPS_EN: PeopleOpsText = {
  leaving: 'Leaving',
  startLeaving: 'Start leaving',
  lastDay: 'Last working day',
  leavingReason: 'Reason (a category only; no comments)',
  leavingReasons: {
    resignation: 'Resignation',
    end_of_contract: 'End of contract',
    mutual_agreement: 'Mutual agreement',
    dismissal: 'Dismissal',
    retirement: 'Retirement',
    other: 'Other',
  },
  confirmLeaving:
    'Start leaving? The person becomes “offboarding”, leaving tasks are added, and the record closes after the last day.',
  leavingOn: (date, reason) => `Last working day ${date} · ${reason}`,
  cancelLeaving: 'Undo leaving',
  offboarding: 'Leaving tasks',
  certificate: 'Certificate of employment',
  certificateTitle: 'CERTIFICATE OF EMPLOYMENT',
  certificateBody: (name, title, start, end, org) =>
    `${name} worked at ${org} as ${title || 'an employee'} from ${start} to ${end}. This certificate is issued at their request under article 28 of the Turkish Labour Law No. 4857.`,
  certificatePlace: 'Date and signature / stamp',
  print: 'Print',
  payrollTab: 'Payroll',
  backToPeople: '← People',
  open: 'Open',
  edit: 'Edit details',
  manager: 'Manager',
  noManager: '— none —',
  status: 'Status',
  onboarding: 'Onboarding tasks',
  complete: 'Mark done',
  done: 'Done',
  ledger: 'Trust ledger',
  ledgerHidden: 'You don’t have access to this person’s trust ledger.',
  ownRecordNote:
    'Your own record is on “My record”; you can’t write a covenant or counsel for yourself.',
  recordCovenant: 'Write an Amanah covenant',
  recordCheckin: 'Record a check-in',
  recordNaseehah: 'Write a Naseehah conversation',
  milestone: 'Milestone',
  orgKeptQuestion: 'The organization’s view: were the promises kept?',
  stewardshipNote: 'Their stewardship',
  blockersNote: 'Blockers removed',
  naseehahNote: 'Counsel',
  period: 'Period (e.g. 2026-H2)',
  acknowledgeForOrg: 'Accept for the organization',
  personAnswer: 'Their answer',
  personAccepted: 'They accepted',
  stepUp: 'Sign in with a second factor',
  stepUpBody:
    'Pay is shown to those who signed in with a second factor (a passkey or a code) in the last 12 hours.',
  newCompensation: 'Set new pay',
  orgCommitments: 'The organization’s commitments',
  confirmClosure:
    'The candidate will get a kind decline and their application will be archived. Continue?',
  awaitingPerson: 'Awaiting their acceptance',
  notAnswered: 'They haven’t answered yet.',
  dueCheckins: 'Check-ins coming up',
  dueOn: (date) => `on ${date}`,
  late: 'late',
  compensation: 'Pay',
  currency: 'Currency',
  monthlyAmount: 'Monthly amount',
  paymentDay: 'Payment day (1–28)',
  effectiveFrom: 'Effective from',
  noCompensation: 'No pay on record.',
  month: 'Month',
  show: 'Show',
  downloadCsv: 'Download CSV',
  person: 'Person',
  basePay: 'Monthly amount',
  paidLeave: 'Paid leave',
  unpaidLeave: 'Unpaid leave',
  netPayable: 'Payable',
  total: 'Total',
  noPayroll: 'No one has pay on record for this month.',
  payrollNote:
    'Months are paid on a 30-day basis (Turkish Labour Law art. 49): a full month is 30 days; someone starting mid-month is paid the calendar days from their first day to the month’s end; unpaid leave removes calendar days, weekends and holidays inside it included; a raise during the month applies from its effective day. No late fees or penalties.',
  payableDays: 'Paid days',
  feedback: 'Reviews',
  writeReview: 'Write a review',
  score: 'Score (1–5)',
  recommendation: 'Recommendation',
  notes: 'Notes',
  observationsHint:
    'Observations (optional; never shown to the candidate, never turned into a score)',
  addTouchpoint: 'Add a touchpoint note',
  context: 'Where',
  adabSignal: 'Manner',
  promiseKept: 'Did they keep their word?',
  notApplicable: 'Not applicable',
  options: {
    'recommendation.strong_yes': 'Strong yes',
    'recommendation.yes': 'Yes',
    'recommendation.neutral': 'Undecided',
    'recommendation.no': 'No',
    'recommendation.strong_no': 'Strong no',
    'credit_posture.generous_we': 'Says “we”',
    'credit_posture.balanced': 'Balanced',
    'credit_posture.self_centered': 'Self-centred',
    'blame_posture.owns_mistakes': 'Owns mistakes',
    'blame_posture.contextual': 'Explains the context',
    'blame_posture.deflects': 'Deflects',
    'correction_response.truth_seeking': 'Seeks the truth',
    'correction_response.defensive': 'Defensive',
    'correction_response.sycophantic': 'Agrees at once',
    'ghiba_restraint.fair_and_dignified': 'Fair and dignified',
    'ghiba_restraint.mild_venting': 'Vents a little',
    'ghiba_restraint.backbiting': 'Backbites',
    'context.coordinator': 'With a coordinator',
    'context.scheduling': 'Scheduling',
    'context.async_commitment': 'A promise they made',
    'context.interview': 'Interview',
    'context.offer_discussion': 'Offer discussion',
    'adab_signal.humble_respectful': 'Humble and respectful',
    'adab_signal.neutral': 'Ordinary',
    'adab_signal.dismissive_entitled': 'Dismissive',
  },
  markers: {
    credit_posture: 'Sharing credit',
    blame_posture: 'Owning mistakes',
    correction_response: 'Response to correction',
    ghiba_restraint: 'Restraint from backbiting',
  },
};

export function peopleOpsText(lang: Lang): PeopleOpsText {
  return lang === 'en' ? PEOPLE_OPS_EN : PEOPLE_OPS_TR;
}

/** The candidate's private status page (security review 2026-12-05). */
export interface StatusText {
  title: string;
  stages: Record<string, string>;
  withdrawnNote: string;
  messages: string;
  noMessages: (date: string) => string;
  withdraw: string;
  withdrawConfirm: string;
  withdrawn: string;
  erase: string;
  eraseConfirm: string;
  erased: string;
  keepLink: string;
  linkLabel: string;
  notFound: string;
  failed: string;
}

const STATUS_TR: StatusText = {
  title: 'Başvurunuzun durumu',
  stages: {
    applied: 'Başvurunuz alındı',
    meet_first: 'Tanışma aşamasında',
    interview: 'Görüşme aşamasında',
    offer: 'Teklif aşamasında',
    hired: 'Sonuçlandı: aramıza hoş geldiniz',
    archived: 'Sonuçlandı',
  },
  withdrawnNote: 'Başvurunuzu geri çektiniz.',
  messages: 'Size yazılanlar',
  noMessages: (date) => `Henüz bir mesaj yok. En geç ${date} tarihine kadar size cevap yazılacak.`,
  withdraw: 'Başvurumu geri çek',
  withdrawConfirm: 'Başvurunuz geri çekilecek. Devam edilsin mi?',
  withdrawn: 'Başvurunuz geri çekildi.',
  erase: 'Başvurumu ve verilerimi sil',
  eraseConfirm:
    'Başvurunuz ve bu başvuruyla ilgili bütün veriler kalıcı olarak silinecek. Bu geri alınamaz. Devam edilsin mi?',
  erased: 'Başvurunuz ve verileriniz silindi.',
  keepLink:
    'Bu sayfanın adresini saklayın: başvurunuzu buradan takip eder, size yazılanları okur, isterseniz geri çeker ya da silersiniz. Adres size özeldir, kimseyle paylaşmayın.',
  linkLabel: 'Başvurunuzu buradan takip edin',
  notFound: 'Bu bağlantıya ait bir başvuru yok; silinmiş olabilir.',
  failed: 'Olmadı. Lütfen tekrar deneyin.',
};

const STATUS_EN: StatusText = {
  title: 'Your application',
  stages: {
    applied: 'Application received',
    meet_first: 'Getting to know you',
    interview: 'Interviewing',
    offer: 'Offer stage',
    hired: 'Concluded: welcome aboard',
    archived: 'Concluded',
  },
  withdrawnNote: 'You withdrew your application.',
  messages: 'Messages to you',
  noMessages: (date) => `No message yet. You will get an answer by ${date}.`,
  withdraw: 'Withdraw my application',
  withdrawConfirm: 'Your application will be withdrawn. Continue?',
  withdrawn: 'Your application was withdrawn.',
  erase: 'Delete my application and data',
  eraseConfirm:
    'Your application and all data about it will be deleted for good. This can’t be undone. Continue?',
  erased: 'Your application and data were deleted.',
  keepLink:
    'Keep this page’s address: here you follow your application, read what was written to you, and withdraw or delete it if you wish. The address is yours alone; don’t share it.',
  linkLabel: 'Follow your application here',
  notFound: 'There is no application for this link; it may have been deleted.',
  failed: 'That didn’t work. Please try again.',
};

export function statusText(lang: Lang): StatusText {
  return lang === 'en' ? STATUS_EN : STATUS_TR;
}

/** Hikmat Assist: AI drafting (docs/AI.md). */
export interface AiText {
  badge: string;
  jobAdTitle: string;
  jobAdLede: string;
  jobAdNotes: string;
  jobAdSubmit: string;
  inclusiveTitle: string;
  inclusiveLede: string;
  inclusiveSubmit: string;
  kitTitle: string;
  kitLede: string;
  kitSubmit: string;
  noteTitle: string;
  noteLede: string;
  noteInput: string;
  noteSubmit: string;
  askTitle: string;
  askLede: string;
  askInput: string;
  askSubmit: string;
  toneTitle: string;
  toneLede: string;
  toneInput: string;
  toneSubmit: string;
  result: string;
  settingsTitle: string;
  settingsLede: string;
  settingsNever: string;
  on: string;
  off: string;
  turnOn: string;
  turnOff: string;
  confirmOn: string;
  notConfigured: string;
  usage: (n: number) => string;
}

/** The private calendar link (WP-29). */
export interface CalendarText {
  heading: string;
  lede: string;
  create: string;
  replace: string;
  stop: string;
  activeSince: (date: string) => string;
  created: string;
  copyHint: string;
  open: string;
  stopped: string;
  confirmStop: string;
  /** Inside the calendar itself. */
  name: (org: string) => string;
  myLeave: (type: string) => string;
  pending: string;
  away: (name: string) => string;
}

/** The promise report (WP-28). */
export interface ReportText {
  lede: (days: number) => string;
  candidatesHeading: string;
  answeredInTime: (slaDays: number) => string;
  medianAnswer: string;
  waitingPastSla: string;
  closures: string;
  peopleHeading: string;
  checkinsOnTime: string;
  promisesKeptSaid: string;
  covenantsMutual: string;
  leaveHeading: string;
  leaveInTime: (days: number) => string;
  medianDecide: string;
  waitingTooLong: (days: number) => string;
  days: (n: number) => string;
  outOf: (kept: number, of: number) => string;
  nothingToKeep: string;
  howCounted: string;
}

/** The console's workspace: navigation, Today, hiring board, team calendar, settings. */
export interface WorkspaceText {
  menu: string;
  groups: { me: string; org: string; admin: string };
  nav: Record<
    'today' | 'me' | 'jobs' | 'people' | 'leave' | 'payroll' | 'report' | 'settings' | 'audit',
    string
  >;
  signedInAs: string;
  todayLede: string;
  waitingForYou: string;
  nothingWaiting: string;
  leaveToDecide: (name: string) => string;
  checkinOwed: (name: string, milestone: string) => string;
  candidateWaiting: (name: string, job: string) => string;
  dueBy: (date: string) => string;
  lateSince: (date: string) => string;
  covenantToAccept: string;
  checkinToAnswer: string;
  counselToRead: string;
  whatWeOwe: string;
  whatWeOweLede: string;
  answersOwed: string;
  answersLate: (n: number) => string;
  checkinsOwed: string;
  covenantsOpen: string;
  leavePending: string;
  awayToday: string;
  nobodyAway: string;
  newJoiners: string;
  startsOn: (date: string) => string;
  promiseOrg: string;
  promisePerson: string;
  hiringLede: string;
  activeCandidates: (n: number) => string;
  openBoard: string;
  applied: (date: string) => string;
  answerBy: (date: string) => string;
  candidate: string;
  application: string;
  messages: string;
  noMessages: string;
  touchpoints: string;
  mirror: string;
  mirrorLede: string;
  hire: string;
  hireLede: string;
  erase: string;
  eraseConfirm: string;
  statusPageNote: string;
  peopleLede: string;
  search: string;
  noDepartment: string;
  leaveLede: string;
  teamCalendar: string;
  prevMonth: string;
  nextMonth: string;
  legendAway: string;
  legendPending: string;
  legendHoliday: string;
  legendWeekend: string;
  toDecide: string;
  settingsLede: string;
  responseDays: string;
  blindDefault: string;
  retentionDays: string;
  holidays: string;
  addHoliday: string;
  holidayName: string;
  holidayDate: string;
  holidayKind: string;
  holidayKinds: Record<'religious_eid' | 'national' | 'company', string>;
  auditLede: string;
  chainOk: (n: number) => string;
  chainBroken: string;
  careersPage: string;
  openings: string;
  answerDue: string;
  auditCols: { date: string; action: string; target: string; actor: string };
  report: ReportText;
  calendar: CalendarText;
  ai: AiText;
  exportAll: string;
  exportAllLede: string;
  hiringManager: string;
  hireWithoutOffer: string;
  reviewOwed: (job: string) => string;
  independentShort: string;
  ledgerEmpty: string;
  hireWithoutOfferHint: string;
  criteria: string;
  criteriaHint: string;
  criteriaPlaceholder: string;
  interviewers: string;
  interviewer: string;
  addInterviewer: string;
  removeInterviewer: string;
  noInterviewers: string;
  reviewed: string;
  reviewWaiting: string;
  independentNote: string;
  reviewsHidden: (n: number) => string;
  rateCriteria: string;
  ratings: [string, string, string, string];
  spreadTitle: string;
  publishPromises: string;
  hiringManagerIs: (name: string) => string;
  digest: {
    heading: string;
    lede: string;
    on: string;
    off: string;
    turnOn: string;
    turnOff: string;
  };
  roles: Record<string, string>;
  hrOn: string;
  hrOff: string;
  chooseLede: string;
  setupWill: readonly string[];
  setupAskAdmin: string;
  you: string;
  start: {
    title: string;
    lede: string;
    steps: Record<'self' | 'job' | 'publish' | 'team' | 'share' | 'settings', [string, string]>;
    done: string;
    doneCount: (done: number, total: number) => string;
  };
  createSelf: string;
  createSelfLede: string;
  replyPreview: string;
  personalNote: string;
  sendReply: string;
  editJob: string;
  blindReview: string;
  skip: string;
  importTitle: string;
  importHint: string;
  importExample: string;
  importSubmit: string;
  importField: string;
}

const WORKSPACE_TR: WorkspaceText = {
  menu: 'Menü',
  groups: { me: 'Kendim', org: 'Kurum', admin: 'Yönetim' },
  nav: {
    today: 'Bugün',
    me: 'Kaydım',
    jobs: 'İşe alım',
    people: 'Ekip',
    leave: 'İzin',
    payroll: 'Bordro',
    report: 'Söz karnesi',
    settings: 'Ayarlar',
    audit: 'Denetim kaydı',
  },
  signedInAs: 'Giriş yapan',
  todayLede: 'Sizi bekleyenler ve kurumun verdiği sözler, bir arada.',
  waitingForYou: 'Sizi bekleyenler',
  nothingWaiting: 'Şu an sizi bekleyen bir şey yok.',
  leaveToDecide: (name) => `${name} izin istiyor`,
  checkinOwed: (name, milestone) => `${name} ile ${milestone} istişaresi`,
  candidateWaiting: (name, job) => `${name} cevap bekliyor · ${job}`,
  dueBy: (date) => `${date} tarihine kadar`,
  lateSince: (date) => `${date} tarihinden beri gecikmede`,
  covenantToAccept: 'Emanet sözleşmenizi okuyup kabul edin',
  checkinToAnswer: 'İstişareye kendi cevabınızı yazın',
  counselToRead: 'Size yazılan nasihati okuyun',
  whatWeOwe: 'Kurumun verdiği sözler',
  whatWeOweLede:
    'Bu sayılar kimseyi puanlamaz: kurumun adaylara ve çalışanlara henüz yerine getirmediği sözleri gösterir.',
  answersOwed: 'Cevap bekleyen aday',
  answersLate: (n) => (n ? `${n} tanesinin süresi geçti` : 'hepsi süresinde'),
  checkinsOwed: 'Yapılacak istişare',
  covenantsOpen: 'Kurumun kabul etmediği sözleşme',
  leavePending: 'Karar bekleyen izin',
  awayToday: 'Bugün izinde',
  nobodyAway: 'Bugün izinde kimse yok.',
  newJoiners: 'Yeni başlayanlar',
  startsOn: (date) => `başlangıç ${date}`,
  promiseOrg: 'Kurum',
  promisePerson: 'Kişi',
  hiringLede: 'Açık pozisyonlar ve adaylar. Cevap süresi geçenler her zaman önce gelir.',
  activeCandidates: (n) => `${n} aday süreçte`,
  openBoard: 'Adayları aç',
  applied: (date) => `${date} başvurdu`,
  answerBy: (date) => `cevap ${date}`,
  candidate: 'Aday',
  application: 'Başvuru',
  messages: 'Adaya yazılanlar',
  noMessages: 'Henüz bir şey yazılmadı.',
  touchpoints: 'Temas notları',
  mirror: 'İstişare aynası',
  mirrorLede: 'Değerlendiricilerin gözlemleri yan yana. Puan yoktur, karar istişareyle insanların.',
  hire: 'İşe al',
  hireLede: 'Kişi Ekip’e eklenir, uyum görevleri açılır.',
  erase: 'Adayın verilerini sil',
  eraseConfirm:
    'Aday, değerlendirmeleri ve notlarıyla birlikte kalıcı olarak silinecek. Bu geri alınamaz. Devam edilsin mi?',
  statusPageNote: 'Aday, yazdıklarınızı kendi başvuru sayfasından okur.',
  peopleLede: 'Ekipteki herkes. Kişiye tıklayınca profili, uyum görevleri ve emanet kaydı açılır.',
  search: 'İsim, unvan ya da birim ara',
  noDepartment: 'Birimi belirtilmemiş',
  leaveLede: 'Ekip takvimi ve karar bekleyen izinler. Bayramlar ve resmî tatiller izinden düşmez.',
  teamCalendar: 'Ekip takvimi',
  prevMonth: '← Önceki ay',
  nextMonth: 'Sonraki ay →',
  legendAway: 'İzinde',
  legendPending: 'Onay bekliyor',
  legendHoliday: 'Tatil',
  legendWeekend: 'Hafta sonu',
  toDecide: 'Karar bekleyenler',
  settingsLede: 'Kurumun İK ayarları. Değişiklikler denetim kaydına yazılır.',
  responseDays: 'Adaylara en geç kaç günde cevap verilir (1–30)',
  blindDefault:
    'Yeni ilanlarda kör değerlendirme: ilk aşamalarda isim ve iletişim bilgisi gizlenir',
  retentionDays: 'Sonuçlanan başvurular kaç gün saklanır (30–3650)',
  holidays: 'Yaklaşan tatil günleri',
  addHoliday: 'Tatil günü ekle',
  holidayName: 'Adı',
  holidayDate: 'Tarih',
  holidayKind: 'Türü',
  holidayKinds: { religious_eid: 'Bayram', national: 'Resmî tatil', company: 'Kurum tatili' },
  auditLede: 'Her işlem, kişisel veri içermeyen ve zincirle bağlı bir kayıt bırakır.',
  chainOk: (n) => `Zincir sağlam: ${n} kayıt doğrulandı.`,
  chainBroken: 'Zincir bozuk: kayıtlarda bir değişiklik var.',
  careersPage: 'Kariyer sayfası',
  openings: 'İlanlar',
  answerDue: 'Cevap tarihi',
  auditCols: { date: 'Tarih', action: 'İşlem', target: 'Konu', actor: 'Yapan' },
  report: {
    lede: (days) =>
      `Kurumun son ${days} günde verdiği sözleri ne kadar tuttuğu. Yalnızca kurum düzeyinde sayılır; kimse sıralanmaz, kimseye puan verilmez.`,
    candidatesHeading: 'Adaylara',
    answeredInTime: (sla) => `${sla} gün içinde yanıtlanan başvurular`,
    medianAnswer: 'İlk yanıta kadar geçen süre (ortanca)',
    waitingPastSla: 'Şu an süresi geçmiş bekleyen aday',
    closures: 'Kapanışı yazılı bir mesajla bildirilen adaylar',
    peopleHeading: 'Çalışanlara',
    checkinsOnTime: '30/60/90. gün görüşmelerinin bir hafta içinde yapılanları',
    promisesKeptSaid: 'Çalışanın kendi cevabıyla “kurum sözünü tuttu” dediği görüşmeler',
    covenantsMutual: 'İki tarafça da onaylanan emanet sözleşmeleri',
    leaveHeading: 'İzin isteyenlere',
    leaveInTime: (days) => `${days} gün içinde karara bağlanan izin talepleri`,
    medianDecide: 'Karara kadar geçen süre (ortanca)',
    waitingTooLong: (days) => `${days} günden uzun süredir bekleyen talep`,
    days: (n) => `${n.toLocaleString('tr-TR')} gün`,
    outOf: (kept, of) => `${of} sözden ${kept}`,
    nothingToKeep: 'Bu dönemde tutulacak söz yok',
    howCounted:
      'Nasıl sayılır: süresi dolmamış sözler henüz sayılmaz; süresi dolan ama tutulmayan söz, tutulmamış sayılır.',
  },
  ai: {
    badge: 'Yapay zekâ taslağı',
    jobAdTitle: 'Yapay zekâyla ilan taslağı',
    jobAdLede:
      'Pozisyon adı, birim ve yer formdan alınır. Ekip için önemli olanları yazın; taslak “Açıklama” alanına gelir, siz düzeltirsiniz.',
    jobAdNotes: 'Ekibin notları (işin özü, beklentiler, sunduklarınız)',
    jobAdSubmit: 'Taslak yaz',
    inclusiveTitle: 'Kapsayıcı dil kontrolü',
    inclusiveLede:
      'İlandaki, insanları haksız yere uzaklaştırabilecek ifadeleri (cinsiyet, yaş, gereksiz şartlar) ve daha adil karşılıklarını gösterir.',
    inclusiveSubmit: 'İlanı kontrol et',
    kitTitle: 'Mülakat rehberi',
    kitLede:
      'Her adaya aynı, işle ilgili sorular ve yazılı ölçütler. Değerlendirme ve karar yine görüşenlerde.',
    kitSubmit: 'Rehber hazırla',
    noteTitle: 'Notu yapay zekâyla yaz',
    noteLede:
      'Ne söylemek istediğinizi kısaca yazın. Adayın adı, iletişim bilgileri ve başvurusu gönderilmez.',
    noteInput: 'Söylemek istedikleriniz',
    noteSubmit: 'Not taslağı yaz',
    askTitle: 'İK’ya sor',
    askLede:
      'İzin türleri, tatiller, kendi bakiyeniz ve bu sayfaların kullanımı hakkında sorun. Başkasının kaydı kullanılmaz; cevaplar yapay zekâyla hazırlanır, emin olmadığınız konuda yöneticinize danışın.',
    askInput: 'Sorunuz',
    askSubmit: 'Sor',
    toneTitle: 'Nasihati güzelleştir',
    toneLede:
      'Taslağınızı daha belirgin, nazik ve etiketsiz hâle getirir; anlam sizin kalır. Kişinin adı gönderilmez; başka isim yazmayın.',
    toneInput: 'Taslağınız',
    toneSubmit: 'Yeniden yaz',
    result: 'Öneri (düzenleyebilirsiniz)',
    settingsTitle: 'Yapay zekâ yardımı',
    settingsLede:
      'Açıkken ilan taslağı, kapsayıcı dil kontrolü, mülakat rehberi, adaya not taslağı, “İK’ya sor” ve nasihat yardımı kullanılabilir. O işe yazılan metin; e-posta, telefon, bağlantı, IBAN ve ilgili kişinin adı çıkarılarak Anthropic’in Claude hizmetine gönderilir ve ABD’de işlenir. Anthropic bu verileri model eğitiminde kullanmaz. Burada yalnızca kullanım sayıları tutulur.',
    settingsNever:
      'Yapay zekâ hiçbir adayı elemez, sıralamaz ya da puanlamaz; başvurular, mülakat notları ve güven kayıtları ona gönderilmez. Her taslağı bir insan okur, düzeltir ve gönderir.',
    on: 'Açık',
    off: 'Kapalı',
    turnOn: 'Yapay zekâ yardımını aç',
    turnOff: 'Kapat',
    confirmOn:
      'Yapay zekâ yardımı açılsın mı? Yazılan metinler kişisel bilgiler çıkarılarak ABD’de işlenecek.',
    notConfigured: 'Hizmet anahtarı henüz tanımlı değil; açık olsa da yardım çalışmaz.',
    usage: (n) => `Bu ay ${n.toLocaleString('tr-TR')} istek`,
  },
  criteria: 'Değerlendirme ölçütleri (her satıra bir tane)',
  criteriaHint:
    'Her görüşmeci bu ölçütleri gördüğü kanıta göre puanlar. Yalnızca işle ilgili ölçütler yazın; en fazla 8.',
  criteriaPlaceholder:
    'Muhasebe kayıtlarında titizlik\nVergi mevzuatı bilgisi\nEkiple açık iletişim',
  interviewers: 'Görüşmeciler',
  interviewer: 'Görüşmeci',
  addInterviewer: 'Görüşmeci ekle',
  removeInterviewer: 'Çıkar',
  noInterviewers: 'Henüz görüşmeci atanmadı.',
  reviewed: 'değerlendirdi',
  reviewWaiting: 'değerlendirmesi bekleniyor',
  independentNote:
    'Her görüşmeci, diğerlerininkini görmeden kendi değerlendirmesini yazar; böylece ilk duyulan görüş herkesin görüşü olmaz.',
  reviewsHidden: (n) => `${n} değerlendirme var. Kendi değerlendirmenizi yazdığınızda görünecek.`,
  rateCriteria: 'Ölçütler (gördüğünüz kanıta göre; emin değilseniz boş bırakın)',
  ratings: ['Kanıt yok', 'Kısmen', 'Karşılıyor', 'Güçlü kanıt'],
  spreadTitle: 'Görüşlerin dağılımı',
  publishPromises:
    'Adaylara yanıt sicilimizi kariyer sayfasında göster (en az 5 başvurudan sonra; kişi bilgisi içermez)',
  hireWithoutOffer: 'Teklifsiz doğrudan işe al',
  reviewOwed: (job) => `Görüşme değerlendirmeniz bekleniyor · ${job}`,
  independentShort: 'Diğerlerini görmeden, işin ölçütlerine göre',
  ledgerEmpty:
    'Emanet sözleşmeniz, 30/60/90. gün istişareleriniz ve nasihat görüşmeleriniz burada görünür. Henüz kayıt yok; yöneticiniz yazdığında burada okuyup yanıtlarsınız.',
  hireWithoutOfferHint:
    'Önerilen yol yazılı tekliftir: aday ücreti ve sözleri okuyup kendisi kabul eder. Doğrudan işe alımda ücret ayrıca tanımlanır.',
  hiringManager: 'İşe alım sorumlusu (gecikenler sabah e-postasıyla ona da gider)',
  hiringManagerIs: (name) => `İşe alım sorumlusu: ${name}`,
  exportAll: 'Tüm verileri indir (JSON)',
  exportAllLede:
    'Kurumun HR’daki her kaydı (kişiler, işe alım, izinler, güven kayıtları, ücretler, denetim kaydı) makinece okunur tek bir dosyada. Kilitlenme yok: istediğiniz an alıp gidebilirsiniz.',
  digest: {
    heading: 'Sabah e-postası',
    lede: 'Hafta içi sabahları, o gün sizden bir adım bekleyen sözler (yanıt süresi geçen adaylar, karar bekleyen izinler, yaklaşan görüşmeler) için tek bir e-posta. Bekleyen bir şey yoksa gönderilmez.',
    on: 'Açık',
    off: 'Kapalı',
    turnOn: 'Aç',
    turnOff: 'Kapat',
  },
  calendar: {
    heading: 'Takviminize ekleyin',
    lede: 'İzinleriniz, ekibinizden kimin izinde olduğu (yalnızca isim, nedeni değil) ve resmî tatiller Google Takvim, Outlook ya da Apple Takvim’de görünsün. Bağlantı size özeldir; paylaşmayın.',
    create: 'Takvim bağlantısı oluştur',
    replace: 'Yeni bağlantı oluştur',
    stop: 'Bağlantıyı kapat',
    activeSince: (date) =>
      `Bir bağlantınız var (${date} tarihinde oluşturuldu). Bağlantıyı yalnızca oluşturulduğu anda gösteriyoruz; kaybettiyseniz yenisini oluşturun, eskisi çalışmayı bırakır.`,
    created:
      'Bağlantınız hazır. Kopyalayıp takviminize “URL ile abone ol” seçeneğiyle ekleyin; bu bağlantı bir daha gösterilmeyecek.',
    copyHint: 'Takvim bağlantısı',
    open: 'Takvim uygulamasında aç',
    stopped: 'Bağlantı kapatıldı.',
    confirmStop: 'Bağlantı kapatılsın mı? Ekli takvimler güncellenmeyi bırakır.',
    name: (org) => `${org} · İK`,
    myLeave: (type) => `İzin: ${type}`,
    pending: ' (onay bekliyor)',
    away: (name) => `${name} izinde`,
  },
  roles: { owner: 'Sahip', admin: 'Yönetici', member: 'Üye', auditor: 'Denetçi' },
  hrOn: 'İK açık',
  hrOff: 'İK henüz kurulmadı',
  chooseLede: '2earl Login’deki kurumlarınız. İK’sı açık olanlar önce gelir.',
  setupWill: [
    'Kurumunuz için İK kaydı açılır; kimin neyi göreceğine yine 2earl Login karar verir.',
    'Bayram ve resmî tatil takvimi ile 14 günlük yıllık izin türü hazır gelir.',
    'Kariyer sayfanız bu adreste açılır; ilan yayımlayana kadar boş görünür.',
  ],
  setupAskAdmin:
    'Bu kurumda İK henüz kurulmadı. Kurmak için kurumun sahibi ya da yöneticisi olmak gerekir; onlardan isteyin ya da başka bir kurum seçin.',
  you: 'Siz',
  start: {
    title: 'Başlarken',
    lede: 'İK’yı kullanmaya başlamak için birkaç adım. Tamamlananlar işaretlenir.',
    steps: {
      self: [
        'Kendi kaydınızı oluşturun',
        'Böylece izin isteyebilir, size verilen sözleri görebilirsiniz.',
      ],
      job: ['İlk ilanınızı yazın', 'Taslak olarak kaydedilir; yayımlayana kadar kimse görmez.'],
      publish: ['İlanı yayımlayın', 'Kariyer sayfanızda başvuru formuyla birlikte görünür.'],
      team: ['Ekibinizi ekleyin', 'Kişileri ekleyin ve 2earl hesaplarına bağlayın.'],
      share: ['Kariyer sayfanızı paylaşın', 'Adayların başvurduğu sayfa.'],
      settings: [
        'Ayarları gözden geçirin',
        'Adaylara cevap süresi, kör değerlendirme ve saklama süresi.',
      ],
    },
    done: 'Tamamlandı',
    doneCount: (done, total) => `${total} adımdan ${done} tanesi tamam`,
  },
  createSelf: 'Kendi kaydımı oluştur',
  createSelfLede:
    'Bu kurumda sizin için bir İK kaydı yok. Oluşturursanız izin isteyebilir ve size verilen sözleri burada görürsünüz.',
  replyPreview: 'Adaya gidecek metni görün',
  personalNote: 'Kişisel bir not ekleyin (isteğe bağlı)',
  sendReply: 'Gönder',
  editJob: 'İlanı düzenle',
  blindReview: 'Kör değerlendirme: ilk aşamalarda adayın adı ve iletişim bilgisi gizlenir',
  skip: 'İçeriğe geç',
  importTitle: 'CSV ile toplu ekle',
  importHint:
    'Excel ya da Google E-Tablolar’da “CSV” olarak kaydedip içeriğini yapıştırın. İlk satır sütun adlarıdır; “ad soyad”, “e-posta” ve “başlangıç” gerekir. Var olan e-postalar atlanır.',
  importExample:
    'ad soyad;e-posta;unvan;birim;başlangıç;çalışma şekli;yönetici e-postası\nAyşe Kaya;ayse@ornek.com;Tasarımcı;Tasarım;01.12.2026;tam zamanlı;mehmet@ornek.com',
  importSubmit: 'İçe aktar',
  importField: 'CSV içeriği',
};

const WORKSPACE_EN: WorkspaceText = {
  menu: 'Menu',
  groups: { me: 'Me', org: 'Organization', admin: 'Administration' },
  nav: {
    today: 'Today',
    me: 'My record',
    jobs: 'Hiring',
    people: 'People',
    leave: 'Time off',
    payroll: 'Payroll',
    report: 'Promise report',
    settings: 'Settings',
    audit: 'Audit log',
  },
  signedInAs: 'Signed in as',
  todayLede: 'What waits for you and what the organization has promised, side by side.',
  waitingForYou: 'Waiting for you',
  nothingWaiting: 'Nothing is waiting for you right now.',
  leaveToDecide: (name) => `${name} asks for leave`,
  checkinOwed: (name, milestone) => `${milestone} check-in with ${name}`,
  candidateWaiting: (name, job) => `${name} awaits an answer · ${job}`,
  dueBy: (date) => `by ${date}`,
  lateSince: (date) => `late since ${date}`,
  covenantToAccept: 'Read and accept your Amanah covenant',
  checkinToAnswer: 'Write your own answer to a check-in',
  counselToRead: 'Read the counsel written for you',
  whatWeOwe: 'What the organization has promised',
  whatWeOweLede:
    'These numbers score no one: they show what the organization still owes its candidates and people.',
  answersOwed: 'Candidates awaiting an answer',
  answersLate: (n) => (n ? `${n} past the deadline` : 'all on time'),
  checkinsOwed: 'Check-ins owed',
  covenantsOpen: 'Covenants the organization hasn’t accepted',
  leavePending: 'Leave awaiting a decision',
  awayToday: 'Away today',
  nobodyAway: 'Nobody is away today.',
  newJoiners: 'New joiners',
  startsOn: (date) => `starts ${date}`,
  promiseOrg: 'Organization',
  promisePerson: 'Person',
  hiringLede: 'Open roles and candidates. Overdue answers always come first.',
  activeCandidates: (n) => `${n} in process`,
  openBoard: 'Open candidates',
  applied: (date) => `applied ${date}`,
  answerBy: (date) => `answer by ${date}`,
  candidate: 'Candidate',
  application: 'Application',
  messages: 'Written to the candidate',
  noMessages: 'Nothing written yet.',
  touchpoints: 'Touchpoint notes',
  mirror: 'Shura mirror',
  mirrorLede: 'Reviewers’ observations side by side. No score: the decision is people’s, in shura.',
  hire: 'Hire',
  hireLede: 'The person is added to People with onboarding tasks.',
  erase: 'Erase the candidate’s data',
  eraseConfirm:
    'The candidate, with their reviews and notes, will be deleted for good. This can’t be undone. Continue?',
  statusPageNote: 'The candidate reads what you write on their own application page.',
  peopleLede: 'Everyone on the team. Open a person for their profile, onboarding and trust ledger.',
  search: 'Search name, title or department',
  noDepartment: 'No department',
  leaveLede:
    'Team calendar and leave awaiting a decision. Eids and public holidays never count as leave.',
  teamCalendar: 'Team calendar',
  prevMonth: '← Previous month',
  nextMonth: 'Next month →',
  legendAway: 'Away',
  legendPending: 'Awaiting approval',
  legendHoliday: 'Holiday',
  legendWeekend: 'Weekend',
  toDecide: 'To decide',
  settingsLede: 'The organization’s HR settings. Every change is written to the audit log.',
  responseDays: 'Answer candidates within this many days (1–30)',
  blindDefault: 'Blind review for new openings: names and contacts hidden in the first stages',
  retentionDays: 'Keep concluded applications this many days (30–3650)',
  holidays: 'Upcoming holidays',
  addHoliday: 'Add a holiday',
  holidayName: 'Name',
  holidayDate: 'Date',
  holidayKind: 'Kind',
  holidayKinds: { religious_eid: 'Eid', national: 'Public holiday', company: 'Company holiday' },
  auditLede: 'Every action leaves a chained entry with no personal data.',
  chainOk: (n) => `Chain intact: ${n} entries verified.`,
  chainBroken: 'Chain broken: entries have been changed.',
  careersPage: 'Careers page',
  openings: 'Openings',
  answerDue: 'Answer due',
  auditCols: { date: 'Date', action: 'Action', target: 'Subject', actor: 'By' },
  report: {
    lede: (days) =>
      `How well the organization kept its promises over the last ${days} days. Counted for the organization only; nobody is ranked or scored.`,
    candidatesHeading: 'To candidates',
    answeredInTime: (sla) => `Applications answered within ${sla} days`,
    medianAnswer: 'Time to first answer (median)',
    waitingPastSla: 'Applicants waiting past the deadline now',
    closures: 'Closed applicants told so in writing',
    peopleHeading: 'To people',
    checkinsOnTime: '30/60/90-day check-ins held within a week',
    promisesKeptSaid: 'Check-ins where the person said “the organization kept its word”',
    covenantsMutual: 'Covenants acknowledged by both sides',
    leaveHeading: 'To people asking for time off',
    leaveInTime: (days) => `Leave requests decided within ${days} days`,
    medianDecide: 'Time to a decision (median)',
    waitingTooLong: (days) => `Requests waiting longer than ${days} days`,
    days: (n) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'day' : 'days'}`,
    outOf: (kept, of) => `${kept} of ${of} promises`,
    nothingToKeep: 'No promises due in this period',
    howCounted:
      'How it counts: promises not yet due are left out; a promise past due and not kept counts as missed.',
  },
  ai: {
    badge: 'AI draft',
    jobAdTitle: 'Draft the posting with AI',
    jobAdLede:
      'The role, team and location come from the form. Write what matters to the team; the draft lands in “Description” for you to edit.',
    jobAdNotes: 'Team notes (the heart of the work, expectations, what you offer)',
    jobAdSubmit: 'Write a draft',
    inclusiveTitle: 'Inclusive language check',
    inclusiveLede:
      'Shows wording that may turn people away unfairly (gender, age, needless demands) and fairer alternatives.',
    inclusiveSubmit: 'Check the posting',
    kitTitle: 'Interview guide',
    kitLede:
      'The same job-related questions and written criteria for every candidate. Judging and deciding stay with the interviewers.',
    kitSubmit: 'Prepare a guide',
    noteTitle: 'Write the note with AI',
    noteLede:
      'Say briefly what you want to tell them. The candidate’s name, contact details and application are not sent.',
    noteInput: 'What you want to say',
    noteSubmit: 'Draft the note',
    askTitle: 'Ask HR',
    askLede:
      'Ask about leave types, holidays, your own balance and how these pages work. Nobody else’s record is used; answers are written by AI, so check with your manager when it matters.',
    askInput: 'Your question',
    askSubmit: 'Ask',
    toneTitle: 'Improve the counsel',
    toneLede:
      'Makes your draft more specific, kind and free of labels; the meaning stays yours. The person’s name is not sent; don’t write other names.',
    toneInput: 'Your draft',
    toneSubmit: 'Rewrite',
    result: 'Suggestion (you can edit it)',
    settingsTitle: 'AI help',
    settingsLede:
      'When on, posting drafts, the inclusive language check, interview guides, candidate note drafts, “Ask HR” and counsel help are available. The text written for the task is sent to Anthropic’s Claude service with emails, phone numbers, links, IBANs and the person’s name removed, and is processed in the USA. Anthropic does not use it to train models. Only counts of use are kept here.',
    settingsNever:
      'AI never rejects, ranks or scores a candidate; applications, interview notes and trust records are never sent to it. A person reads, edits and sends every draft.',
    on: 'On',
    off: 'Off',
    turnOn: 'Turn AI help on',
    turnOff: 'Turn off',
    confirmOn:
      'Turn AI help on? Text written for it will be processed in the USA with personal details removed.',
    notConfigured: 'The service key isn’t set yet; AI help won’t work even when on.',
    usage: (n) => `${n.toLocaleString('en-GB')} ${n === 1 ? 'request' : 'requests'} this month`,
  },
  criteria: 'Review criteria (one per line)',
  criteriaHint:
    'Every interviewer rates these on the evidence they saw. Write only job-related criteria; at most 8.',
  criteriaPlaceholder:
    'Care with the books\nKnowledge of tax rules\nClear communication with the team',
  interviewers: 'Interviewers',
  interviewer: 'Interviewer',
  addInterviewer: 'Add interviewer',
  removeInterviewer: 'Remove',
  noInterviewers: 'No interviewers named yet.',
  reviewed: 'reviewed',
  reviewWaiting: 'review waiting',
  independentNote:
    'Each interviewer writes their review without seeing the others’, so the first opinion heard doesn’t become everyone’s.',
  reviewsHidden: (n) =>
    `${n} ${n === 1 ? 'review is' : 'reviews are'} in. They appear once you write yours.`,
  rateCriteria: 'Criteria (on the evidence you saw; leave blank if unsure)',
  ratings: ['No evidence', 'Some', 'Meets', 'Strong evidence'],
  spreadTitle: 'How the views spread',
  publishPromises:
    'Show candidates our answer track record on the careers pages (from 5 applications up; no personal data)',
  hireWithoutOffer: 'Hire directly, without an offer',
  reviewOwed: (job) => `Your interview review is waiting · ${job}`,
  independentShort: 'Before seeing the others, on the role’s criteria',
  ledgerEmpty:
    'Your covenant, 30/60/90-day check-ins and counsel conversations appear here. Nothing yet; when your manager writes one, you read and answer it here.',
  hireWithoutOfferHint:
    'A written offer is the recommended way: the candidate reads the pay and promises and accepts them. Hiring directly, pay is set separately.',
  hiringManager: 'Hiring manager (also gets late answers in the morning email)',
  hiringManagerIs: (name) => `Hiring manager: ${name}`,
  exportAll: 'Download all data (JSON)',
  exportAllLede:
    'Every record the organization keeps in HR (people, hiring, leave, trust records, pay, the audit log) in one machine-readable file. No lock-in: take it and leave whenever you like.',
  digest: {
    heading: 'Morning email',
    lede: 'On weekday mornings, one email about promises that wait for a step from you that day (candidates past their answer deadline, leave to decide, check-ins coming up). Nothing waiting, nothing sent.',
    on: 'On',
    off: 'Off',
    turnOn: 'Turn on',
    turnOff: 'Turn off',
  },
  calendar: {
    heading: 'Add to your calendar',
    lede: 'See your time off, who on your team is away (name only, never why) and public holidays in Google Calendar, Outlook or Apple Calendar. The link is yours alone; don’t share it.',
    create: 'Create calendar link',
    replace: 'Create a new link',
    stop: 'Turn the link off',
    activeSince: (date) =>
      `You have a link (created ${date}). We show it only when it is created; if you lost it, make a new one and the old one stops working.`,
    created:
      'Your link is ready. Copy it and add it to your calendar with “subscribe from URL”; it won’t be shown again.',
    copyHint: 'Calendar link',
    open: 'Open in your calendar app',
    stopped: 'The link is off.',
    confirmStop: 'Turn the link off? Calendars using it stop updating.',
    name: (org) => `${org} · HR`,
    myLeave: (type) => `Time off: ${type}`,
    pending: ' (awaiting approval)',
    away: (name) => `${name} is away`,
  },
  roles: { owner: 'Owner', admin: 'Admin', member: 'Member', auditor: 'Auditor' },
  hrOn: 'HR on',
  hrOff: 'HR not set up yet',
  chooseLede: 'Your organizations in 2earl Login. Those with HR come first.',
  setupWill: [
    'HR is set up for your organization; 2earl Login still decides who sees what.',
    'The Eid and public holiday calendar and a 14-day annual leave type come ready.',
    'Your careers page opens at this address; it stays empty until you publish an opening.',
  ],
  setupAskAdmin:
    'HR isn’t set up for this organization yet. Its owner or an admin can set it up; ask them, or choose another organization.',
  you: 'You',
  start: {
    title: 'Getting started',
    lede: 'A few steps to start using HR. Finished ones are ticked.',
    steps: {
      self: [
        'Create your own record',
        'So you can request leave and see the promises made to you.',
      ],
      job: ['Write your first opening', 'Saved as a draft; nobody sees it until you publish.'],
      publish: ['Publish the opening', 'It appears on your careers page with an application form.'],
      team: ['Add your team', 'Add people and link their 2earl accounts.'],
      share: ['Share your careers page', 'Where candidates apply.'],
      settings: [
        'Review the settings',
        'Answer deadline for candidates, blind review and retention.',
      ],
    },
    done: 'Done',
    doneCount: (done, total) => `${done} of ${total} steps done`,
  },
  createSelf: 'Create my record',
  createSelfLede:
    'You have no HR record in this organization. Create one to request leave and see the promises made to you here.',
  replyPreview: 'See what the candidate will receive',
  personalNote: 'Add a personal note (optional)',
  sendReply: 'Send',
  editJob: 'Edit the opening',
  blindReview: 'Blind review: names and contacts hidden in the first stages',
  skip: 'Skip to content',
  importTitle: 'Add many from CSV',
  importHint:
    'Save as “CSV” from Excel or Google Sheets and paste the content. The first row names the columns; “full_name”, “email” and “start_date” are required. Existing emails are skipped.',
  importExample:
    'full_name,email,title,department,start_date,employment_type,manager_email\nAyşe Kaya,ayse@example.com,Designer,Design,2026-12-01,full_time,mehmet@example.com',
  importSubmit: 'Import',
  importField: 'CSV content',
};

export function workspaceText(lang: Lang): WorkspaceText {
  return lang === 'en' ? WORKSPACE_EN : WORKSPACE_TR;
}

/**
 * What a form says while it sends, after it succeeds, and when the API refuses (by error code,
 * with the field the message belongs beside). Read by `/assets/forms.js` from the page.
 */
export interface UiMessages {
  sending: string;
  saved: string;
  failed: string;
  offline: string;
  /** After an AI draft arrives in its field. */
  aiReady: string;
  confirmCancel: string;
  confirmProceed: string;
  copied: string;
  errors: Record<string, [string, ...string[]]>;
}

const UI_TR: UiMessages = {
  sending: 'Gönderiliyor…',
  saved: 'Kaydedildi.',
  failed: 'Olmadı. Lütfen tekrar deneyin.',
  offline: 'Sunucuya ulaşılamadı. Bağlantınızı kontrol edip tekrar deneyin.',
  aiReady: 'Taslak hazır. Okuyun, düzeltin; karar ve gönderim sizde.',
  confirmCancel: 'Vazgeç',
  confirmProceed: 'Devam et',
  copied: 'Bağlantı kopyalandı.',
  errors: {
    ai_off: ['Yapay zekâ yardımı bu kurumda kapalı. Bir yönetici Ayarlar’dan açabilir.'],
    ai_unavailable: ['Yapay zekâ yardımına şu an ulaşılamıyor. Biraz sonra tekrar deneyin.'],
    ai_rate_limited: ['Yapay zekâ yardımı için bu saatlik sınıra ulaşıldı. Biraz sonra deneyin.'],
    invalid_question: ['Sorunuzu yazın.', 'question'],
    invalid_text: ['Önce en az birkaç cümle yazın.', 'text'],
    invalid_kind: ['Mesaj türünü seçin.', 'kind'],
    invalid_end_date: ['Son çalışma gününü seçin.', 'end_date'],
    invalid_hiring_manager: ['İşe alım sorumlusunu ekipten seçin.', 'hiring_manager_id'],
    invalid_criteria: ['Her satıra bir ölçüt yazın (2–80 karakter).', 'criteria'],
    too_many_criteria: ['En fazla 8 ölçüt yazın.', 'criteria'],
    invalid_ratings: ['Ölçüt puanları 1 ile 4 arasında olmalı.'],
    invalid_interviewer: ['Görüşmeciyi ekipten seçin.', 'person_id'],
    name_looks_like_address: ['Kurum adı bir web adresi gibi olamaz.', 'name'],
    slug_taken: ['Bu kariyer adresi alınmış; başka bir adres seçin.', 'slug'],
    code_wrong: ['Kod yanlış. Tekrar deneyin.', 'code'],
    code_expired: ['Kodun süresi doldu ya da deneme hakkı bitti. Yeni kod isteyin.', 'code'],
    too_many_setups: ['Bugün çok fazla kurulum denendi. Yarın tekrar deneyin.'],
    too_many_sends: ['Çok fazla kod istendi. Bilgileri değiştirip yeniden başlayın.'],
    not_org_admin: ['Bu kurumda İK’yı yalnızca sahibi ya da yöneticisi kurabilir.'],
    org_not_customer: ['Bu bir 2earl ekip grubu; İK için yeni bir kurum oluşturun.'],
    login_refused: ['2earl Login kurumu oluşturamadı. Biraz sonra tekrar deneyin.'],
    offer_start_in_past: ['Başlama tarihi bugünden önce olamaz.', 'start_date'],
    invalid_expiry: ['Yanıt süresi 3 ile 30 gün arasında olmalı.', 'expires_in_days'],
    invalid_promises: ['Sözler en fazla 3000 karakter olabilir.', 'promises'],
    offer_open: ['Yanıt bekleyen bir teklif var; yenisi için önce onu geri çekin.'],
    offer_closed: ['Bu teklif artık yanıtlanamıyor.'],
    not_ready_for_offer: ['Teklif, görüşme aşamasındaki adaylara gönderilir.'],
    end_before_start: ['Son gün, işe başlama tarihinden önce olamaz.', 'end_date'],
    invalid_leaving_reason: ['Bir neden türü seçin.', 'reason'],
    invalid_name: ['Ad 2 ile 120 karakter arasında olmalı.', 'full_name', 'name'],
    invalid_email: ['Geçerli bir e-posta adresi yazın.', 'email'],
    invalid_start_date: ['Başlangıç tarihini seçin.', 'start_date'],
    invalid_dates: ['Bitiş tarihi başlangıçtan önce olamaz.', 'end_date', 'start_date'],
    invalid_days: ['Bu tarihler arasında iş günü yok (hafta sonu ya da tatil).', 'end_date'],
    invalid_date: ['Tarihi seçin.', 'date'],
    invalid_title: ['Pozisyon adı 2 ile 140 karakter arasında olmalı.', 'title'],
    invalid_department: ['Birim 2 ile 80 karakter arasında olmalı.', 'department'],
    invalid_location: ['Konum 2 ile 120 karakter arasında olmalı.', 'location'],
    invalid_description: ['Açıklama en az 10 karakter olmalı.', 'description'],
    invalid_slug: ['Adres yalnızca küçük harf, rakam ve tire içerebilir.', 'slug'],
    invalid_annual_days: ['Gün sayısı 0 ile 365 arasında olmalı.', 'annual_days'],
    invalid_monthly_amount: ['Tutarı en fazla iki ondalıkla yazın.', 'monthly_amount'],
    invalid_payment_day: ['Ödeme günü 1 ile 28 arasında olmalı.', 'payment_day'],
    invalid_effective_from: ['Geçerlilik tarihini seçin.', 'effective_from'],
    invalid_score: ['Puan 1 ile 5 arasında olmalı.', 'score'],
    invalid_period: ['Dönemi yazın (ör. 2026-H2).', 'period'],
    invalid_quwwah_growth: ['Bu alan en az 5 karakter olmalı.', 'quwwah_growth'],
    invalid_amanah_stewardship: ['Bu alan en az 5 karakter olmalı.', 'amanah_stewardship'],
    invalid_role_stewardship: ['Bu alan en az 5 karakter olmalı.', 'role_stewardship'],
    invalid_working_norms: ['Bu alan en az 5 karakter olmalı.', 'working_norms'],
    invalid_org_commitments: ['Bu alan en az 5 karakter olmalı.', 'org_commitments'],
    invalid_org_kept_promises: ['Bir seçenek işaretleyin.', 'org_kept_promises'],
    consent_required: ['Devam etmek için onay kutusunu işaretleyin.', 'consent'],
    too_many_applications: [
      'Kısa sürede çok fazla başvuru gönderildi. Bir saat sonra tekrar deneyin.',
    ],
    user_already_linked: ['Bu 2earl hesabı başka bir kişiye bağlı.', 'user_id'],
    invalid_manager: ['Yönetici bu kurumdan biri olmalı ve kişinin kendisi olamaz.', 'manager_id'],
    person_already_exists: ['Bu e-posta adresiyle bir kişi zaten var.', 'email'],
    org_already_exists: ['Bu kurum ya da kariyer sayfası adresi zaten kullanılıyor.', 'slug'],
    hr_suspended: ['Bu kurumda İK askıya alınmış.'],
    step_up_required: ['Bunun için iki adımlı doğrulamayla yeniden giriş yapın.'],
    forbidden: ['Bunu yapma yetkiniz yok.'],
    own_leave: ['Kendi izninizi siz onaylayamazsınız.'],
    not_their_manager: ['Bu izne kişinin yöneticisi ya da İK karar verir.'],
    not_your_leave: ['Yalnızca kendi izninizi isteyebilir ya da geri çekebilirsiniz.'],
    own_ledger: ['Kendiniz için kayıt yazamazsınız.'],
    not_this_party: ['Bunu kişinin kendisi yapar.'],
    not_ready_to_hire: ['İşe alım görüşme ya da teklif aşamasından sonra yapılır.'],
    invalid_stage_transition: ['Aday bu aşamaya buradan geçemez.'],
    leave_request_not_pending: ['Bu talep artık beklemede değil.'],
    leave_request_already_decided: ['Bu talebe zaten karar verilmiş.'],
    policy_not_found: ['İzin türünü seçin.', 'policy_id'],
    auth_unavailable: ['2earl Login şu anda yanıt vermiyor. Birazdan tekrar deneyin.'],
    invalid_csrf: ['Oturumunuz yenilendi. Sayfayı yenileyip tekrar deneyin.'],
    unauthorized: ['Oturumunuz kapanmış. Yeniden giriş yapın.'],
    empty_import: ['Dosyada başlık satırı ve en az bir kişi olmalı.', 'csv'],
    too_many_rows: ['Bir seferde en fazla 500 kişi eklenebilir.', 'csv'],
    missing_columns: [
      'İlk satırda en az “ad soyad”, “e-posta” ve “başlangıç” sütunları olmalı.',
      'csv',
    ],
    duplicate_in_file: ['Bu e-posta dosyada daha önce geçiyor.'],
    already_exists: ['Bu e-postayla bir kişi zaten var.'],
    manager_not_found: ['Yönetici e-postası ekipte bulunamadı; kişi yöneticisiz eklendi.'],
    invalid_employment_type: [
      'Çalışma şekli tanınmadı (tam zamanlı, yarı zamanlı, sözleşmeli, stajyer).',
    ],
  },
};

const UI_EN: UiMessages = {
  sending: 'Sending…',
  saved: 'Saved.',
  failed: 'That didn’t work. Please try again.',
  offline: 'The server couldn’t be reached. Check your connection and try again.',
  aiReady: 'Draft ready. Read it and edit it; the decision and sending stay with you.',
  confirmCancel: 'Cancel',
  confirmProceed: 'Continue',
  copied: 'Link copied.',
  errors: {
    ai_off: ['AI help is off for this organization. An admin can turn it on in Settings.'],
    ai_unavailable: ['AI help can’t be reached right now. Please try again shortly.'],
    ai_rate_limited: ['The hourly limit for AI help is reached. Please try again later.'],
    invalid_question: ['Write your question.', 'question'],
    invalid_text: ['Write at least a few sentences first.', 'text'],
    invalid_kind: ['Choose the kind of message.', 'kind'],
    invalid_end_date: ['Choose the last working day.', 'end_date'],
    invalid_hiring_manager: ['Choose the hiring manager from the team.', 'hiring_manager_id'],
    invalid_criteria: ['Write one criterion per line (2–80 characters).', 'criteria'],
    too_many_criteria: ['Write at most 8 criteria.', 'criteria'],
    invalid_ratings: ['Criterion ratings are from 1 to 4.'],
    invalid_interviewer: ['Choose the interviewer from the team.', 'person_id'],
    name_looks_like_address: ['The name can’t look like a web address.', 'name'],
    slug_taken: ['This careers address is taken; choose another.', 'slug'],
    code_wrong: ['The code is wrong. Try again.', 'code'],
    code_expired: ['The code expired or too many tries were made. Ask for a new one.', 'code'],
    too_many_setups: ['Too many setups were tried today. Try again tomorrow.'],
    too_many_sends: ['Too many codes were asked for. Change the details and start again.'],
    not_org_admin: ['Only the organization’s owner or an admin can set HR up for it.'],
    org_not_customer: ['This is a 2earl team; create a new organization for HR.'],
    login_refused: ['2earl Login couldn’t create the organization. Please try again shortly.'],
    offer_start_in_past: ['The start date can’t be in the past.', 'start_date'],
    invalid_expiry: ['The time to answer is 3 to 30 days.', 'expires_in_days'],
    invalid_promises: ['Promises can be at most 3000 characters.', 'promises'],
    offer_open: ['An offer awaits an answer; withdraw it before sending a new one.'],
    offer_closed: ['This offer can no longer be answered.'],
    not_ready_for_offer: ['Offers go to candidates at the interview stage.'],
    end_before_start: ['The last day can’t be before the start date.', 'end_date'],
    invalid_leaving_reason: ['Choose a reason.', 'reason'],
    invalid_name: ['The name must be 2 to 120 characters.', 'full_name', 'name'],
    invalid_email: ['Enter a valid email address.', 'email'],
    invalid_start_date: ['Choose the start date.', 'start_date'],
    invalid_dates: ['The end date can’t be before the start.', 'end_date', 'start_date'],
    invalid_days: [
      'There are no working days between these dates (weekend or holiday).',
      'end_date',
    ],
    invalid_date: ['Choose the date.', 'date'],
    invalid_title: ['The role title must be 2 to 140 characters.', 'title'],
    invalid_department: ['The department must be 2 to 80 characters.', 'department'],
    invalid_location: ['The location must be 2 to 120 characters.', 'location'],
    invalid_description: ['The description must be at least 10 characters.', 'description'],
    invalid_slug: ['Use only lowercase letters, digits and dashes.', 'slug'],
    invalid_annual_days: ['Days must be between 0 and 365.', 'annual_days'],
    invalid_monthly_amount: ['Write the amount with at most two decimals.', 'monthly_amount'],
    invalid_payment_day: ['The payment day must be between 1 and 28.', 'payment_day'],
    invalid_effective_from: ['Choose the date it takes effect.', 'effective_from'],
    invalid_score: ['The score must be between 1 and 5.', 'score'],
    invalid_period: ['Write the period (e.g. 2026-H2).', 'period'],
    invalid_quwwah_growth: ['This needs at least 5 characters.', 'quwwah_growth'],
    invalid_amanah_stewardship: ['This needs at least 5 characters.', 'amanah_stewardship'],
    invalid_role_stewardship: ['This needs at least 5 characters.', 'role_stewardship'],
    invalid_working_norms: ['This needs at least 5 characters.', 'working_norms'],
    invalid_org_commitments: ['This needs at least 5 characters.', 'org_commitments'],
    invalid_org_kept_promises: ['Choose one.', 'org_kept_promises'],
    consent_required: ['Tick the consent box to continue.', 'consent'],
    too_many_applications: ['Too many applications in a short time. Try again in an hour.'],
    user_already_linked: ['This 2earl account is linked to someone else.', 'user_id'],
    invalid_manager: ['The manager must be someone else in this organization.', 'manager_id'],
    person_already_exists: ['Someone with this email already exists.', 'email'],
    org_already_exists: ['This organization or careers address is already in use.', 'slug'],
    hr_suspended: ['HR is suspended for this organization.'],
    step_up_required: ['Sign in again with a second factor for this.'],
    forbidden: ['You’re not allowed to do this.'],
    own_leave: ['You can’t approve your own leave.'],
    not_their_manager: ['This leave is decided by the person’s manager or HR.'],
    not_your_leave: ['You can only request or withdraw your own leave.'],
    own_ledger: ['You can’t write a record about yourself.'],
    not_this_party: ['Only the person themself can do this.'],
    not_ready_to_hire: ['Hiring comes after an interview or an offer.'],
    invalid_stage_transition: ['The candidate can’t move to that stage from here.'],
    leave_request_not_pending: ['This request is no longer pending.'],
    leave_request_already_decided: ['This request has already been decided.'],
    policy_not_found: ['Choose the leave type.', 'policy_id'],
    auth_unavailable: ['2earl Login isn’t answering. Try again shortly.'],
    invalid_csrf: ['Your session was renewed. Reload the page and try again.'],
    unauthorized: ['Your session has ended. Sign in again.'],
    empty_import: ['The file needs a header row and at least one person.', 'csv'],
    too_many_rows: ['At most 500 people can be added at once.', 'csv'],
    missing_columns: [
      'The first row needs at least “full_name”, “email” and “start_date” columns.',
      'csv',
    ],
    duplicate_in_file: ['This email appears earlier in the file.'],
    already_exists: ['Someone with this email already exists.'],
    manager_not_found: ['The manager’s email isn’t in the team; the person was added without one.'],
    invalid_employment_type: [
      'Employment type not recognised (full_time, part_time, contractor, intern).',
    ],
  },
};

export function uiMessages(lang: Lang): UiMessages {
  return lang === 'en' ? UI_EN : UI_TR;
}

/** What an import of people from CSV says when it is done (WP-27). */
export function importSummary(
  lang: Lang,
  imported: number,
  problems: readonly { line: number; error: string }[],
): string {
  const errors = uiMessages(lang).errors;
  const why = (code: string) => errors[code]?.[0] ?? code;
  const head =
    lang === 'en'
      ? `${imported} ${imported === 1 ? 'person' : 'people'} added.`
      : `${imported} kişi eklendi.`;
  if (!problems.length) return head;
  const lines = problems
    .slice(0, 8)
    .map((p) =>
      lang === 'en' ? `line ${p.line}: ${why(p.error)}` : `satır ${p.line}: ${why(p.error)}`,
    )
    .join(' · ');
  const more = problems.length > 8 ? ` (+${problems.length - 8})` : '';
  return lang === 'en'
    ? `${head} Not imported — ${lines}${more}`
    : `${head} Eklenmeyenler — ${lines}${more}`;
}

/** Email from hr.2earl.com: to candidates (receipt, replies) and to people (leave). */
export interface MailText {
  footer: (org: string) => string;
  /** When replies reach the organization's verified HR contact. */
  footerReply: (org: string) => string;
  appliedSubject: (org: string, job: string) => string;
  appliedBody: (job: string, answerBy: string) => string[];
  statusLink: string;
  replyFooter: string;
  leaveDecidedSubject: (approved: boolean) => string;
  leaveDecidedBody: (approved: boolean, from: string, to: string) => string[];
  leaveRequestedSubject: (name: string) => string;
  leaveRequestedBody: (name: string, from: string, to: string) => string[];
  open: string;
  interviewSubject: (job: string) => string;
  interviewBody: (job: string) => string[];
  digestSubject: (n: number) => string;
  digestIntro: string;
  digestItem: (item: import('./domain/digest').DigestItem, date: (iso: string) => string) => string;
  digestOptOut: string;
}

const MILESTONE_TR: Record<string, string> = {
  day_30: '30. gün',
  day_60: '60. gün',
  day_90: '90. gün',
};
const MILESTONE_EN: Record<string, string> = {
  day_30: 'day-30',
  day_60: 'day-60',
  day_90: 'day-90',
};

const MAIL_TR: MailText = {
  footerReply: (org) =>
    `Bu e-posta ${org} adına 2earl HR (hr.2earl.com) tarafından gönderildi. Yanıtınız doğrudan ${org} ekibine ulaşır.`,
  footer: (org) =>
    `Bu e-posta ${org} adına 2earl HR (hr.2earl.com) tarafından gönderildi. Bu adrese gelen yanıtlar okunmaz.`,
  appliedSubject: (org, job) => `${org}: “${job}” başvurunuz alındı`,
  appliedBody: (job, answerBy) => [
    `“${job}” pozisyonuna başvurduğunuz için teşekkür ederiz.`,
    `Başvurunuzu bir insan okuyacak ve en geç ${answerBy} tarihine kadar size yazacak. Hiçbir başvuru yapay zekâ ile elenmez.`,
    'Aşağıdaki bağlantı size özeldir: yazılanların hepsini orada okuyabilir, başvurunuzu geri çekebilir ya da verilerinizi silebilirsiniz. Lütfen paylaşmayın.',
  ],
  statusLink: 'Başvuru durumunuz',
  replyFooter:
    'Size yazılanların hepsini ve başvurunuzu geri çekme ya da silme seçeneklerini, başvururken aldığınız e-postadaki kişisel bağlantıda bulabilirsiniz.',
  leaveDecidedSubject: (approved) =>
    approved ? 'İzin talebiniz onaylandı' : 'İzin talebiniz onaylanmadı',
  leaveDecidedBody: (approved, from, to) => [
    approved
      ? `${from} – ${to} izin talebiniz onaylandı. İyi dinlenmeler.`
      : `${from} – ${to} izin talebiniz onaylanmadı. Nedenini ve başka bir tarihi yöneticinizle konuşabilirsiniz.`,
  ],
  leaveRequestedSubject: (name) => `${name} izin istedi`,
  leaveRequestedBody: (name, from, to) => [
    `${name}, ${from} – ${to} için izin istedi. Söz karnesinde izinlerin 3 gün içinde karara bağlanması bekleniyor.`,
  ],
  open: 'İK’da aç',
  interviewSubject: (job) => `“${job}” için bir görüşme değerlendirmesi sizi bekliyor`,
  interviewBody: (job) => [
    `“${job}” pozisyonundaki bir adayla görüşmeniz ve değerlendirmenizi yazmanız istendi.`,
    'Değerlendirmenizi, diğerlerininkini görmeden, işin ölçütlerine ve gördüğünüz kanıta göre yazın; diğerleri ancak siz yazdıktan sonra görünür.',
  ],
  digestSubject: (n) => `Bugün sizi bekleyen ${n} söz`,
  digestIntro: 'Başkalarına verilmiş ve bugün sizden bir adım bekleyen sözler:',
  digestItem: (item, date) => {
    switch (item.kind) {
      case 'late_candidates':
        return `“${item.job}”: ${item.count} aday yanıt süresini geçti.`;
      case 'leave_to_decide':
        return `${item.name} izin talebinize karar bekliyor.`;
      case 'checkin_due':
        return `${item.name} ile ${MILESTONE_TR[item.milestone] ?? item.milestone} görüşmesi ${item.late ? `${date(item.due)} tarihinde yapılmalıydı` : `${date(item.due)} tarihinde`}.`;
      case 'covenant_to_accept':
        return 'Emanet sözleşmenizi okuyup kabul etmeniz bekleniyor.';
      case 'covenant_for_report':
        return `${item.name} için emanet sözleşmesini sizin de kabul etmeniz bekleniyor.`;
      case 'review_due':
        return `“${item.job}”: ${item.count} görüşme değerlendirmeniz bekleniyor.`;
    }
  },
  digestOptOut: 'Bu e-postaları “Kaydım” sayfasından kapatabilirsiniz.',
};

const MAIL_EN: MailText = {
  footerReply: (org) =>
    `Sent on behalf of ${org} by 2earl HR (hr.2earl.com). Your reply reaches the ${org} team directly.`,
  footer: (org) =>
    `Sent on behalf of ${org} by 2earl HR (hr.2earl.com). Replies to this address are not read.`,
  appliedSubject: (org, job) => `${org}: your application for “${job}” is in`,
  appliedBody: (job, answerBy) => [
    `Thank you for applying for “${job}”.`,
    `A person will read your application and write to you by ${answerBy} at the latest. No application is screened out by AI.`,
    'The link below is yours alone: read everything written to you, withdraw your application or erase your data there. Please don’t share it.',
  ],
  statusLink: 'Your application status',
  replyFooter:
    'Everything written to you, and the options to withdraw or erase your application, are on the personal link in the email you received when you applied.',
  leaveDecidedSubject: (approved) =>
    approved ? 'Your time off is approved' : 'Your time off was not approved',
  leaveDecidedBody: (approved, from, to) => [
    approved
      ? `Your time off from ${from} to ${to} is approved. Rest well.`
      : `Your time off from ${from} to ${to} was not approved. You can talk the reason and another date through with your manager.`,
  ],
  leaveRequestedSubject: (name) => `${name} asked for time off`,
  leaveRequestedBody: (name, from, to) => [
    `${name} asked for time off from ${from} to ${to}. The promise report expects leave to be decided within 3 days.`,
  ],
  open: 'Open in HR',
  interviewSubject: (job) => `An interview review for “${job}” waits for you`,
  interviewBody: (job) => [
    `You’ve been asked to interview a candidate for “${job}” and write your review.`,
    'Write it on the evidence for the role’s criteria, before seeing anyone else’s; the others appear once yours is in.',
  ],
  digestSubject: (n) => `${n} ${n === 1 ? 'promise waits' : 'promises wait'} for you today`,
  digestIntro: 'Promises made to others that wait for a step from you today:',
  digestItem: (item, date) => {
    switch (item.kind) {
      case 'late_candidates':
        return `“${item.job}”: ${item.count} ${item.count === 1 ? 'candidate is' : 'candidates are'} past the answer deadline.`;
      case 'leave_to_decide':
        return `${item.name}’s time off waits for your decision.`;
      case 'checkin_due':
        return `The ${MILESTONE_EN[item.milestone] ?? item.milestone} check-in with ${item.name} ${item.late ? `was due on ${date(item.due)}` : `is due on ${date(item.due)}`}.`;
      case 'covenant_to_accept':
        return 'Your covenant waits for you to read and accept it.';
      case 'covenant_for_report':
        return `${item.name}’s covenant waits for your acceptance too.`;
      case 'review_due':
        return `“${item.job}”: ${item.count} interview ${item.count === 1 ? 'review waits' : 'reviews wait'} for you.`;
    }
  },
  digestOptOut: 'You can turn these emails off on “My record”.',
};

export function mailText(lang: Lang): MailText {
  return lang === 'en' ? MAIL_EN : MAIL_TR;
}

/** The privacy notice (/privacy): KVKK md. 10 aydınlatma and GDPR Art. 13–14. */
export interface PrivacyText {
  title: string;
  updated: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
}

const PRIVACY_TR: PrivacyText = {
  title: 'Gizlilik ve aydınlatma metni',
  updated: 'Son güncelleme: 5 Aralık 2026',
  sections: [
    {
      heading: 'Kim sorumlu',
      paragraphs: [
        'hr.2earl.com’u 2earl işletir. Bir kuruma başvurduğunuzda ya da bir kurumda çalıştığınızda verilerinizin sorumlusu (veri sorumlusu) o kurumdur; 2earl verileri o kurum adına ve onun talimatıyla işler (veri işleyen).',
        'Sorularınız için önce ilgili kuruma, ulaşamazsanız information@2earl.com adresine yazabilirsiniz.',
      ],
    },
    {
      heading: 'Hangi veriler, neden',
      paragraphs: [
        'Adaylar: adınız, e-postanız, isteğe bağlı telefonunuz ve bağlantılarınız, “önce tanışalım” notunuz, size yazılan mesajlar, kurumun başvurunuz hakkındaki değerlendirmeleri ve size yapılan yazılı teklif (ücret, başlama tarihi, sözler) ile yanıtınız. Amaç, başvurunuzu bir insanın değerlendirmesi ve size zamanında yanıt verilmesidir (açık rızanız ve sözleşme öncesi adımlar; KVKK md. 5/1, 5/2-c; GDPR md. 6/1-a, 6/1-b).',
        'Çalışanlar: kayıt bilgileriniz, izinleriniz, emanet sözleşmeleri, 30/60/90. gün görüşmeleri, nasihat kayıtları ve (yalnızca yetkili yöneticilerin görebildiği) ücret bilgisi. Amaç, iş ilişkisinin yürütülmesi ve yasal yükümlülüklerdir (KVKK md. 5/2-a, c, ç; GDPR md. 6/1-b, 6/1-c).',
        'Klavye, ekran, kamera, konum ya da “verimlilik puanı” gibi izleme verileri hiçbir zaman toplanmaz. Hiçbir başvuru yapay zekâ ile elenmez ya da sıralanmaz.',
      ],
    },
    {
      heading: 'Nerede saklanır, kimlerle paylaşılır',
      paragraphs: [
        'Veriler Cloudflare’in Avrupa Birliği bölgesindeki veritabanında (D1, AB yargı alanı) tutulur. E-postalar Cloudflare Email Service ile noreply@2earl.com adresinden gönderilir. Giriş, login.2earl.com üzerinden yapılır.',
        'Yapay zekâ yardımı yalnızca kurum açarsa çalışır: o işe yazılan metin, e-posta, telefon, bağlantı, IBAN ve ilgili kişinin adı çıkarılarak Anthropic’in Claude hizmetine gönderilir ve ABD’de işlenir (yurt dışına aktarım; KVKK md. 9, GDPR md. 46 standart sözleşme hükümleri). Başvurular, değerlendirmeler ve güven kayıtları gönderilmez; Anthropic bu verileri model eğitiminde kullanmaz.',
        'Veriler satılmaz, kiralanmaz, reklam için kullanılmaz. Üçüncü taraf izleyici, reklam ya da yazı tipi yüklenmez.',
      ],
    },
    {
      heading: 'Ne kadar süre',
      paragraphs: [
        'Arşivlenen başvurular kurumun belirlediği saklama süresinden (varsayılan 365 gün) sonra silinir. Başvurunuzu durum sayfanızdan istediğiniz an silebilirsiniz. Çalışan kayıtları iş ilişkisi ve yasal saklama süreleri boyunca tutulur.',
      ],
    },
    {
      heading: 'Çerezler',
      paragraphs: [
        'Yalnızca zorunlu çerezler kullanılır: oturum, dil tercihi ve bir işlemden sonra gösterilen kısa not. Analitik ya da reklam çerezi yoktur.',
      ],
    },
    {
      heading: 'Haklarınız',
      paragraphs: [
        'KVKK md. 11 ve GDPR md. 15–22 kapsamında verilerinize erişme, düzeltilmesini, silinmesini, işlenmesinin kısıtlanmasını isteme, itiraz etme ve verilerinizi taşınabilir biçimde alma hakkınız vardır. Çalışanlar kendi kayıtlarını “Kaydım” sayfasından indirebilir; adaylar durum sayfalarından başvurularını silebilir.',
        'Başvurularınızı kuruma ya da information@2earl.com adresine iletebilirsiniz. Kişisel Verileri Koruma Kurulu’na ya da bulunduğunuz ülkenin veri koruma otoritesine şikâyette bulunma hakkınız saklıdır.',
      ],
    },
  ],
};

const PRIVACY_EN: PrivacyText = {
  title: 'Privacy notice',
  updated: 'Last updated: 5 December 2026',
  sections: [
    {
      heading: 'Who is responsible',
      paragraphs: [
        'hr.2earl.com is run by 2earl. When you apply to or work for an organization, that organization is the controller of your data; 2earl processes it on the organization’s behalf and instructions (processor).',
        'For questions, write first to the organization; if you can’t reach them, to information@2earl.com.',
      ],
    },
    {
      heading: 'What data, and why',
      paragraphs: [
        'Candidates: your name, email, optional phone and links, your “meet first” note, messages written to you, the organization’s reviews of your application, and any written offer to you (pay, start date, promises) with your answer — so a person reviews your application and answers you in time (consent and steps before a contract; GDPR Art. 6(1)(a), 6(1)(b); KVKK art. 5).',
        'Employees: your record, leave, covenants, 30/60/90-day check-ins, counsel records and pay (visible only to authorised administrators) — to run the employment relationship and meet legal duties (GDPR Art. 6(1)(b), 6(1)(c); KVKK art. 5).',
        'No keystroke, screen, camera, location or “productivity score” data is ever collected. No application is screened out or ranked by AI.',
      ],
    },
    {
      heading: 'Where it is kept, who receives it',
      paragraphs: [
        'Data is kept in Cloudflare’s database in the European Union (D1, EU jurisdiction). Email is sent with Cloudflare Email Service from noreply@2earl.com. Sign-in happens at login.2earl.com.',
        'AI help works only if the organization turns it on: the text written for the task, with emails, phone numbers, links, IBANs and the person’s name removed, is sent to Anthropic’s Claude service and processed in the USA (a transfer outside the EU under GDPR Art. 46 standard contractual clauses; KVKK art. 9). Applications, reviews and trust records are never sent; Anthropic does not use the data to train models.',
        'Data is never sold, rented or used for advertising. No third-party trackers, ads or fonts are loaded.',
      ],
    },
    {
      heading: 'How long',
      paragraphs: [
        'Archived applications are deleted after the organization’s retention period (365 days by default). You can erase your application from your status page at any time. Employee records are kept for the employment and the legal retention periods.',
      ],
    },
    {
      heading: 'Cookies',
      paragraphs: [
        'Only necessary cookies: your session, your language and a short note shown after an action. No analytics or advertising cookies.',
      ],
    },
    {
      heading: 'Your rights',
      paragraphs: [
        'Under GDPR Art. 15–22 and KVKK art. 11 you may access, correct and erase your data, restrict or object to its processing, and receive it in a portable form. Employees can download their own record from “My record”; candidates can erase their application from their status page.',
        'Send requests to the organization or to information@2earl.com. You may complain to your data protection authority or Turkey’s Personal Data Protection Board.',
      ],
    },
  ],
};

export function privacyText(lang: Lang): PrivacyText {
  return lang === 'en' ? PRIVACY_EN : PRIVACY_TR;
}

/** Written offers (WP-43): console, the candidate's offer page and the emails. */
export interface OfferText {
  heading: string;
  make: string;
  makeLede: string;
  startDate: string;
  employment: string;
  employmentTypes: Record<string, string>;
  monthly: string;
  currency: string;
  paymentDay: string;
  expiresIn: string;
  promises: string;
  promisesHint: string;
  send: string;
  confirmSend: string;
  statuses: Record<string, string>;
  expiresOn: (date: string) => string;
  withdraw: string;
  withdrawNote: string;
  confirmWithdraw: string;
  openOfferExists: string;
  pageTitle: (org: string) => string;
  pageLede: (job: string) => string;
  rows: {
    job: string;
    start: string;
    employment: string;
    pay: string;
    paymentDay: string;
    expires: string;
  };
  payLine: (amount: string) => string;
  paymentDayLine: (day: number) => string;
  promisesHeading: string;
  accept: string;
  confirmAccept: string;
  decline: string;
  declineNote: string;
  accepted: string;
  declined: string;
  closed: string;
  mailSubject: (org: string, job: string) => string;
  mailBody: (job: string, expires: string) => string[];
  mailOpen: string;
  mailWithdrawnSubject: (org: string) => string;
  mailWithdrawnBody: (job: string, note: string) => string[];
  mailAnsweredSubject: (accepted: boolean, job: string) => string;
  mailAnsweredBody: (accepted: boolean, job: string, note: string) => string[];
  accepted_message: string;
  declined_message: string;
}

const OFFER_TR: OfferText = {
  heading: 'Teklif',
  make: 'Yazılı teklif hazırla',
  makeLede:
    'Teklif yazılı olarak adaya gider; aday tamamını okuyup kendisi kabul ya da ret eder. Kabulde kaydı, ücret koşulları ve işe başlama görevleri kendiliğinden oluşur.',
  startDate: 'İşe başlama tarihi',
  employment: 'Çalışma şekli',
  employmentTypes: {
    full_time: 'Tam zamanlı',
    part_time: 'Yarı zamanlı',
    contractor: 'Sözleşmeli',
    intern: 'Stajyer',
  },
  monthly: 'Aylık brüt ücret',
  currency: 'Para birimi',
  paymentDay: 'Ödeme günü (ayın)',
  expiresIn: 'Yanıt süresi (gün, 3–30)',
  promises: 'Kurumun sözleri',
  promisesHint:
    'Çalışma düzeni, destek, gelişim, izin… Yalnızca tutabileceğiniz sözleri yazın; bunlar teklifin parçasıdır.',
  send: 'Teklifi gönder',
  confirmSend:
    'Teklif adaya gönderilsin mi? Gönderildikten sonra değiştirilemez; gerekirse geri çekip yenisini gönderirsiniz.',
  statuses: {
    sent: 'Yanıt bekleniyor',
    accepted: 'Kabul edildi',
    declined: 'Reddedildi',
    withdrawn: 'Geri çekildi',
    expired: 'Süresi doldu',
  },
  expiresOn: (date) => `Son yanıt günü: ${date}`,
  withdraw: 'Teklifi geri çek',
  withdrawNote: 'Adaya not (nedenini dürüstçe ve nazikçe)',
  confirmWithdraw: 'Teklif geri çekilsin mi? Adaya e-postayla bildirilir.',
  openOfferExists: 'Yanıt bekleyen bir teklif var; yenisi için önce onu geri çekin.',
  pageTitle: (org) => `${org} — teklif`,
  pageLede: (job) =>
    `“${job}” için size yazılı teklifimiz. Lütfen tamamını okuyun; kararınız sizindir.`,
  rows: {
    job: 'Pozisyon',
    start: 'İşe başlama',
    employment: 'Çalışma şekli',
    pay: 'Aylık brüt ücret',
    paymentDay: 'Ödeme',
    expires: 'Son yanıt günü',
  },
  payLine: (amount) => amount,
  paymentDayLine: (day) => `Her ayın ${day}. günü`,
  promisesHeading: 'Size sözlerimiz',
  accept: 'Teklifi kabul ediyorum',
  confirmAccept: 'Teklifi kabul ediyor musunuz? Kabulünüz kuruma iletilir ve kaydınız açılır.',
  decline: 'Teşekkürler, kabul etmiyorum',
  declineNote: 'İsterseniz kısa bir not (zorunlu değil)',
  accepted:
    'Teklifi kabul ettiniz. Hoş geldiniz; kurum sizinle işe başlama günü için iletişime geçecek.',
  declined: 'Teklifi kabul etmediğinizi kuruma ilettik. Zaman ayırdığınız için teşekkür ederiz.',
  closed: 'Bu teklif artık yanıtlanamıyor.',
  mailSubject: (org, job) => `${org}: “${job}” için yazılı teklif`,
  mailBody: (job, expires) => [
    `“${job}” için size yazılı bir teklif hazırladık. Ücret, başlama tarihi ve size sözlerimiz aşağıdaki bağlantıda.`,
    `Lütfen ${expires} tarihine kadar yanıtlayın. Bağlantı size özeldir; paylaşmayın.`,
  ],
  mailOpen: 'Teklifi oku',
  mailWithdrawnSubject: (org) => `${org}: teklif geri çekildi`,
  mailWithdrawnBody: (job, note) => [
    `“${job}” için size gönderdiğimiz teklifi geri çektik. Bunu bildirmek bizim sorumluluğumuz.`,
    ...(note ? [note] : []),
  ],
  mailAnsweredSubject: (accepted, job) =>
    accepted ? `“${job}” teklifi kabul edildi` : `“${job}” teklifi kabul edilmedi`,
  mailAnsweredBody: (accepted, job, note) => [
    accepted
      ? `“${job}” için gönderilen teklif kabul edildi. Kişinin kaydı, ücret koşulları ve işe başlama görevleri oluşturuldu.`
      : `“${job}” için gönderilen teklif kabul edilmedi.`,
    ...(note ? [`Adayın notu: ${note}`] : []),
  ],
  accepted_message: 'Teklif kabul edildi.',
  declined_message: 'Yanıtınız iletildi.',
};

const OFFER_EN: OfferText = {
  heading: 'Offer',
  make: 'Prepare a written offer',
  makeLede:
    'The offer goes to the candidate in writing; they read all of it and accept or decline it themselves. On acceptance their record, pay terms and onboarding are created.',
  startDate: 'Start date',
  employment: 'Way of working',
  employmentTypes: {
    full_time: 'Full-time',
    part_time: 'Part-time',
    contractor: 'Contractor',
    intern: 'Intern',
  },
  monthly: 'Monthly gross pay',
  currency: 'Currency',
  paymentDay: 'Payment day (of the month)',
  expiresIn: 'Time to answer (days, 3–30)',
  promises: 'What the organization promises',
  promisesHint:
    'Working hours, support, growth, leave… Write only promises you will keep; they are part of the offer.',
  send: 'Send the offer',
  confirmSend:
    'Send the offer to the candidate? It can’t be changed once sent; if needed, withdraw it and send a new one.',
  statuses: {
    sent: 'Awaiting an answer',
    accepted: 'Accepted',
    declined: 'Declined',
    withdrawn: 'Withdrawn',
    expired: 'Expired',
  },
  expiresOn: (date) => `Answer by: ${date}`,
  withdraw: 'Withdraw the offer',
  withdrawNote: 'A note to the candidate (the reason, honestly and kindly)',
  confirmWithdraw: 'Withdraw the offer? The candidate is told by email.',
  openOfferExists: 'An offer awaits an answer; withdraw it before sending a new one.',
  pageTitle: (org) => `${org} — offer`,
  pageLede: (job) =>
    `Our written offer to you for “${job}”. Please read all of it; the decision is yours.`,
  rows: {
    job: 'Role',
    start: 'Start date',
    employment: 'Way of working',
    pay: 'Monthly gross pay',
    paymentDay: 'Paid',
    expires: 'Answer by',
  },
  payLine: (amount) => amount,
  paymentDayLine: (day) => `On day ${day} of each month`,
  promisesHeading: 'What we promise you',
  accept: 'I accept the offer',
  confirmAccept:
    'Accept the offer? Your acceptance is sent to the organization and your record is opened.',
  decline: 'Thank you, I decline',
  declineNote: 'A short note if you like (optional)',
  accepted:
    'You accepted the offer. Welcome; the organization will be in touch about your first day.',
  declined: 'We told the organization you declined. Thank you for your time.',
  closed: 'This offer can no longer be answered.',
  mailSubject: (org, job) => `${org}: a written offer for “${job}”`,
  mailBody: (job, expires) => [
    `We’ve prepared a written offer for you for “${job}”. The pay, the start date and what we promise you are at the link below.`,
    `Please answer by ${expires}. The link is yours alone; please don’t share it.`,
  ],
  mailOpen: 'Read the offer',
  mailWithdrawnSubject: (org) => `${org}: offer withdrawn`,
  mailWithdrawnBody: (job, note) => [
    `We have withdrawn the offer we sent you for “${job}”. Telling you is our responsibility.`,
    ...(note ? [note] : []),
  ],
  mailAnsweredSubject: (accepted, job) =>
    accepted ? `The offer for “${job}” was accepted` : `The offer for “${job}” was declined`,
  mailAnsweredBody: (accepted, job, note) => [
    accepted
      ? `The offer sent for “${job}” was accepted. The person’s record, pay terms and onboarding were created.`
      : `The offer sent for “${job}” was declined.`,
    ...(note ? [`The candidate’s note: ${note}`] : []),
  ],
  accepted_message: 'The offer was accepted.',
  declined_message: 'Your answer was sent.',
};

export function offerText(lang: Lang): OfferText {
  return lang === 'en' ? OFFER_EN : OFFER_TR;
}

/** Setting HR up with a verified email (WP-44). */
export interface OnboardingText {
  newTitle: string;
  newLede: string;
  newWill: string[];
  name: string;
  nameHint: string;
  slug: string;
  slugHint: string;
  email: string;
  emailHint: string;
  sendCode: string;
  verifyTitle: string;
  verifyLede: (masked: string) => string;
  code: string;
  verify: string;
  resend: string;
  resent: string;
  changeDetails: string;
  existingLede: (name: string) => string;
  teamNote: string;
  createNew: string;
  createNewLede: string;
  mailSubject: string;
  mailBody: (code: string, name: string) => string[];
  done: string;
}

const ONBOARDING_TR: OnboardingText = {
  newTitle: 'Yeni bir kurum için İK kurun',
  newLede:
    'Kurumunuza istediğiniz adı verin. 2earl Login’de bu adın sonuna “· HR” eklenmiş bir kurum açılır; siz sahibi olursunuz. Aynı adlı başka kurumlar sorun olmaz.',
  newWill: [
    'E-posta adresinize gelen kodla adresinizi doğrularsınız.',
    'Bayram ve resmî tatil takvimi ile 14 günlük yıllık izin türü hazır gelir.',
    'Kariyer sayfanız seçtiğiniz adreste açılır; ilan yayımlayana kadar boş görünür.',
  ],
  name: 'Kurumun adı',
  nameHint: 'Örnek: Bereket Yazılım. En fazla 55 karakter; web adresi olamaz.',
  slug: 'Kariyer sayfası adresi',
  slugHint: 'Küçük harf, rakam ve tire. hr.2earl.com/careers/… olarak görünür.',
  email: 'İK iletişim e-postası',
  emailHint:
    'Doğrulama kodu buraya gelir. Adaylar e-postalarımızı yanıtladığında yanıt bu adrese ulaşır.',
  sendCode: 'Doğrulama kodu gönder',
  verifyTitle: 'E-postanızı doğrulayın',
  verifyLede: (masked) => `${masked} adresine 6 haneli bir kod gönderdik. Kod 15 dakika geçerli.`,
  code: 'Doğrulama kodu',
  verify: 'Doğrula ve İK’yı kur',
  resend: 'Kodu yeniden gönder',
  resent: 'Yeni kod gönderildi.',
  changeDetails: 'Bilgileri değiştir',
  existingLede: (name) =>
    `“${name}” için İK’yı kuruyorsunuz. Önce İK iletişim e-postanızı doğrulayın.`,
  teamNote: '2earl ekip grubu; İK yalnızca kurumlar için kurulur.',
  createNew: 'Yeni kurum oluştur',
  createNewLede: 'İK’yı yeni bir kurum için, istediğiniz adla kurun.',
  mailSubject: '2earl İK doğrulama kodunuz',
  mailBody: (code, name) => [
    `“${name}” için 2earl İK’yı kurmak üzere doğrulama kodunuz: ${code}`,
    'Kod 15 dakika geçerlidir. Bu isteği siz yapmadıysanız bu e-postayı yok sayın; hiçbir şey kurulmaz.',
  ],
  done: 'İK kuruldu. Hoş geldiniz.',
};

const ONBOARDING_EN: OnboardingText = {
  newTitle: 'Set HR up for a new organization',
  newLede:
    'Give your organization any name. An organization with “· HR” after the name is made in 2earl Login, with you as its owner. Other organizations with the same name are no problem.',
  newWill: [
    'You confirm your email address with a code sent to it.',
    'The holiday calendar and a 14-day annual leave type come ready.',
    'Your careers page opens at the address you choose; it stays empty until you publish.',
  ],
  name: 'Organization name',
  nameHint: 'For example: Bereket Software. Up to 55 characters; not a web address.',
  slug: 'Careers page address',
  slugHint: 'Lowercase letters, digits and dashes. Shown as hr.2earl.com/careers/….',
  email: 'HR contact email',
  emailHint:
    'The code is sent here. When candidates reply to our emails, their replies reach this address.',
  sendCode: 'Send the code',
  verifyTitle: 'Confirm your email',
  verifyLede: (masked) => `We sent a 6-digit code to ${masked}. It is valid for 15 minutes.`,
  code: 'Code',
  verify: 'Confirm and set HR up',
  resend: 'Send a new code',
  resent: 'A new code was sent.',
  changeDetails: 'Change the details',
  existingLede: (name) =>
    `You are setting HR up for “${name}”. First confirm the HR contact email.`,
  teamNote: 'A 2earl team; HR is set up for organizations only.',
  createNew: 'Create a new organization',
  createNewLede: 'Set HR up for a new organization, with any name.',
  mailSubject: 'Your 2earl HR code',
  mailBody: (code, name) => [
    `Your code to set 2earl HR up for “${name}”: ${code}`,
    'It is valid for 15 minutes. If you didn’t ask for this, ignore this email; nothing is set up.',
  ],
  done: 'HR is set up. Welcome.',
};

export function onboardingText(lang: Lang): OnboardingText {
  return lang === 'en' ? ONBOARDING_EN : ONBOARDING_TR;
}

/** Terms of service (`/terms`), grounded in 2earl HR's hard limits and halal commerce. */
export interface TermsText {
  title: string;
  updated: string;
  sections: readonly { heading: string; paragraphs: readonly string[] }[];
}

const TERMS_TR: TermsText = {
  title: 'Kullanım koşulları',
  updated: 'Son güncelleme: 17 Aralık 2026',
  sections: [
    {
      heading: '1. Hizmetin kapsamı',
      paragraphs: [
        '2earl İK (hr.2earl.com), kurumların işe alım, ekip rehberi, izin, karşılıklı emanet sözleşmeleri, istişare görüşmeleri ve bordro özetlerini yönetmesi için sunulan bir hizmettir.',
        'Hizmeti bir kurum adına açtığınızda o kurumu temsil yetkiniz olduğunu beyan edersiniz. Oturum ve yetki yönetimi 2earl Login (login.2earl.com) üzerinden yürütülür.',
      ],
    },
    {
      heading: '2. Değişmez ilkelerimiz',
      paragraphs: [
        'Gözetleme yok: 2earl İK hiçbir zaman tuş kaydı, ekran görüntüsü, kamera izleme, konum takibi ya da otomatik “verimlilik puanı” sunmaz.',
        'İnsan sorumluluğu: İşe alım, reddetme, terfi ve işten ayrılma kararları her zaman sorumlu bir insan tarafından verilir. Yapay zekâ yardımı (Hikmat Assist) yalnızca kurum yöneticisinin açık izniyle çalışır ve yalnızca taslak üretir; hiçbir aday otomatik olarak reddedilmez.',
      ],
    },
    {
      heading: '3. Veri mülkiyeti, AB barındırma ve kilitlenme olmaması',
      paragraphs: [
        'Kurumunuzun ve çalışanlarınızın verileri size aittir. Verileriniz hiçbir zaman satılmaz, kiralanmaz ya da üçüncü taraflarla pazarlama amacıyla paylaşılmaz.',
        'Veritabanı Avrupa Birliği bölgesinde barındırılır. Kurum yöneticileri tüm kurum verilerini, çalışanlar ise kendi kayıtlarının tamamını istedikleri zaman makinece okunabilir JSON biçiminde indirebilir.',
      ],
    },
    {
      heading: '4. Adil ticaret ve şeffaflık',
      paragraphs: [
        'Karanlık tasarım, gizli otomatik yenileme tuzağı ya da bileşik gecikme faizi (riba) uygulanmaz. Koşullarda önemli bir değişiklik yapıldığında kurum iletişim adresine önceden haber verilir.',
      ],
    },
    {
      heading: '5. Sorumluluk ve iletişim',
      paragraphs: [
        'Kurumlar, yerel iş hukuku (ör. 4857 sayılı İş Kanunu) ve kişisel verilerin korunması (KVKK / GDPR) yükümlülüklerinin kendi veri sorumlusu sıfatlarıyla yerine getirilmesinden sorumludur. Bordro özetleri bilgilendirme ve hazırlık amaçlıdır; yasal beyannameler mali müşaviriniz tarafından doğrulanmalıdır.',
        'Sorularınız için information@2earl.com adresine yazabilirsiniz.',
      ],
    },
  ],
};

const TERMS_EN: TermsText = {
  title: 'Terms of service',
  updated: 'Last updated: 17 December 2026',
  sections: [
    {
      heading: '1. Scope of service',
      paragraphs: [
        '2earl HR (hr.2earl.com) provides recruiting, people directory, leave management, mutual amanah covenants, shura check-ins, and payroll summaries for organizations.',
        'By enabling 2earl HR for an organization, you confirm that you are authorized to act on its behalf. Sign-in and access control are handled through 2earl Login (login.2earl.com).',
      ],
    },
    {
      heading: '2. Inviolable boundaries',
      paragraphs: [
        'No surveillance: 2earl HR will never collect or offer keystroke logging, screen or webcam capture, location tracking, or automated “productivity scores”.',
        'Human accountability: Hiring, rejection, promotion, and offboarding decisions always rest with an accountable human. Optional AI drafting (Hikmat Assist) is off by default and only drafts text for human review; no candidate is ever auto-rejected.',
      ],
    },
    {
      heading: '3. Data ownership, EU hosting, and zero lock-in',
      paragraphs: [
        'Your organization and your people own their data. We never sell, rent, or broker candidate or employee records.',
        'All primary records are hosted in the European Union. Organization admins can export the entire organization, and every person can download their own full record in machine-readable JSON at any time.',
      ],
    },
    {
      heading: '4. Fair and transparent commerce',
      paragraphs: [
        'We do not use dark patterns, deceptive renewal traps, or compounding late fees (riba). Any material change to these terms is announced in advance to each organization’s verified contact email.',
      ],
    },
    {
      heading: '5. Responsibility and contact',
      paragraphs: [
        'Each organization remains the data controller for its own candidates and employees and is responsible for compliance with applicable labor and privacy law (GDPR / KVKK). Payroll summaries assist preparation and should be verified by your accountant before statutory filings.',
        'Questions? Write to information@2earl.com.',
      ],
    },
  ],
};

export function termsText(lang: Lang): TermsText {
  return lang === 'en' ? TERMS_EN : TERMS_TR;
}

/** Read-only interactive careers showcase (`/demo`) so visitors can experience Meet First without signing in. */
export interface DemoRole {
  slug: string;
  title: string;
  department: string;
  location: string;
  remote: 'remote' | 'hybrid' | 'onsite';
  employment: 'full_time' | 'part_time' | 'contract' | 'intern';
  summary: string;
  description: string;
  requirements: string;
  valuesPrompt: string;
}

export interface DemoText {
  banner: string;
  bannerCta: string;
  orgName: string;
  subtitle: string;
  slaDays: number;
  trackPercent: number;
  trackSettled: number;
  trackWindow: number;
  trackMedian: string;
  sampleFormNotice: string;
  roles: readonly DemoRole[];
}

const DEMO_TR: DemoText = {
  banner:
    'Bu sayfa 2earl İK’nın herkese açık kariyer ve “Önce Tanışalım” deneyiminin örnek önizlemesidir.',
  bannerCta: 'Kendi kariyer sayfanı kur',
  orgName: 'Bereket Yazılım (Örnek)',
  subtitle:
    'Önce tanışalım — özgeçmişten önce çalışma biçiminizi ve sizi heyecanlandıran konuları dinliyoruz.',
  slaDays: 7,
  trackPercent: 96,
  trackSettled: 28,
  trackWindow: 180,
  trackMedian: '2 gün',
  sampleFormNotice:
    'Örnek önizleme: Bu form gönderilmez. Kendi kurumunuzu kurduğunuzda adaylar gerçek başvuru gönderip özel durum bağlantısı alır.',
  roles: [
    {
      slug: 'kidemli-urun-tasarimcisi',
      title: 'Kıdemli Ürün Tasarımcısı',
      department: 'Tasarım',
      location: 'İstanbul / Türkiye',
      remote: 'hybrid',
      employment: 'full_time',
      summary:
        'İnsan odaklı, sade ve erişilebilir arayüzler tasarlamak; kullanıcı araştırmasından tasarım sistemine sorumluluk almak.',
      description:
        'Ekiplerin her gün güvenle kullandığı sade arayüzler tasarlıyoruz.\n\n- Karmaşık iş akışlarını anlaşılır adımlara dönüştürmek\n- Mühendislik ekibiyle yan yana çalışarak erişilebilir bileşenler geliştirmek\n- Kullanıcı görüşmelerinden çıkan bulguları ürün kararlarına taşımak',
      requirements:
        '- Web ürünleri ve tasarım sistemleri konusunda en az 4 yıl deneyim\n- WCAG erişilebilirlik ve tipografi temellerine hâkimiyet\n- Açık, yazılı iletişim ve istişare kültürüne yatkınlık',
      valuesPrompt:
        'Bir tasarımda sadelik uğruna vazgeçtiğiniz ya da kullanıcıyı korumak için savunduğunuz bir kararı kısaca anlatır mısınız?',
    },
    {
      slug: 'backend-muhendisi',
      title: 'Backend Mühendisi (TypeScript)',
      department: 'Mühendislik',
      location: 'Avrupa / Uzaktan',
      remote: 'remote',
      employment: 'full_time',
      summary: 'Güvenilir, hızlı ve veri mahremiyetini merkeze alan dağıtık servisler geliştirmek.',
      description:
        'AB bölgesinde çalışan, düşük gecikmeli ve güvenli API’ler geliştiriyoruz.\n\n- Saf TypeScript alan mantığı ve katı tip güvenliği\n- Çok kiracılı veri izolasyonu ve denetim zincirleri\n- Kapsamlı otomatik testlerle güvenli dağıtım',
      requirements:
        '- TypeScript veya benzeri tip güvenli dillerle üretim deneyimi\n- İlişkisel veritabanı tasarımı ve yetkilendirme temelleri\n- Sadelik, okunabilirlik ve güvenlik refleksi',
      valuesPrompt:
        'Üretimde karşılaştığınız zor bir hatayı nasıl teşhis ettiniz ve ekiple nasıl paylaştınız?',
    },
    {
      slug: 'insan-ve-kultur-sorumlusu',
      title: 'İnsan ve Kültür Sorumlusu',
      department: 'İnsan Kaynakları',
      location: 'Ankara / Türkiye',
      remote: 'hybrid',
      employment: 'full_time',
      summary:
        'Aday deneyimini, 30/60/90 günlük istişareleri ve adil izin süreçlerini emanet bilinciyle yürütmek.',
      description:
        'İşe alımdan ekibe katılıma kadar her temas noktasında saygılı ve açık bir iletişim kuruyoruz.\n\n- Her başvuruya 7 gün içinde nazik ve net dönüş sağlanması\n- Yeni katılan arkadaşlarımızla 30, 60 ve 90. gün istişarelerinin yürütülmesi\n- İzin ve çalışma ilkelerinin adil biçimde güncel tutulması',
      requirements:
        '- İnsan kaynakları veya ekip operasyonlarında en az 3 yıl deneyim\n- Türk İş Kanunu ve KVKK süreçlerine aşinalık\n- Yazılı ve sözlü iletişimde özen, gizlilik ve nezaket',
      valuesPrompt: 'Olumsuz bir işe alım cevabını adayın onurunu koruyarak nasıl verirsiniz?',
    },
  ],
};

const DEMO_EN: DemoText = {
  banner:
    'This is a read-only preview of a public 2earl HR careers board and “Meet First” candidate experience.',
  bannerCta: 'Set up your own careers page',
  orgName: 'Bereket Software (Sample)',
  subtitle:
    'Meet first — before a CV, we want to hear how you work and what kind of craft excites you.',
  slaDays: 7,
  trackPercent: 96,
  trackSettled: 28,
  trackWindow: 180,
  trackMedian: '2 days',
  sampleFormNotice:
    'Read-only preview: submissions are disabled here. When you set up your own organization, candidates submit real applications and receive a private status link.',
  roles: [
    {
      slug: 'senior-product-designer',
      title: 'Senior Product Designer',
      department: 'Design',
      location: 'Istanbul / Remote',
      remote: 'hybrid',
      employment: 'full_time',
      summary:
        'Design calm, accessible interfaces and own the system from user interviews to shipped HTML/CSS.',
      description:
        'We design calm, trustworthy tools that teams rely on every day.\n\n- Turn complex operational workflows into clear, humane steps\n- Partner closely with engineers on accessible components and typography\n- Bring findings from real conversations into product decisions',
      requirements:
        '- 4+ years designing web products and design systems\n- Strong grasp of WCAG accessibility, spacing, and visual hierarchy\n- Clear written communication and comfort working in shura',
      valuesPrompt:
        'Tell us about a decision where you simplified a flow or stood up to protect the end user’s clarity.',
    },
    {
      slug: 'backend-engineer',
      title: 'Backend Engineer (TypeScript)',
      department: 'Engineering',
      location: 'Europe / Remote',
      remote: 'remote',
      employment: 'full_time',
      summary:
        'Build fast, privacy-first multi-tenant services hosted in the EU with strict correctness.',
      description:
        'We build low-latency, fail-closed APIs hosted in the European Union.\n\n- Pure TypeScript domain logic with strict type safety\n- Multi-tenant data isolation and tamper-evident audit chains\n- Thorough automated testing before every deploy',
      requirements:
        '- Production experience with TypeScript or another strongly typed language\n- Solid relational database modeling and authorization fundamentals\n- Care for simplicity, readability, and security',
      valuesPrompt:
        'How did you diagnose a tricky production issue and communicate what you learned with your team?',
    },
    {
      slug: 'people-operations-steward',
      title: 'People Operations Steward',
      department: 'People',
      location: 'Ankara / Hybrid',
      remote: 'hybrid',
      employment: 'full_time',
      summary:
        'Steward candidate care, 30/60/90-day shura check-ins, and fair leave policies with dignity.',
      description:
        'We keep every step from first application to onboarding clear, timely, and respectful.\n\n- Ensure every applicant receives a thoughtful reply within 7 days\n- Guide 30, 60, and 90-day mutual promise check-ins for new joiners\n- Keep leave policies and holiday calendars transparent and fair',
      requirements:
        '- 3+ years in people operations or recruiting\n- Familiarity with labor law and GDPR / KVKK privacy principles\n- Discretion, warmth, and precision in written communication',
      valuesPrompt:
        'How do you deliver a “no” to a candidate so they still leave with clarity and respect?',
    },
  ],
};

export function demoText(lang: Lang): DemoText {
  return lang === 'en' ? DEMO_EN : DEMO_TR;
}
