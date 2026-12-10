import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Award,
  Bell,
  BellRing,
  Bookmark,
  BookmarkCheck,
  Calendar as CalendarIcon,
  CalendarDays,
  CalendarPlus,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileCheck2,
  GraduationCap,
  LayoutGrid,
  List,
  Printer,
  RotateCcw,
  Search,
  Send,
  X,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_CATEGORIES,
  ExamCategory,
  SarkariPost,
  ScheduledExamReminder,
  sanitizeId,
} from '../types/portal';
import { resolveOfficialUrl } from '../utils/officialLinks';
import { getPostPath } from '../utils/routes';
import {
  CalendarMilestone,
  CalendarMilestoneType,
  buildExamCalendarMilestones,
  buildMonthGridCells,
  diffDaysFromToday,
  formatIsoDate,
  formatMonthHeading,
  formatMonthShort,
  formatReadableDate,
  getTodayIso,
  milestoneOccursInMonth,
  milestoneOccursOnDay,
  parseIsoDate,
  triggerIcsDownload,
} from '../utils/examCalendar';
import {
  buildReminderDocId,
  formatScheduledTriggerSummary,
  formatTriggerDateTime,
} from '../utils/examReminderScheduler';
import { CalendarReminderModal } from './CalendarReminderModal';
import { CalendarPushSchedulerSection } from './CalendarPushSchedulerSection';

const LS_TRACKED_CALENDAR_IDS = 'indian_stats_tracked_calendar_v1';
const LS_CALENDAR_VIEW_MODE = 'indian_stats_calendar_view_mode_v1';

type CalendarViewMode = 'grid' | 'timeline';

const WEEKDAYS_FULL = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const WEEKDAYS_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

const TYPE_META: Record<
  CalendarMilestoneType,
  {
    label: string;
    shortLabel: string;
    textClass: string;
    chipBgClass: string;
    dotClass: string;
    Icon: React.FC<{ className?: string; 'aria-hidden'?: boolean }>;
  }
> = {
  exam_date: {
    label: 'Exam Date',
    shortLabel: 'Exam',
    textClass: 'text-[#8B1E24] dark:text-[#F87171]',
    chipBgClass:
      'bg-rose-50/90 text-[#8B1E24] border-rose-200/80 dark:bg-rose-950/45 dark:text-rose-200 dark:border-rose-900/70',
    dotClass: 'bg-[#8B1E24] dark:bg-[#F87171]',
    Icon: GraduationCap,
  },
  admit_card: {
    label: 'Admit Card Release',
    shortLabel: 'Admit',
    textClass: 'text-indigo-700 dark:text-indigo-300',
    chipBgClass:
      'bg-indigo-50/90 text-indigo-800 border-indigo-200/80 dark:bg-indigo-950/45 dark:text-indigo-200 dark:border-indigo-900/70',
    dotClass: 'bg-indigo-600 dark:bg-indigo-400',
    Icon: FileCheck2,
  },
  application_deadline: {
    label: 'Form Last Date',
    shortLabel: 'Last Date',
    textClass: 'text-amber-700 dark:text-amber-300',
    chipBgClass:
      'bg-amber-50/90 text-amber-800 border-amber-200/80 dark:bg-amber-950/40 dark:text-amber-200 dark:border-amber-900/65',
    dotClass: 'bg-amber-600 dark:bg-amber-400',
    Icon: Clock,
  },
  result_milestone: {
    label: 'Result Declaration',
    shortLabel: 'Result',
    textClass: 'text-emerald-700 dark:text-emerald-300',
    chipBgClass:
      'bg-emerald-50/90 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/40 dark:text-emerald-200 dark:border-emerald-900/65',
    dotClass: 'bg-emerald-600 dark:bg-emerald-400',
    Icon: Award,
  },
};

function readLocalTrackedIds(): string[] {
  try {
    const raw = window.localStorage.getItem(LS_TRACKED_CALENDAR_IDS);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((v): v is string => typeof v === 'string');
  } catch {
    return [];
  }
}

function formatCountdownText(iso: string, todayIso: string): string {
  const diff = diffDaysFromToday(iso, todayIso);
  if (diff === 0) return 'Today';
  if (diff === 1) return 'Tomorrow';
  if (diff > 1) return `In ${diff}d`;
  if (diff === -1) return 'Yesterday';
  return `${Math.abs(diff)}d ago`;
}

function readInitialViewMode(): CalendarViewMode {
  try {
    const raw = window.localStorage.getItem(LS_CALENDAR_VIEW_MODE);
    if (raw === 'timeline' || raw === 'agenda') return 'timeline';
    if (raw === 'grid') return 'grid';
  } catch {
    // Ignore storage read errors
  }
  return 'grid';
}

function formatCompactDateParts(iso: string): {
  day: string;
  weekday: string;
  monthShort: string;
} {
  const parsed = parseIsoDate(iso);
  if (!parsed) return { day: '--', weekday: '', monthShort: '' };
  return {
    day: String(parsed.getDate()).padStart(2, '0'),
    weekday: WEEKDAYS_FULL[parsed.getDay()],
    monthShort: parsed.toLocaleDateString('en-IN', { month: 'short' }),
  };
}

function formatSelectedDateHeading(iso: string): string {
  const parsed = parseIsoDate(iso);
  if (!parsed) return iso;
  return parsed.toLocaleDateString('en-IN', {
    weekday: 'long',
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  });
}

export const ExamCalendarView: React.FC = () => {
  const {
    posts,
    isJobSaved,
    toggleSaveJob,
    scheduledReminders,
    previewScheduledReminderPush,
    pushToast,
  } = usePortal();

  const todayIso = useMemo(() => getTodayIso(), []);
  const initialDate = useMemo(() => parseIsoDate(todayIso) ?? new Date(2026, 11, 8), [todayIso]);

  const [viewYear, setViewYear] = useState<number>(initialDate.getFullYear());
  const [viewMonth, setViewMonth] = useState<number>(initialDate.getMonth());
  const [selectedDayIso, setSelectedDayIso] = useState<string>(todayIso);
  const [typeFilter, setTypeFilter] = useState<CalendarMilestoneType | 'all'>('all');
  const [categoryFilter, setCategoryFilter] = useState<ExamCategory | 'all'>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [trackedOnly, setTrackedOnly] = useState<boolean>(false);
  const [displayMode, setDisplayMode] = useState<CalendarViewMode>(() => readInitialViewMode());
  const [localTrackedIds, setLocalTrackedIds] = useState<string[]>(() => readLocalTrackedIds());
  const [reminderModal, setReminderModal] = useState<{
    open: boolean;
    milestone: CalendarMilestone | null;
    existingReminder: ScheduledExamReminder | null;
  }>({
    open: false,
    milestone: null,
    existingReminder: null,
  });
  const dayInspectorRef = useRef<HTMLElement | null>(null);
  const pushSchedulerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_CALENDAR_VIEW_MODE, displayMode);
    } catch {
      // Ignore storage quota errors
    }
  }, [displayMode]);

  useEffect(() => {
    try {
      window.localStorage.setItem(LS_TRACKED_CALENDAR_IDS, JSON.stringify(localTrackedIds));
    } catch {
      // Ignore storage quota errors
    }
  }, [localTrackedIds]);

  const postById = useMemo(() => {
    const map = new Map<string, SarkariPost>();
    for (const post of posts) {
      map.set(post.id, post);
    }
    return map;
  }, [posts]);

  const allMilestones = useMemo(() => buildExamCalendarMilestones(posts), [posts]);

  const isMilestoneTracked = (item: CalendarMilestone): boolean => {
    if (item.postId && isJobSaved(item.postId)) return true;
    return localTrackedIds.includes(item.id);
  };

  const handleToggleTrack = (item: CalendarMilestone) => {
    const linkedPost = item.postId ? postById.get(item.postId) : undefined;
    if (linkedPost) {
      void toggleSaveJob(linkedPost).catch(() => {
        pushToast('Unable to update saved exam', 'Please check your connection and try again.', 'alert');
      });
      return;
    }
    setLocalTrackedIds((prev) => {
      const exists = prev.includes(item.id);
      const next = exists ? prev.filter((id) => id !== item.id) : [...prev, item.id];
      pushToast(
        exists ? 'Removed from calendar tracker' : 'Added to your exam tracker',
        `${item.shortTitle} · ${item.dateLabel}`,
        exists ? 'info' : 'success'
      );
      return next;
    });
  };

  const reminderById = useMemo(() => {
    const map = new Map<string, ScheduledExamReminder>();
    for (const r of scheduledReminders) {
      map.set(r.id, r);
      map.set(r.postId, r);
      map.set(buildReminderDocId(sanitizeId(r.postId, 64)), r);
    }
    return map;
  }, [scheduledReminders]);

  const getMilestoneReminder = (item: CalendarMilestone): ScheduledExamReminder | undefined => {
    const cleanPostId = sanitizeId(item.postId || item.id, 64);
    const expectedDocId = buildReminderDocId(cleanPostId);
    return reminderById.get(expectedDocId) ?? reminderById.get(cleanPostId);
  };

  const armedReminderCount = useMemo(
    () => scheduledReminders.filter((r) => r.status === 'scheduled').length,
    [scheduledReminders]
  );

  const armedDatesSet = useMemo(() => {
    const set = new Set<string>();
    for (const r of scheduledReminders) {
      if (r.status === 'scheduled' && r.examDateIso) {
        set.add(r.examDateIso);
      }
    }
    return set;
  }, [scheduledReminders]);

  const upcomingMilestonesForPicker = useMemo(
    () => allMilestones.filter((item) => (item.endDate || item.date) >= todayIso),
    [allMilestones, todayIso]
  );

  const formatLeadShort = (hours: number): string =>
    hours >= 72 && hours % 24 === 0 ? `${hours / 24}d` : `${hours}h`;

  const openReminderModalForMilestone = (item: CalendarMilestone) => {
    const existing = getMilestoneReminder(item) ?? null;
    setReminderModal({
      open: true,
      milestone: item,
      existingReminder: existing,
    });
  };

  const openReminderModalForExisting = (reminder: ScheduledExamReminder) => {
    const matchedMilestone =
      allMilestones.find(
        (m) => sanitizeId(m.postId || m.id, 64) === sanitizeId(reminder.postId, 64)
      ) ?? null;
    setReminderModal({
      open: true,
      milestone: matchedMilestone,
      existingReminder: reminder,
    });
  };

  const openNewCustomReminderModal = () => {
    setReminderModal({
      open: true,
      milestone: null,
      existingReminder: null,
    });
  };

  const scrollToPushScheduler = () => {
    pushSchedulerRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Filtered across ALL months (used for month jump counts, upcoming radar, and current month)
  const globallyFilteredMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMilestones.filter((item) => {
      if (typeFilter !== 'all' && item.type !== typeFilter) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (trackedOnly && !isMilestoneTracked(item)) return false;
      if (q) {
        const hay =
          `${item.title} ${item.shortTitle} ${item.board} ${item.category} ${item.state} ${item.stageLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allMilestones, typeFilter, categoryFilter, trackedOnly, searchQuery, localTrackedIds, isJobSaved]);

  // All milestones in the active month (ignoring typeFilter so KPI cards show full month breakdown)
  const activeMonthBaseMilestones = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allMilestones.filter((item) => {
      if (!milestoneOccursInMonth(item, viewYear, viewMonth)) return false;
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (trackedOnly && !isMilestoneTracked(item)) return false;
      if (q) {
        const hay =
          `${item.title} ${item.shortTitle} ${item.board} ${item.category} ${item.state} ${item.stageLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allMilestones, viewYear, viewMonth, categoryFilter, trackedOnly, searchQuery, localTrackedIds, isJobSaved]);

  // Active month milestones respecting every filter (including typeFilter)
  const activeMonthMilestones = useMemo(
    () =>
      globallyFilteredMilestones.filter((item) =>
        milestoneOccursInMonth(item, viewYear, viewMonth)
      ),
    [globallyFilteredMilestones, viewYear, viewMonth]
  );

  const monthStats = useMemo(() => {
    let examCount = 0;
    let admitCount = 0;
    let deadlineCount = 0;
    let resultCount = 0;
    for (const item of activeMonthBaseMilestones) {
      if (item.type === 'exam_date') examCount += 1;
      else if (item.type === 'admit_card') admitCount += 1;
      else if (item.type === 'application_deadline') deadlineCount += 1;
      else resultCount += 1;
    }
    return {
      total: activeMonthBaseMilestones.length,
      examCount,
      admitCount,
      deadlineCount,
      resultCount,
    };
  }, [activeMonthBaseMilestones]);

  // 7-month quick jump strip starting from current month (or Dec 2026)
  const quickMonths = useMemo(() => {
    const baseYear = initialDate.getFullYear();
    const baseMonth = initialDate.getMonth();
    const list: Array<{ year: number; month: number; label: string; count: number }> = [];
    for (let offset = 0; offset < 7; offset += 1) {
      const d = new Date(baseYear, baseMonth + offset, 1);
      const y = d.getFullYear();
      const m = d.getMonth();
      const count = globallyFilteredMilestones.filter((item) =>
        milestoneOccursInMonth(item, y, m)
      ).length;
      list.push({ year: y, month: m, label: formatMonthShort(y, m), count });
    }
    return list;
  }, [initialDate, globallyFilteredMilestones]);

  const gridCells = useMemo(
    () => buildMonthGridCells(viewYear, viewMonth, todayIso),
    [viewYear, viewMonth, todayIso]
  );

  // Map each visible cell ISO date -> sorted milestones occurring on that day
  const milestonesByCellIso = useMemo(() => {
    const map = new Map<string, CalendarMilestone[]>();
    for (const cell of gridCells) {
      const matches = globallyFilteredMilestones.filter((item) =>
        milestoneOccursOnDay(item, cell.iso)
      );
      if (matches.length > 0) {
        map.set(cell.iso, matches);
      }
    }
    return map;
  }, [gridCells, globallyFilteredMilestones]);

  const selectedDayMilestones = useMemo(
    () =>
      globallyFilteredMilestones.filter((item) =>
        milestoneOccursOnDay(item, selectedDayIso)
      ),
    [globallyFilteredMilestones, selectedDayIso]
  );

  // Next 6 upcoming milestones from today onward, synced with the active quick-filter pill
  const upcomingRadar = useMemo(
    () =>
      globallyFilteredMilestones
        .filter((item) => {
          if ((item.endDate || item.date) < todayIso) return false;
          if (typeFilter !== 'all') return true;
          return (
            item.type === 'exam_date' ||
            item.type === 'admit_card' ||
            item.type === 'result_milestone'
          );
        })
        .slice(0, 6),
    [globallyFilteredMilestones, todayIso, typeFilter]
  );

  const upcomingRadarHeading = useMemo(() => {
    switch (typeFilter) {
      case 'admit_card':
        return 'Next Admit Card Releases';
      case 'exam_date':
        return 'Next Exam Dates';
      case 'result_milestone':
        return 'Next Result Declarations';
      case 'application_deadline':
        return 'Next Form Deadlines';
      default:
        return 'Upcoming Board Milestones';
    }
  }, [typeFilter]);

  // Group active month milestones by start date for Agenda view
  const groupedAgenda = useMemo(() => {
    const groups = new Map<string, CalendarMilestone[]>();
    for (const item of activeMonthMilestones) {
      const bucket = groups.get(item.date);
      if (bucket) bucket.push(item);
      else groups.set(item.date, [item]);
    }
    return Array.from(groups.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [activeMonthMilestones]);

  const hasActiveFilters =
    typeFilter !== 'all' ||
    categoryFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    trackedOnly;

  const navigateMonth = (delta: number) => {
    const next = new Date(viewYear, viewMonth + delta, 1);
    const nextY = next.getFullYear();
    const nextM = next.getMonth();
    setViewYear(nextY);
    setViewMonth(nextM);
    // Select either today (if in target month) or first event in that month, else 1st of month
    if (nextY === initialDate.getFullYear() && nextM === initialDate.getMonth()) {
      setSelectedDayIso(todayIso);
    } else {
      const firstInMonth = globallyFilteredMilestones.find((item) =>
        milestoneOccursInMonth(item, nextY, nextM)
      );
      setSelectedDayIso(firstInMonth ? firstInMonth.date : formatIsoDate(nextY, nextM, 1));
    }
  };

  const jumpToMonth = (year: number, month: number) => {
    setViewYear(year);
    setViewMonth(month);
    if (year === initialDate.getFullYear() && month === initialDate.getMonth()) {
      setSelectedDayIso(todayIso);
    } else {
      const firstInMonth = globallyFilteredMilestones.find((item) =>
        milestoneOccursInMonth(item, year, month)
      );
      setSelectedDayIso(firstInMonth ? firstInMonth.date : formatIsoDate(year, month, 1));
    }
  };

  const jumpToDate = (iso: string) => {
    const parsed = parseIsoDate(iso);
    if (!parsed) return;
    setViewYear(parsed.getFullYear());
    setViewMonth(parsed.getMonth());
    setSelectedDayIso(iso);
  };

  const handleJumpNextUpcoming = () => {
    const nextEvent =
      globallyFilteredMilestones.find((item) => item.date >= selectedDayIso) ??
      globallyFilteredMilestones.find((item) => item.date >= todayIso) ??
      globallyFilteredMilestones[0];
    if (nextEvent) {
      jumpToDate(nextEvent.date);
    }
  };

  const handleExportMonthIcs = () => {
    if (activeMonthMilestones.length === 0) {
      pushToast('No milestones to export', 'Adjust filters or switch to a month with scheduled dates.', 'info');
      return;
    }
    const slug = `${viewYear}-${String(viewMonth + 1).padStart(2, '0')}`;
    triggerIcsDownload(
      activeMonthMilestones,
      `indian-stats-exam-schedule-${slug}.ics`,
      `Indian Stats Exam Schedule (${formatMonthHeading(viewYear, viewMonth)})`
    );
    pushToast(
      'Calendar (.ics) downloaded',
      `${activeMonthMilestones.length} milestones exported for ${formatMonthHeading(viewYear, viewMonth)}.`,
      'success'
    );
  };

  const handleExportSingleIcs = (item: CalendarMilestone) => {
    triggerIcsDownload(
      [item],
      `${item.board.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${item.date}.ics`,
      `${item.board} Exam Milestone`
    );
    pushToast('Milestone saved to calendar file', `${item.shortTitle} (${item.dateLabel})`, 'success');
  };

  const resetAllFilters = () => {
    setTypeFilter('all');
    setCategoryFilter('all');
    setSearchQuery('');
    setTrackedOnly(false);
  };

  const renderMilestoneDetailCard = (item: CalendarMilestone) => {
    const meta = TYPE_META[item.type];
    const TypeIcon = meta.Icon;
    const tracked = isMilestoneTracked(item);
    const countdown = formatCountdownText(item.date, todayIso);
    const isPast = diffDaysFromToday(item.endDate || item.date, todayIso) < 0;
    const activeReminder = getMilestoneReminder(item);
    const isReminderArmed = activeReminder?.status === 'scheduled';
    const isReminderPaused = activeReminder?.status === 'paused';

    return (
      <article
        key={item.id}
        className="rounded-xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#141A22] p-3.5 sm:p-4 space-y-2.5 transition-colors hover:border-stone-300 dark:hover:border-stone-700"
      >
        {/* Clean Unboxed Metadata Header Line */}
        <div className="flex items-center justify-between gap-2 text-[11px] leading-snug">
          <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
            <TypeIcon className={`w-3.5 h-3.5 shrink-0 ${meta.textClass}`} aria-hidden={true} />
            <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
              ·
            </span>
            <span className="font-semibold text-stone-700 dark:text-stone-300">{item.board}</span>
            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
              ·
            </span>
            <span className="text-stone-500 dark:text-stone-400">
              {item.confidence === 'confirmed' ? 'Confirmed' : 'Tentative'}
            </span>
          </div>
          <span
            className={`font-mono-tabular font-semibold whitespace-nowrap shrink-0 ${
              isPast
                ? 'text-stone-400 dark:text-stone-500'
                : item.date === todayIso
                  ? 'text-[#8B1E24] dark:text-[#F87171]'
                  : 'text-stone-600 dark:text-stone-300'
            }`}
          >
            {countdown}
          </span>
        </div>

        {/* Title & Stage Details */}
        <div>
          <h3 className="text-sm font-bold text-stone-950 dark:text-stone-50 leading-snug">
            {item.title}
          </h3>
          <p className="mt-1 text-xs text-stone-600 dark:text-stone-400 leading-relaxed">
            <span className="font-mono-tabular font-medium text-stone-800 dark:text-stone-200">
              {item.dateLabel}
            </span>
            <span aria-hidden="true" className="mx-1.5 text-stone-300 dark:text-stone-700">
              ·
            </span>
            <span>{item.stageLabel}</span>
            {item.vacancies ? (
              <>
                <span aria-hidden="true" className="mx-1.5 text-stone-300 dark:text-stone-700">
                  ·
                </span>
                <span className="font-mono-tabular">
                  {item.vacancies.toLocaleString('en-IN')} vacancies
                </span>
              </>
            ) : null}
          </p>
          {item.notes && (
            <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400 leading-relaxed line-clamp-2">
              {item.notes}
            </p>
          )}
          {activeReminder && (isReminderArmed || isReminderPaused) && (
            <p className="mt-2 pt-2 border-t border-stone-100 dark:border-stone-800/70 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-mono-tabular text-[#0F5E59] dark:text-teal-300">
              <BellRing className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span className="font-semibold">
                {isReminderPaused
                  ? `Push paused (${formatLeadShort(activeReminder.leadHours)} before)`
                  : `${formatLeadShort(activeReminder.leadHours)} push armed`}
              </span>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                ·
              </span>
              <span className="text-stone-600 dark:text-stone-300">
                {formatTriggerDateTime(activeReminder.scheduledForMs)}
              </span>
              {isReminderArmed && (
                <>
                  <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                    ·
                  </span>
                  <span className="font-semibold text-[#8B1E24] dark:text-[#F87171]">
                    {formatScheduledTriggerSummary(activeReminder)}
                  </span>
                </>
              )}
            </p>
          )}
        </div>

        {/* Action Controls Row */}
        <div className="pt-2 border-t border-stone-100 dark:border-stone-800/80 flex flex-wrap items-center gap-2">
          {item.postId ? (
            <Link
              to={getPostPath(item.postId, item.type === 'admit_card')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-3 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
            >
              <span>{item.type === 'admit_card' ? 'Admit Card Desk' : 'Notice Details'}</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </Link>
          ) : (
            (() => {
              const safeBoardUrl = resolveOfficialUrl(item.officialUrl, '');
              return safeBoardUrl ? (
                <a
                  href={safeBoardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white px-3 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-white dark:text-stone-950 transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Official Board Portal</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              ) : null;
            })()
          )}

          <button
            type="button"
            onClick={() => handleToggleTrack(item)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tracked
                ? 'border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            {tracked ? (
              <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
            ) : (
              <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
            )}
            <span>{tracked ? 'Tracked' : 'Track'}</span>
          </button>

          {!isPast && (
            <button
              type="button"
              onClick={() => openReminderModalForMilestone(item)}
              aria-label={
                isReminderArmed
                  ? `Customize or cancel push reminder for ${item.shortTitle}`
                  : `Schedule push notification reminder for ${item.shortTitle}`
              }
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isReminderArmed
                  ? 'border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                  : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-[#8B1E24] dark:hover:border-[#F87171]'
              }`}
            >
              {isReminderArmed ? (
                <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
              ) : (
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>
                {isReminderArmed && activeReminder
                  ? `${formatLeadShort(activeReminder.leadHours)} Armed`
                  : isReminderPaused
                    ? 'Paused'
                    : 'Schedule Push'}
              </span>
            </button>
          )}

          {isReminderArmed && activeReminder && (
            <button
              type="button"
              onClick={() =>
                void previewScheduledReminderPush(activeReminder.id).catch(() => {
                  pushToast('Preview unavailable', 'Could not trigger test push.', 'alert');
                })
              }
              title="Send instant test push notification"
              aria-label={`Send test push notification for ${item.shortTitle}`}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Send className="w-3 h-3" aria-hidden="true" />
              <span>Test</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => handleExportSingleIcs(item)}
            aria-label={`Add ${item.shortTitle} to calendar (.ics)`}
            className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 min-h-[40px] sm:min-h-[36px] text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <CalendarPlus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>.ics</span>
          </button>

          {item.postId &&
            (() => {
              const safeBoardUrl = resolveOfficialUrl(item.officialUrl, '');
              return safeBoardUrl ? (
                <a
                  href={safeBoardUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="ml-auto inline-flex items-center gap-1 text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 py-1 whitespace-nowrap shrink-0"
                >
                  <span>Board Site</span>
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              ) : null;
            })()}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6 sm:space-y-7">
      {/* Page Masthead */}
      <section className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-5 border-b border-stone-200/80 dark:border-stone-800">
        <div className="min-w-0 max-w-2xl">
          <p className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171]">
            Official Examination Schedule · 2026–2027 Season
          </p>
          <h1 className="mt-1 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-950 dark:text-stone-50 [text-wrap:balance]">
            Monthly Exam &amp; Admit Card Calendar
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
            Track upcoming UPSC, SSC, Railway, Banking, CBSE, NTA, and State Board exam windows,
            admit card release dates, and final form cutoffs in one synchronized planner.
          </p>
        </div>

        <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 shrink-0 w-full sm:w-auto">
          <button
            type="button"
            onClick={scrollToPushScheduler}
            className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-3 sm:px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>
              {armedReminderCount > 0
                ? `Push Alerts (${armedReminderCount})`
                : 'Schedule Push Alerts'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleExportMonthIcs}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141A22] px-3 sm:px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span className="sm:hidden">Export .ics</span>
            <span className="hidden sm:inline">Export (.ics)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#141A22] px-3 sm:px-3.5 py-2 min-h-[42px] sm:min-h-[38px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>Print</span>
          </button>
        </div>
      </section>

      {/* Top Quick-Filter Pill Badges Bar */}
      <nav
        aria-label="Quick-filter milestones by release type"
        className="no-print flex items-center gap-2 overflow-x-auto no-scrollbar py-0.5"
      >
        {(
          [
            {
              id: 'all' as const,
              label: 'All Milestones',
              count: monthStats.total,
              Icon: CalendarDays,
              activeClass:
                'border-stone-900 bg-stone-900 text-white dark:border-stone-100 dark:bg-stone-100 dark:text-stone-950',
              inactiveClass:
                'border-stone-200/90 bg-white text-stone-700 hover:border-stone-400 hover:text-stone-950 dark:border-stone-700/90 dark:bg-[#141A22] dark:text-stone-200 dark:hover:border-stone-500',
              iconInactiveClass: 'text-stone-500 dark:text-stone-400',
              countActiveClass: 'bg-white/20 text-white dark:bg-stone-900/15 dark:text-stone-950',
              countInactiveClass:
                'bg-stone-100 text-stone-600 dark:bg-stone-800 dark:text-stone-300',
            },
            {
              id: 'admit_card' as const,
              label: 'Admit Card Releases',
              count: monthStats.admitCount,
              Icon: FileCheck2,
              activeClass:
                'border-indigo-700 bg-indigo-700 text-white dark:border-indigo-500 dark:bg-indigo-500 dark:text-white',
              inactiveClass:
                'border-indigo-200/90 bg-indigo-50/55 text-indigo-900 hover:border-indigo-400 hover:bg-indigo-50 dark:border-indigo-900/75 dark:bg-indigo-950/30 dark:text-indigo-200 dark:hover:border-indigo-700',
              iconInactiveClass: 'text-indigo-700 dark:text-indigo-300',
              countActiveClass: 'bg-white/20 text-white',
              countInactiveClass:
                'bg-indigo-100/90 text-indigo-800 dark:bg-indigo-900/60 dark:text-indigo-200',
            },
            {
              id: 'exam_date' as const,
              label: 'Exam Dates',
              count: monthStats.examCount,
              Icon: GraduationCap,
              activeClass:
                'border-[#8B1E24] bg-[#8B1E24] text-white dark:border-[#C8373E] dark:bg-[#C8373E] dark:text-white',
              inactiveClass:
                'border-rose-200/90 bg-rose-50/55 text-[#7A181E] hover:border-[#8B1E24]/60 hover:bg-rose-50 dark:border-rose-900/75 dark:bg-rose-950/30 dark:text-rose-200 dark:hover:border-rose-700',
              iconInactiveClass: 'text-[#8B1E24] dark:text-[#F87171]',
              countActiveClass: 'bg-white/20 text-white',
              countInactiveClass:
                'bg-rose-100/90 text-[#8B1E24] dark:bg-rose-900/60 dark:text-rose-200',
            },
            {
              id: 'result_milestone' as const,
              label: 'Result Declarations',
              count: monthStats.resultCount,
              Icon: Award,
              activeClass:
                'border-emerald-700 bg-emerald-700 text-white dark:border-emerald-600 dark:bg-emerald-600 dark:text-white',
              inactiveClass:
                'border-emerald-200/90 bg-emerald-50/55 text-emerald-900 hover:border-emerald-400 hover:bg-emerald-50 dark:border-emerald-900/75 dark:bg-emerald-950/30 dark:text-emerald-200 dark:hover:border-emerald-700',
              iconInactiveClass: 'text-emerald-700 dark:text-emerald-300',
              countActiveClass: 'bg-white/20 text-white',
              countInactiveClass:
                'bg-emerald-100/90 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-200',
            },
            {
              id: 'application_deadline' as const,
              label: 'Form Deadlines',
              count: monthStats.deadlineCount,
              Icon: Clock,
              activeClass:
                'border-amber-700 bg-amber-700 text-white dark:border-amber-600 dark:bg-amber-600 dark:text-white',
              inactiveClass:
                'border-amber-200/90 bg-amber-50/55 text-amber-900 hover:border-amber-400 hover:bg-amber-50 dark:border-amber-900/75 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:border-amber-700',
              iconInactiveClass: 'text-amber-700 dark:text-amber-300',
              countActiveClass: 'bg-white/20 text-white',
              countInactiveClass:
                'bg-amber-100/90 text-amber-800 dark:bg-amber-900/60 dark:text-amber-200',
            },
          ] as const
        ).map((pill) => {
          const active = typeFilter === pill.id;
          const PillIcon = pill.Icon;
          return (
            <button
              key={pill.id}
              type="button"
              aria-pressed={active}
              onClick={() =>
                setTypeFilter((prev) =>
                  pill.id === 'all' ? 'all' : prev === pill.id ? 'all' : pill.id
                )
              }
              className={`inline-flex items-center gap-2 rounded-full border pl-3.5 pr-2.5 py-2 min-h-[40px] sm:min-h-[38px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24] focus-visible:ring-offset-1 dark:focus-visible:ring-[#F87171] ${
                active ? pill.activeClass : pill.inactiveClass
              }`}
            >
              <PillIcon
                className={`w-3.5 h-3.5 shrink-0 ${active ? 'text-current' : pill.iconInactiveClass}`}
                aria-hidden="true"
              />
              <span>{pill.label}</span>
              <span
                className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full font-mono-tabular text-[11px] font-bold leading-none ${
                  active ? pill.countActiveClass : pill.countInactiveClass
                }`}
              >
                {pill.count}
              </span>
            </button>
          );
        })}

        {typeFilter !== 'all' && (
          <button
            type="button"
            onClick={() => setTypeFilter('all')}
            className="inline-flex items-center gap-1 rounded-full border border-stone-200 dark:border-stone-700 bg-transparent px-3 py-2 min-h-[40px] sm:min-h-[38px] text-xs font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Clear</span>
          </button>
        )}
      </nav>

      {/* 4-Column Interactive Month Summary Bar */}
      <section
        aria-label="Selected Month Milestone Summary"
        className="rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden"
      >
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*:nth-child(even)]:border-l [&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 lg:[&>*:nth-child(n+2)]:border-l [&>*]:border-stone-200/75 dark:[&>*]:border-stone-800">
          {(
            [
              {
                key: 'all' as const,
                label: `${formatMonthHeading(viewYear, viewMonth)} Total`,
                value: monthStats.total,
                hint: 'All scheduled board milestones',
                accent: 'text-stone-950 dark:text-stone-50',
              },
              {
                key: 'exam_date' as const,
                label: 'Exam Dates',
                value: monthStats.examCount,
                hint: 'Written, CBT & board papers',
                accent: 'text-[#8B1E24] dark:text-[#F87171]',
              },
              {
                key: 'admit_card' as const,
                label: 'Admit Card Releases',
                value: monthStats.admitCount,
                hint: 'Hall tickets & exam city slips',
                accent: 'text-indigo-700 dark:text-indigo-300',
              },
              {
                key: 'application_deadline' as const,
                label: 'Form Cutoffs & Results',
                value: monthStats.deadlineCount + monthStats.resultCount,
                hint: `${monthStats.deadlineCount} deadlines · ${monthStats.resultCount} results`,
                accent: 'text-amber-700 dark:text-amber-300',
              },
            ] as const
          ).map((stat) => {
            const active =
              typeFilter === stat.key ||
              (stat.key === 'application_deadline' && typeFilter === 'result_milestone');
            return (
              <button
                key={stat.key}
                type="button"
                onClick={() =>
                  setTypeFilter((prev) => (prev === stat.key ? 'all' : stat.key))
                }
                className={`p-3.5 sm:p-4 text-left transition-colors cursor-pointer min-w-0 ${
                  active
                    ? 'bg-stone-50 dark:bg-[#18202A]'
                    : 'hover:bg-stone-50/70 dark:hover:bg-[#151C25]'
                }`}
              >
                <p className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">
                  {stat.label}
                </p>
                <p
                  className={`mt-1.5 text-2xl sm:text-[28px] font-extrabold font-mono-tabular leading-none ${stat.accent}`}
                >
                  {stat.value}
                </p>
                <p className="mt-1.5 text-[11px] text-stone-500 dark:text-stone-400 truncate">
                  {stat.hint}
                </p>
              </button>
            );
          })}
        </div>
      </section>

      {/* Month Navigation, Quick Month Jump Rail & Filters */}
      <section
        aria-label="Calendar Controls and Filters"
        className="no-print space-y-3 rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] p-3.5 sm:p-4"
      >
        {/* Row 1: Month Stepper + Today + Month/Agenda View Toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center justify-between sm:justify-start gap-2 min-w-0">
            <div className="inline-flex items-center rounded-xl border border-stone-200 dark:border-stone-700 bg-stone-50/80 dark:bg-[#0D1117] p-0.5 flex-1 sm:flex-initial justify-between min-w-0">
              <button
                type="button"
                onClick={() => navigateMonth(-1)}
                aria-label="Previous month"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              </button>
              <span className="px-1.5 sm:px-3 text-sm font-bold text-stone-950 dark:text-stone-50 font-mono-tabular min-w-[106px] sm:min-w-[138px] text-center whitespace-nowrap truncate">
                {formatMonthHeading(viewYear, viewMonth)}
              </span>
              <button
                type="button"
                onClick={() => navigateMonth(1)}
                aria-label="Next month"
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg text-stone-600 dark:text-stone-300 hover:bg-white dark:hover:bg-stone-800 hover:text-stone-950 dark:hover:text-white transition-colors cursor-pointer shrink-0"
              >
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => jumpToDate(todayIso)}
              className="inline-flex items-center justify-center rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 sm:px-3.5 h-10 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-500 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Today
            </button>
          </div>

          <div className="flex items-center justify-between sm:justify-end gap-2 sm:ml-auto">
            <button
              type="button"
              onClick={() => setTrackedOnly((v) => !v)}
              aria-pressed={trackedOnly}
              className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2.5 sm:px-3 h-10 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                trackedOnly
                  ? 'border-[#135E5A] bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400 dark:bg-teal-500/15 dark:text-teal-300'
                  : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 hover:border-stone-400'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span className="sm:hidden">Tracked</span>
              <span className="hidden sm:inline">My Tracked</span>
            </button>

            <div
              role="group"
              aria-label="Calendar View Mode"
              className="flex-1 sm:flex-initial grid grid-cols-2 sm:inline-flex items-center rounded-xl bg-stone-100 dark:bg-[#0D1117] border border-stone-200/80 dark:border-stone-800 p-0.5 min-w-0"
            >
              <button
                type="button"
                aria-pressed={displayMode === 'grid'}
                onClick={() => setDisplayMode('grid')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24] dark:focus-visible:ring-[#F87171] ${
                  displayMode === 'grid'
                    ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span className="sm:hidden">Grid</span>
                <span className="hidden sm:inline">Month Grid</span>
              </button>
              <button
                type="button"
                aria-pressed={displayMode === 'timeline'}
                onClick={() => setDisplayMode('timeline')}
                className={`inline-flex items-center justify-center gap-1.5 px-2.5 sm:px-3 h-9 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-[#8B1E24] dark:focus-visible:ring-[#F87171] ${
                  displayMode === 'timeline'
                    ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
                }`}
              >
                <List className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Timeline</span>
              </button>
            </div>
          </div>
        </div>

        {/* Row 2: Horizontal Quick Month Jump Rail */}
        <div
          role="tablist"
          aria-label="Quick Jump to Upcoming Months"
          className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5"
        >
          {quickMonths.map((qm) => {
            const active = qm.year === viewYear && qm.month === viewMonth;
            return (
              <button
                key={`${qm.year}-${qm.month}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => jumpToMonth(qm.year, qm.month)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 min-h-[36px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'border-[#8B1E24]/50 bg-[#8B1E24]/10 text-[#8B1E24] dark:border-[#E05A5F]/50 dark:bg-[#E05A5F]/15 dark:text-[#F87171]'
                    : 'border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-[#0D1117] text-stone-600 dark:text-stone-300 hover:border-stone-300 dark:hover:border-stone-700'
                }`}
              >
                <span>{qm.label}</span>
                <span className="font-mono-tabular text-[11px] opacity-75">{qm.count}</span>
              </button>
            );
          })}
        </div>

        {/* Row 3: Board Category Select + Search Input */}
        <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800/80 flex flex-col sm:flex-row sm:items-center gap-2.5">
          <div className="flex flex-1 flex-col sm:flex-row items-stretch sm:items-center gap-2">
            <select
              aria-label="Filter by Exam Board or Category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value as ExamCategory | 'all')}
              className="w-full sm:w-auto sm:min-w-[160px] h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-medium text-stone-800 dark:text-stone-200 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
            >
              <option value="all">All Boards &amp; Streams</option>
              {ALL_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <div className="relative flex-1 min-w-0">
              <Search
                className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter by exam, board (UPSC, CBSE, SSC, RRB)..."
                aria-label="Search exam calendar milestones"
                className="w-full h-10 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] pl-8 pr-8 text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:outline-none focus:border-[#8B1E24] dark:focus:border-[#F87171]"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear calendar search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetAllFilters}
                className="inline-flex items-center justify-center gap-1 rounded-xl border border-stone-200 dark:border-stone-700 px-3.5 h-10 text-xs font-medium text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Primary Workspace: 8-Col Monthly Grid / Compact Timeline + 4-Col Sticky Day Inspector & Radar */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 lg:gap-6 items-start">
        {/* Left Primary Column */}
        <div className="lg:col-span-8 space-y-4 min-w-0">
          <section
            aria-label={
              displayMode === 'grid'
                ? `${formatMonthHeading(viewYear, viewMonth)} Month Grid`
                : `${formatMonthHeading(viewYear, viewMonth)} Timeline Agenda`
            }
            className="rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden"
          >
            {/* Shared Legend & View Status Bar */}
            <div className="px-3.5 sm:px-4 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/75 dark:bg-[#0D1117] flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600 dark:text-stone-400">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {(
                  [
                    'exam_date',
                    'admit_card',
                    'application_deadline',
                    'result_milestone',
                  ] as CalendarMilestoneType[]
                ).map((tKey) => (
                  <span key={tKey} className="inline-flex items-center gap-1.5">
                    <span
                      aria-hidden="true"
                      className={`w-2 h-2 rounded-xs ${TYPE_META[tKey].dotClass}`}
                    />
                    <span>{TYPE_META[tKey].label}</span>
                  </span>
                ))}
              </div>
              <div className="flex items-center gap-2 font-mono-tabular text-stone-500 dark:text-stone-400">
                <span>
                  {activeMonthMilestones.length}{' '}
                  {activeMonthMilestones.length === 1 ? 'milestone' : 'milestones'}
                </span>
                {displayMode === 'timeline' && groupedAgenda.length > 0 && (
                  <>
                    <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                      ·
                    </span>
                    <span>
                      {groupedAgenda.length} {groupedAgenda.length === 1 ? 'date' : 'dates'}
                    </span>
                  </>
                )}
              </div>
            </div>

            {activeMonthMilestones.length === 0 && typeFilter !== 'all' && (
              <div className="no-print px-3.5 sm:px-4 py-2.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/90 dark:bg-[#141A22] flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-stone-300">
                  No{' '}
                  <strong className="font-semibold text-stone-900 dark:text-stone-100">
                    {TYPE_META[typeFilter].label}
                  </strong>{' '}
                  milestones in {formatMonthHeading(viewYear, viewMonth)}.
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {globallyFilteredMilestones.length > 0 && (
                    <button
                      type="button"
                      onClick={handleJumpNextUpcoming}
                      className="font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap cursor-pointer"
                    >
                      Jump to next match
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setTypeFilter('all')}
                    className="font-medium text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 whitespace-nowrap cursor-pointer"
                  >
                    Show all
                  </button>
                </div>
              </div>
            )}

            {displayMode === 'grid' ? (
              <>
                {/* Weekday Header Row */}
                <div className="grid grid-cols-7 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/40 dark:bg-[#121820]">
                  {WEEKDAYS_FULL.map((dayName, idx) => (
                    <div
                      key={dayName}
                      className={`py-2 px-1 sm:px-2.5 text-center sm:text-left text-[11px] font-semibold ${
                        idx === 0 || idx === 6
                          ? 'text-stone-400 dark:text-stone-500'
                          : 'text-stone-600 dark:text-stone-300'
                      }`}
                    >
                      <span className="hidden sm:inline">{dayName}</span>
                      <span className="sm:hidden">{WEEKDAYS_SHORT[idx]}</span>
                    </div>
                  ))}
                </div>

                {/* Traditional 7-Column Calendar Day Cells Matrix */}
                <div className="grid grid-cols-7">
                  {gridCells.map((cell, cellIndex) => {
                    const dayEvents = milestonesByCellIso.get(cell.iso) ?? [];
                    const isSelected = cell.iso === selectedDayIso;
                    const isLastRow = cellIndex >= gridCells.length - 7;

                    // Distinct types for compact mobile markers
                    const distinctTypes = Array.from(new Set(dayEvents.map((e) => e.type)));
                    const hasArmedAlert =
                      armedDatesSet.has(cell.iso) ||
                      dayEvents.some((ev) => getMilestoneReminder(ev)?.status === 'scheduled');

                    return (
                      <button
                        key={cell.iso}
                        type="button"
                        onClick={() => {
                          setSelectedDayIso(cell.iso);
                          if (!cell.inCurrentMonth) {
                            const parsed = parseIsoDate(cell.iso);
                            if (parsed) {
                              setViewYear(parsed.getFullYear());
                              setViewMonth(parsed.getMonth());
                            }
                          }
                          if (dayEvents.length > 0 && window.innerWidth < 1024) {
                            window.setTimeout(() => {
                              dayInspectorRef.current?.scrollIntoView({
                                behavior: 'smooth',
                                block: 'nearest',
                              });
                            }, 60);
                          }
                        }}
                        aria-label={`${formatReadableDate(cell.iso)}${
                          dayEvents.length > 0 ? `, ${dayEvents.length} scheduled milestones` : ''
                        }${hasArmedAlert ? ', push reminder armed' : ''}`}
                        aria-pressed={isSelected}
                        className={`group relative flex flex-col items-stretch text-left min-w-0 min-h-[56px] sm:min-h-[104px] lg:min-h-[114px] p-1 sm:p-2 border-r [&:nth-child(7n)]:border-r-0 ${
                          isLastRow ? '' : 'border-b'
                        } border-stone-200/75 dark:border-stone-800/90 transition-colors cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E24] dark:focus-visible:ring-[#F87171] ${
                          isSelected
                            ? 'bg-rose-50/75 dark:bg-[#1E1619] ring-1 ring-inset ring-[#8B1E24]/60 dark:ring-[#F87171]/60 z-10'
                            : !cell.inCurrentMonth
                              ? 'bg-stone-50/70 dark:bg-[#0B0F14]/70 text-stone-400 dark:text-stone-600'
                              : cell.isWeekend
                                ? 'bg-stone-50/35 dark:bg-[#0E131A] hover:bg-stone-100/60 dark:hover:bg-[#161E29]'
                                : 'bg-white dark:bg-[#11161D] hover:bg-stone-50/90 dark:hover:bg-[#161E29]'
                        }`}
                      >
                        {/* Day Header */}
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className={`inline-flex items-center justify-center font-mono-tabular text-xs sm:text-[13px] leading-none ${
                              cell.isToday
                                ? 'w-6 h-6 rounded-md bg-[#8B1E24] dark:bg-[#C8373E] text-white font-bold'
                                : isSelected
                                  ? 'font-bold text-[#8B1E24] dark:text-[#F87171]'
                                  : cell.inCurrentMonth
                                    ? 'font-semibold text-stone-800 dark:text-stone-200'
                                    : 'font-medium text-stone-400 dark:text-stone-600'
                            }`}
                          >
                            {cell.dayNumber}
                          </span>
                          <div className="flex items-center gap-1">
                            {hasArmedAlert && (
                              <BellRing
                                className="w-3 h-3 text-[#135E5A] dark:text-teal-400 shrink-0"
                                aria-hidden="true"
                              />
                            )}
                            {dayEvents.length > 0 && (
                              <span className="sm:hidden font-mono-tabular text-[10px] font-bold text-stone-500 dark:text-stone-400">
                                {dayEvents.length}
                              </span>
                            )}
                          </div>
                        </div>

                        {/* Mobile Compact Bars (<sm) */}
                        {distinctTypes.length > 0 && (
                          <div className="sm:hidden mt-auto pt-1.5 flex items-center gap-1 flex-wrap">
                            {distinctTypes.slice(0, 3).map((tKey) => (
                              <span
                                key={tKey}
                                aria-hidden="true"
                                className={`h-1.5 flex-1 min-w-[8px] max-w-[16px] rounded-xs ${TYPE_META[tKey].dotClass}`}
                              />
                            ))}
                          </div>
                        )}

                        {/* Desktop Inline Milestone Rows (sm+) */}
                        {dayEvents.length > 0 && (
                          <div className="hidden sm:flex flex-col gap-1 mt-1.5 min-w-0">
                            {dayEvents.slice(0, 2).map((ev) => {
                              const evMeta = TYPE_META[ev.type];
                              const evArmed = getMilestoneReminder(ev)?.status === 'scheduled';
                              return (
                                <div
                                  key={ev.id}
                                  className={`px-1.5 py-0.5 rounded-md border text-[10.5px] leading-tight font-medium flex items-center gap-1 min-w-0 ${evMeta.chipBgClass}`}
                                  title={`${evMeta.label}: ${ev.title}${evArmed ? ' (Push reminder armed)' : ''}`}
                                >
                                  <span className="truncate">
                                    <span className="font-bold">{ev.board}</span>{' '}
                                    <span className="opacity-90">{evMeta.shortLabel}</span>
                                  </span>
                                  {evArmed && (
                                    <BellRing className="w-2.5 h-2.5 shrink-0 ml-auto" aria-hidden="true" />
                                  )}
                                </div>
                              );
                            })}
                            {dayEvents.length > 2 && (
                              <span className="px-1 text-[10px] font-semibold font-mono-tabular text-stone-500 dark:text-stone-400">
                                +{dayEvents.length - 2} more
                              </span>
                            )}
                          </div>
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Subtle Month Grid Footer Prompt */}
                <div className="no-print px-3.5 sm:px-4 py-2.5 border-t border-stone-200/75 dark:border-stone-800 bg-stone-50/50 dark:bg-[#0D1117]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                  <span>
                    Selected:{' '}
                    <strong className="font-semibold text-stone-800 dark:text-stone-200 font-mono-tabular">
                      {formatReadableDate(selectedDayIso)}
                    </strong>
                    {' · '}
                    Tap any date to inspect milestones
                  </span>
                  <button
                    type="button"
                    onClick={() => setDisplayMode('timeline')}
                    className="inline-flex items-center gap-1 font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <List className="w-3 h-3" aria-hidden="true" />
                    <span>View compact timeline</span>
                  </button>
                </div>
              </>
            ) : (
              /* Compact Chronological Timeline / Agenda List for Active Month */
              <div>
                {groupedAgenda.length === 0 ? (
                  <div className="p-8 text-center">
                    <CalendarIcon
                      className="w-8 h-8 text-stone-300 dark:text-stone-600 mx-auto"
                      aria-hidden="true"
                    />
                    <h2 className="mt-3 text-base font-bold text-stone-900 dark:text-stone-100">
                      No milestones in {formatMonthHeading(viewYear, viewMonth)}
                    </h2>
                    <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 max-w-sm mx-auto">
                      {hasActiveFilters
                        ? 'Try clearing your board, type, or search filters to view all scheduled dates.'
                        : 'Jump to the next scheduled month to see upcoming board exam and admit card dates.'}
                    </p>
                    <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                      {hasActiveFilters && (
                        <button
                          type="button"
                          onClick={resetAllFilters}
                          className="rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer"
                        >
                          Reset Filters
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleJumpNextUpcoming}
                        className="rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-3.5 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-white transition-colors cursor-pointer"
                      >
                        Jump to Next Scheduled Event
                      </button>
                      <button
                        type="button"
                        onClick={() => setDisplayMode('grid')}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2 min-h-[40px] sm:min-h-[36px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer"
                      >
                        <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Open Month Grid</span>
                      </button>
                    </div>
                  </div>
                ) : (
                  <>
                    <ol className="divide-y divide-stone-200/75 dark:divide-stone-800/90">
                      {groupedAgenda.map(([dateIso, items]) => {
                        const dateParts = formatCompactDateParts(dateIso);
                        const isDateToday = dateIso === todayIso;
                        const isDateSelected = dateIso === selectedDayIso;
                        const countdown = formatCountdownText(dateIso, todayIso);
                        const isPastGroup = diffDaysFromToday(dateIso, todayIso) < 0;

                        return (
                          <li
                            key={dateIso}
                            className={`flex flex-col sm:flex-row transition-colors ${
                              isDateSelected
                                ? 'bg-rose-50/45 dark:bg-[#1A1518]'
                                : 'bg-white dark:bg-[#11161D]'
                            }`}
                          >
                            {/* Compact Left Date Rail */}
                            <button
                              type="button"
                              onClick={() => setSelectedDayIso(dateIso)}
                              aria-pressed={isDateSelected}
                              className="sm:w-[116px] shrink-0 px-3.5 py-2.5 sm:py-3.5 sm:border-r border-b sm:border-b-0 border-stone-100 dark:border-stone-800/80 flex sm:flex-col items-center sm:items-start justify-between sm:justify-start gap-2 text-left cursor-pointer hover:bg-stone-50/80 dark:hover:bg-[#161D27]/70 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E24]"
                            >
                              <div className="flex items-baseline sm:items-center gap-2">
                                <span
                                  className={`font-mono-tabular text-lg sm:text-xl font-extrabold leading-none ${
                                    isDateToday
                                      ? 'text-[#8B1E24] dark:text-[#F87171]'
                                      : isDateSelected
                                        ? 'text-[#8B1E24] dark:text-[#F87171]'
                                        : isPastGroup
                                          ? 'text-stone-400 dark:text-stone-500'
                                          : 'text-stone-950 dark:text-stone-50'
                                  }`}
                                >
                                  {dateParts.day}
                                </span>
                                <span className="text-[11px] font-semibold text-stone-500 dark:text-stone-400">
                                  {dateParts.weekday} · {dateParts.monthShort}
                                </span>
                              </div>
                              <span
                                className={`font-mono-tabular text-[11px] font-semibold ${
                                  isDateToday
                                    ? 'text-[#8B1E24] dark:text-[#F87171]'
                                    : isPastGroup
                                      ? 'text-stone-400 dark:text-stone-500'
                                      : 'text-stone-500 dark:text-stone-400'
                                }`}
                              >
                                {countdown}
                              </span>
                            </button>

                            {/* Compact Scannable Agenda Rows for This Date */}
                            <div className="flex-1 min-w-0 divide-y divide-stone-100 dark:divide-stone-800/75">
                              {items.map((item) => {
                                const meta = TYPE_META[item.type];
                                const tracked = isMilestoneTracked(item);
                                const isPastItem =
                                  diffDaysFromToday(item.endDate || item.date, todayIso) < 0;
                                const activeReminder = getMilestoneReminder(item);
                                const isReminderArmed = activeReminder?.status === 'scheduled';

                                return (
                                  <div
                                    key={item.id}
                                    onClick={() => {
                                      setSelectedDayIso(item.date);
                                      if (window.innerWidth < 1024) {
                                        dayInspectorRef.current?.scrollIntoView({
                                          behavior: 'smooth',
                                          block: 'nearest',
                                        });
                                      }
                                    }}
                                    role="button"
                                    tabIndex={0}
                                    onKeyDown={(e) => {
                                      if (e.key === 'Enter' || e.key === ' ') {
                                        e.preventDefault();
                                        setSelectedDayIso(item.date);
                                      }
                                    }}
                                    className="px-3.5 sm:px-4 py-2.5 sm:py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 sm:gap-3 cursor-pointer transition-colors hover:bg-stone-50/90 dark:hover:bg-[#161D27] focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#8B1E24]"
                                  >
                                    <div className="min-w-0 flex-1">
                                      <div className="flex items-center gap-1.5 text-[11px] leading-snug flex-wrap">
                                        <span
                                          aria-hidden="true"
                                          className={`w-2 h-2 rounded-xs shrink-0 ${meta.dotClass}`}
                                        />
                                        <span className={`font-semibold ${meta.textClass}`}>
                                          {meta.shortLabel}
                                        </span>
                                        <span
                                          aria-hidden="true"
                                          className="text-stone-300 dark:text-stone-700"
                                        >
                                          ·
                                        </span>
                                        <span className="font-semibold text-stone-700 dark:text-stone-300">
                                          {item.board}
                                        </span>
                                        {item.endDate && item.endDate !== item.date && (
                                          <>
                                            <span
                                              aria-hidden="true"
                                              className="text-stone-300 dark:text-stone-700"
                                            >
                                              ·
                                            </span>
                                            <span className="font-mono-tabular text-stone-500 dark:text-stone-400">
                                              {item.dateLabel}
                                            </span>
                                          </>
                                        )}
                                        <span
                                          aria-hidden="true"
                                          className="text-stone-300 dark:text-stone-700"
                                        >
                                          ·
                                        </span>
                                        <span className="text-stone-500 dark:text-stone-400">
                                          {item.confidence === 'confirmed'
                                            ? 'Confirmed'
                                            : 'Tentative'}
                                        </span>
                                      </div>

                                      <p className="mt-1 sm:mt-0.5 text-[13px] sm:text-sm font-bold text-stone-950 dark:text-stone-50 leading-snug line-clamp-2 sm:truncate">
                                        {item.title}
                                      </p>

                                      <p className="mt-0.5 text-[11.5px] text-stone-500 dark:text-stone-400 truncate">
                                        {item.stageLabel}
                                        {item.vacancies
                                          ? ` · ${item.vacancies.toLocaleString('en-IN')} vacancies`
                                          : ''}
                                      </p>
                                    </div>

                                    {/* Compact Quick Action Icons */}
                                    <div
                                      className="no-print flex items-center justify-end sm:justify-start gap-1.5 sm:gap-1 shrink-0"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      <button
                                        type="button"
                                        onClick={() => handleToggleTrack(item)}
                                        aria-label={
                                          tracked
                                            ? `Remove ${item.shortTitle} from tracked`
                                            : `Track ${item.shortTitle}`
                                        }
                                        aria-pressed={tracked}
                                        title={tracked ? 'Tracked' : 'Track milestone'}
                                        className={`inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border transition-colors cursor-pointer ${
                                          tracked
                                            ? 'border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                                            : 'border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 hover:border-stone-400'
                                        }`}
                                      >
                                        {tracked ? (
                                          <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                        ) : (
                                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                                        )}
                                      </button>

                                      {!isPastItem && (
                                        <button
                                          type="button"
                                          onClick={() => openReminderModalForMilestone(item)}
                                          aria-label={
                                            isReminderArmed && activeReminder
                                              ? `Edit ${formatLeadShort(activeReminder.leadHours)} push reminder for ${item.shortTitle}`
                                              : `Schedule push reminder for ${item.shortTitle}`
                                          }
                                          aria-pressed={isReminderArmed}
                                          title={
                                            isReminderArmed && activeReminder
                                              ? `${formatLeadShort(activeReminder.leadHours)} push armed · Click to edit`
                                              : 'Schedule push reminder'
                                          }
                                          className={`inline-flex items-center justify-center gap-1 h-9 sm:h-8 rounded-lg border transition-colors cursor-pointer ${
                                            isReminderArmed
                                              ? 'px-2 border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                                              : 'w-9 sm:w-8 border-stone-200 dark:border-stone-700 text-stone-500 dark:text-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:border-[#8B1E24]/60'
                                          }`}
                                        >
                                          {isReminderArmed ? (
                                            <>
                                              <BellRing className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                                              {activeReminder && (
                                                <span className="font-mono-tabular text-[11px] font-semibold">
                                                  {formatLeadShort(activeReminder.leadHours)}
                                                </span>
                                              )}
                                            </>
                                          ) : (
                                            <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                                          )}
                                        </button>
                                      )}

                                      {item.postId ? (
                                        <Link
                                          to={getPostPath(item.postId, item.type === 'admit_card')}
                                          aria-label={`Open ${item.shortTitle}`}
                                          title={
                                            item.type === 'admit_card'
                                              ? 'Open Admit Card Desk'
                                              : 'Open Notice Details'
                                          }
                                          className="inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-950 dark:hover:text-white transition-colors"
                                        >
                                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                        </Link>
                                      ) : (
                                        (() => {
                                          const safeBoardUrl = resolveOfficialUrl(item.officialUrl, '');
                                          return safeBoardUrl ? (
                                            <a
                                              href={safeBoardUrl}
                                              target="_blank"
                                              rel="noopener noreferrer"
                                              aria-label={`Open official board portal for ${item.shortTitle}`}
                                              title="Open Official Board Portal"
                                              className="inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 hover:text-stone-950 dark:hover:text-white transition-colors"
                                            >
                                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                            </a>
                                          ) : null;
                                        })()
                                      )}
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          </li>
                        );
                      })}
                    </ol>

                    {/* Subtle Timeline Footer Prompt */}
                    <div className="no-print px-3.5 sm:px-4 py-2.5 border-t border-stone-200/75 dark:border-stone-800 bg-stone-50/50 dark:bg-[#0D1117]/80 flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-500 dark:text-stone-400">
                      <span>Click any agenda row to inspect full details and .ics export</span>
                      <button
                        type="button"
                        onClick={() => setDisplayMode('grid')}
                        className="inline-flex items-center gap-1 font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <LayoutGrid className="w-3 h-3" aria-hidden="true" />
                        <span>Switch to Month Grid</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          {/* Inline Push Notification Reminder Scheduler Panel */}
          <CalendarPushSchedulerSection
            sectionRef={pushSchedulerRef}
            viewYear={viewYear}
            viewMonth={viewMonth}
            todayIso={todayIso}
            activeMonthMilestones={activeMonthMilestones}
            postById={postById}
            onOpenNewReminder={openNewCustomReminderModal}
            onEditReminder={openReminderModalForExisting}
            onJumpToDate={jumpToDate}
          />
        </div>

        {/* Right Side Rail: Selected Day Inspector + Upcoming Critical Radar */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20 min-w-0">
          {/* Selected Day Inspector */}
          <section
            ref={dayInspectorRef}
            aria-label="Selected Day Exam Schedule"
            className="rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] p-4 space-y-3.5"
          >
            <div className="pb-3 border-b border-stone-200/80 dark:border-stone-800 flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[#8B1E24] dark:text-[#F87171]">
                  Day Schedule · {formatCountdownText(selectedDayIso, todayIso)}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-stone-950 dark:text-stone-50 leading-snug">
                  {formatSelectedDateHeading(selectedDayIso)}
                </h2>
              </div>
              <span className="font-mono-tabular text-xs font-semibold text-stone-500 dark:text-stone-400 shrink-0 mt-1">
                {selectedDayMilestones.length}{' '}
                {selectedDayMilestones.length === 1 ? 'event' : 'events'}
              </span>
            </div>

            {selectedDayMilestones.length > 0 ? (
              <div className="space-y-3">
                {selectedDayMilestones.map((item) => renderMilestoneDetailCard(item))}
              </div>
            ) : (
              <div className="py-5 text-center space-y-2.5">
                <p className="text-sm font-semibold text-stone-800 dark:text-stone-200">
                  No board exams or admit cards on this date
                </p>
                <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                  Select any marked day on the calendar grid or jump straight to the next upcoming
                  milestone.
                </p>
                <button
                  type="button"
                  onClick={handleJumpNextUpcoming}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white px-3.5 py-2 text-xs font-semibold text-white dark:text-stone-950 transition-colors cursor-pointer"
                >
                  <span>Jump to Next Milestone</span>
                  <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </section>

          {/* Upcoming Exams & Admit Cards Radar */}
          <section
            aria-label="Upcoming Exam Dates and Admit Card Releases"
            className="rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-white dark:bg-[#11161D] p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-stone-200/80 dark:border-stone-800">
              <div>
                <h2 className="text-sm font-bold text-stone-950 dark:text-stone-50">
                  {upcomingRadarHeading}
                </h2>
                <p className="text-[11px] text-stone-500 dark:text-stone-400 mt-0.5">
                  Click any milestone to inspect on the calendar
                </p>
              </div>
              <span className="font-mono-tabular text-[11px] text-stone-400 dark:text-stone-500">
                Top {upcomingRadar.length}
              </span>
            </div>

            {upcomingRadar.length === 0 ? (
              <p className="text-xs text-stone-500 dark:text-stone-400 py-3">
                No upcoming milestones match your active quick-filter pills.
              </p>
            ) : (
              <ul className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {upcomingRadar.map((item) => {
                  const meta = TYPE_META[item.type];
                  const isCurrentSelection = item.date === selectedDayIso;
                  const radarReminder = getMilestoneReminder(item);
                  const isRadarArmed = radarReminder?.status === 'scheduled';
                  return (
                    <li key={item.id} className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => jumpToDate(item.date)}
                        className={`flex-1 min-w-0 py-2.5 px-2 -ml-2 rounded-lg text-left transition-colors cursor-pointer flex items-start justify-between gap-2.5 ${
                          isCurrentSelection
                            ? 'bg-rose-50/70 dark:bg-rose-950/25'
                            : 'hover:bg-stone-50 dark:hover:bg-[#161D27]'
                        }`}
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-[11px]">
                            <span className={`font-semibold ${meta.textClass}`}>
                              {meta.shortLabel}
                            </span>
                            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                              ·
                            </span>
                            <span className="font-semibold text-stone-700 dark:text-stone-300">
                              {item.board}
                            </span>
                            <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                              ·
                            </span>
                            <span className="font-mono-tabular text-stone-500 dark:text-stone-400">
                              {item.dateLabel}
                            </span>
                          </div>
                          <p className="mt-0.5 text-xs font-semibold text-stone-900 dark:text-stone-100 truncate">
                            {item.shortTitle}
                          </p>
                        </div>
                        <span className="font-mono-tabular text-[11px] font-semibold text-stone-600 dark:text-stone-300 whitespace-nowrap shrink-0 mt-0.5">
                          {formatCountdownText(item.date, todayIso)}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => openReminderModalForMilestone(item)}
                        aria-label={
                          isRadarArmed
                            ? `Edit push reminder for ${item.shortTitle}`
                            : `Schedule push reminder for ${item.shortTitle}`
                        }
                        title={
                          isRadarArmed && radarReminder
                            ? `${formatLeadShort(radarReminder.leadHours)} push armed`
                            : 'Schedule push alert'
                        }
                        className={`no-print inline-flex items-center justify-center w-8 h-8 rounded-lg border transition-colors shrink-0 cursor-pointer ${
                          isRadarArmed
                            ? 'border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                            : 'border-stone-200 dark:border-stone-700 text-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:border-[#8B1E24]/60'
                        }`}
                      >
                        {isRadarArmed ? (
                          <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </aside>
      </div>

      {/* Push Notification Reminder Configuration Modal */}
      <CalendarReminderModal
        open={reminderModal.open}
        onClose={() =>
          setReminderModal((prev) => ({
            ...prev,
            open: false,
          }))
        }
        milestone={reminderModal.milestone}
        existingReminder={reminderModal.existingReminder}
        upcomingMilestones={upcomingMilestonesForPicker}
      />
    </div>
  );
};
