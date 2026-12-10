export type LanguageCode = 'en' | 'hi' | 'mr';
export type ThemePreference = 'light' | 'dark' | 'system';

export type PostSection =
  | 'latest_job'
  | 'result'
  | 'admit_card'
  | 'answer_key'
  | 'syllabus'
  | 'admission';

export type ExamCategory =
  | 'UPSC'
  | 'SSC'
  | 'Banking'
  | 'Railway'
  | 'Defence'
  | 'Teaching'
  | 'State PSC'
  | 'Police'
  | 'Medical'
  | 'Engineering';

export type QualificationLevel =
  | '10th Pass'
  | '12th Pass'
  | 'Graduate'
  | 'Post Graduate'
  | 'Diploma / ITI'
  | 'B.Tech / BE'
  | 'B.Ed / TET';

export type PostStatus = 'active' | 'closing_soon' | 'released' | 'archived';

export type ApplicationStage =
  | 'saved'
  | 'applied'
  | 'admit_card_downloaded'
  | 'exam_given'
  | 'selected'
  | 'closed';

export type StudyActivityType =
  | 'study'
  | 'mock_test'
  | 'application'
  | 'admit_card'
  | 'result_check';

export type NotificationType =
  | 'job'
  | 'result'
  | 'admit_card'
  | 'deadline'
  | 'answer_key';

export type ReportType =
  | 'vacancy_summary'
  | 'deadline_audit'
  | 'category_breakdown'
  | 'full_portal_snapshot';

export type ActiveTab =
  | 'portal'
  | 'private_jobs'
  | 'calendar'
  | 'dashboard'
  | 'analytics'
  | 'alerts'
  | 'admin';

export interface SarkariPost {
  id: string;
  title: string;
  titleHi: string;
  titleMr: string;
  organization: string;
  section: PostSection;
  category: ExamCategory;
  state: string;
  qualification: QualificationLevel;
  vacancies: number;
  ageLimit: string;
  applicationFee: string;
  salaryRange: string;
  payScale?: string;
  payLevel?: string;
  inHandEstimate?: string;
  startDate: string;
  lastDate: string;
  examDate: string;
  admitCardDate: string;
  applyUrl: string;
  admitCardUrl: string;
  notificationUrl: string;
  officialWebsite: string;
  summary: string;
  summaryHi: string;
  isNew: boolean;
  isFeatured: boolean;
  isPublic: boolean;
  status: PostStatus;
  viewCount: number;
  createdBy: string;
  createdAtMs: number;
  updatedAtMs: number;
  source?: 'firestore' | 'cached' | 'live_sync';
  sourcePageUrl?: string;
  importantLinks?: Array<{ label: string; url: string }>;
}

export interface LiveNotification {
  id: string;
  postId: string;
  title: string;
  titleHi: string;
  message: string;
  messageHi: string;
  type: NotificationType;
  priority: 'high' | 'normal';
  isPublic: boolean;
  createdBy: string;
  createdAtMs: number;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: LanguageCode;
  preferredTheme: ThemePreference;
  targetCategories: ExamCategory[];
  preferredState: string;
  alertsEnabled: boolean;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface SavedJob {
  id: string;
  userId: string;
  postId: string;
  postTitle: string;
  organization: string;
  section: PostSection;
  category: string;
  lastDate: string;
  stage: ApplicationStage;
  preparationProgress: number;
  notes: string;
  reminderDate: string;
  createdAtMs: number;
  updatedAtMs: number;
}

export interface StudyLog {
  id: string;
  userId: string;
  date: string;
  category: string;
  studyMinutes: number;
  mockScore: number;
  activityType: StudyActivityType;
  note: string;
  createdAtMs: number;
}

export interface AdminReport {
  id: string;
  title: string;
  reportType: ReportType;
  totalPosts: number;
  totalVacancies: number;
  activeJobsCount: number;
  resultsCount: number;
  admitCardsCount: number;
  generatedBy: string;
  generatedByEmail: string;
  notes: string;
  createdAtMs: number;
}

export type PushDeliveryMode = 'fcm_web_push' | 'realtime_browser_push';
export type PushPermissionState = 'granted' | 'default' | 'denied' | 'unsupported';

export interface PushSubscriptionRecord {
  id: string;
  userId: string;
  fcmToken: string;
  deliveryMode: PushDeliveryMode;
  enabled: boolean;
  categories: ExamCategory[];
  sections: PostSection[];
  deviceLabel: string;
  permission: PushPermissionState;
  createdAtMs: number;
  updatedAtMs: number;
}

export type ReminderStatus = 'scheduled' | 'sent' | 'paused' | 'cancelled';

export interface ScheduledExamReminder {
  id: string;
  userId: string;
  postId: string;
  examTitle: string;
  organization: string;
  examDateIso: string;
  examTime: string;
  leadHours: number;
  scheduledForMs: number;
  status: ReminderStatus;
  channel: PushDeliveryMode;
  sentAtMs: number;
  createdAtMs: number;
  updatedAtMs: number;
}

export const ALL_SECTIONS: PostSection[] = [
  'latest_job',
  'result',
  'admit_card',
  'answer_key',
  'syllabus',
  'admission',
];

export const ALL_CATEGORIES: ExamCategory[] = [
  'UPSC',
  'SSC',
  'Banking',
  'Railway',
  'Defence',
  'Teaching',
  'State PSC',
  'Police',
  'Medical',
  'Engineering',
];

export const ALL_QUALIFICATIONS: QualificationLevel[] = [
  '10th Pass',
  '12th Pass',
  'Graduate',
  'Post Graduate',
  'Diploma / ITI',
  'B.Tech / BE',
  'B.Ed / TET',
];

export const ALL_STATES: string[] = [
  'All India',
  'Uttar Pradesh',
  'Bihar',
  'Rajasthan',
  'Maharashtra',
  'Madhya Pradesh',
  'Delhi',
  'Haryana',
  'Gujarat',
  'West Bengal',
  'Tamil Nadu',
  'Karnataka',
];

export const VALID_ID_REGEX = /^[a-zA-Z0-9_-]+$/;
export const VALID_DATE_REGEX = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
export const VALID_HTTPS_REGEX = /^https:\/\/.*$/;

export function sanitizeId(raw: string, maxLen = 64): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function clampString(raw: string, maxLen: number): string {
  return (raw ?? '').trim().slice(0, maxLen);
}

export function sanitizeHttpsUrl(raw: string, maxLen = 300, fallback = ''): string {
  const trimmed = (raw ?? '').trim().slice(0, maxLen);
  if (!trimmed) return fallback;
  if (VALID_HTTPS_REGEX.test(trimmed)) return trimmed;
  if (trimmed.startsWith('http://')) {
    return `https://${trimmed.slice(7)}`.slice(0, maxLen);
  }
  return fallback;
}

export function clampInt(val: number, min: number, max: number): number {
  const rounded = Math.round(Number.isFinite(val) ? val : min);
  return Math.max(min, Math.min(max, rounded));
}
