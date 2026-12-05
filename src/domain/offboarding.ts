import type { PeopleEmploymentType } from './types';

/**
 * Leaving with dignity (WP-37): the last day, a reason category (never free text — it is not
 * the place for judgments), and the tasks that close the relationship well and lawfully in
 * Turkey (İş Kanunu md. 28, 59; SGK işten ayrılış bildirgesi).
 */
export const LEAVING_REASONS = [
  'resignation',
  'end_of_contract',
  'mutual_agreement',
  'dismissal',
  'retirement',
  'other',
] as const;
export type LeavingReason = (typeof LEAVING_REASONS)[number];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function validateOffboarding(
  raw: Record<string, unknown>,
  startDate: string,
): { ok: true; data: { end_date: string; reason: LeavingReason } } | { ok: false; error: string } {
  const end = typeof raw.end_date === 'string' ? raw.end_date.trim() : '';
  if (!DATE_RE.test(end) || Number.isNaN(Date.parse(`${end}T00:00:00Z`))) {
    return { ok: false, error: 'invalid_end_date' };
  }
  if (end < startDate) return { ok: false, error: 'end_before_start' };
  const reason = typeof raw.reason === 'string' ? raw.reason : '';
  if (!(LEAVING_REASONS as readonly string[]).includes(reason)) {
    return { ok: false, error: 'invalid_leaving_reason' };
  }
  return { ok: true, data: { end_date: end, reason: reason as LeavingReason } };
}

export interface OffboardingTaskTemplate {
  title: string;
  category: 'general' | 'it' | 'compliance' | 'team';
}

export function defaultOffboardingTasks(
  employmentType: PeopleEmploymentType,
): OffboardingTaskTemplate[] {
  const tasks: OffboardingTaskTemplate[] = [
    {
      title: 'Çıkış görüşmesi (şûrâ): kurum sözlerini tuttu mu, neyi daha iyi yapabiliriz?',
      category: 'team',
    },
    { title: 'İşlerin ve bilgilerin devri; teşekkür ve vedalaşma', category: 'team' },
    {
      title: 'Ekipmanın teslimi ve erişimlerin kapatılması (2earl Login üyeliği dahil)',
      category: 'it',
    },
  ];
  if (employmentType === 'contractor') {
    tasks.push({
      title: 'Son hizmet faturasının ve sözleşme kapanışının tamamlanması',
      category: 'compliance',
    });
  } else {
    tasks.push(
      {
        title:
          'Son ay ücreti, kullanılmamış yıllık izin ücreti (İş K. md. 59) ve varsa kıdem/ihbar hesabı',
        category: 'compliance',
      },
      {
        title: 'SGK işten ayrılış bildirgesi (ayrılıştan sonra 10 gün içinde)',
        category: 'compliance',
      },
      { title: 'Çalışma belgesinin verilmesi (İş K. md. 28)', category: 'compliance' },
    );
  }
  return tasks;
}
