import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  Clock,
  MapPin,
  Pause,
  Play,
  Plus,
  Send,
  SlidersHorizontal,
  Trash2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { SarkariPost, ScheduledExamReminder, sanitizeId } from '../types/portal';
import { getPostPath, getPrivateJobPath, isPrivateJobId } from '../utils/routes';
import {
  CalendarMilestone,
  formatMonthHeading,
  formatReadableDate,
} from '../utils/examCalendar';
import {
  DEFAULT_EXAM_TIME,
  DEFAULT_LEAD_HOURS,
  buildReminderDocId,
  formatScheduledTriggerSummary,
  formatTriggerDateTime,
} from '../utils/examReminderScheduler';

const MAX_BATCH_MONTH_REMINDERS = 12;

interface CalendarPushSchedulerSectionProps {
  sectionRef?: React.RefObject<HTMLElement | null>;
  viewYear: number;
  viewMonth: number;
  todayIso: string;
  activeMonthMilestones: CalendarMilestone[];
  postById: Map<string, SarkariPost>;
  onOpenNewReminder: () => void;
  onEditReminder: (reminder: ScheduledExamReminder) => void;
  onJumpToDate: (iso: string) => void;
}

type ReminderFilterTab = 'all' | 'scheduled' | 'paused' | 'sent';

export const CalendarPushSchedulerSection: React.FC<CalendarPushSchedulerSectionProps> = ({
  sectionRef,
  viewYear,
  viewMonth,
  todayIso,
  activeMonthMilestones,
  postById,
  onOpenNewReminder,
  onEditReminder,
  onJumpToDate,
}) => {
  const {
    savedJobs,
    pushSubscription,
    pushPermission,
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
  const [statusTab, setStatusTab] = useState<ReminderFilterTab>('all');
  const [batchArmingMonth, setBatchArmingMonth] = useState<boolean>(false);
  const [batchArmingSaved, setBatchArmingSaved] = useState<boolean>(false);

  // Keep relative countdown labels live every minute
  useEffect(() => {
    const timer = window.setInterval(() => setNowTickMs(Date.now()), 60 * 1000);
    return () => window.clearInterval(timer);
  }, []);

  const armedDocIds = useMemo(() => {
    const set = new Set<string>();
    for (const r of scheduledReminders) {
      if (r.status === 'scheduled') {
        set.add(r.id);
        set.add(buildReminderDocId(sanitizeId(r.postId, 64)));
      }
    }
    return set;
  }, [scheduledReminders]);

  // Upcoming unscheduled exam/admit-card milestones in the active calendar month
  const unscheduledMonthTargets = useMemo(() => {
    const seenDocIds = new Set<string>();
    const list: CalendarMilestone[] = [];
    for (const item of activeMonthMilestones) {
      if ((item.endDate || item.date) < todayIso) continue;
      if (item.type !== 'exam_date' && item.type !== 'admit_card') continue;
      const cleanPostId = sanitizeId(item.postId || item.id, 64);
      const docId = buildReminderDocId(cleanPostId);
      if (armedDocIds.has(docId) || seenDocIds.has(docId)) continue;
      seenDocIds.add(docId);
      list.push(item);
    }
    return list;
  }, [activeMonthMilestones, todayIso, armedDocIds]);

  const unscheduledSavedCount = useMemo(() => {
    return savedJobs.filter((job) => {
      const docId = buildReminderDocId(sanitizeId(job.postId, 64));
      return !armedDocIds.has(docId);
    }).length;
  }, [savedJobs, armedDocIds]);

  const counts = useMemo(() => {
    let scheduled = 0;
    let paused = 0;
    let sent = 0;
    for (const r of scheduledReminders) {
      if (r.status === 'scheduled') scheduled += 1;
      else if (r.status === 'paused') paused += 1;
      else if (r.status === 'sent') sent += 1;
    }
    return { all: scheduledReminders.length, scheduled, paused, sent };
  }, [scheduledReminders]);

  const visibleReminders = useMemo(() => {
    if (statusTab === 'all') return scheduledReminders;
    return scheduledReminders.filter((r) => r.status === statusTab);
  }, [scheduledReminders, statusTab]);

  const handleArmMonthExams = async () => {
    const targets = unscheduledMonthTargets.slice(0, MAX_BATCH_MONTH_REMINDERS);
    if (targets.length === 0) return;

    setBatchArmingMonth(true);
    let armedCount = 0;
    try {
      if (!pushSubscription?.enabled && pushPermission !== 'denied') {
        try {
          await subscribeToPushAlerts();
        } catch {
          // Proceed with scheduling even if push permission is declined
        }
      }

      for (const item of targets) {
        const created = await scheduleExamReminder({
          postId: item.postId || item.id,
          examTitle: item.title,
          organization: item.board,
          examDateIso: item.date,
          examTime: DEFAULT_EXAM_TIME,
          leadHours: DEFAULT_LEAD_HOURS,
          ensurePushEnabled: false,
        });
        if (created) armedCount += 1;
      }

      if (armedCount > 0) {
        pushToast(
          `Armed ${armedCount} exam push ${armedCount === 1 ? 'reminder' : 'reminders'}`,
          `24h alerts scheduled for ${formatMonthHeading(viewYear, viewMonth)}.`,
          'success'
        );
      }
    } catch {
      pushToast(
        'Batch scheduling incomplete',
        'Some reminders could not be synced. Please retry.',
        'alert'
      );
    } finally {
      setBatchArmingMonth(false);
    }
  };

  const handleArmSavedExams = async () => {
    setBatchArmingSaved(true);
    try {
      await scheduleAllSavedExamReminders();
    } catch {
      pushToast(
        'Unable to schedule saved exams',
        'Please check your connection and try again.',
        'alert'
      );
    } finally {
      setBatchArmingSaved(false);
    }
  };

  const isPushEnabled = Boolean(pushSubscription?.enabled);
  const isPushBlocked = pushPermission === 'denied';
  const monthLabel = formatMonthHeading(viewYear, viewMonth);

  return (
    <section
      ref={sectionRef}
      id="calendar-push-scheduler"
      aria-label="Exam Push Notification Reminder Scheduler"
      className="no-print rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden"
    >
      {/* Header Row */}
      <div className="p-4 sm:p-5 border-b border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-start justify-between gap-3.5">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold text-[#8B1E24] dark:text-[#F87171] font-mono-tabular">
            Push Notification Scheduler · {counts.scheduled} armed
          </p>
          <h2 className="mt-0.5 text-base sm:text-lg font-bold text-stone-950 dark:text-stone-50">
            Exam Alert Queue &amp; Reminder Controls
          </h2>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
            Schedule timely push notifications 6h to 7 days before any exam date, admit card release,
            or form deadline directly from this calendar.
          </p>
        </div>

        <div className="w-full sm:w-auto flex flex-wrap items-center gap-2 shrink-0">
          {unscheduledMonthTargets.length > 0 && (
            <button
              type="button"
              disabled={batchArmingMonth || pushBusy}
              onClick={() => void handleArmMonthExams()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] disabled:opacity-60 px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {batchArmingMonth
                  ? 'Arming...'
                  : `Arm Month Exams (${Math.min(unscheduledMonthTargets.length, MAX_BATCH_MONTH_REMINDERS)})`}
              </span>
            </button>
          )}

          {unscheduledSavedCount > 0 && (
            <button
              type="button"
              disabled={batchArmingSaved || pushBusy}
              onClick={() => void handleArmSavedExams()}
              className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-500/45 dark:bg-teal-500/15 dark:text-teal-300 hover:bg-[#135E5A]/15 disabled:opacity-60 px-3 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Bell className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {batchArmingSaved
                  ? 'Syncing...'
                  : `Arm Saved (${unscheduledSavedCount})`}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenNewReminder}
            className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Custom Alert</span>
          </button>
        </div>
      </div>

      {/* Push Delivery Channel Status Strip */}
      {isPushBlocked ? (
        <div className="px-4 sm:px-5 py-3 border-b border-stone-200/80 dark:border-stone-800 bg-amber-50/75 dark:bg-amber-950/25 flex items-start gap-2.5 text-xs text-amber-900 dark:text-amber-200">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>
            Browser push notifications are currently blocked in your browser settings. Allow
            notifications for this site in the address bar so scheduled reminders surface in your
            system notification tray.
          </span>
        </div>
      ) : !isPushEnabled ? (
        <div className="px-4 sm:px-5 py-3 border-b border-stone-200/80 dark:border-stone-800 bg-amber-50/65 dark:bg-amber-950/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200 min-w-0">
            <BellOff className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Enable push alerts on this device so exam reminders deliver in your system tray even
              while using other tabs.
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
            className="w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white px-3.5 py-2 min-h-[40px] sm:min-h-[34px] text-xs font-semibold text-white dark:text-stone-950 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{pushBusy ? 'Enabling...' : 'Enable Push Alerts'}</span>
          </button>
        </div>
      ) : (
        <div className="px-4 sm:px-5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-[#0D1117] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 text-[#0F5E59] dark:text-teal-300 font-medium">
            <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {pushSubscription?.deliveryMode === 'fcm_web_push'
                ? 'Firebase Cloud Messaging web push active'
                : 'Real-time browser push active'}
            </span>
          </div>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            Tap any milestone&apos;s bell icon above to customize lead time &amp; shift hour
          </span>
        </div>
      )}

      {/* Status Filter Tabs (Only when user has reminders) */}
      {scheduledReminders.length > 0 && (
        <div className="px-4 sm:px-5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/40 dark:bg-[#0E131B] flex items-center justify-between gap-2 overflow-x-auto no-scrollbar">
          <div role="tablist" aria-label="Filter scheduled reminders by status" className="flex items-center gap-1.5">
            {(
              [
                { key: 'all' as const, label: 'All', count: counts.all },
                { key: 'scheduled' as const, label: 'Armed', count: counts.scheduled },
                { key: 'paused' as const, label: 'Paused', count: counts.paused },
                { key: 'sent' as const, label: 'Delivered', count: counts.sent },
              ] as const
            ).map((tab) => {
              const active = statusTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setStatusTab(tab.key)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[34px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
                      : 'text-stone-600 dark:text-stone-400 hover:bg-stone-200/60 dark:hover:bg-stone-800/70'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono-tabular text-[11px] opacity-80">{tab.count}</span>
                </button>
              );
            })}
          </div>
          <Link
            to="/alerts"
            className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap shrink-0"
          >
            Alert Center
          </Link>
        </div>
      )}

      {/* Scheduled Reminders List or Empty State */}
      {scheduledReminders.length === 0 ? (
        <div className="p-6 text-center space-y-2.5">
          <CalendarClock
            className="w-7 h-7 text-stone-400 dark:text-stone-500 mx-auto"
            aria-hidden="true"
          />
          <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
            No exam push reminders armed yet
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
            Pick any exam date or admit card release from {monthLabel} to schedule a custom 6h, 12h,
            24h, 48h, or 7-day push alert, or arm every upcoming exam this month in one click.
          </p>
          <div className="pt-1 flex flex-wrap items-center justify-center gap-2">
            {unscheduledMonthTargets.length > 0 && (
              <button
                type="button"
                disabled={batchArmingMonth}
                onClick={() => void handleArmMonthExams()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-white transition-colors cursor-pointer"
              >
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  Arm {monthLabel} Exams ({Math.min(unscheduledMonthTargets.length, MAX_BATCH_MONTH_REMINDERS)})
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={onOpenNewReminder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-4 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Schedule Custom Alert</span>
            </button>
          </div>
        </div>
      ) : visibleReminders.length === 0 ? (
        <div className="p-6 text-center text-xs text-stone-500 dark:text-stone-400">
          No reminders in this filter.{' '}
          <button
            type="button"
            onClick={() => setStatusTab('all')}
            className="font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer"
          >
            Show all ({scheduledReminders.length})
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
          {visibleReminders.map((rem) => {
            const countdown = formatScheduledTriggerSummary(rem, nowTickMs);
            const triggerWhen = formatTriggerDateTime(rem.scheduledForMs);
            const isSent = rem.status === 'sent';
            const isPaused = rem.status === 'paused';
            const hasLinkedPost = postById.has(rem.postId);

            return (
              <li
                key={rem.id}
                className="p-4 sm:px-5 sm:py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-stone-50/75 dark:hover:bg-[#161D27]/70 transition-colors"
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
                    <span className="text-stone-700 dark:text-stone-300 font-medium">
                      {rem.leadHours >= 72 && rem.leadHours % 24 === 0
                        ? `${rem.leadHours / 24}d before exam`
                        : `${rem.leadHours}h before exam`}
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="text-stone-500 dark:text-stone-400">
                      {rem.channel === 'fcm_web_push' ? 'FCM Web Push' : 'Browser Push'}
                    </span>
                  </div>

                  <p className="text-sm font-bold text-stone-950 dark:text-stone-50 line-clamp-2 sm:truncate">
                    {hasLinkedPost ? (
                      <Link
                        to={getPostPath(rem.postId, true)}
                        className="hover:text-[#8B1E24] dark:hover:text-[#F87171] transition-colors"
                      >
                        {rem.examTitle}
                      </Link>
                    ) : isPrivateJobId(rem.postId) ? (
                      <Link
                        to={getPrivateJobPath(rem.postId)}
                        className="hover:text-[#135E5A] dark:hover:text-teal-400 transition-colors"
                      >
                        {rem.examTitle}
                      </Link>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onJumpToDate(rem.examDateIso)}
                        className="text-left hover:text-[#8B1E24] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                      >
                        {rem.examTitle}
                      </button>
                    )}
                  </p>

                  <p className="text-xs text-stone-500 dark:text-stone-400 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="font-medium text-stone-700 dark:text-stone-300">
                      {rem.organization}
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-stone-700 dark:text-stone-300">
                      <Clock className="w-3 h-3 shrink-0" aria-hidden="true" />
                      {formatReadableDate(rem.examDateIso)} ({rem.examTime})
                    </span>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span className="font-mono-tabular">Push fires: {triggerWhen}</span>
                  </p>
                </div>

                {/* Per-Reminder Action Controls */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onJumpToDate(rem.examDateIso)}
                    title={`Jump to ${formatReadableDate(rem.examDateIso)} on calendar`}
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <MapPin className="w-3 h-3" aria-hidden="true" />
                    <span>Locate</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => onEditReminder(rem)}
                    title="Adjust lead time, date, or reporting hour"
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                    <span>Edit</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      void previewScheduledReminderPush(rem.id).catch(() => {
                        pushToast('Preview unavailable', 'Could not trigger test preview.', 'alert');
                      })
                    }
                    title="Send instant test push notification"
                    className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 py-1.5 min-h-[40px] sm:min-h-[34px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <Send className="w-3 h-3" aria-hidden="true" />
                    <span>Test</span>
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
                      aria-label={`Resume reminder for ${rem.examTitle}`}
                      title={isSent ? 'Re-arm reminder' : 'Resume reminder'}
                      className="inline-flex items-center justify-center w-10 h-10 sm:w-[34px] sm:h-[34px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-600 dark:text-stone-300 hover:border-[#135E5A] hover:text-[#135E5A] dark:hover:text-teal-300 transition-colors cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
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
                      aria-label={`Pause reminder for ${rem.examTitle}`}
                      title="Pause reminder"
                      className="inline-flex items-center justify-center w-10 h-10 sm:w-[34px] sm:h-[34px] rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-600 dark:text-stone-300 hover:border-stone-400 hover:text-stone-900 dark:hover:text-white transition-colors cursor-pointer"
                    >
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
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
                    aria-label={`Delete reminder for ${rem.examTitle}`}
                    title="Delete reminder"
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
    </section>
  );
};
