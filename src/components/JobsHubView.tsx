import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Briefcase,
  Building2,
  FileText,
  GraduationCap,
  Layers,
  RefreshCw,
  SlidersHorizontal,
  X,
  Zap,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { PostSection, SarkariPost } from '../types/portal';
import { PrivateJob, PrivateJobsPayload } from '../types/privateJobs';
import { getDisplayHost, resolveOfficialUrl } from '../utils/officialLinks';
import { getPostPath, getPrivateJobPath } from '../utils/routes';
import {
  formatPrivateJobDate,
  mapPrivateJobToSavablePost,
  readCachedPrivateJobsPayload,
  writeCachedPrivateJobsPayload,
} from '../utils/privateJobHelpers';
import { PortalBoardView } from './PortalBoardView';
import { PrivateJobsView } from './PrivateJobsView';
import { NotificationPdfModal } from './NotificationPdfPreviewer';
import { QuickApplyModal } from './QuickApplyModal';

export type JobsSectorMode = 'all' | 'govt' | 'private';

interface JobsHubViewProps {
  defaultSector?: JobsSectorMode;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onNavigatePortal: (section: PostSection | 'all') => void;
  onSelectPost: (post: SarkariPost, openAdmitCardTab?: boolean) => void;
}

const COMBINED_INITIAL_COUNT = 8;

export const JobsHubView: React.FC<JobsHubViewProps> = ({
  defaultSector = 'all',
  searchQuery,
  onSearchQueryChange,
  onNavigatePortal,
  onSelectPost,
}) => {
  const {
    posts,
    postsLoading,
    language,
    t,
    isJobSaved,
    toggleSaveJob,
    getLocalizedTitle,
    pushToast,
  } = usePortal();

  const location = useLocation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const sectorParam = searchParams.get('sector');
  const activeSector: JobsSectorMode =
    location.pathname === '/private-jobs'
      ? 'private'
      : sectorParam === 'govt' || sectorParam === 'private' || sectorParam === 'all'
        ? sectorParam
        : defaultSector;

  const [privatePayload, setPrivatePayload] = useState<PrivateJobsPayload | null>(() =>
    readCachedPrivateJobsPayload()
  );
  const [privateLoading, setPrivateLoading] = useState<boolean>(
    () => !readCachedPrivateJobsPayload()
  );
  const [privateRefreshing, setPrivateRefreshing] = useState(false);

  const [govtVisibleCount, setGovtVisibleCount] = useState(COMBINED_INITIAL_COUNT);
  const [privateVisibleCount, setPrivateVisibleCount] = useState(COMBINED_INITIAL_COUNT);
  const [previewPdfPost, setPreviewPdfPost] = useState<SarkariPost | null>(null);
  const [quickApplyPost, setQuickApplyPost] = useState<SarkariPost | null>(null);

  const handleClosePdfPreview = useCallback(() => setPreviewPdfPost(null), []);
  const handleCloseQuickApply = useCallback(() => setQuickApplyPost(null), []);

  const fetchPrivateJobs = useCallback(
    async (forceRefresh = false) => {
      if (forceRefresh) setPrivateRefreshing(true);
      try {
        const res = await fetch(forceRefresh ? '/api/private-jobs/refresh' : '/api/private-jobs', {
          method: forceRefresh ? 'POST' : 'GET',
          headers: { Accept: 'application/json' },
          cache: 'no-store',
        });
        if (!res.ok) return;
        const data = (await res.json()) as PrivateJobsPayload;
        if (data && Array.isArray(data.jobs)) {
          setPrivatePayload(data);
          writeCachedPrivateJobsPayload(data);
          if (forceRefresh) {
            pushToast(
              'Private jobs refreshed',
              `${data.totalJobs} live openings synced across ${data.companies.length} companies.`,
              'success'
            );
          }
        }
      } catch {
        // Non-fatal: keep cached data or allow retry
      } finally {
        setPrivateLoading(false);
        setPrivateRefreshing(false);
      }
    },
    [pushToast]
  );

  useEffect(() => {
    void fetchPrivateJobs(false);
  }, [fetchPrivateJobs]);

  useEffect(() => {
    setGovtVisibleCount(COMBINED_INITIAL_COUNT);
    setPrivateVisibleCount(COMBINED_INITIAL_COUNT);
  }, [searchQuery, activeSector]);

  const handleSelectSector = (next: JobsSectorMode) => {
    if (next === 'private' && location.pathname === '/private-jobs') return;
    if (location.pathname === '/private-jobs') {
      if (next === 'all') {
        navigate('/jobs');
      } else if (next === 'govt') {
        navigate('/jobs?sector=govt');
      }
      return;
    }

    if (next === 'all') {
      setSearchParams({}, { replace: false });
    } else {
      setSearchParams({ sector: next }, { replace: false });
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const govtJobsAll = useMemo(
    () =>
      posts
        .filter(
          (p) =>
            p.section === 'latest_job' &&
            !/sarkari\s*result|sarkariresult\.com/i.test(p.title)
        )
        .sort((a, b) => b.updatedAtMs - a.updatedAtMs),
    [posts]
  );

  const filteredGovtJobs = useMemo(() => {
    if (!normalizedQuery) return govtJobsAll;
    return govtJobsAll.filter((post) => {
      const hay =
        `${post.title} ${post.titleHi} ${post.titleMr} ${post.organization} ${post.category} ${post.state} ${post.qualification}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [govtJobsAll, normalizedQuery]);

  const privateJobsAll = privatePayload?.jobs ?? [];

  const filteredPrivateJobs = useMemo(() => {
    if (!normalizedQuery) return privateJobsAll;
    return privateJobsAll.filter((job) => {
      const hay =
        `${job.title} ${job.company} ${job.department} ${job.location} ${job.city} ${job.workMode} ${job.experienceLevel}`.toLowerCase();
      return hay.includes(normalizedQuery);
    });
  }, [privateJobsAll, normalizedQuery]);

  const totalGovtVacancies = useMemo(
    () => govtJobsAll.reduce((sum, item) => sum + item.vacancies, 0),
    [govtJobsAll]
  );

  const totalCombinedCount = govtJobsAll.length + privateJobsAll.length;

  const handleTogglePrivateSave = async (job: PrivateJob) => {
    try {
      await toggleSaveJob(mapPrivateJobToSavablePost(job));
    } catch {
      pushToast('Unable to save role', 'Please check your connection and try again.', 'alert');
    }
  };

  const labels = {
    allJobs:
      language === 'hi'
        ? 'सभी जॉब्स'
        : language === 'mr'
          ? 'सर्व नोकऱ्या'
          : 'All Jobs',
    govtJobs:
      language === 'hi'
        ? 'सरकारी नौकरी'
        : language === 'mr'
          ? 'सरकारी नोकरी'
          : 'Govt Jobs',
    privateJobs:
      language === 'hi'
        ? 'प्राइवेट जॉब्स'
        : language === 'mr'
          ? 'खाजगी नोकऱ्या'
          : 'Private Jobs',
    hubHeading:
      language === 'hi'
        ? 'सरकारी और प्राइवेट जॉब्स — एक साथ'
        : language === 'mr'
          ? 'सरकारी व खाजगी नोकऱ्या — एकत्रित'
          : 'Government & Private Sector Jobs',
    hubSubheading:
      language === 'hi'
        ? 'ताज़ा सरकारी भर्तियाँ और प्रमुख कंपनियों की लाइव प्राइवेट ओपनिंग्स एक ही जगह देखें।'
        : language === 'mr'
          ? 'ताज्या सरकारी भरती आणि आघाडीच्या कंपन्यांच्या थेट खाजगी नोकऱ्या एकाच ठिकाणी पहा.'
          : 'Browse active Central & State Government recruitments alongside live Private Sector openings from verified corporate portals.',
  };

  return (
    <div className="space-y-5 sm:space-y-6 min-w-0">
      {/* Unified Jobs Sector Switcher Bar (Always Visible at Top on Mobile, Tablet & Desktop) */}
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div
          role="tablist"
          aria-label="Job Sector Filter"
          className="grid grid-cols-3 sm:inline-flex items-center gap-1 p-1 rounded-2xl sm:rounded-xl bg-stone-200/80 dark:bg-[#11161D] border border-stone-200/90 dark:border-stone-800 w-full sm:w-auto"
        >
          <button
            type="button"
            role="tab"
            aria-selected={activeSector === 'all'}
            onClick={() => handleSelectSector('all')}
            className={`min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeSector === 'all'
                ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-100'
            }`}
          >
            <Layers className="w-3.5 h-3.5 shrink-0 text-[#8B1E24] dark:text-[#F87171]" aria-hidden="true" />
            <span>{labels.allJobs}</span>
            <span className="hidden sm:inline font-mono-tabular text-[11px] opacity-70">
              {totalCombinedCount}
            </span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSector === 'govt'}
            onClick={() => handleSelectSector('govt')}
            className={`min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeSector === 'govt'
                ? 'bg-white dark:bg-[#1C232E] text-[#0F5E59] dark:text-teal-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-100'
            }`}
          >
            <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{labels.govtJobs}</span>
            <span className="font-mono-tabular text-[11px] opacity-75">{govtJobsAll.length}</span>
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeSector === 'private'}
            onClick={() => handleSelectSector('private')}
            className={`min-h-[42px] sm:min-h-[36px] px-2.5 sm:px-3.5 py-1.5 rounded-xl sm:rounded-lg inline-flex items-center justify-center gap-1.5 text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
              activeSector === 'private'
                ? 'bg-white dark:bg-[#1C232E] text-indigo-800 dark:text-sky-300 shadow-xs'
                : 'text-stone-600 dark:text-stone-400 hover:text-stone-950 dark:hover:text-stone-100'
            }`}
          >
            <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{labels.privateJobs}</span>
            <span className="font-mono-tabular text-[11px] opacity-75">
              {privateJobsAll.length}
            </span>
          </button>
        </div>

        {/* Quick Link to Admissions on Mobile/Tablet */}
        <div className="flex items-center justify-between sm:justify-end gap-2">
          <Link
            to="/admissions"
            className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-3 min-h-[38px] sm:min-h-[36px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0"
          >
            <GraduationCap className="w-3.5 h-3.5 text-orange-600 dark:text-orange-400" aria-hidden="true" />
            <span>{t.sectionAdmission}</span>
          </Link>

          {activeSector === 'all' && (
            <button
              type="button"
              disabled={privateRefreshing}
              onClick={() => void fetchPrivateJobs(true)}
              className="inline-flex items-center gap-1.5 rounded-xl sm:rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-3 min-h-[38px] sm:min-h-[36px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${privateRefreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{privateRefreshing ? 'Syncing...' : 'Refresh'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode 1: Combined Both Govt + Private Jobs View */}
      {activeSector === 'all' ? (
        <div className="space-y-5 sm:space-y-6">
          {/* Dual-Sector Summary Masthead */}
          <section className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] p-4 sm:p-6 space-y-4">
            <div className="min-w-0">
              <p className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171]">
                Unified Career Directory · Govt + Private
              </p>
              <h1 className="mt-1 font-display text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-stone-950 dark:text-stone-50 [text-wrap:balance]">
                {labels.hubHeading}
              </h1>
              <p className="mt-1.5 text-xs sm:text-sm text-stone-600 dark:text-stone-400 leading-relaxed max-w-2xl">
                {labels.hubSubheading}
              </p>
            </div>

            {/* 2-Column Instant Jump Cards for Mobile & Desktop */}
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById('govt-jobs-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="group rounded-xl border border-teal-200/85 dark:border-teal-900/70 bg-teal-50/55 dark:bg-teal-950/25 hover:border-teal-400 dark:hover:border-teal-700 p-3 sm:p-4 text-left transition-colors cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0F5E59] dark:text-teal-300 truncate">
                    <Briefcase className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{labels.govtJobs}</span>
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-[#0F5E59] dark:text-teal-300 shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono-tabular text-stone-950 dark:text-white leading-none">
                  {filteredGovtJobs.length.toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400 font-mono-tabular truncate">
                  {totalGovtVacancies.toLocaleString('en-IN')} vacancies open
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  document
                    .getElementById('private-jobs-section')
                    ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                }}
                className="group rounded-xl border border-sky-200/85 dark:border-sky-900/70 bg-sky-50/55 dark:bg-sky-950/25 hover:border-sky-400 dark:hover:border-sky-700 p-3 sm:p-4 text-left transition-colors cursor-pointer min-w-0"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 text-xs font-bold text-sky-900 dark:text-sky-300 truncate">
                    <Building2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span className="truncate">{labels.privateJobs}</span>
                  </span>
                  <ArrowRight
                    className="w-3.5 h-3.5 text-sky-800 dark:text-sky-300 shrink-0 transition-transform group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </div>
                <p className="mt-2 text-xl sm:text-2xl font-extrabold font-mono-tabular text-stone-950 dark:text-white leading-none">
                  {privateLoading && privateJobsAll.length === 0
                    ? '—'
                    : filteredPrivateJobs.length.toLocaleString('en-IN')}
                </p>
                <p className="mt-1 text-[11px] text-stone-600 dark:text-stone-400 font-mono-tabular truncate">
                  {(privatePayload?.companies.length ?? 0).toLocaleString('en-IN')} verified companies
                </p>
              </button>
            </div>

            {normalizedQuery && (
              <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-stone-600 dark:text-stone-300">
                  Showing{' '}
                  <strong className="font-mono-tabular text-stone-950 dark:text-white">
                    {filteredGovtJobs.length}
                  </strong>{' '}
                  Govt &amp;{' '}
                  <strong className="font-mono-tabular text-stone-950 dark:text-white">
                    {filteredPrivateJobs.length}
                  </strong>{' '}
                  Private jobs for &ldquo;{searchQuery.trim()}&rdquo;
                </span>
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  className="inline-flex items-center gap-1 font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Clear search</span>
                </button>
              </div>
            )}
          </section>

          {/* Dual-Column Side-by-Side on Desktop (lg+), Clean Stacked Both-Visible Feed on Mobile */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6 items-start">
            {/* Column 1: Government Jobs */}
            <section
              id="govt-jobs-section"
              aria-label="Government Jobs Directory"
              className="rounded-[22px] border border-teal-200/85 dark:border-teal-950/75 bg-white dark:bg-[#11161D] shadow-sm overflow-hidden min-w-0 scroll-mt-24"
            >
              <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
                <div className="relative overflow-hidden rounded-[14px] bg-gradient-to-br from-[#0D9488] via-[#115E59] to-[#0B3B38] dark:from-[#0F766E] dark:via-[#115E59] dark:to-[#082F2D] px-4 py-3.5 text-white ring-1 ring-inset ring-white/20">
                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0">
                        <Briefcase className="w-4.5 h-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-base sm:text-[17px] font-extrabold tracking-tight text-white truncate">
                          {labels.govtJobs}
                        </h2>
                        <p className="text-[11px] text-white/80 truncate">
                          UPSC, SSC, Railway, Banking &amp; State Bharti
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectSector('govt')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 ring-1 ring-inset ring-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>Filters</span>
                    </button>
                  </div>
                </div>
              </div>

              {postsLoading && filteredGovtJobs.length === 0 ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-stone-100 dark:bg-stone-800/80 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredGovtJobs.length === 0 ? (
                <div className="p-8 text-center space-y-2">
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    No matching Government jobs found
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    Try a different keyword or browse all Government recruitments.
                  </p>
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800/80">
                    {filteredGovtJobs.slice(0, govtVisibleCount).map((post) => {
                      const saved = isJobSaved(post.id);
                      return (
                        <li
                          key={post.id}
                          className="px-4 py-3.5 hover:bg-teal-50/35 dark:hover:bg-teal-950/15 transition-colors"
                        >
                          <div className="space-y-2">
                            <div className="flex items-start justify-between gap-2">
                              <div className="min-w-0 flex-1">
                                <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                  <span className="font-semibold text-[#0F5E59] dark:text-teal-300">
                                    {post.category}
                                  </span>
                                  {' · '}
                                  {post.organization}
                                  {' · '}
                                  {post.state}
                                </p>
                                <Link
                                  to={getPostPath(post.id)}
                                  className="mt-1 block font-display text-sm font-bold text-stone-950 dark:text-stone-50 hover:text-[#0F5E59] dark:hover:text-teal-300 leading-snug line-clamp-2 transition-colors"
                                >
                                  {getLocalizedTitle(post)}
                                </Link>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className="text-[11px] font-mono-tabular text-stone-600 dark:text-stone-300 truncate">
                                {post.vacancies > 0
                                  ? `${post.vacancies.toLocaleString('en-IN')} Posts`
                                  : post.qualification}
                                {post.lastDate ? ` · Last Date ${post.lastDate}` : ''}
                              </span>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => setPreviewPdfPost(post)}
                                  aria-label={`Preview PDF for ${post.title}`}
                                  title={t.previewNotificationPdf}
                                  className="inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    void toggleSaveJob(post).catch(() => {
                                      pushToast('Unable to save job', 'Please try again.', 'alert');
                                    });
                                  }}
                                  aria-label={saved ? t.savedJob : t.saveJob}
                                  className={`inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border transition-colors cursor-pointer ${
                                    saved
                                      ? 'border-[#0F5E59] bg-teal-50/70 text-[#0F5E59] dark:border-teal-400 dark:bg-teal-950/40 dark:text-teal-300'
                                      : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                                  }`}
                                >
                                  {saved ? (
                                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickApplyPost(post)}
                                  className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#135E5A] hover:bg-[#0D4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                                >
                                  <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                                  <span>Apply</span>
                                </button>
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="px-4 py-3 border-t border-teal-100/90 dark:border-teal-950/60 bg-teal-50/40 dark:bg-teal-950/15 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular text-stone-600 dark:text-stone-400">
                      Showing {Math.min(govtVisibleCount, filteredGovtJobs.length)} of{' '}
                      {filteredGovtJobs.length}
                    </span>
                    <div className="flex items-center gap-2">
                      {filteredGovtJobs.length > govtVisibleCount && (
                        <button
                          type="button"
                          onClick={() => setGovtVisibleCount((c) => c + 8)}
                          className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-500 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Load More
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectSector('govt')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#135E5A] hover:bg-[#0D4A47] dark:bg-teal-600 px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>All {labels.govtJobs}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Column 2: Private Sector Jobs */}
            <section
              id="private-jobs-section"
              aria-label="Private Sector Jobs Directory"
              className="rounded-[22px] border border-sky-200/85 dark:border-sky-950/75 bg-white dark:bg-[#11161D] shadow-sm overflow-hidden min-w-0 scroll-mt-24"
            >
              <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
                <div className="relative overflow-hidden rounded-[14px] bg-gradient-to-br from-[#0F172A] via-[#1E3A5F] to-[#113542] px-4 py-3.5 text-white ring-1 ring-inset ring-white/20">
                  <div className="relative flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0">
                        <Building2 className="w-4.5 h-4.5" aria-hidden="true" />
                      </span>
                      <div className="min-w-0">
                        <h2 className="font-display text-base sm:text-[17px] font-extrabold tracking-tight text-white truncate">
                          {labels.privateJobs}
                        </h2>
                        <p className="text-[11px] text-white/80 truncate">
                          Live Tech, Fintech &amp; Corporate Portals · India &amp; Remote
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectSector('private')}
                      className="inline-flex items-center gap-1 rounded-lg bg-white/15 hover:bg-white/25 ring-1 ring-inset ring-white/25 px-2.5 py-1.5 text-[11px] font-semibold text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3 h-3" aria-hidden="true" />
                      <span>Filters</span>
                    </button>
                  </div>
                </div>
              </div>

              {privateLoading && filteredPrivateJobs.length === 0 ? (
                <div className="p-4 space-y-3">
                  {Array.from({ length: 5 }).map((_, i) => (
                    <div
                      key={i}
                      className="h-16 rounded-xl bg-stone-100 dark:bg-stone-800/80 animate-pulse"
                    />
                  ))}
                </div>
              ) : filteredPrivateJobs.length === 0 ? (
                <div className="p-8 text-center space-y-2.5">
                  <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    {normalizedQuery
                      ? 'No matching Private jobs found'
                      : 'Private career boards are syncing'}
                  </p>
                  <p className="text-xs text-stone-500 dark:text-stone-400">
                    {normalizedQuery
                      ? 'Try clearing your search or exploring all hiring companies.'
                      : 'Tap Refresh to fetch the latest company career openings.'}
                  </p>
                  {!normalizedQuery && (
                    <button
                      type="button"
                      onClick={() => void fetchPrivateJobs(true)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F172A] dark:bg-sky-600 px-3.5 py-2 text-xs font-semibold text-white cursor-pointer"
                    >
                      <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Sync Private Jobs</span>
                    </button>
                  )}
                </div>
              ) : (
                <>
                  <ul className="divide-y divide-stone-100 dark:divide-stone-800/80">
                    {filteredPrivateJobs.slice(0, privateVisibleCount).map((job) => {
                      const saved = isJobSaved(job.id);
                      const safeApplyUrl = resolveOfficialUrl(job.applyUrl, '');
                      const host = getDisplayHost(safeApplyUrl);
                      return (
                        <li
                          key={job.id}
                          className="px-4 py-3.5 hover:bg-sky-50/35 dark:hover:bg-sky-950/15 transition-colors"
                        >
                          <div className="space-y-2">
                            <div className="min-w-0">
                              <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                                <span className="font-semibold text-sky-800 dark:text-sky-300">
                                  {job.company}
                                </span>
                                {' · '}
                                {job.city}
                                {' · '}
                                {job.workMode}
                              </p>
                              <Link
                                to={getPrivateJobPath(job.id)}
                                state={{ job }}
                                className="mt-1 block font-display text-sm font-bold text-stone-950 dark:text-stone-50 hover:text-sky-800 dark:hover:text-sky-300 leading-snug line-clamp-2 transition-colors"
                              >
                                {job.title}
                              </Link>
                            </div>

                            <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                              <span className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400 truncate">
                                {job.department} · {job.experienceLevel}
                                {host ? ` · ${host}` : ` · ${formatPrivateJobDate(job.postedAtMs)}`}
                              </span>

                              <div className="flex items-center gap-1.5 shrink-0">
                                <Link
                                  to={getPrivateJobPath(job.id)}
                                  state={{ job }}
                                  className="inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap"
                                >
                                  Details
                                </Link>
                                <button
                                  type="button"
                                  onClick={() => void handleTogglePrivateSave(job)}
                                  aria-label={
                                    saved ? `Remove ${job.title} from saved` : `Save ${job.title}`
                                  }
                                  className={`inline-flex items-center justify-center w-9 h-9 sm:w-8 sm:h-8 rounded-lg border transition-colors cursor-pointer ${
                                    saved
                                      ? 'border-sky-700 bg-sky-50 text-sky-800 dark:border-sky-400 dark:bg-sky-950/40 dark:text-sky-300'
                                      : 'border-stone-200 dark:border-stone-700 text-stone-500 hover:text-stone-900 dark:hover:text-stone-100'
                                  }`}
                                >
                                  {saved ? (
                                    <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                                  ) : (
                                    <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                                  )}
                                </button>
                                {safeApplyUrl && (
                                  <a
                                    href={safeApplyUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center justify-center gap-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 dark:bg-sky-600 dark:hover:bg-sky-500 px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                                  >
                                    <span>Apply</span>
                                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                  </a>
                                )}
                              </div>
                            </div>
                          </div>
                        </li>
                      );
                    })}
                  </ul>

                  <div className="px-4 py-3 border-t border-sky-100/90 dark:border-sky-950/60 bg-sky-50/40 dark:bg-sky-950/15 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="font-mono-tabular text-stone-600 dark:text-stone-400">
                      Showing {Math.min(privateVisibleCount, filteredPrivateJobs.length)} of{' '}
                      {filteredPrivateJobs.length}
                    </span>
                    <div className="flex items-center gap-2">
                      {filteredPrivateJobs.length > privateVisibleCount && (
                        <button
                          type="button"
                          onClick={() => setPrivateVisibleCount((c) => c + 8)}
                          className="rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-500 transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Load More
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleSelectSector('private')}
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0F172A] hover:bg-slate-800 dark:bg-sky-600 px-3 min-h-[36px] sm:min-h-[32px] text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <span>All {labels.privateJobs}</span>
                        <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                </>
              )}
            </section>
          </div>
        </div>
      ) : activeSector === 'govt' ? (
        <PortalBoardView
          sectionFilter="latest_job"
          onSectionFilterChange={onNavigatePortal}
          searchQuery={searchQuery}
          onSearchQueryChange={onSearchQueryChange}
          onSelectPost={onSelectPost}
        />
      ) : (
        <PrivateJobsView externalSearchQuery={searchQuery} />
      )}

      {/* Lightweight In-App Official Notification PDF Preview Modal */}
      <NotificationPdfModal
        post={previewPdfPost}
        onClose={handleClosePdfPreview}
        onOpenFullPage={(p) => onSelectPost(p)}
      />

      {/* Quick Apply URL Extraction & Live Validation Modal */}
      <QuickApplyModal post={quickApplyPost} onClose={handleCloseQuickApply} />
    </div>
  );
};
