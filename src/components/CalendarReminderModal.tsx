import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarDays,
  Check,
  Clock,
  Pause,
  Play,
  Send,
  Trash2,
  X,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { ScheduledExamReminder, sanitizeId } from '../types/portal';
import { CalendarMilestone, formatReadableDate, getTodayIso } from '../utils/examCalendar';
import {
  DEFAULT_EXAM_TIME,
  DEFAULT_LEAD_HOURS,
  computeExamStartMs,
  computeScheduledTriggerMs,
  formatTriggerDateTime,
} from '../utils/examReminderScheduler';

const LEAD_PRESETS: Array<{ hours: number; label: string; shortLabel: string }> = [
  { hours: 6, label: '6 hours before', shortLabel: '6h' },
  { hours: 12, label: '12 hours before', shortLabel: '12h' },
  { hours: 24, label: '24 hours before', shortLabel: '24h' },
  { hours: 48, label: '48 hours before', shortLabel: '48h' },
  { hours: 72, label: '3 days before', shortLabel: '3d' },
  { hours: 168, label: '7 days before', shortLabel: '7d' },
];

const SHIFT_TIME_PRESETS: Array<{ time: string; label: string }> = [
  { time: '09:00', label: '09:00 AM (Morning)' },
  { time: '14:00', label: '02:00 PM (Afternoon)' },
];

export interface CalendarReminderModalProps {
  open: boolean;
  onClose: () => void;
  /** Milestone selected from the calendar (null when creating a custom reminder from scratch) */
  milestone: CalendarMilestone | null;
  /** Existing scheduled reminder if editing an already armed/paused/sent alert */
  existingReminder: ScheduledExamReminder | null;
  /** Upcoming calendar milestones for quick selection in custom mode */
  upcomingMilestones: CalendarMilestone[];
}

export const CalendarReminderModal: React.FC<CalendarReminderModalProps> = ({
  open,
  onClose,
  milestone,
  existingReminder,
  upcomingMilestones,
}) => {
  const {
    pushSubscription,
    pushPermission,
    pushBusy,
    subscribeToPushAlerts,
    scheduleExamReminder,
    updateReminderStatus,
    deleteScheduledReminder,
    previewScheduledReminderPush,
    pushToast,
  } = usePortal();

  const todayIso = useMemo(() => getTodayIso(), []);
  const isCustomMode = !milestone && !existingReminder;

  const [selectedMilestoneId, setSelectedMilestoneId] = useState<string>('');
  const [customTitle, setCustomTitle] = useState<string>('');
  const [customOrg, setCustomOrg] = useState<string>('');
  const [examDateIso, setExamDateIso] = useState<string>(todayIso);
  const [examTime, setExamTime] = useState<string>(DEFAULT_EXAM_TIME);
  const [leadHours, setLeadHours] = useState<number>(DEFAULT_LEAD_HOURS);
  const [saving, setSaving] = useState<boolean>(false);
  const [testingPush, setTestingPush] = useState<boolean>(false);
  const [mutatingStatus, setMutatingStatus] = useState<boolean>(false);

  const milestoneRef = React.useRef(milestone);
  milestoneRef.current = milestone;
  const existingReminderRef = React.useRef(existingReminder);
  existingReminderRef.current = existingReminder;
  const upcomingMilestonesRef = React.useRef(upcomingMilestones);
  upcomingMilestonesRef.current = upcomingMilestones;

  const targetMilestoneId = milestone?.id ?? null;
  const targetReminderId = existingReminder?.id ?? null;

  // Sync modal form state only when opened or target milestone/reminder ID changes
  useEffect(() => {
    if (!open) return;

    const currentMilestone = milestoneRef.current;
    const currentReminder = existingReminderRef.current;
    const currentUpcoming = upcomingMilestonesRef.current;

    if (currentMilestone) {
      setSelectedMilestoneId(currentMilestone.id);
      setCustomTitle(currentMilestone.title);
      setCustomOrg(currentMilestone.board);
      setExamDateIso(currentReminder?.examDateIso || currentMilestone.date);
      setExamTime(currentReminder?.examTime || DEFAULT_EXAM_TIME);
      setLeadHours(currentReminder?.leadHours || DEFAULT_LEAD_HOURS);
      return;
    }

    if (currentReminder) {
      setSelectedMilestoneId('');
      setCustomTitle(currentReminder.examTitle);
      setCustomOrg(currentReminder.organization);
      setExamDateIso(currentReminder.examDateIso);
      setExamTime(currentReminder.examTime || DEFAULT_EXAM_TIME);
      setLeadHours(currentReminder.leadHours || DEFAULT_LEAD_HOURS);
      return;
    }

    // Custom composer mode: pre-select first upcoming milestone if available
    const firstUpcoming = currentUpcoming[0];
    if (firstUpcoming) {
      setSelectedMilestoneId(firstUpcoming.id);
      setCustomTitle(firstUpcoming.title);
      setCustomOrg(firstUpcoming.board);
      setExamDateIso(firstUpcoming.date);
      setExamTime(DEFAULT_EXAM_TIME);
      setLeadHours(DEFAULT_LEAD_HOURS);
    } else {
      setSelectedMilestoneId('__custom__');
      setCustomTitle('');
      setCustomOrg('');
      setExamDateIso(todayIso);
      setExamTime(DEFAULT_EXAM_TIME);
      setLeadHours(DEFAULT_LEAD_HOURS);
    }
  }, [open, targetMilestoneId, targetReminderId, todayIso]);

  // Close on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  const handleSelectPickerMilestone = (nextId: string) => {
    setSelectedMilestoneId(nextId);
    if (nextId === '__custom__') {
      setCustomTitle('');
      setCustomOrg('');
      return;
    }
    const found = upcomingMilestones.find((m) => m.id === nextId);
    if (found) {
      setCustomTitle(found.title);
      setCustomOrg(found.board);
      setExamDateIso(found.date);
    }
  };

  const previewTriggerMs = useMemo(
    () => computeScheduledTriggerMs(examDateIso, examTime, leadHours),
    [examDateIso, examTime, leadHours]
  );

  const previewExamStartMs = useMemo(
    () => computeExamStartMs(examDateIso, examTime),
    [examDateIso, examTime]
  );

  const isTriggerAlreadyDue = useMemo(() => {
    const now = Date.now();
    return previewTriggerMs <= now && now <= previewExamStartMs + 6 * 60 * 60 * 1000;
  }, [previewTriggerMs, previewExamStartMs]);

  const isExamInPast = useMemo(
    () => Date.now() > previewExamStartMs + 6 * 60 * 60 * 1000,
    [previewExamStartMs]
  );

  if (!open) return null;

  const isPushEnabled = Boolean(pushSubscription?.enabled);
  const isPushBlocked = pushPermission === 'denied';
  const isExistingActive = existingReminder?.status === 'scheduled';
  const isExistingPaused = existingReminder?.status === 'paused';

  const resolveTargetPostId = (): string => {
    if (milestone) return sanitizeId(milestone.postId || milestone.id, 64);
    if (existingReminder) return sanitizeId(existingReminder.postId, 64);
    if (selectedMilestoneId && selectedMilestoneId !== '__custom__') {
      const picked = upcomingMilestones.find((m) => m.id === selectedMilestoneId);
      if (picked) return sanitizeId(picked.postId || picked.id, 64);
    }
    const slug = customTitle
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 36);
    return sanitizeId(`custom_${slug || 'exam'}_${examDateIso.replace(/-/g, '')}`, 64);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = customTitle.trim();
    const cleanOrg = customOrg.trim() || 'Official Examination Board';
    if (!cleanTitle || !examDateIso) return;

    setSaving(true);
    try {
      const created = await scheduleExamReminder({
        postId: resolveTargetPostId(),
        examTitle: cleanTitle,
        organization: cleanOrg,
        examDateIso,
        examTime,
        leadHours,
        ensurePushEnabled: !isPushBlocked,
      });
      if (created) {
        onClose();
      }
    } catch {
      pushToast(
        'Could not schedule reminder',
        'Please check your connection and try again.',
        'alert'
      );
    } finally {
      setSaving(false);
    }
  };

  const handleTestPush = async () => {
    if (!existingReminder) return;
    setTestingPush(true);
    try {
      await previewScheduledReminderPush(existingReminder.id);
    } catch {
      pushToast('Preview unavailable', 'Could not trigger test push right now.', 'alert');
    } finally {
      setTestingPush(false);
    }
  };

  const handleTogglePause = async () => {
    if (!existingReminder) return;
    setMutatingStatus(true);
    try {
      const nextStatus = isExistingPaused || existingReminder.status === 'sent' ? 'scheduled' : 'paused';
      await updateReminderStatus(existingReminder.id, nextStatus);
      onClose();
    } catch {
      pushToast('Status update failed', 'Could not update this reminder right now.', 'alert');
    } finally {
      setMutatingStatus(false);
    }
  };

  const handleDelete = async () => {
    if (!existingReminder) return;
    setMutatingStatus(true);
    try {
      await deleteScheduledReminder(existingReminder.id);
      onClose();
    } catch {
      pushToast('Delete failed', 'Could not remove this reminder right now.', 'alert');
    } finally {
      setMutatingStatus(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="calendar-reminder-modal-title"
      onClick={onClose}
      className="no-print fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-stone-950/60 backdrop-blur-[2px] p-0 sm:p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-modal-in w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#11161D] shadow-xl"
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-stone-200/80 dark:border-stone-800 flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold text-[#8B1E24] dark:text-[#F87171]">
              {existingReminder ? 'Manage Exam Push Reminder' : 'Schedule Exam Push Alert'}
            </p>
            <h2
              id="calendar-reminder-modal-title"
              className="mt-0.5 text-base font-bold text-stone-950 dark:text-stone-50 leading-snug"
            >
              {milestone
                ? milestone.shortTitle
                : existingReminder
                  ? existingReminder.examTitle
                  : 'New Calendar Push Reminder'}
            </h2>
            {milestone && (
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                {milestone.board} · {milestone.stageLabel} · {milestone.dateLabel}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close reminder scheduler"
            className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-stone-500 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-900 dark:hover:text-white transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        {/* Push Permission Status Banner */}
        {isPushBlocked ? (
          <div className="px-4 sm:px-5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-amber-50/80 dark:bg-amber-950/30 flex items-start gap-2 text-xs text-amber-900 dark:text-amber-200">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>
              Browser notifications are blocked in site settings. Your reminder will still save and
              display as an in-app alert; unblock notifications in your browser bar for system push.
            </span>
          </div>
        ) : !isPushEnabled ? (
          <div className="px-4 sm:px-5 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50 dark:bg-[#141B24] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-stone-700 dark:text-stone-300 min-w-0">
              <BellOff className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" aria-hidden="true" />
              <span>Push permission will be requested when you arm this alert.</span>
            </div>
            <button
              type="button"
              disabled={pushBusy}
              onClick={() =>
                void subscribeToPushAlerts().catch(() => {
                  pushToast('Push setup failed', 'Could not enable browser push right now.', 'alert');
                })
              }
              className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              {pushBusy ? 'Enabling...' : 'Enable now'}
            </button>
          </div>
        ) : (
          <div className="px-4 sm:px-5 py-2 border-b border-stone-200/80 dark:border-stone-800 bg-teal-50/60 dark:bg-teal-950/20 flex items-center gap-2 text-xs text-[#0F5E59] dark:text-teal-300">
            <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {pushSubscription?.deliveryMode === 'fcm_web_push'
                ? 'Firebase Cloud Messaging web push active on this device'
                : 'Real-time browser push alerts active on this device'}
            </span>
          </div>
        )}

        {/* Form Body */}
        <form onSubmit={(e) => void handleSubmit(e)} className="p-4 sm:p-5 space-y-4">
          {/* Custom Mode: Pick Upcoming Calendar Milestone or Enter Custom */}
          {isCustomMode && (
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="calendar-reminder-milestone-select"
                  className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
                >
                  Select Calendar Milestone
                </label>
                <select
                  id="calendar-reminder-milestone-select"
                  value={selectedMilestoneId}
                  onChange={(e) => handleSelectPickerMilestone(e.target.value)}
                  className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-medium text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
                >
                  {upcomingMilestones.slice(0, 40).map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.dateLabel} · {m.board} — {m.shortTitle}
                    </option>
                  ))}
                  <option value="__custom__">+ Custom Exam / Milestone Entry</option>
                </select>
              </div>

              {selectedMilestoneId === '__custom__' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label
                      htmlFor="calendar-reminder-custom-title"
                      className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
                    >
                      Exam or Milestone Title
                    </label>
                    <input
                      id="calendar-reminder-custom-title"
                      type="text"
                      required
                      minLength={2}
                      maxLength={180}
                      value={customTitle}
                      onChange={(e) => setCustomTitle(e.target.value)}
                      placeholder="e.g., SSC CGL Tier-I CBT Exam"
                      className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="calendar-reminder-custom-org"
                      className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
                    >
                      Exam Board / Organization
                    </label>
                    <input
                      id="calendar-reminder-custom-org"
                      type="text"
                      required
                      minLength={2}
                      maxLength={120}
                      value={customOrg}
                      onChange={(e) => setCustomOrg(e.target.value)}
                      placeholder="e.g., SSC, UPSC, RRB, IBPS"
                      className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Lead Time Selector */}
          <div>
            <p className="text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1.5">
              Notify Me Before Exam
            </p>
            <div
              role="radiogroup"
              aria-label="Reminder lead time before exam"
              className="grid grid-cols-3 sm:grid-cols-6 gap-1.5"
            >
              {LEAD_PRESETS.map((preset) => {
                const active = leadHours === preset.hours;
                return (
                  <button
                    key={preset.hours}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => setLeadHours(preset.hours)}
                    className={`min-h-[40px] sm:min-h-[38px] px-2 py-1.5 rounded-xl border text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap cursor-pointer ${
                      active
                        ? 'border-[#8B1E24] bg-[#8B1E24] text-white dark:border-[#C8373E] dark:bg-[#C8373E]'
                        : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
                    }`}
                  >
                    {preset.shortLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Date & Reporting Shift Time */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label
                htmlFor="calendar-reminder-date"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
              >
                Exam / Milestone Date
              </label>
              <input
                id="calendar-reminder-date"
                type="date"
                required
                value={examDateIso}
                onChange={(e) => setExamDateIso(e.target.value)}
                className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
              />
            </div>

            <div>
              <label
                htmlFor="calendar-reminder-time"
                className="block text-xs font-semibold text-stone-700 dark:text-stone-300 mb-1"
              >
                Reporting / Shift Time
              </label>
              <input
                id="calendar-reminder-time"
                type="time"
                required
                value={examTime}
                onChange={(e) => setExamTime(e.target.value)}
                className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
              />
            </div>
          </div>

          {/* Quick Shift Presets */}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] text-stone-500 dark:text-stone-400">Quick shift:</span>
            {SHIFT_TIME_PRESETS.map((shift) => {
              const active = examTime === shift.time;
              return (
                <button
                  key={shift.time}
                  type="button"
                  onClick={() => setExamTime(shift.time)}
                  className={`px-2.5 py-1 min-h-[32px] rounded-lg border text-[11px] font-medium font-mono-tabular transition-colors cursor-pointer ${
                    active
                      ? 'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950'
                      : 'border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:border-stone-400'
                  }`}
                >
                  {shift.label}
                </button>
              );
            })}
          </div>

          {/* Live Calculated Fire Time Preview */}
          <div className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-stone-50/80 dark:bg-[#0D1117] p-3 space-y-1">
            <div className="flex items-center gap-2 text-xs font-semibold text-stone-900 dark:text-stone-100">
              <Clock className="w-3.5 h-3.5 text-[#8B1E24] dark:text-[#F87171] shrink-0" aria-hidden="true" />
              <span>Scheduled Push Dispatch</span>
            </div>
            <p className="text-xs text-stone-600 dark:text-stone-300 font-mono-tabular">
              {examDateIso ? (
                <>
                  Fires on{' '}
                  <strong className="font-semibold text-stone-950 dark:text-white">
                    {formatTriggerDateTime(previewTriggerMs)}
                  </strong>{' '}
                  ({leadHours}h before {formatReadableDate(examDateIso)} · {examTime})
                </>
              ) : (
                'Choose an exam date to preview the push alert timestamp.'
              )}
            </p>
            {isExamInPast ? (
              <p className="text-[11px] text-amber-700 dark:text-amber-300">
                This exam date has already passed. Pick an upcoming date to receive a timely alert.
              </p>
            ) : isTriggerAlreadyDue ? (
              <p className="text-[11px] text-[#0F5E59] dark:text-teal-300">
                Lead window is already active — your push alert will dispatch right away upon saving.
              </p>
            ) : null}
          </div>

          {/* Primary Submit + Secondary Management Actions */}
          <div className="pt-2 border-t border-stone-200/80 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
            {existingReminder ? (
              <div className="flex items-center gap-1.5 flex-wrap">
                <button
                  type="button"
                  disabled={testingPush}
                  onClick={() => void handleTestPush()}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{testingPush ? 'Sending...' : 'Test Push'}</span>
                </button>
                <button
                  type="button"
                  disabled={mutatingStatus}
                  onClick={() => void handleTogglePause()}
                  className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
                >
                  {isExistingPaused || existingReminder.status === 'sent' ? (
                    <>
                      <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Resume</span>
                    </>
                  ) : (
                    <>
                      <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Pause</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  disabled={mutatingStatus}
                  onClick={() => void handleDelete()}
                  aria-label="Remove scheduled reminder"
                  className="inline-flex items-center justify-center w-10 h-10 sm:w-9 sm:h-9 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:border-rose-300 dark:hover:border-rose-800 transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400">
                <CalendarDays className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Synced across calendar &amp; dashboard</span>
              </span>
            )}

            <div className="flex items-center gap-2 sm:ml-auto">
              <button
                type="button"
                onClick={onClose}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-stone-700 dark:text-stone-300 hover:border-stone-400 transition-colors whitespace-nowrap cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !customTitle.trim() || !examDateIso}
                className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] disabled:opacity-50 px-4 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-white transition-colors whitespace-nowrap cursor-pointer"
              >
                {isExistingActive ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>
                  {saving
                    ? 'Saving...'
                    : existingReminder
                      ? 'Update Alert'
                      : 'Arm Push Alert'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
