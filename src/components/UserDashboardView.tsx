import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bell,
  BellRing,
  Bookmark,
  Check,
  Cloud,
  FileDown,
  Lock,
  LogIn,
  Trash2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { ApplicationStage, SarkariPost, SavedJob } from '../types/portal';
import { resolveOfficialUrl } from '../utils/officialLinks';
import { getPrivateJobPath, isPrivateJobId } from '../utils/routes';
import {
  DEFAULT_EXAM_TIME,
  DEFAULT_LEAD_HOURS,
  buildReminderDocId,
  resolveExamDateForSavedJob,
} from '../utils/examReminderScheduler';
import { CompetitivenessTag } from './CompetitivenessTag';
import { ExamReminderSchedulerCard } from './ExamReminderSchedulerCard';

interface UserDashboardViewProps {
  onSelectPost: (post: SarkariPost, openAdmitCardTab?: boolean) => void;
  onGoToPortal: () => void;
}

const STAGES: ApplicationStage[] = [
  'saved',
  'applied',
  'admit_card_downloaded',
  'exam_given',
  'selected',
  'closed',
];

export const UserDashboardView: React.FC<UserDashboardViewProps> = ({
  onSelectPost,
  onGoToPortal,
}) => {
  const {
    user,
    isAdmin,
    t,
    posts,
    savedJobs,
    scheduledReminders,
    scheduleExamReminder,
    deleteScheduledReminder,
    updateSavedJob,
    removeSavedJob,
    signInWithGoogle,
    pushToast,
  } = usePortal();

  const [stageFilter, setStageFilter] = useState<ApplicationStage | 'all'>('all');
  const [drafts, setDrafts] = useState<
    Record<
      string,
      {
        stage: ApplicationStage;
        preparationProgress: number;
        notes: string;
        reminderDate: string;
      }
    >
  >({});

  const postMap = useMemo(() => {
    const map = new Map<string, SarkariPost>();
    for (const p of posts) map.set(p.id, p);
    return map;
  }, [posts]);

  const reminderByPostId = useMemo(() => {
    const map = new Map<string, (typeof scheduledReminders)[number]>();
    for (const r of scheduledReminders) {
      if (r.status === 'scheduled' || r.status === 'paused' || r.status === 'sent') {
        map.set(r.postId, r);
      }
    }
    return map;
  }, [scheduledReminders]);

  const stageLabel = (stage: ApplicationStage) => {
    switch (stage) {
      case 'saved':
        return t.stageSaved;
      case 'applied':
        return t.stageApplied;
      case 'admit_card_downloaded':
        return t.stageAdmitCard;
      case 'exam_given':
        return t.stageExamGiven;
      case 'selected':
        return t.stageSelected;
      case 'closed':
        return t.stageClosed;
    }
  };

  const filteredSaved = useMemo(() => {
    if (stageFilter === 'all') return savedJobs;
    return savedJobs.filter((j) => j.stage === stageFilter);
  }, [savedJobs, stageFilter]);

  const stats = useMemo(() => {
    const applied = savedJobs.filter((j) =>
      ['applied', 'admit_card_downloaded', 'exam_given', 'selected'].includes(j.stage)
    ).length;
    const avgPrep =
      savedJobs.length > 0
        ? Math.round(
            savedJobs.reduce((acc, j) => acc + j.preparationProgress, 0) / savedJobs.length
          )
        : 0;
    const upcoming = savedJobs.filter((j) => j.reminderDate || j.lastDate).length;
    return {
      total: savedJobs.length,
      applied,
      avgPrep,
      upcoming,
    };
  }, [savedJobs]);

  const getDraft = (job: SavedJob) =>
    drafts[job.id] ?? {
      stage: job.stage,
      preparationProgress: job.preparationProgress,
      notes: job.notes,
      reminderDate: job.reminderDate,
    };

  const setDraftField = (
    job: SavedJob,
    patch: Partial<{
      stage: ApplicationStage;
      preparationProgress: number;
      notes: string;
      reminderDate: string;
    }>
  ) => {
    const current = getDraft(job);
    setDrafts((prev) => ({
      ...prev,
      [job.id]: { ...current, ...patch },
    }));
  };

  const handleSaveChanges = async (job: SavedJob) => {
    const draft = getDraft(job);
    try {
      await updateSavedJob(job.id, draft);
      setDrafts((prev) => {
        const next = { ...prev };
        delete next[job.id];
        return next;
      });
    } catch {
      pushToast('Save failed', 'Could not update application progress right now.', 'alert');
    }
  };

  const handleToggle24hReminder = async (job: SavedJob) => {
    const existing = reminderByPostId.get(job.postId);
    if (existing && existing.status === 'scheduled') {
      try {
        await deleteScheduledReminder(existing.id);
      } catch {
        pushToast('Unable to remove reminder', 'Please try again.', 'alert');
      }
      return;
    }

    const livePost = postMap.get(job.postId);
    const draft = getDraft(job);
    const effectiveJob: SavedJob = {
      ...job,
      reminderDate: draft.reminderDate || job.reminderDate,
    };
    const resolved = resolveExamDateForSavedJob(effectiveJob, livePost);
    if (!resolved) {
      pushToast(
        'Set an exam date first',
        'Pick a Reminder Date on this card so we know when to fire the 24-hour alert.',
        'info'
      );
      return;
    }

    try {
      await scheduleExamReminder({
        postId: job.postId,
        examTitle: job.postTitle,
        organization: job.organization,
        examDateIso: resolved.examDateIso,
        examTime: DEFAULT_EXAM_TIME,
        leadHours: DEFAULT_LEAD_HOURS,
        ensurePushEnabled: true,
      });
    } catch {
      pushToast(
        'Reminder could not be scheduled',
        'Please check your connection and try again.',
        'alert'
      );
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {t.dashboardTitle}
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            {t.dashboardSubtitle}
          </p>
        </div>

        <div className="text-xs text-stone-500 dark:text-stone-400 flex items-center gap-2 min-w-0">
          <Cloud className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0" aria-hidden="true" />
          <span className="truncate">{user ? `Cloud Sync Active (${user.email})` : 'Local Offline Storage Mode'}</span>
        </div>
      </div>

      {!user && (
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {t.signInPromptTitle}
            </h2>
            <p className="mt-1 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
              {t.signInPromptDesc}
            </p>
          </div>
          <button
            type="button"
            onClick={() => void signInWithGoogle()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <LogIn className="w-4 h-4" aria-hidden="true" />
            <span>{t.signIn} with Google</span>
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: t.savedJob, value: String(stats.total) },
          { label: t.stageApplied, value: String(stats.applied) },
          { label: t.preparationProgress, value: `${stats.avgPrep}%` },
          { label: t.reminderDate, value: String(stats.upcoming) },
        ].map((item) => (
          <div
            key={item.label}
            className="min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] px-3.5 py-3.5 sm:px-5 sm:py-4"
          >
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">{item.label}</p>
            <p className="mt-1.5 text-xl sm:text-2xl font-bold text-stone-900 dark:text-stone-100 font-mono-tabular">
              {item.value}
            </p>
          </div>
        ))}
      </div>

      <ExamReminderSchedulerCard variant="compact" />

      <div className="flex items-center gap-1.5 overflow-x-auto subtle-scroll pb-1">
        <button
          type="button"
          onClick={() => setStageFilter('all')}
          className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
            stageFilter === 'all'
              ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900'
              : 'bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
          }`}
        >
          All ({savedJobs.length})
        </button>
        {STAGES.map((st) => {
          const count = savedJobs.filter((j) => j.stage === st).length;
          return (
            <button
              key={st}
              type="button"
              onClick={() => setStageFilter(st)}
              className={`px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                stageFilter === st
                  ? 'bg-[#8B1E24] text-white dark:bg-[#C8373E]'
                  : 'bg-white dark:bg-[#161B22] border border-stone-200 dark:border-stone-800 text-stone-700 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
              }`}
            >
              {stageLabel(st)} ({count})
            </button>
          );
        })}
      </div>

      {filteredSaved.length === 0 ? (
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-8 sm:p-12 text-center">
          <Bookmark className="w-8 h-8 text-stone-400 mx-auto" aria-hidden="true" />
          <h3 className="mt-3 text-base font-semibold text-stone-900 dark:text-stone-100">
            No saved government exams yet
          </h3>
          <p className="mt-1 text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
            Bookmark any vacancy, admit card, or exam result from the Portal to track application
            stages, deadlines, and preparation progress here.
          </p>
          <button
            type="button"
            onClick={onGoToPortal}
            className="mt-5 px-4 py-2.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Browse Live Portal
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredSaved.map((job) => {
            const draft = getDraft(job);
            const livePost = postMap.get(job.postId);
            const isLocked = job.stage === 'selected' && !isAdmin;
            const activeReminder =
              reminderByPostId.get(job.postId) ??
              scheduledReminders.find((r) => r.id === buildReminderDocId(job.postId));
            const isReminderArmed = activeReminder?.status === 'scheduled';
            const isDirty =
              draft.stage !== job.stage ||
              draft.preparationProgress !== job.preparationProgress ||
              draft.notes !== job.notes ||
              draft.reminderDate !== job.reminderDate;

            return (
              <div
                key={job.id}
                className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] hover:border-stone-300 dark:hover:border-stone-700 p-4 sm:p-5 space-y-4 transition-colors duration-150"
              >
                <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs font-medium text-stone-500 dark:text-stone-400">
                      {livePost && <CompetitivenessTag post={livePost} showRatio />}
                      <span>
                        {job.organization} · {job.category} · {t.lastDateLabel}:{' '}
                        <span className="font-mono-tabular text-stone-700 dark:text-stone-300">
                          {job.lastDate || '—'}
                        </span>
                      </span>
                    </div>
                    <h3 className="mt-1 text-base font-bold text-stone-900 dark:text-stone-100">
                      {livePost ? (
                        <button
                          type="button"
                          onClick={() => onSelectPost(livePost)}
                          className="text-left hover:text-[#8B1E24] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                        >
                          {job.postTitle}
                        </button>
                      ) : isPrivateJobId(job.postId) ? (
                        <Link
                          to={getPrivateJobPath(job.postId)}
                          className="hover:text-[#135E5A] dark:hover:text-teal-400 transition-colors"
                        >
                          {job.postTitle}
                        </Link>
                      ) : (
                        job.postTitle
                      )}
                    </h3>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => void handleToggle24hReminder(job)}
                      title={
                        isReminderArmed
                          ? `24h push reminder armed for ${activeReminder.examDateIso}`
                          : 'Schedule a push notification 24 hours before this exam'
                      }
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 sm:py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        isReminderArmed
                          ? 'border-[#135E5A]/45 bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400/50 dark:bg-teal-500/15 dark:text-teal-300'
                          : 'border-stone-300 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-[#8B1E24] dark:hover:border-[#F87171]'
                      }`}
                    >
                      {isReminderArmed ? (
                        <BellRing className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                      <span>{isReminderArmed ? '24h Push Armed' : 'Remind 24h'}</span>
                    </button>
                    {!livePost && isPrivateJobId(job.postId) && (
                      <Link
                        to={getPrivateJobPath(job.postId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-3 py-2 sm:py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                      >
                        <span>{t.viewDetails}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </Link>
                    )}
                    {livePost && (
                      <>
                        {livePost.admitCardUrl && (
                          <button
                            type="button"
                            onClick={() => onSelectPost(livePost, true)}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-2 sm:py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#8B1E24] cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{t.sectionAdmitCard}</span>
                          </button>
                        )}
                        {(() => {
                          const safeApplyUrl = resolveOfficialUrl(
                            livePost.applyUrl,
                            livePost.officialWebsite
                          );
                          return safeApplyUrl ? (
                            <a
                              href={safeApplyUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-3 py-2 sm:py-1.5 text-xs font-semibold text-white whitespace-nowrap shrink-0"
                            >
                              <span>{t.directApply}</span>
                              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                            </a>
                          ) : null;
                        })()}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void removeSavedJob(job.id).catch(() => {
                          pushToast('Remove failed', 'Could not remove saved job right now.', 'alert');
                        });
                      }}
                      aria-label={t.removeJob}
                      className="p-2 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-red-600 dark:hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {isLocked && (
                  <p className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                    <Lock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Milestone locked as Selected. Congratulations!</span>
                  </p>
                )}

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-3 border-t border-stone-200/80 dark:border-stone-800/80">
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      Application Stage
                    </label>
                    <select
                      value={draft.stage}
                      disabled={isLocked}
                      onChange={(e) =>
                        setDraftField(job, { stage: e.target.value as ApplicationStage })
                      }
                      className="w-full h-10 sm:h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 text-xs font-medium text-stone-900 dark:text-stone-100 disabled:opacity-60"
                    >
                      {STAGES.map((st) => (
                        <option key={st} value={st}>
                          {stageLabel(st)}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <label className="font-medium text-stone-500 dark:text-stone-400">
                        {t.preparationProgress}
                      </label>
                      <span className="font-mono-tabular font-semibold text-stone-800 dark:text-stone-200">
                        {draft.preparationProgress}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden mb-1.5">
                      <div
                        className="h-full bg-[#8B1E24] dark:bg-[#E05A5F] transition-all duration-150"
                        style={{ width: `${draft.preparationProgress}%` }}
                      />
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      step={5}
                      disabled={isLocked}
                      value={draft.preparationProgress}
                      onChange={(e) =>
                        setDraftField(job, { preparationProgress: Number(e.target.value) })
                      }
                      className="w-full accent-[#8B1E24] cursor-pointer disabled:opacity-60"
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.reminderDate}
                    </label>
                    <input
                      type="date"
                      disabled={isLocked}
                      value={draft.reminderDate}
                      onChange={(e) => setDraftField(job, { reminderDate: e.target.value })}
                      className="w-full h-10 sm:h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2.5 text-xs font-mono-tabular text-stone-900 dark:text-stone-100 disabled:opacity-60"
                    />
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-end">
                  <div className="flex-1 min-w-0">
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.personalNotes}
                    </label>
                    <input
                      type="text"
                      maxLength={500}
                      disabled={isLocked}
                      value={draft.notes}
                      onChange={(e) => setDraftField(job, { notes: e.target.value })}
                      placeholder="Roll number, syllabus targets, document checklist..."
                      className="w-full h-10 sm:h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100 disabled:opacity-60"
                    />
                  </div>
                  {!isLocked && (
                    <button
                      type="button"
                      disabled={!isDirty}
                      onClick={() => void handleSaveChanges(job)}
                      className="h-10 sm:h-9 w-full sm:w-auto inline-flex items-center justify-center gap-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-4 text-xs font-semibold hover:opacity-90 disabled:opacity-40 disabled:cursor-not-allowed transition-opacity whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.saveChanges}</span>
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
