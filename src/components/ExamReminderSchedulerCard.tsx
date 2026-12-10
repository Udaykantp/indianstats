import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  Check,
  Clock,
  Pause,
  Play,
  Plus,
  Send,
  Trash2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { SarkariPost, ScheduledExamReminder } from '../types/portal';
import { formatReadableDate } from '../utils/examCalendar';
import {
  DEFAULT_EXAM_TIME,
  DEFAULT_LEAD_HOURS,
  buildReminderDocId,
  formatScheduledTriggerSummary,
  formatTriggerDateTime,
  getReminderTargetPath,
  resolveExamDateForSavedJob,
} from '../utils/examReminderScheduler';

interface ExamReminderSchedulerCardProps {
  /** Compact mode fits smoothly inside Dashboard or Alerts top section */
  variant?: 'full' | 'compact';
}

const LEAD_OPTIONS = [
  { hours: 24, label: '24 hours before (Recommended)' },
  { hours: 48, label: '48 hours before' },
  { hours: 12, label: '12 hours before' },
  { hours: 6, label: '6 hours before' },
];

export const ExamReminderSchedulerCard: React.FC<ExamReminderSchedulerCardProps> = ({
  variant = 'full',
}) => {
  const {
    posts,
    savedJobs,
    pushSubscription,
    pushBusy,
    subscribeToPushAlerts,
    scheduledReminders,
    scheduleExamReminder,
    scheduleAllSavedExamReminders,
    updateReminderStatus,
    deleteScheduledReminder,
    previewScheduledReminderPush,
    pushToast,
  } = usePortal();

  const [nowTickMs, setNowTickMs] = useState<number>(() => Date.now());
  const [composerOpen, setComposerOpen] = useState<boolean>(false);
  const [selectedPostId, setSelectedPostId] = useState<string>('');
  const [examDateIso, setExamDateIso] = useState<string>('');
  const [examTime, setExamTime] = useState<string>(DEFAULT_EXAM_TIME);
  const [leadHours, setLeadHours] = useState<number>(DEFAULT_LEAD_HOURS);
  const [saving, setSaving] = useState<boolean>(false);
  const [autoScheduling, setAutoScheduling] = useState<boolean>(false);

  // Refresh live countdown strings once per minute
  useEffect(() => {
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const postMap = useMemo(() => {
    const map = new Map<string, SarkariPost>();
    for (const p of posts) map.set(p.id, p);
    return map;
  }, [posts]);

  const reminderByPostId = useMemo(() => {
    const map = new Map<string, ScheduledExamReminder>();
    for (const rem of scheduledReminders) {
      map.set(rem.postId, rem);
    }
    return map;
  }, [scheduledReminders]);

  const unscheduledSavedCount = useMemo(() => {
    return savedJobs.filter((job) => {
      const existing = reminderByPostId.get(job.postId);
      return !existing || existing.status !== 'scheduled';
    }).length;
  }, [savedJobs, reminderByPostId]);

  const activeCount = useMemo(
    () => scheduledReminders.filter((r) => r.status === 'scheduled').length,
    [scheduledReminders]
  );

  const openComposerForSavedJob = (postId?: string) => {
    const targetJob =
      (postId ? savedJobs.find((j) => j.postId === postId) : undefined) ?? savedJobs[0];
    if (!targetJob) {
      setComposerOpen(true);
      return;
    }
    const existing = reminderByPostId.get(targetJob.postId);
    const resolved = resolveExamDateForSavedJob(targetJob, postMap.get(targetJob.postId));
    setSelectedPostId(targetJob.postId);
    setExamDateIso(existing?.examDateIso || resolved.examDateIso);
    setExamTime(existing?.examTime || DEFAULT_EXAM_TIME);
    setLeadHours(existing?.leadHours || DEFAULT_LEAD_HOURS);
    setComposerOpen(true);
  };

  const handleSelectSavedJobChange = (nextPostId: string) => {
    setSelectedPostId(nextPostId);
    const job = savedJobs.find((j) => j.postId === nextPostId);
    if (!job) return;
    const existing = reminderByPostId.get(job.postId);
    const resolved = resolveExamDateForSavedJob(job, postMap.get(job.postId));
    setExamDateIso(existing?.examDateIso || resolved.examDateIso);
    setExamTime(existing?.examTime || DEFAULT_EXAM_TIME);
    setLeadHours(existing?.leadHours || DEFAULT_LEAD_HOURS);
  };

  const handleScheduleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const job = savedJobs.find((j) => j.postId === selectedPostId);
    if (!job || !examDateIso) return;

    setSaving(true);
    try {
      const created = await scheduleExamReminder({
        postId: job.postId,
        examTitle: job.postTitle,
        organization: job.organization,
        examDateIso,
        examTime,
        leadHours,
        ensurePushEnabled: true,
      });
      if (created) {
        setComposerOpen(false);
      }
    } catch {
      pushToast(
        'Could not save reminder',
        'Please check your connection and try again.',
        'alert'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleAutoScheduleAll = async () => {
    setAutoScheduling(true);
    try {
      await scheduleAllSavedExamReminders();
    } catch {
      pushToast(
        'Auto-schedule failed',
        'Could not sync reminders right now. Please try again.',
        'alert'
      );
    } finally {
      setAutoScheduling(false);
    }
  };

  const isPushEnabled = Boolean(pushSubscription?.enabled);

  return (
    <section
      aria-label="24-Hour Saved Exam Push Reminder Scheduler"
      className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] overflow-hidden"
    >
      {/* Header Row */}
      <div className="p-4 sm:p-5 border-b border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#8B1E24] dark:text-[#F87171] font-mono-tabular">
            Automated Pre-Exam Push Scheduler · {activeCount} active
          </p>
          <h2 className="mt-0.5 text-base sm:text-lg font-bold text-stone-950 dark:text-stone-50">
            24-Hour Exam Date Push Reminders
          </h2>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
            Automatically dispatches a Firebase browser push alert 24 hours before each saved exam
            date with your exam time and Admit Card reporting checklist.
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 shrink-0">
          {savedJobs.length > 0 && unscheduledSavedCount > 0 && (
            <button
              type="button"
              disabled={autoScheduling || pushBusy}
              onClick={() => void handleAutoScheduleAll()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] disabled:opacity-60 px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              <span>
                {autoScheduling
                  ? 'Scheduling...'
                  : `Auto-Schedule All (${unscheduledSavedCount})`}
              </span>
            </button>
          )}
          {savedJobs.length > 0 && (
            <button
              type="button"
              onClick={() =>
                composerOpen ? setComposerOpen(false) : openComposerForSavedJob()
              }
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{composerOpen ? 'Close Form' : 'Customize Reminder'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Push Delivery Status Banner when Push is Not Yet Enabled */}
      {!isPushEnabled && (
        <div className="px-4 sm:px-5 py-3 border-b border-stone-200/80 dark:border-stone-800 bg-amber-50/70 dark:bg-amber-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 min-w-0">
            <BellOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Enable browser push alerts so 24-hour exam reminders appear in your system notification
              tray even while browsing other tabs.
            </span>
          </div>
          <button
            type="button"
            disabled={pushBusy}
            onClick={() =>
              void subscribeToPushAlerts().catch(() => {
                pushToast(
                  'Push setup failed',
                  'Could not enable browser push alerts right now.',
                  'alert'
                );
              })
            }
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white px-3.5 py-2 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-white dark:text-stone-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pushBusy ? 'Enabling...' : 'Enable Push'}</span>
          </button>
        </div>
      )}

      {/* Interactive Reminder Composer Form */}
      {composerOpen && savedJobs.length > 0 && (
        <form
          onSubmit={(e) => void handleScheduleSubmit(e)}
          className="p-4 sm:p-5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-[#0D1117] space-y-3.5"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-12 gap-3">
            <div className="sm:col-span-2 md:col-span-5">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Saved Exam
              </label>
              <select
                value={selectedPostId}
                onChange={(e) => handleSelectSavedJobChange(e.target.value)}
                required
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 text-xs font-medium text-stone-900 dark:text-stone-100"
              >
                {savedJobs.map((job) => (
                  <option key={job.id} value={job.postId}>
                    {job.postTitle}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-3">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Exam Date
              </label>
              <input
                type="date"
                required
                value={examDateIso}
                onChange={(e) => setExamDateIso(e.target.value)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="md:col-span-2">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Exam Time
              </label>
              <input
                type="time"
                required
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
              />
            </div>

            <div className="sm:col-span-2 md:col-span-2">
              <label className="block text-xs font-medium text-stone-600 dark:text-stone-400 mb-1">
                Remind Before
              </label>
              <select
                value={leadHours}
                onChange={(e) => setLeadHours(Number(e.target.value))}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 text-xs font-medium text-stone-900 dark:text-stone-100"
              >
                {LEAD_OPTIONS.map((opt) => (
                  <option key={opt.hours} value={opt.hours}>
                    {opt.hours}h before
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pt-1">
            <p className="text-[11px] text-stone-500 dark:text-stone-400">
              Syncs to your account and triggers automatically {leadHours} hours before{' '}
              <span className="font-mono-tabular font-semibold text-stone-700 dark:text-stone-200">
                {examDateIso ? `${formatReadableDate(examDateIso)} · ${examTime}` : 'selected date'}
              </span>
              .
            </p>
            <button
              type="submit"
              disabled={saving || !selectedPostId || !examDateIso}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] disabled:opacity-50 px-4 py-2 min-h-[42px] sm:min-h-[36px] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
            >
              <Check className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{saving ? 'Saving...' : 'Schedule Push Reminder'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Scheduled Reminders List */}
      {scheduledReminders.length === 0 ? (
        <div className="p-5 sm:p-6 text-center space-y-2.5">
          <CalendarClock
            className="w-7 h-7 text-stone-400 dark:text-stone-500 mx-auto"
            aria-hidden="true"
          />
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">
            {savedJobs.length === 0
              ? 'Save an exam to arm 24-hour push reminders'
              : 'No 24-hour exam reminders scheduled yet'}
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
            {savedJobs.length === 0
              ? 'Bookmark any exam from the Portal or Monthly Exam Calendar, then click Auto-Schedule All to get reminded 24 hours before exam day.'
              : `You have ${savedJobs.length} saved ${savedJobs.length === 1 ? 'exam' : 'exams'} ready. Auto-schedule all of them in one click so you never miss reporting day.`}
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            {savedJobs.length > 0 ? (
              <button
                type="button"
                disabled={autoScheduling}
                onClick={() => void handleAutoScheduleAll()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 py-2 text-xs font-semibold text-white cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Auto-Schedule 24h Reminders ({savedJobs.length})</span>
              </button>
            ) : (
              <Link
                to="/exam-calendar"
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 py-2 text-xs font-semibold text-white"
              >
                <span>Open Exam Calendar</span>
              </Link>
            )}
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
          {scheduledReminders.slice(0, variant === 'compact' ? 5 : 50).map((rem) => {
            const countdown = formatScheduledTriggerSummary(rem, nowTickMs);
            const triggerWhen = formatTriggerDateTime(rem.scheduledForMs);
            const isSent = rem.status === 'sent';
            const isPaused = rem.status === 'paused';

            return (
              <li
                key={rem.id}
                className="p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/70 dark:hover:bg-[#1A212B]/60 transition-colors"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-mono-tabular">
                    <span
                      className={`font-semibold ${
                        isSent
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : isPaused
                            ? 'text-stone-500 dark:text-stone-400'
                            : 'text-[#8B1E24] dark:text-[#F87171]'
                      }`}
                    >
                      {countdown}
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="text-stone-600 dark:text-stone-300 font-medium">
                      {rem.leadHours}h before exam
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="text-stone-500 dark:text-stone-400">
                      {rem.channel === 'fcm_web_push' ? 'FCM Web Push' : 'Browser Push'}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-stone-950 dark:text-stone-50 line-clamp-2 sm:truncate">
                    <Link
                      to={getReminderTargetPath(rem.postId, postMap.has(rem.postId))}
                      className="hover:text-[#8B1E24] dark:hover:text-[#F87171] transition-colors"
                    >
                      {rem.examTitle}
                    </Link>
                  </p>

                  <p className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span>{rem.organization}</span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-stone-700 dark:text-stone-300">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      Exam: {formatReadableDate(rem.examDateIso)} ({rem.examTime})
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="font-mono-tabular">Push fires: {triggerWhen}</span>
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() =>
                      void previewScheduledReminderPush(rem.id).catch(() => {
                        pushToast('Preview unavailable', 'Could not trigger test preview.', 'alert');
                      })
                    }
                    title="Send instant test preview of this 24-hour exam push"
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3 h-3" aria-hidden="true" />
                    <span>Test Push</span>
                  </button>

                  {isPaused || isSent ? (
                    <button
                      type="button"
                      onClick={() =>
                        void updateReminderStatus(rem.id, 'scheduled').catch(() => {
                          pushToast(
                            'Status update failed',
                            'Could not resume this reminder right now.',
                            'alert'
                          );
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Play className="w-3 h-3" aria-hidden="true" />
                      <span>{isSent ? 'Re-Arm' : 'Resume'}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() =>
                        void updateReminderStatus(rem.id, 'paused').catch(() => {
                          pushToast(
                            'Status update failed',
                            'Could not pause this reminder right now.',
                            'alert'
                          );
                        })
                      }
                      className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
                    >
                      <Pause className="w-3 h-3" aria-hidden="true" />
                      <span>Pause</span>
                    </button>
                  )}

                  {savedJobs.some((j) => j.postId === rem.postId) && (
                    <button
                      type="button"
                      onClick={() => openComposerForSavedJob(rem.postId)}
                      className="inline-flex items-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white transition-colors whitespace-nowrap cursor-pointer"
                    >
                      Edit
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      void deleteScheduledReminder(rem.id).catch(() => {
                        pushToast(
                          'Delete failed',
                          'Could not remove this reminder right now.',
                          'alert'
                        );
                      })
                    }
                    aria-label={`Delete scheduled reminder for ${rem.examTitle}`}
                    className="inline-flex items-center justify-center w-10 h-10 sm:w-[34px] sm:h-[34px] rounded-lg border border-stone-200 dark:border-stone-700 text-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:border-rose-300 dark:hover:border-rose-800 transition-colors cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {/* Subtle footer when truncated in compact mode */}
      {variant === 'compact' && scheduledReminders.length > 5 && (
        <div className="px-4 sm:px-5 py-2.5 border-t border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-[#0D1117] flex items-center justify-between text-xs">
          <span className="text-stone-500 dark:text-stone-400 font-mono-tabular">
            Showing 5 of {scheduledReminders.length} scheduled exam reminders
          </span>
          <Link
            to="/alerts"
            className="font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline"
          >
            Manage All in Alerts
          </Link>
        </div>
      )}
    </section>
  );
};

export { buildReminderDocId };
