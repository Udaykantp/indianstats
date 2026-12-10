import {
  SarkariPost,
  SavedJob,
  ScheduledExamReminder,
  clampInt,
  sanitizeId,
} from '../types/portal';
import {
  CURATED_BOARD_MILESTONES,
  addDaysIso,
  formatReadableDate,
  getTodayIso,
  parseHumanScheduleDate,
  parseIsoDate,
} from './examCalendar';

export const DEFAULT_EXAM_TIME = '09:00';
export const DEFAULT_LEAD_HOURS = 24;
export const VALID_EXAM_TIME_REGEX = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
export const MIN_SCHEDULED_MS = 1700000000000;
export const MAX_SCHEDULED_MS = 4102444800000;

export interface ResolvedSavedExamDate {
  examDateIso: string;
  sourceLabel: string;
  isExact: boolean;
}

/**
 * Resolves the best known exam date (YYYY-MM-DD) for a saved job by checking:
 * 1. Curated official board exam calendar milestone linked to postId
 * 2. Live SarkariPost.examDate parsed into an ISO date
 * 3. User's custom savedJob.reminderDate (if valid ISO)
 * 4. Fallback to savedJob.lastDate or +14 days from today so user can refine immediately
 */
export function resolveExamDateForSavedJob(
  savedJob: SavedJob,
  livePost?: SarkariPost
): ResolvedSavedExamDate {
  // 1. Check confirmed board exam milestone for this post
  const curatedExam = CURATED_BOARD_MILESTONES.find(
    (m) => m.postId === savedJob.postId && m.type === 'exam_date'
  );
  if (curatedExam && parseIsoDate(curatedExam.date)) {
    return {
      examDateIso: curatedExam.date,
      sourceLabel:
        curatedExam.confidence === 'confirmed'
          ? 'Official Board Schedule'
          : 'Expected Exam Window',
      isExact: curatedExam.confidence === 'confirmed',
    };
  }

  // 2. Parse livePost.examDate
  if (livePost?.examDate) {
    const parsed = parseHumanScheduleDate(livePost.examDate, `${livePost.id}:exam`);
    if (parsed && parseIsoDate(parsed.date)) {
      return {
        examDateIso: parsed.date,
        sourceLabel: parsed.confidence === 'confirmed' ? 'Notice Exam Date' : 'Expected Exam Window',
        isExact: parsed.confidence === 'confirmed',
      };
    }
  }

  // 3. Check user-entered reminderDate on savedJob
  if (savedJob.reminderDate && parseIsoDate(savedJob.reminderDate)) {
    return {
      examDateIso: savedJob.reminderDate,
      sourceLabel: 'Saved Reminder Date',
      isExact: true,
    };
  }

  // 4. Fallback to lastDate if in future, else 14 days out
  const todayIso = getTodayIso();
  if (savedJob.lastDate && parseIsoDate(savedJob.lastDate) && savedJob.lastDate >= todayIso) {
    return {
      examDateIso: savedJob.lastDate,
      sourceLabel: 'Application Cutoff Date',
      isExact: false,
    };
  }

  return {
    examDateIso: addDaysIso(todayIso, 14),
    sourceLabel: 'Custom Exam Date (Editable)',
    isExact: false,
  };
}

export function sanitizeExamTime(raw: string): string {
  const trimmed = (raw ?? '').trim();
  return VALID_EXAM_TIME_REGEX.test(trimmed) ? trimmed : DEFAULT_EXAM_TIME;
}

export function computeExamStartMs(examDateIso: string, examTime = DEFAULT_EXAM_TIME): number {
  const parsed = parseIsoDate(examDateIso);
  const safeTime = sanitizeExamTime(examTime);
  const [hoursStr, minutesStr] = safeTime.split(':');
  const hours = Number(hoursStr);
  const minutes = Number(minutesStr);

  if (!parsed) {
    const fallback = new Date();
    fallback.setDate(fallback.getDate() + 7);
    fallback.setHours(9, 0, 0, 0);
    return fallback.getTime();
  }

  const dt = new Date(
    parsed.getFullYear(),
    parsed.getMonth(),
    parsed.getDate(),
    Number.isFinite(hours) ? hours : 9,
    Number.isFinite(minutes) ? minutes : 0,
    0,
    0
  );
  return dt.getTime();
}

export function computeScheduledTriggerMs(
  examDateIso: string,
  examTime = DEFAULT_EXAM_TIME,
  leadHours = DEFAULT_LEAD_HOURS
): number {
  const safeLead = clampInt(leadHours, 1, 168);
  const examMs = computeExamStartMs(examDateIso, examTime);
  const rawTrigger = examMs - safeLead * 60 * 60 * 1000;
  return clampInt(rawTrigger, MIN_SCHEDULED_MS, MAX_SCHEDULED_MS);
}

export function buildReminderDocId(postId: string): string {
  return sanitizeId(`rem24_${postId}`, 64);
}

export function isReminderDueNow(
  reminder: ScheduledExamReminder,
  nowMs = Date.now()
): boolean {
  if (reminder.status !== 'scheduled') return false;
  if (nowMs < reminder.scheduledForMs) return false;
  // Don't auto-fire reminders for exams that already ended more than 6 hours ago
  const examStartMs = computeExamStartMs(reminder.examDateIso, reminder.examTime);
  return nowMs <= examStartMs + 6 * 60 * 60 * 1000;
}

export function formatScheduledTriggerSummary(
  reminder: ScheduledExamReminder,
  nowMs = Date.now()
): string {
  if (reminder.status === 'sent') {
    if (reminder.sentAtMs > 0) {
      const sentDate = new Date(reminder.sentAtMs);
      return `Sent ${sentDate.toLocaleDateString('en-IN', {
        day: '2-digit',
        month: 'short',
      })} at ${sentDate.toLocaleTimeString('en-IN', {
        hour: '2-digit',
        minute: '2-digit',
      })}`;
    }
    return 'Push Delivered';
  }
  if (reminder.status === 'paused') return 'Paused';
  if (reminder.status === 'cancelled') return 'Cancelled';

  const diffMs = reminder.scheduledForMs - nowMs;
  if (diffMs <= 0) {
    const examMs = computeExamStartMs(reminder.examDateIso, reminder.examTime);
    if (nowMs > examMs + 6 * 60 * 60 * 1000) {
      return 'Exam Date Passed';
    }
    return 'Due Now — Dispatching';
  }

  const totalMinutes = Math.ceil(diffMs / 60000);
  if (totalMinutes < 60) {
    return `Fires in ${totalMinutes}m`;
  }
  const totalHours = Math.floor(totalMinutes / 60);
  const remMinutes = totalMinutes % 60;
  if (totalHours < 48) {
    return remMinutes > 0 ? `Fires in ${totalHours}h ${remMinutes}m` : `Fires in ${totalHours}h`;
  }
  const days = Math.floor(totalHours / 24);
  const remHours = totalHours % 24;
  return remHours > 0 ? `Fires in ${days}d ${remHours}h` : `Fires in ${days}d`;
}

export function formatTriggerDateTime(scheduledForMs: number): string {
  const dt = new Date(scheduledForMs);
  return `${dt.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })} · ${dt.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
  })}`;
}

export function getReminderTargetPath(postId: string, hasKnownPost = true): string {
  const clean = (postId || '').trim();
  if (!clean) return '/exam-calendar';
  if (clean.startsWith('pj_')) {
    return `/private-jobs/${encodeURIComponent(clean)}`;
  }
  if (clean.startsWith('cal_') || clean.startsWith('custom_') || !hasKnownPost) {
    return '/exam-calendar';
  }
  return `/post/${encodeURIComponent(clean)}?tab=admit_card`;
}

export function buildExamReminderPushPayload(reminder: ScheduledExamReminder): {
  title: string;
  body: string;
  url: string;
  tag: string;
} {
  const examDateText = formatReadableDate(reminder.examDateIso);
  const leadText =
    reminder.leadHours === 24
      ? '24h Exam Reminder'
      : reminder.leadHours === 48
        ? '48h Exam Reminder'
        : `${reminder.leadHours}h Exam Reminder`;

  return {
    title: `${leadText}: ${reminder.examTitle}`,
    body: `${reminder.organization} exam on ${examDateText} at ${reminder.examTime}. Keep your Admit Card, valid Photo ID, and reporting checklist ready.`,
    url: getReminderTargetPath(reminder.postId),
    tag: `exam-reminder-${reminder.id}`,
  };
}
