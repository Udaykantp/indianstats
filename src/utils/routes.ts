import { ActiveTab, PostSection } from '../types/portal';

export const SECTION_PATHS: Record<PostSection | 'all', string> = {
  all: '/',
  latest_job: '/jobs',
  result: '/results',
  admit_card: '/admit-cards',
  answer_key: '/answer-keys',
  syllabus: '/syllabus',
  admission: '/admissions',
};

export const TAB_PATHS: Record<ActiveTab, string> = {
  portal: '/',
  private_jobs: '/private-jobs',
  calendar: '/exam-calendar',
  dashboard: '/dashboard',
  analytics: '/analytics',
  alerts: '/alerts',
  admin: '/admin',
};

export function getSectionFromPathname(pathname: string): PostSection | 'all' {
  switch (pathname) {
    case '/jobs':
      return 'latest_job';
    case '/results':
      return 'result';
    case '/admit-cards':
      return 'admit_card';
    case '/answer-keys':
      return 'answer_key';
    case '/syllabus':
      return 'syllabus';
    case '/admissions':
      return 'admission';
    default:
      return 'all';
  }
}

export function getActiveTabFromPathname(pathname: string): ActiveTab {
  if (pathname.startsWith('/private-jobs')) return 'private_jobs';
  if (pathname.startsWith('/exam-calendar')) return 'calendar';
  if (pathname.startsWith('/dashboard')) return 'dashboard';
  if (pathname.startsWith('/analytics')) return 'analytics';
  if (pathname.startsWith('/alerts')) return 'alerts';
  if (pathname.startsWith('/admin')) return 'admin';
  return 'portal';
}

export function getPostPath(postId: string, openAdmitCardTab = false): string {
  const base = `/post/${encodeURIComponent(postId)}`;
  return openAdmitCardTab ? `${base}?tab=admit_card` : base;
}

export function getPrivateJobPath(jobId: string): string {
  return `/private-jobs/${encodeURIComponent(jobId)}`;
}

export function isPrivateJobId(id: string): boolean {
  return id.startsWith('pj_');
}
