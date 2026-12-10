import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Award,
  BarChart3,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  Check,
  ChevronRight,
  Copy,
  FileCheck2,
  FileDown,
  FileText,
  GraduationCap,
  HelpCircle,
  KeyRound,
  LayoutGrid,
  RotateCcw,
  Table2,
  X,
  Zap,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_CATEGORIES,
  ALL_STATES,
  PostSection,
  QualificationLevel,
  SarkariPost,
} from '../types/portal';
import { getPostPath, SECTION_PATHS } from '../utils/routes';
import { extractCandidateApplyUrls } from '../utils/officialLinks';
import { copyTextToClipboard } from '../utils/safeHelpers';
import {
  AgeFilterSelection,
  AgeRangePresetId,
  QUALIFICATION_DISPLAY_LABELS,
  countUnspecifiedAgePosts,
  formatCompactAgeLimit,
  matchesAgeEligibility,
  matchesQualificationEligibility,
  resolveAgeFilterBounds,
} from '../utils/eligibilityFilter';
import { EligibilityFilterBar } from './EligibilityFilterBar';
import { CompetitivenessTag } from './CompetitivenessTag';
import {
  CompetitivenessLevel,
  getJobCompetitiveness,
} from '../utils/competitiveness';
import { StudentEngagementDesk } from './StudentEngagementDesk';
import { SarkariSpotlightStrip } from './SarkariSpotlightStrip';
import { NotificationPdfModal } from './NotificationPdfPreviewer';
import { QuickApplyModal } from './QuickApplyModal';
import { PrivateJobsPreviewStrip } from './PrivateJobsPreviewStrip';

const HERO_IMAGE_PATH = '/src/assets/images/civic_hero_campus_1796297988594.jpg';
const DIRECTORY_PAGE_SIZE = 12;

interface PortalBoardViewProps {
  sectionFilter: PostSection | 'all';
  onSectionFilterChange: (section: PostSection | 'all') => void;
  searchQuery: string;
  onSearchQueryChange: (value: string) => void;
  onSelectPost: (post: SarkariPost, openAdmitCardTab?: boolean) => void;
}

type SortKey = 'latest' | 'closing_soon' | 'vacancies';

export const PortalBoardView: React.FC<PortalBoardViewProps> = ({
  sectionFilter,
  onSectionFilterChange,
  searchQuery,
  onSearchQueryChange,
  onSelectPost,
}) => {
  const {
    posts,
    postsLoading,
    t,
    isJobSaved,
    toggleSaveJob,
    getLocalizedTitle,
    pushToast,
  } = usePortal();

  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [stateFilter, setStateFilter] = useState<string>('all');
  const [qualificationFilter, setQualificationFilter] = useState<string>('all');
  const [includeLowerEligible, setIncludeLowerEligible] = useState<boolean>(true);
  const [ageFilter, setAgeFilter] = useState<AgeFilterSelection>({
    preset: 'all',
    customAge: '',
    includeUnspecified: false,
  });
  const [competitivenessFilter, setCompetitivenessFilter] = useState<
    CompetitivenessLevel | 'all'
  >('all');
  const [sortBy, setSortBy] = useState<SortKey>('latest');
  const [directoryView, setDirectoryView] = useState<'table' | 'cards'>('cards');
  const [mobilePrimaryTab, setMobilePrimaryTab] = useState<
    'all' | 'latest_job' | 'result' | 'admit_card'
  >('all');
  const [archiveTab, setArchiveTab] = useState<'all' | 'answer_key' | 'syllabus' | 'admission'>(
    'all'
  );
  const [visibleCount, setVisibleCount] = useState<number>(DIRECTORY_PAGE_SIZE);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const copiedTimerRef = useRef<number | null>(null);
  const [previewPdfPost, setPreviewPdfPost] = useState<SarkariPost | null>(null);
  const [quickApplyPost, setQuickApplyPost] = useState<SarkariPost | null>(null);
  const [heroImgFailed, setHeroImgFailed] = useState(false);

  const handleClosePdfPreview = useCallback(() => setPreviewPdfPost(null), []);
  const handleCloseQuickApply = useCallback(() => setQuickApplyPost(null), []);

  useEffect(() => {
    return () => {
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setVisibleCount(DIRECTORY_PAGE_SIZE);
  }, [
    sectionFilter,
    categoryFilter,
    stateFilter,
    qualificationFilter,
    includeLowerEligible,
    ageFilter,
    competitivenessFilter,
    sortBy,
    searchQuery,
  ]);

  // Filter out any cached upstream boilerplate entries mentioning third-party portal names
  const cleanPosts = useMemo(
    () => posts.filter((p) => !/sarkari\s*result|sarkariresult\.com/i.test(p.title)),
    [posts]
  );

  const handleCopyLink = async (post: SarkariPost) => {
    const validatedUrl = extractCandidateApplyUrls(post)[0]?.url || post.applyUrl;
    if (!validatedUrl) {
      pushToast('No valid official link', 'Open full notice details for more info.', 'alert');
      return;
    }
    const copied = await copyTextToClipboard(validatedUrl);
    if (copied) {
      setCopiedId(post.id);
      pushToast('Verified official link copied', validatedUrl, 'success');
      if (copiedTimerRef.current !== null) {
        window.clearTimeout(copiedTimerRef.current);
      }
      copiedTimerRef.current = window.setTimeout(() => {
        setCopiedId((curr) => (curr === post.id ? null : curr));
      }, 2000);
    } else {
      pushToast('Verified official link ready', validatedUrl, 'info');
    }
  };

  const activeAgeBounds = useMemo(() => resolveAgeFilterBounds(ageFilter), [ageFilter]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    sectionFilter !== 'all' ||
    categoryFilter !== 'all' ||
    stateFilter !== 'all' ||
    qualificationFilter !== 'all' ||
    activeAgeBounds !== null ||
    competitivenessFilter !== 'all';

  const resetEligibility = () => {
    setQualificationFilter('all');
    setIncludeLowerEligible(true);
    setAgeFilter({ preset: 'all', customAge: '', includeUnspecified: false });
    setCompetitivenessFilter('all');
  };

  const resetFilters = () => {
    onSearchQueryChange('');
    onSectionFilterChange('all');
    setCategoryFilter('all');
    setStateFilter('all');
    resetEligibility();
    setSortBy('latest');
    setVisibleCount(DIRECTORY_PAGE_SIZE);
  };

  const preAgeFilteredPosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return cleanPosts.filter((post) => {
      if (sectionFilter !== 'all' && post.section !== sectionFilter) return false;
      if (categoryFilter !== 'all' && post.category !== categoryFilter) return false;
      if (stateFilter !== 'all' && post.state !== stateFilter) return false;
      if (!matchesQualificationEligibility(post.qualification, qualificationFilter, includeLowerEligible)) {
        return false;
      }
      if (
        competitivenessFilter !== 'all' &&
        getJobCompetitiveness(post).level !== competitivenessFilter
      ) {
        return false;
      }
      if (q) {
        const hay = `${post.title} ${post.titleHi} ${post.titleMr} ${post.organization} ${post.category} ${post.state} ${post.qualification} ${post.ageLimit}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    cleanPosts,
    searchQuery,
    sectionFilter,
    categoryFilter,
    stateFilter,
    qualificationFilter,
    includeLowerEligible,
    competitivenessFilter,
  ]);

  const unspecifiedAgeCount = useMemo(
    () => countUnspecifiedAgePosts(preAgeFilteredPosts),
    [preAgeFilteredPosts]
  );

  const filteredPosts = useMemo(() => {
    const list = preAgeFilteredPosts.filter((post) =>
      matchesAgeEligibility(post.ageLimit, ageFilter)
    );

    const sorted = [...list];
    if (sortBy === 'vacancies') {
      sorted.sort((a, b) => b.vacancies - a.vacancies);
    } else if (sortBy === 'closing_soon') {
      sorted.sort((a, b) => (a.lastDate || '9999-12-31').localeCompare(b.lastDate || '9999-12-31'));
    } else {
      sorted.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
    }
    return sorted;
  }, [preAgeFilteredPosts, ageFilter, sortBy]);

  const matchedVacancies = useMemo(
    () => filteredPosts.reduce((sum, p) => sum + p.vacancies, 0),
    [filteredPosts]
  );

  const visibleDirectoryPosts = useMemo(
    () => filteredPosts.slice(0, visibleCount),
    [filteredPosts, visibleCount]
  );

  const kpis = useMemo(() => {
    const totalVacancies = cleanPosts.reduce((acc, p) => acc + p.vacancies, 0);
    const admitCards = cleanPosts.filter((p) => p.section === 'admit_card').length;
    const results = cleanPosts.filter((p) => p.section === 'result').length;
    return {
      activePosts: cleanPosts.length,
      totalVacancies,
      admitCards,
      results,
    };
  }, [cleanPosts]);

  const bySection = useMemo(() => {
    const map: Record<PostSection, SarkariPost[]> = {
      result: [],
      admit_card: [],
      latest_job: [],
      answer_key: [],
      syllabus: [],
      admission: [],
    };
    for (const p of filteredPosts) {
      map[p.section].push(p);
    }
    return map;
  }, [filteredPosts]);

  const totalBySection = useMemo(() => {
    const counts: Record<PostSection | 'all', number> = {
      all: cleanPosts.length,
      latest_job: 0,
      result: 0,
      admit_card: 0,
      answer_key: 0,
      syllabus: 0,
      admission: 0,
    };
    for (const p of cleanPosts) {
      counts[p.section] += 1;
    }
    return counts;
  }, [cleanPosts]);

  const sectionTabs: { id: PostSection | 'all'; label: string }[] = [
    { id: 'all', label: t.sectionAll },
    { id: 'latest_job', label: t.sectionLatestJob },
    { id: 'result', label: t.sectionResult },
    { id: 'admit_card', label: t.sectionAdmitCard },
    { id: 'answer_key', label: t.sectionAnswerKey },
    { id: 'syllabus', label: t.sectionSyllabus },
    { id: 'admission', label: t.sectionAdmission },
  ];

  const getSectionLabel = (sec: PostSection) => {
    switch (sec) {
      case 'latest_job':
        return t.sectionLatestJob;
      case 'result':
        return t.sectionResult;
      case 'admit_card':
        return t.sectionAdmitCard;
      case 'answer_key':
        return t.sectionAnswerKey;
      case 'syllabus':
        return t.sectionSyllabus;
      case 'admission':
        return t.sectionAdmission;
    }
  };

  const getSectionBannerTheme = (sec: PostSection) => {
    switch (sec) {
      case 'result':
        return {
          Icon: Award,
          gradient:
            'bg-gradient-to-br from-[#A61E2B] via-[#8B1E24] to-[#68141B] dark:from-[#961E29] dark:via-[#75161E] dark:to-[#4F0E15]',
          subtitle: 'Verified Merit Lists, Scorecards & Official Cutoffs',
        };
      case 'admit_card':
        return {
          Icon: FileCheck2,
          gradient:
            'bg-gradient-to-br from-[#2563EB] via-[#1E40AF] to-[#172554] dark:from-[#1D4ED8] dark:via-[#1E3A8A] dark:to-[#111C44]',
          subtitle: 'Exam City Intimation Slips & Official Hall Tickets',
        };
      case 'latest_job':
        return {
          Icon: Briefcase,
          gradient:
            'bg-gradient-to-br from-[#0D9488] via-[#115E59] to-[#0B3B38] dark:from-[#0F766E] dark:via-[#115E59] dark:to-[#082F2D]',
          subtitle: 'Active Central & State Government Online Recruitment Forms',
        };
      case 'answer_key':
        return {
          Icon: KeyRound,
          gradient:
            'bg-gradient-to-br from-[#D97706] via-[#B45309] to-[#78350F] dark:from-[#B45309] dark:via-[#92400E] dark:to-[#5C280B]',
          subtitle: 'Official Provisional Keys, Response Sheets & Objection Links',
        };
      case 'syllabus':
        return {
          Icon: BookOpen,
          gradient:
            'bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] dark:from-[#6D28D9] dark:via-[#5B21B6] dark:to-[#3B1478]',
          subtitle: 'Subject-Wise Exam Patterns & Downloadable Syllabus PDFs',
        };
      case 'admission':
        return {
          Icon: GraduationCap,
          gradient:
            'bg-gradient-to-br from-[#EA580C] via-[#C2410C] to-[#7C2D12] dark:from-[#C2410C] dark:via-[#9A3412] dark:to-[#63200B]',
          subtitle: 'University Entrance Tests, Counseling & Registration Forms',
        };
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8 lg:space-y-9 min-w-0">
      {/* Dedicated Section Header when browsing /jobs, /results, /admit-cards, etc. */}
      {sectionFilter !== 'all' ? (() => {
        const banner = getSectionBannerTheme(sectionFilter);
        const BannerIcon = banner.Icon;
        return (
          <section className="rounded-[22px] border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] p-2 sm:p-2.5 shadow-sm">
            <div
              className={`relative overflow-hidden rounded-[14px] ${banner.gradient} px-5 py-5 sm:px-6 sm:py-5 text-white ring-1 ring-inset ring-white/20 shadow-xs`}
            >
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.12] to-transparent"
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-white/10 blur-2xl"
              />
              <div className="relative flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <Link
                    to="/"
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-white/85 hover:text-white hover:underline underline-offset-2"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Back to Home Portal</span>
                  </Link>
                  <div className="mt-2 flex items-center gap-3 min-w-0">
                    <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0">
                      <BannerIcon className="w-5 h-5" aria-hidden="true" />
                    </span>
                    <div className="min-w-0">
                      <h1 className="font-display text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-white">
                        {getSectionLabel(sectionFilter)}
                      </h1>
                      <p className="mt-0.5 text-xs sm:text-sm text-white/80">
                        {banner.subtitle}
                      </p>
                    </div>
                  </div>
                </div>
                <div className="rounded-xl bg-black/20 ring-1 ring-inset ring-white/15 px-3.5 py-2 text-right shrink-0">
                  <p className="text-lg font-extrabold font-mono-tabular leading-none text-white">
                    {filteredPosts.length}
                  </p>
                  <p className="mt-0.5 text-[11px] font-medium text-white/80">Live Notices</p>
                </div>
              </div>
            </div>
          </section>
        );
      })() : (
        /* Clean Editorial Hero (Homepage) + Native Mobile App Quick-Shortcut Icon Rail */
        <>
          {/* Mobile & Tablet Quick-Shortcuts Icon Rail (<lg) */}
          <nav
            aria-label="Quick App Shortcuts"
            className="lg:hidden -mx-3 sm:-mx-5 md:-mx-6 px-3 sm:px-5 md:px-6 overflow-x-auto no-scrollbar flex items-start gap-3 pb-1"
          >
            {[
              {
                label: 'All Jobs',
                to: '/jobs',
                Icon: Briefcase,
                tint: 'bg-teal-50 text-[#0F5E59] border-teal-200/80 dark:bg-teal-950/50 dark:text-teal-300 dark:border-teal-800/70',
              },
              {
                label: 'Private',
                to: '/private-jobs',
                Icon: Building2,
                tint: 'bg-sky-50 text-sky-800 border-sky-200/80 dark:bg-sky-950/50 dark:text-sky-300 dark:border-sky-800/70',
              },
              {
                label: 'Results',
                to: '/results',
                Icon: Award,
                tint: 'bg-rose-50 text-[#8B1E24] border-rose-200/80 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
              },
              {
                label: 'Admit Card',
                to: '/admit-cards',
                Icon: FileCheck2,
                tint: 'bg-indigo-50 text-indigo-800 border-indigo-200/80 dark:bg-indigo-950/50 dark:text-indigo-300 dark:border-indigo-800/70',
              },
              {
                label: 'Calendar',
                to: '/exam-calendar',
                Icon: CalendarDays,
                tint: 'bg-fuchsia-50 text-fuchsia-800 border-fuchsia-200/80 dark:bg-fuchsia-950/45 dark:text-fuchsia-300 dark:border-fuchsia-800/70',
              },
              {
                label: 'Answer Key',
                to: '/answer-keys',
                Icon: KeyRound,
                tint: 'bg-amber-50 text-amber-800 border-amber-200/80 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
              },
              {
                label: 'Syllabus',
                to: '/syllabus',
                Icon: BookOpen,
                tint: 'bg-violet-50 text-violet-800 border-violet-200/80 dark:bg-violet-950/50 dark:text-violet-300 dark:border-violet-800/70',
              },
              {
                label: 'Admission',
                to: '/admissions',
                Icon: GraduationCap,
                tint: 'bg-orange-50 text-orange-800 border-orange-200/80 dark:bg-orange-950/50 dark:text-orange-300 dark:border-orange-800/70',
              },
              {
                label: 'Daily Quiz',
                to: '/daily-quiz',
                Icon: HelpCircle,
                tint: 'bg-emerald-50 text-emerald-800 border-emerald-200/80 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
              },
              {
                label: 'Analytics',
                to: '/analytics',
                Icon: BarChart3,
                tint: 'bg-slate-100 text-slate-800 border-slate-200/90 dark:bg-slate-900/60 dark:text-slate-200 dark:border-slate-700/70',
              },
            ].map((item) => {
              const IconComp = item.Icon;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className="flex flex-col items-center gap-1.5 min-w-[66px] shrink-0 active:scale-95 transition-transform"
                >
                  <span
                    className={`inline-flex items-center justify-center w-12 h-12 rounded-2xl border shadow-xs ${item.tint}`}
                  >
                    <IconComp className="w-5 h-5" aria-hidden="true" />
                  </span>
                  <span className="text-[11px] font-semibold text-stone-700 dark:text-stone-300 whitespace-nowrap leading-tight">
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </nav>

          <section className="relative overflow-hidden rounded-2xl border border-stone-200/80 dark:border-stone-800 bg-stone-900">
          {!heroImgFailed ? (
            <img
              src={HERO_IMAGE_PATH}
              alt="Indian civic secretariat red sandstone architecture"
              referrerPolicy="no-referrer"
              onError={() => setHeroImgFailed(true)}
              className="absolute inset-0 w-full h-full object-cover object-center opacity-45"
            />
          ) : (
            <div className="absolute inset-0 bg-gradient-to-br from-[#4A1216] via-[#261419] to-stone-950" />
          )}
          <div className="absolute inset-0 bg-gradient-to-r from-[#131011]/95 via-[#181416]/82 to-[#131011]/45" />

          <div className="relative z-10 px-4 py-6 sm:px-8 sm:py-9 lg:px-10 lg:py-11 max-w-2xl">
            <p className="text-[11px] sm:text-xs font-medium text-stone-300/90">
              Indian Stats · Official Government Recruitment Gazette
            </p>
            <h1 className="mt-2 sm:mt-2.5 text-2xl sm:text-3xl lg:text-4xl font-extrabold tracking-tight text-white leading-[1.15] [text-wrap:balance]">
              {t.heroTitle}
            </h1>
            <p className="mt-2.5 sm:mt-3 text-sm sm:text-base text-stone-200/90 leading-relaxed">
              {t.heroSubtitle}
            </p>

            <div className="mt-5 sm:mt-6 grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2.5 sm:gap-3">
              <button
                type="button"
                onClick={() => {
                  document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="col-span-2 sm:col-span-1 min-h-[44px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 sm:px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span>{t.liveUpdatesTitle}</span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <Link
                to="/exam-calendar"
                className="min-h-[44px] sm:min-h-[42px] inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/25 bg-white/10 hover:bg-white/18 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-white transition-colors whitespace-nowrap shrink-0"
              >
                <CalendarDays className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.navCalendar}</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  document.getElementById('student-desk')?.scrollIntoView({ behavior: 'smooth' });
                }}
                className="min-h-[44px] sm:min-h-[42px] inline-flex items-center justify-center rounded-lg border border-white/20 bg-white/5 hover:bg-white/15 px-3 sm:px-4 py-2.5 text-xs sm:text-sm font-medium text-stone-100 transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                <span className="truncate">Check Eligibility</span>
              </button>
            </div>

            {/* Clean Quick Exam Board Filter Row */}
            <div className="mt-5 sm:mt-6 pt-3.5 sm:pt-4 border-t border-white/12 flex flex-wrap items-center gap-x-3.5 sm:gap-x-4 gap-y-2 text-xs">
              <span className="text-stone-400">Popular boards:</span>
              {(['SSC', 'UPSC', 'Railway', 'Banking', 'Police', 'Teaching'] as const).map((board) => {
                const active = categoryFilter === board;
                return (
                  <button
                    key={board}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(active ? 'all' : board);
                      if (!active) {
                        requestAnimationFrame(() => {
                          document
                            .getElementById('sarkari-directory')
                            ?.scrollIntoView({ behavior: 'smooth' });
                        });
                      }
                    }}
                    className={`py-0.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      active
                        ? 'text-white font-semibold underline underline-offset-4 decoration-[#E05A5F]'
                        : 'text-stone-300 hover:text-white'
                    }`}
                  >
                    {board}
                  </button>
                );
              })}
            </div>
          </div>
        </section>
        </>
      )}

      {/* Editorial Priority Dispatch & Featured 4x2 Grid */}
      {!hasActiveFilters && <SarkariSpotlightStrip />}

      {/* Sleek Deep Obsidian 4-Column Scoreboard Bar (High-Contrast Anchor) */}
      <section
        aria-label="Portal Summary"
        className="relative overflow-hidden rounded-[20px] border border-slate-800/90 bg-gradient-to-r from-[#0F172A] via-[#151E32] to-[#0F172A] text-white shadow-md ring-1 ring-inset ring-white/10"
      >
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.06] to-transparent"
        />
        <div className="relative grid grid-cols-2 lg:grid-cols-4 [&>*:nth-child(even)]:border-l [&>*:nth-child(n+3)]:border-t lg:[&>*:nth-child(n+3)]:border-t-0 lg:[&>*:nth-child(n+2)]:border-l [&>*]:border-white/10">
          <button
            type="button"
            onClick={() => {
              document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="group px-3.5 py-3.5 sm:px-5 sm:py-5 text-left hover:bg-white/[0.05] transition-colors cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                {t.totalActivePosts}
              </p>
              <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-sky-500/15 ring-1 ring-inset ring-sky-400/30 text-sky-300 shrink-0 transition-transform duration-150 group-hover:scale-105">
                <LayoutGrid className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 sm:mt-2.5 text-xl sm:text-2xl lg:text-[30px] font-extrabold tracking-tight font-mono-tabular text-white leading-none truncate">
              {kpis.activePosts.toLocaleString('en-IN')}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">Across 6 live exam streams</span>
              <ArrowUpRight
                className="w-3.5 h-3.5 text-slate-400 group-hover:text-sky-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </div>
          </button>

          <button
            type="button"
            onClick={() => {
              setSortBy('vacancies');
              document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
            }}
            className="group px-3.5 py-3.5 sm:px-5 sm:py-5 text-left hover:bg-white/[0.05] transition-colors cursor-pointer min-w-0"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                {t.totalVacanciesOpen}
              </p>
              <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-rose-500/15 ring-1 ring-inset ring-rose-400/30 text-rose-300 shrink-0 transition-transform duration-150 group-hover:scale-105">
                <Briefcase className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 sm:mt-2.5 text-xl sm:text-2xl lg:text-[30px] font-extrabold tracking-tight font-mono-tabular text-rose-300 leading-none truncate">
              {kpis.totalVacancies.toLocaleString('en-IN')}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">Central &amp; state seats open</span>
              <ArrowUpRight
                className="w-3.5 h-3.5 text-slate-400 group-hover:text-rose-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </div>
          </button>

          <Link
            to="/admit-cards"
            className="group px-3.5 py-3.5 sm:px-5 sm:py-5 text-left hover:bg-white/[0.05] transition-colors min-w-0 block"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                {t.admitCardsLive}
              </p>
              <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-indigo-500/15 ring-1 ring-inset ring-indigo-400/30 text-indigo-300 shrink-0 transition-transform duration-150 group-hover:scale-105">
                <FileCheck2 className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 sm:mt-2.5 text-xl sm:text-2xl lg:text-[30px] font-extrabold tracking-tight font-mono-tabular text-indigo-300 leading-none truncate">
              {kpis.admitCards.toLocaleString('en-IN')}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">Exam city &amp; hall tickets active</span>
              <ArrowUpRight
                className="w-3.5 h-3.5 text-slate-400 group-hover:text-indigo-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </div>
          </Link>

          <Link
            to="/results"
            className="group px-3.5 py-3.5 sm:px-5 sm:py-5 text-left hover:bg-white/[0.05] transition-colors min-w-0 block"
          >
            <div className="flex items-center justify-between gap-2">
              <p className="text-[11px] sm:text-xs font-semibold text-slate-300 truncate">
                {t.resultsDeclared}
              </p>
              <span className="inline-flex items-center justify-center w-7 h-7 sm:w-8 sm:h-8 rounded-lg bg-emerald-500/15 ring-1 ring-inset ring-emerald-400/30 text-emerald-300 shrink-0 transition-transform duration-150 group-hover:scale-105">
                <Award className="w-3.5 h-3.5 sm:w-4 sm:h-4" aria-hidden="true" />
              </span>
            </div>
            <p className="mt-2 sm:mt-2.5 text-xl sm:text-2xl lg:text-[30px] font-extrabold tracking-tight font-mono-tabular text-emerald-300 leading-none truncate">
              {kpis.results.toLocaleString('en-IN')}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-slate-400">
              <span className="truncate">Merit lists &amp; official cutoffs</span>
              <ArrowUpRight
                className="w-3.5 h-3.5 text-slate-400 group-hover:text-emerald-300 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-all shrink-0"
                aria-hidden="true"
              />
            </div>
          </Link>
        </div>
      </section>

      {/* Editorial Front-Page Broadsheet: Lead Notice + Scannable Gazette Columns */}
      {sectionFilter === 'all' && (
        <section
          aria-label="Recruitment, Results, and Exam Notices Board"
          className="space-y-6 sm:space-y-7"
        >
          {/* Open-Canvas Broadsheet Masthead */}
          <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171]">
                Official Examination Gazette
              </p>
              <h2 className="mt-1 font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                Results, Admit Cards &amp; Active Recruitments
              </h2>
            </div>
            <p className="text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
              Showing top releases per desk · Updated automatically
            </p>
          </div>

          {/* Mobile Segmented Switcher for Primary 3 Desks (<md) — defaults to All */}
          <div
            role="tablist"
            aria-label="Switch Primary Notice Desk"
            className="md:hidden grid grid-cols-4 gap-1 p-1 rounded-2xl bg-stone-200/80 dark:bg-[#11161D] border border-stone-200/90 dark:border-stone-800"
          >
            {(
              [
                { key: 'all' as const, label: 'All' },
                { key: 'latest_job' as const, label: 'Jobs' },
                { key: 'result' as const, label: 'Results' },
                { key: 'admit_card' as const, label: 'Admit' },
              ] as const
            ).map((tab) => {
              const active = mobilePrimaryTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setMobilePrimaryTab(tab.key)}
                  className={`min-h-[40px] px-1.5 py-1.5 rounded-xl text-xs font-semibold transition-all whitespace-nowrap cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                      : 'text-stone-600 dark:text-stone-400'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          {/* Tier 1: 3 Eye-Catching Primary Desk Cards (Results, Admit Cards, Latest Jobs) */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5 items-stretch">
            {(
              [
                {
                  key: 'result' as PostSection,
                  heading: t.sectionResult,
                  subtitle: 'Merit Lists & Official Cutoffs',
                  Icon: Award,
                  headerBg:
                    'bg-gradient-to-br from-[#A61E2B] via-[#8B1E24] to-[#68141B] dark:from-[#961E29] dark:via-[#75161E] dark:to-[#4F0E15]',
                  cardBorder:
                    'border-rose-200/85 dark:border-rose-950/70 hover:border-rose-300 dark:hover:border-rose-800/80',
                  leadBg:
                    'bg-rose-50/70 dark:bg-rose-950/25 border-y border-rose-200/70 dark:border-rose-900/40',
                  accentText: 'text-[#8B1E24] dark:text-rose-400',
                  iconHover: 'hover:text-[#8B1E24] dark:hover:text-rose-300',
                  rowHover: 'hover:bg-rose-50/45 dark:hover:bg-rose-950/20',
                  titleHover: 'group-hover:text-[#8B1E24] dark:group-hover:text-rose-300',
                  ctaBg:
                    'bg-[#8B1E24] hover:bg-[#73171D] dark:bg-rose-600 dark:hover:bg-rose-500 text-white',
                  footerBarClass:
                    'border-t border-rose-100/90 dark:border-rose-950/60 bg-rose-50/45 dark:bg-rose-950/15 text-[#8B1E24]/80 dark:text-rose-300/80',
                  viewAllBtnClass:
                    'bg-white dark:bg-rose-950/45 border-rose-200/90 dark:border-rose-800/70 text-[#8B1E24] dark:text-rose-200 hover:bg-[#8B1E24] hover:border-[#8B1E24] hover:text-white dark:hover:bg-rose-600 dark:hover:border-rose-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-[#8B1E24]/40',
                },
                {
                  key: 'admit_card' as PostSection,
                  heading: t.sectionAdmitCard,
                  subtitle: 'Exam City Slips & Hall Tickets',
                  Icon: FileCheck2,
                  headerBg:
                    'bg-gradient-to-br from-[#2563EB] via-[#1E40AF] to-[#172554] dark:from-[#1D4ED8] dark:via-[#1E3A8A] dark:to-[#111C44]',
                  cardBorder:
                    'border-indigo-200/85 dark:border-indigo-950/70 hover:border-indigo-300 dark:hover:border-indigo-800/80',
                  leadBg:
                    'bg-indigo-50/70 dark:bg-indigo-950/25 border-y border-indigo-200/70 dark:border-indigo-900/40',
                  accentText: 'text-indigo-800 dark:text-indigo-300',
                  iconHover: 'hover:text-indigo-800 dark:hover:text-indigo-300',
                  rowHover: 'hover:bg-indigo-50/45 dark:hover:bg-indigo-950/20',
                  titleHover: 'group-hover:text-indigo-800 dark:group-hover:text-indigo-300',
                  ctaBg:
                    'bg-[#1E3A8A] hover:bg-[#172554] dark:bg-indigo-600 dark:hover:bg-indigo-500 text-white',
                  footerBarClass:
                    'border-t border-indigo-100/90 dark:border-indigo-950/60 bg-indigo-50/45 dark:bg-indigo-950/15 text-indigo-800/80 dark:text-indigo-300/80',
                  viewAllBtnClass:
                    'bg-white dark:bg-indigo-950/45 border-indigo-200/90 dark:border-indigo-800/70 text-indigo-800 dark:text-indigo-200 hover:bg-[#1E3A8A] hover:border-[#1E3A8A] hover:text-white dark:hover:bg-indigo-600 dark:hover:border-indigo-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-indigo-600/40',
                },
                {
                  key: 'latest_job' as PostSection,
                  heading: t.sectionLatestJob,
                  subtitle: 'Live Online Forms & Vacancies',
                  Icon: Briefcase,
                  headerBg:
                    'bg-gradient-to-br from-[#0D9488] via-[#115E59] to-[#0B3B38] dark:from-[#0F766E] dark:via-[#115E59] dark:to-[#082F2D]',
                  cardBorder:
                    'border-teal-200/85 dark:border-teal-950/70 hover:border-teal-300 dark:hover:border-teal-800/80',
                  leadBg:
                    'bg-teal-50/70 dark:bg-teal-950/25 border-y border-teal-200/70 dark:border-teal-900/40',
                  accentText: 'text-[#0F5E59] dark:text-teal-300',
                  iconHover: 'hover:text-[#0F5E59] dark:hover:text-teal-300',
                  rowHover: 'hover:bg-teal-50/45 dark:hover:bg-teal-950/20',
                  titleHover: 'group-hover:text-[#0F5E59] dark:group-hover:text-teal-300',
                  ctaBg:
                    'bg-[#135E5A] hover:bg-[#0D4A47] dark:bg-teal-600 dark:hover:bg-teal-500 text-white',
                  footerBarClass:
                    'border-t border-teal-100/90 dark:border-teal-950/60 bg-teal-50/45 dark:bg-teal-950/15 text-[#0F5E59]/80 dark:text-teal-300/80',
                  viewAllBtnClass:
                    'bg-white dark:bg-teal-950/45 border-teal-200/90 dark:border-teal-800/70 text-[#0F5E59] dark:text-teal-200 hover:bg-[#135E5A] hover:border-[#135E5A] hover:text-white dark:hover:bg-teal-600 dark:hover:border-teal-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-teal-600/40',
                },
              ] as const
            ).map((col) => {
              const items = bySection[col.key];
              const previewItems = items.slice(0, 8);
              const leadPost = previewItems[0] || null;
              const restPosts = previewItems.slice(1);
              const IconComp = col.Icon;
              return (
                <div
                  key={col.key}
                  className={`${
                    mobilePrimaryTab === 'all' || col.key === mobilePrimaryTab
                      ? 'flex'
                      : 'hidden md:flex'
                  } flex-col rounded-[22px] border ${col.cardBorder} bg-white dark:bg-[#11161D] shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden`}
                >
                  {/* Inset Concentric Rounded Gradient Header */}
                  <div className="p-2.5 pb-2.5">
                    <div
                      className={`relative overflow-hidden rounded-[14px] ${col.headerBg} px-4 py-3.5 text-white ring-1 ring-inset ring-white/20 shadow-xs`}
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.13] to-transparent"
                      />
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-white/12 blur-2xl"
                      />
                      <div className="relative flex items-center justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0">
                            <IconComp className="w-4.5 h-4.5" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <h3 className="font-display text-base sm:text-[17px] font-extrabold tracking-tight text-white truncate">
                              {col.heading}
                            </h3>
                            <p className="text-[11px] text-white/80 truncate">{col.subtitle}</p>
                          </div>
                        </div>
                        <div className="rounded-lg bg-black/20 ring-1 ring-inset ring-white/15 px-2.5 py-1.5 text-right shrink-0">
                          <p className="text-base font-extrabold font-mono-tabular leading-none text-white">
                            {items.length}
                          </p>
                          <p className="mt-0.5 text-[10px] font-medium text-white/75">notices</p>
                        </div>
                      </div>
                    </div>
                  </div>

                  {postsLoading && items.length === 0 ? (
                    <div className="p-5 space-y-3">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <div
                          key={n}
                          className="h-10 rounded-lg bg-stone-100 dark:bg-stone-800 animate-pulse"
                        />
                      ))}
                    </div>
                  ) : !leadPost ? (
                    <div className="p-6 text-sm text-stone-500 dark:text-stone-400 flex-1">
                      {t.noResultsTitle}
                    </div>
                  ) : (
                    <div className="flex-1 flex flex-col">
                      {/* Featured Lead Release Block */}
                      <div className={`px-5 py-4 ${col.leadBg}`}>
                        <div className="flex items-center justify-between gap-2">
                          <p className={`text-[11px] font-bold truncate ${col.accentText}`}>
                            Featured Release · {leadPost.category}
                          </p>
                          {col.key === 'latest_job' && (
                            <CompetitivenessTag post={leadPost} showRatio />
                          )}
                        </div>
                        <Link
                          to={getPostPath(leadPost.id, col.key === 'admit_card')}
                          className={`mt-1.5 block font-display text-[14.5px] font-bold text-stone-950 dark:text-white ${col.titleHover} leading-snug transition-colors`}
                        >
                          {getLocalizedTitle(leadPost)}
                        </Link>
                        <div className="mt-3 flex items-center justify-between gap-2 text-[11.5px] font-mono-tabular text-stone-600 dark:text-stone-300">
                          <span className="truncate">
                            {leadPost.vacancies > 0
                              ? `${leadPost.vacancies.toLocaleString('en-IN')} Posts`
                              : leadPost.state}
                            {leadPost.lastDate ? ` · ${leadPost.lastDate}` : ''}
                          </span>
                          <button
                            type="button"
                            onClick={() => setQuickApplyPost(leadPost)}
                            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-sans text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 ${col.ctaBg}`}
                          >
                            <span>Quick Apply</span>
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </button>
                        </div>
                      </div>

                      {/* Scannable Remaining 7 Index Rows */}
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800/80 flex-1">
                        {restPosts.map((post) => {
                          const saved = isJobSaved(post.id);
                          return (
                            <li
                              key={post.id}
                              className={`group px-5 py-3 ${col.rowHover} transition-colors duration-150`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <Link
                                  to={getPostPath(post.id, col.key === 'admit_card')}
                                  className="text-left flex-1 min-w-0"
                                >
                                  <span
                                    className={`block text-[13px] font-semibold text-stone-900 dark:text-stone-100 ${col.titleHover} leading-snug transition-colors`}
                                  >
                                    {getLocalizedTitle(post)}
                                  </span>
                                  <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-stone-500 dark:text-stone-400 font-mono-tabular">
                                    {col.key === 'latest_job' && <CompetitivenessTag post={post} />}
                                    <span className="truncate">
                                      {post.category}
                                      {post.vacancies > 0
                                        ? ` · ${post.vacancies.toLocaleString('en-IN')} Posts`
                                        : ''}
                                      {post.lastDate ? ` · ${post.lastDate}` : ''}
                                    </span>
                                  </span>
                                </Link>

                                <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
                                  <button
                                    type="button"
                                    onClick={() => setPreviewPdfPost(post)}
                                    title={t.previewNotificationPdf}
                                    aria-label={`Preview notification PDF for ${post.title}`}
                                    className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                                  >
                                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setQuickApplyPost(post)}
                                    title="Quick Apply (Validate & Open Official Link)"
                                    aria-label={`Quick Apply for ${post.title}`}
                                    className={`p-1.5 rounded-md text-stone-400 ${col.iconHover} transition-colors cursor-pointer`}
                                  >
                                    <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      void toggleSaveJob(post).catch(() => {
                                        pushToast('Unable to save job', 'Please try again.', 'alert');
                                      });
                                    }}
                                    aria-label={saved ? t.savedJob : t.saveJob}
                                    className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                      saved
                                        ? col.accentText
                                        : 'text-stone-400 hover:text-stone-800 dark:hover:text-stone-200'
                                    }`}
                                  >
                                    {saved ? (
                                      <BookmarkCheck className="w-3.5 h-3.5" />
                                    ) : (
                                      <Bookmark className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                              </div>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  )}

                  {/* Color-Matched Interactive Footer Bar */}
                  <div
                    className={`${col.footerBarClass} px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium`}
                  >
                    <span className="font-mono-tabular">
                      Showing {previewItems.length} of {items.length}
                    </span>
                    <Link
                      to={SECTION_PATHS[col.key]}
                      className={`group/cta inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transform-gpu transition-all duration-150 ease-out hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${col.viewAllBtnClass}`}
                    >
                      <span>View all {col.heading}</span>
                      <ChevronRight
                        className="w-3.5 h-3.5 transition-transform duration-150 ease-out group-hover/cta:translate-x-0.5"
                        aria-hidden="true"
                      />
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Tier 2: 3 Distinct Jewel-Accented Reference Cards (Answer Keys, Syllabus, Admissions) */}
          <div className="space-y-4">
            {/* Mobile Compact Tab Switcher (<lg) — defaults to All Desks */}
            <div className="lg:hidden flex items-center gap-2 overflow-x-auto subtle-scroll pb-1">
              {(
                [
                  {
                    key: 'all' as const,
                    label: 'All Desks',
                    count:
                      bySection.answer_key.length +
                      bySection.syllabus.length +
                      bySection.admission.length,
                    activeClass:
                      'bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-950 border-stone-900 dark:border-stone-100',
                  },
                  {
                    key: 'answer_key' as const,
                    label: t.sectionAnswerKey,
                    count: bySection.answer_key.length,
                    activeClass: 'bg-[#B45309] text-white border-[#B45309]',
                  },
                  {
                    key: 'syllabus' as const,
                    label: t.sectionSyllabus,
                    count: bySection.syllabus.length,
                    activeClass: 'bg-[#6D28D9] text-white border-[#6D28D9]',
                  },
                  {
                    key: 'admission' as const,
                    label: t.sectionAdmission,
                    count: bySection.admission.length,
                    activeClass: 'bg-[#C2410C] text-white border-[#C2410C]',
                  },
                ] as const
              ).map((tab) => {
                const active = archiveTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setArchiveTab(tab.key)}
                    className={`min-h-[40px] px-3.5 py-2 rounded-xl border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                      active
                        ? tab.activeClass
                        : 'bg-white dark:bg-[#11161D] border-stone-200 dark:border-stone-800 text-stone-600 dark:text-stone-300'
                    }`}
                  >
                    <span>{tab.label}</span>
                    <span className="font-mono-tabular text-[11px] opacity-80">{tab.count}</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5 items-stretch">
              {(
                [
                  {
                    key: 'answer_key' as const,
                    heading: t.sectionAnswerKey,
                    subtitle: 'Response Sheets & Objections',
                    Icon: KeyRound,
                    headerBg:
                      'bg-gradient-to-br from-[#D97706] via-[#B45309] to-[#78350F] dark:from-[#B45309] dark:via-[#92400E] dark:to-[#5C280B]',
                    cardBorder:
                      'border-amber-200/85 dark:border-amber-950/70 hover:border-amber-300 dark:hover:border-amber-800/80',
                    rowHover: 'hover:bg-amber-50/50 dark:hover:bg-amber-950/20',
                    titleHover: 'group-hover:text-amber-800 dark:group-hover:text-amber-300',
                    footerBarClass:
                      'border-t border-amber-100/90 dark:border-amber-950/60 bg-amber-50/45 dark:bg-amber-950/15 text-amber-900/80 dark:text-amber-300/80',
                    viewAllBtnClass:
                      'bg-white dark:bg-amber-950/45 border-amber-200/90 dark:border-amber-800/70 text-amber-900 dark:text-amber-200 hover:bg-[#B45309] hover:border-[#B45309] hover:text-white dark:hover:bg-amber-600 dark:hover:border-amber-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-amber-600/40',
                  },
                  {
                    key: 'syllabus' as const,
                    heading: t.sectionSyllabus,
                    subtitle: 'Exam Patterns & Official PDFs',
                    Icon: BookOpen,
                    headerBg:
                      'bg-gradient-to-br from-[#7C3AED] via-[#6D28D9] to-[#4C1D95] dark:from-[#6D28D9] dark:via-[#5B21B6] dark:to-[#3B1478]',
                    cardBorder:
                      'border-violet-200/85 dark:border-violet-950/70 hover:border-violet-300 dark:hover:border-violet-800/80',
                    rowHover: 'hover:bg-violet-50/50 dark:hover:bg-violet-950/20',
                    titleHover: 'group-hover:text-violet-800 dark:group-hover:text-violet-300',
                    footerBarClass:
                      'border-t border-violet-100/90 dark:border-violet-950/60 bg-violet-50/45 dark:bg-violet-950/15 text-violet-900/80 dark:text-violet-300/80',
                    viewAllBtnClass:
                      'bg-white dark:bg-violet-950/45 border-violet-200/90 dark:border-violet-800/70 text-violet-900 dark:text-violet-200 hover:bg-[#6D28D9] hover:border-[#6D28D9] hover:text-white dark:hover:bg-violet-600 dark:hover:border-violet-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-violet-600/40',
                  },
                  {
                    key: 'admission' as const,
                    heading: t.sectionAdmission,
                    subtitle: 'Entrance Forms & Counseling',
                    Icon: GraduationCap,
                    headerBg:
                      'bg-gradient-to-br from-[#EA580C] via-[#C2410C] to-[#7C2D12] dark:from-[#C2410C] dark:via-[#9A3412] dark:to-[#63200B]',
                    cardBorder:
                      'border-orange-200/85 dark:border-orange-950/70 hover:border-orange-300 dark:hover:border-orange-800/80',
                    rowHover: 'hover:bg-orange-50/50 dark:hover:bg-orange-950/20',
                    titleHover: 'group-hover:text-orange-800 dark:group-hover:text-orange-300',
                    footerBarClass:
                      'border-t border-orange-100/90 dark:border-orange-950/60 bg-orange-50/45 dark:bg-orange-950/15 text-orange-900/80 dark:text-orange-300/80',
                    viewAllBtnClass:
                      'bg-white dark:bg-orange-950/45 border-orange-200/90 dark:border-orange-800/70 text-orange-900 dark:text-orange-200 hover:bg-[#C2410C] hover:border-[#C2410C] hover:text-white dark:hover:bg-orange-600 dark:hover:border-orange-500 dark:hover:text-white hover:shadow-sm focus-visible:ring-orange-600/40',
                  },
                ] as const
              ).map((col) => {
                const items = bySection[col.key];
                const previewItems = items.slice(0, 5);
                const visibleOnMobile = archiveTab === 'all' || archiveTab === col.key;
                const IconComp = col.Icon;
                return (
                  <div
                    key={col.key}
                    className={`${
                      visibleOnMobile ? 'flex' : 'hidden lg:flex'
                    } flex-col min-w-0 rounded-[22px] border ${col.cardBorder} bg-white dark:bg-[#11161D] shadow-sm hover:shadow-md transition-all duration-200 overflow-hidden`}
                  >
                    {/* Inset Concentric Rounded Gradient Header */}
                    <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
                      <div
                        className={`relative overflow-hidden rounded-[14px] ${col.headerBg} px-4 py-3 text-white ring-1 ring-inset ring-white/20 shadow-xs`}
                      >
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.13] to-transparent"
                        />
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute -right-6 -top-6 w-24 h-24 rounded-full bg-white/12 blur-2xl"
                        />
                        <div className="relative flex items-center justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0">
                              <IconComp className="w-4 h-4" aria-hidden="true" />
                            </span>
                            <div className="min-w-0">
                              <h3 className="font-display text-sm sm:text-[15px] font-extrabold tracking-tight text-white truncate">
                                {col.heading}
                              </h3>
                              <p className="text-[11px] text-white/80 truncate">{col.subtitle}</p>
                            </div>
                          </div>
                          <span className="rounded-lg bg-black/20 ring-1 ring-inset ring-white/15 px-2.5 py-1 text-sm font-extrabold font-mono-tabular text-white shrink-0">
                            {items.length}
                          </span>
                        </div>
                      </div>
                    </div>

                    {items.length === 0 ? (
                      <div className="p-5 text-xs text-stone-500 dark:text-stone-400 flex-1">
                        {t.noResultsTitle}
                      </div>
                    ) : (
                      <ul className="divide-y divide-stone-100 dark:divide-stone-800/80 flex-1">
                        {previewItems.map((post) => (
                          <li
                            key={post.id}
                            className={`group px-5 py-3 ${col.rowHover} transition-colors`}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Link to={getPostPath(post.id)} className="text-left flex-1 min-w-0">
                                <span
                                  className={`block text-[13px] font-semibold text-stone-900 dark:text-stone-100 ${col.titleHover} leading-snug transition-colors`}
                                >
                                  {getLocalizedTitle(post)}
                                </span>
                                <span className="mt-0.5 block text-[11px] text-stone-500 dark:text-stone-400 font-mono-tabular truncate">
                                  {post.organization}
                                  {post.lastDate ? ` · ${post.lastDate}` : ''}
                                </span>
                              </Link>
                              <div className="flex items-center gap-0.5 shrink-0 opacity-65 group-hover:opacity-100 transition-opacity">
                                <button
                                  type="button"
                                  onClick={() => setPreviewPdfPost(post)}
                                  title={t.previewNotificationPdf}
                                  aria-label={`Preview notification PDF for ${post.title}`}
                                  className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setQuickApplyPost(post)}
                                  title="Quick Apply (Validate & Open Official Link)"
                                  aria-label={`Quick Apply for ${post.title}`}
                                  className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                                >
                                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              </div>
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* Color-Matched Interactive Footer */}
                    <div
                      className={`${col.footerBarClass} px-4 sm:px-5 py-2.5 flex items-center justify-between gap-2 text-xs font-medium`}
                    >
                      <span className="font-mono-tabular">
                        Top {previewItems.length} of {items.length}
                      </span>
                      <Link
                        to={SECTION_PATHS[col.key]}
                        className={`group/cta inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0 transform-gpu transition-all duration-150 ease-out hover:scale-[1.03] active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-1 ${col.viewAllBtnClass}`}
                      >
                        <span>View all {col.heading}</span>
                        <ChevronRight
                          className="w-3.5 h-3.5 transition-transform duration-150 ease-out group-hover/cta:translate-x-0.5"
                          aria-hidden="true"
                        />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Redesigned Student Eligibility Matcher & Daily 5-Question Exam Warm-Up */}
      {!hasActiveFilters && (
        <div id="student-desk">
          <StudentEngagementDesk
            onApplyEligibilityFilter={(qual, state, agePreset: Exclude<AgeRangePresetId, 'custom'>) => {
              onSectionFilterChange('latest_job');
              setQualificationFilter(qual);
              setIncludeLowerEligible(true);
              setStateFilter(state === 'All India' ? 'all' : state);
              setAgeFilter({
                preset: agePreset,
                customAge: '',
                includeUnspecified: false,
              });
              requestAnimationFrame(() => {
                document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
              });
            }}
          />
        </div>
      )}

      {/* Open-Canvas Paginated Recruitment Directory (Zero Cards-Inside-Cards) */}
      <section id="sarkari-directory" className="space-y-5">
        {/* Open-Canvas Editorial Masthead */}
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171]">
              Recruitment Directory
            </p>
            <div className="mt-1 flex flex-wrap items-baseline gap-2.5">
              <h2 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-stone-950 dark:text-stone-50">
                {t.liveUpdatesTitle}
              </h2>
              <span className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
                {filteredPosts.length} of {cleanPosts.length} notices
              </span>
            </div>
          </div>

          {/* Segmented Cards / Table Layout Switch */}
          <div
            role="group"
            aria-label="Directory layout"
            className="inline-flex items-center rounded-lg bg-stone-200/70 dark:bg-[#11161D] p-1 border border-stone-200/80 dark:border-stone-800"
          >
            <button
              type="button"
              onClick={() => setDirectoryView('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                directoryView === 'cards'
                  ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Cards</span>
            </button>
            <button
              type="button"
              onClick={() => setDirectoryView('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                directoryView === 'table'
                  ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                  : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Table</span>
            </button>
          </div>
        </div>

        {/* Interactive Qualification, Age Range & Competitiveness Eligibility Filter */}
        <EligibilityFilterBar
          qualificationFilter={qualificationFilter}
          onQualificationChange={setQualificationFilter}
          includeLowerEligible={includeLowerEligible}
          onIncludeLowerEligibleChange={setIncludeLowerEligible}
          ageFilter={ageFilter}
          onAgeFilterChange={setAgeFilter}
          competitivenessFilter={competitivenessFilter}
          onCompetitivenessChange={setCompetitivenessFilter}
          matchedCount={filteredPosts.length}
          matchedVacancies={matchedVacancies}
          unspecifiedAgeCount={unspecifiedAgeCount}
          isJobsSection={sectionFilter === 'latest_job'}
          onResetEligibility={resetEligibility}
        />

        {/* Streamlined Filter & Section Toolbar */}
        <div className="border-y border-stone-200/90 dark:border-stone-800 bg-white/80 dark:bg-[#11161D]/80 px-4 sm:px-5 pt-2 pb-3.5 space-y-3">
          <div className="subtle-scroll flex items-center gap-1 overflow-x-auto border-b border-stone-200/70 dark:border-stone-800/80">
            {sectionTabs.map((tab) => {
              const active = sectionFilter === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => onSectionFilterChange(tab.id)}
                  className={`px-3 py-2.5 text-xs font-semibold border-b-2 -mb-px transition-colors whitespace-nowrap shrink-0 cursor-pointer flex items-center gap-1.5 ${
                    active
                      ? 'border-[#8B1E24] text-stone-950 dark:border-[#E05A5F] dark:text-white'
                      : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span className="font-mono-tabular text-[11px] opacity-65">
                    {totalBySection[tab.id]}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5">
            <select
              aria-label={t.filterCategory}
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full sm:w-auto h-10 sm:h-9 min-w-0 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#8B1E24]/25"
            >
              <option value="all">{t.allCategories}</option>
              {ALL_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>

            <select
              aria-label={t.filterState}
              value={stateFilter}
              onChange={(e) => setStateFilter(e.target.value)}
              className="w-full sm:w-auto h-10 sm:h-9 min-w-0 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#8B1E24]/25"
            >
              <option value="all">{t.allStates}</option>
              {ALL_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              aria-label={t.sortBy}
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortKey)}
              className={`${hasActiveFilters ? 'col-span-1' : 'col-span-2'} sm:col-span-1 w-full sm:w-auto h-10 sm:h-9 min-w-0 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs font-medium text-stone-700 dark:text-stone-200 focus:outline-none focus:ring-2 focus:ring-[#8B1E24]/25`}
            >
              <option value="latest">{t.sortLatest}</option>
              <option value="closing_soon">{t.sortClosingSoon}</option>
              <option value="vacancies">{t.sortVacancies}</option>
            </select>

            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-10 sm:h-9 inline-flex items-center justify-center sm:justify-start gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-700 sm:border-transparent px-3 sm:px-2.5 text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.resetFilters}</span>
              </button>
            )}
          </div>

          {/* Removable Interactive Active Filter Controls */}
          {hasActiveFilters && (
            <div className="pt-2 border-t border-stone-200/60 dark:border-stone-800/70 flex flex-wrap items-center gap-2 text-xs">
              {searchQuery.trim() && (
                <button
                  type="button"
                  onClick={() => onSearchQueryChange('')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 py-1 font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 cursor-pointer"
                >
                  <span>&ldquo;{searchQuery.trim()}&rdquo;</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {sectionFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => onSectionFilterChange('all')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 py-1 font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 cursor-pointer"
                >
                  <span>{getSectionLabel(sectionFilter)}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {categoryFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCategoryFilter('all')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 py-1 font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 cursor-pointer"
                >
                  <span>{categoryFilter}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {stateFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setStateFilter('all')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-2.5 py-1 font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 cursor-pointer"
                >
                  <span>{stateFilter}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {qualificationFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setQualificationFilter('all')}
                  className="inline-flex items-center gap-1.5 rounded-md border border-teal-200 dark:border-teal-800/80 bg-teal-50/70 dark:bg-teal-950/30 px-2.5 py-1 font-medium text-[#0F5E59] dark:text-teal-200 hover:border-teal-400 cursor-pointer"
                >
                  <span>
                    {QUALIFICATION_DISPLAY_LABELS[qualificationFilter as QualificationLevel] ||
                      qualificationFilter}
                    {includeLowerEligible && qualificationFilter !== '10th Pass'
                      ? ' & Below'
                      : ''}
                  </span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {activeAgeBounds && (
                <button
                  type="button"
                  onClick={() =>
                    setAgeFilter({ preset: 'all', customAge: '', includeUnspecified: false })
                  }
                  className="inline-flex items-center gap-1.5 rounded-md border border-rose-200 dark:border-rose-900/70 bg-rose-50/70 dark:bg-rose-950/30 px-2.5 py-1 font-medium font-mono-tabular text-[#8B1E24] dark:text-rose-200 hover:border-rose-400 cursor-pointer"
                >
                  <span>{activeAgeBounds.label}</span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
              {competitivenessFilter !== 'all' && (
                <button
                  type="button"
                  onClick={() => setCompetitivenessFilter('all')}
                  className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-medium cursor-pointer ${
                    competitivenessFilter === 'easy'
                      ? 'border-emerald-200 dark:border-emerald-800/80 bg-emerald-50/70 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-200 hover:border-emerald-400'
                      : competitivenessFilter === 'moderate'
                        ? 'border-amber-200 dark:border-amber-800/80 bg-amber-50/70 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 hover:border-amber-400'
                        : 'border-rose-200 dark:border-rose-800/80 bg-rose-50/70 dark:bg-rose-950/30 text-[#9F1239] dark:text-rose-200 hover:border-rose-400'
                  }`}
                >
                  <span>
                    {competitivenessFilter === 'easy'
                      ? 'Easy Competition'
                      : competitivenessFilter === 'moderate'
                        ? 'Moderate Competition'
                        : 'Competitive'}
                  </span>
                  <X className="w-3 h-3" aria-hidden="true" />
                </button>
              )}
            </div>
          )}
        </div>

        {filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] p-12 text-center">
            <p className="text-base font-semibold text-stone-900 dark:text-stone-100">
              {t.noResultsTitle}
            </p>
            <p className="mt-1 text-sm text-stone-500 dark:text-stone-400">{t.noResultsDesc}</p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 px-4 py-2 rounded-lg bg-[#8B1E24] text-white text-xs font-semibold hover:bg-[#73171D] transition-colors cursor-pointer"
            >
              {t.resetFilters}
            </button>
          </div>
        ) : directoryView === 'cards' ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {visibleDirectoryPosts.map((post) => {
              const saved = isJobSaved(post.id);
              const isCopied = copiedId === post.id;
              return (
                <article
                  key={post.id}
                  className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] hover:border-stone-300 dark:hover:border-stone-700 p-5 flex flex-col justify-between gap-4 transition-colors duration-150 min-w-0"
                >
                  <div className="min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                        <span className="font-semibold text-[#8B1E24] dark:text-[#F87171]">
                          {getSectionLabel(post.section)}
                        </span>
                        {' · '}
                        {post.category}
                        {' · '}
                        {post.state}
                      </p>
                      <CompetitivenessTag post={post} showRatio />
                    </div>
                    <Link
                      to={getPostPath(post.id, post.section === 'admit_card')}
                      className="mt-2 block text-left font-display text-[15px] font-bold text-stone-950 dark:text-stone-50 hover:text-[#8B1E24] dark:hover:text-[#F87171] leading-snug line-clamp-2 transition-colors"
                    >
                      {getLocalizedTitle(post)}
                    </Link>
                    <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400 truncate">
                      {post.organization} · {QUALIFICATION_DISPLAY_LABELS[post.qualification] || post.qualification}
                      {formatCompactAgeLimit(post.ageLimit) ? (
                        <span className="font-mono-tabular">
                          {' · '}Age {formatCompactAgeLimit(post.ageLimit)}
                        </span>
                      ) : null}
                    </p>
                  </div>

                  <div className="space-y-3 pt-3 border-t border-stone-100 dark:border-stone-800/80">
                    <div className="flex items-center justify-between gap-2 text-xs font-mono-tabular">
                      <span className="text-stone-800 dark:text-stone-200 font-semibold truncate">
                        {post.vacancies > 0
                          ? `${post.vacancies.toLocaleString('en-IN')} ${t.vacanciesLabel}`
                          : post.examDate || 'Official Notice'}
                      </span>
                      <span
                        className={`shrink-0 ${
                          post.status === 'closing_soon'
                            ? 'text-amber-700 dark:text-amber-400 font-semibold'
                            : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {post.status === 'closing_soon'
                          ? `Closing ${post.lastDate}`
                          : post.lastDate || '—'}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setQuickApplyPost(post)}
                          className="min-h-[36px] inline-flex items-center gap-1 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                        >
                          <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Quick Apply</span>
                        </button>
                        {post.admitCardUrl && (
                          <button
                            type="button"
                            onClick={() => onSelectPost(post, true)}
                            className="min-h-[36px] inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#161B22] px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Admit Card</span>
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-0.5 ml-auto">
                        <button
                          type="button"
                          onClick={() => setPreviewPdfPost(post)}
                          title={t.previewNotificationPdf}
                          aria-label={`Preview notification PDF for ${post.title}`}
                          className="p-2 sm:p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleCopyLink(post)}
                          aria-label={`Copy official link for ${post.title}`}
                          className="p-2 sm:p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                        >
                          {isCopied ? (
                            <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            void toggleSaveJob(post).catch(() => {
                              pushToast('Unable to save job', 'Please try again.', 'alert');
                            });
                          }}
                          aria-label={saved ? t.savedJob : t.saveJob}
                          className={`p-2 sm:p-1.5 rounded-md transition-colors cursor-pointer ${
                            saved
                              ? 'text-[#8B1E24] dark:text-[#F87171]'
                              : 'text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                          }`}
                        >
                          {saved ? (
                            <BookmarkCheck className="w-3.5 h-3.5" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden">
            <div className="overflow-x-auto subtle-scroll">
              <table className="w-full min-w-[780px] text-left border-collapse">
                <thead>
                  <tr className="border-b border-stone-200/80 dark:border-stone-800 bg-[#F7F5F0]/80 dark:bg-[#0D1117] text-xs font-semibold text-stone-500 dark:text-stone-400">
                    <th className="py-3 px-6">Recruitment / Notice</th>
                    <th className="py-3 px-4 whitespace-nowrap">Section</th>
                    <th className="py-3 px-4 whitespace-nowrap">Competition</th>
                    <th className="py-3 px-4 text-right whitespace-nowrap">{t.vacanciesLabel}</th>
                    <th className="py-3 px-4 whitespace-nowrap">{t.lastDateLabel}</th>
                    <th className="py-3 px-6 text-right whitespace-nowrap">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100 dark:divide-stone-800/80 text-sm">
                  {visibleDirectoryPosts.map((post) => {
                    const saved = isJobSaved(post.id);
                    const isCopied = copiedId === post.id;
                    return (
                      <tr
                        key={post.id}
                        className="hover:bg-[#FAF8F4] dark:hover:bg-[#161C26]/60 transition-colors"
                      >
                        <td className="py-3.5 px-6 max-w-md">
                          <Link
                            to={getPostPath(post.id, post.section === 'admit_card')}
                            className="block text-left font-semibold text-stone-950 dark:text-stone-50 hover:text-[#8B1E24] dark:hover:text-[#F87171] leading-snug transition-colors"
                          >
                            {getLocalizedTitle(post)}
                          </Link>
                          <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 truncate">
                            {post.organization} · {QUALIFICATION_DISPLAY_LABELS[post.qualification] || post.qualification}
                            {formatCompactAgeLimit(post.ageLimit) ? (
                              <span className="font-mono-tabular">
                                {' · '}Age {formatCompactAgeLimit(post.ageLimit)}
                              </span>
                            ) : null}
                            {' · '}
                            {post.state}
                          </p>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap text-xs">
                          <span className="font-medium text-stone-800 dark:text-stone-200">
                            {getSectionLabel(post.section)}
                          </span>
                          <span className="block text-stone-400 dark:text-stone-500 mt-0.5">
                            {post.category}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <CompetitivenessTag post={post} showRatio />
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap font-mono-tabular text-stone-700 dark:text-stone-300 text-xs font-medium">
                          {post.vacancies > 0 ? post.vacancies.toLocaleString('en-IN') : '—'}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap font-mono-tabular text-xs">
                          <span
                            className={
                              post.status === 'closing_soon'
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : 'text-stone-600 dark:text-stone-300'
                            }
                          >
                            {post.lastDate || '—'}
                          </span>
                          {post.status === 'closing_soon' && (
                            <span className="block text-[11px] text-amber-700 dark:text-amber-400">
                              Closing Soon
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-6 whitespace-nowrap text-right">
                          <div className="inline-flex items-center justify-end gap-1.5">
                            {post.admitCardUrl && (
                              <button
                                type="button"
                                onClick={() => onSelectPost(post, true)}
                                className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                              >
                                <FileDown className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Admit Card</span>
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setQuickApplyPost(post)}
                              className="inline-flex items-center gap-1 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-3 py-1.5 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <Zap className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Quick Apply</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPreviewPdfPost(post)}
                              title={t.previewNotificationPdf}
                              aria-label={`Preview notification PDF for ${post.title}`}
                              className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                            >
                              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleCopyLink(post)}
                              aria-label={`Copy official link for ${post.title}`}
                              className="p-1.5 rounded-md text-stone-400 hover:text-stone-900 dark:hover:text-stone-100 transition-colors cursor-pointer"
                            >
                              {isCopied ? (
                                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                void toggleSaveJob(post).catch(() => {
                                  pushToast('Unable to save job', 'Please try again.', 'alert');
                                });
                              }}
                              aria-label={saved ? t.savedJob : t.saveJob}
                              className={`p-1.5 rounded-md transition-colors cursor-pointer ${
                                saved
                                  ? 'text-[#8B1E24] dark:text-[#F87171]'
                                  : 'text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                              }`}
                            >
                              {saved ? (
                                <BookmarkCheck className="w-3.5 h-3.5" />
                              ) : (
                                <Bookmark className="w-3.5 h-3.5" />
                              )}
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* Open-Canvas Directory Pagination Footer */}
        {filteredPosts.length > DIRECTORY_PAGE_SIZE && (
          <div className="pt-2 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
              Showing {visibleDirectoryPosts.length} of {filteredPosts.length} notices
            </p>
            <div className="flex items-center gap-2">
              {visibleCount < filteredPosts.length ? (
                <>
                  <button
                    type="button"
                    onClick={() => setVisibleCount((c) => c + DIRECTORY_PAGE_SIZE)}
                    className="inline-flex items-center justify-center rounded-lg bg-stone-900 hover:bg-stone-800 dark:bg-stone-100 dark:hover:bg-white dark:text-stone-950 px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Load {Math.min(DIRECTORY_PAGE_SIZE, filteredPosts.length - visibleCount)} More
                  </button>
                  <button
                    type="button"
                    onClick={() => setVisibleCount(filteredPosts.length)}
                    className="inline-flex items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-500 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    Show All
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setVisibleCount(DIRECTORY_PAGE_SIZE);
                    document.getElementById('sarkari-directory')?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="inline-flex items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-500 transition-colors cursor-pointer whitespace-nowrap"
                >
                  Show Less
                </button>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Live Private Sector Openings Preview on Main Board */}
      {sectionFilter === 'all' && !hasActiveFilters && <PrivateJobsPreviewStrip />}

      {/* Lightweight In-App Official Notification PDF Preview Modal */}
      <NotificationPdfModal
        post={previewPdfPost}
        onClose={handleClosePdfPreview}
        onOpenFullPage={(p) => onSelectPost(p)}
      />

      {/* Quick Apply URL Extraction & Live Validation Modal */}
      <QuickApplyModal
        post={quickApplyPost}
        onClose={handleCloseQuickApply}
      />
    </div>
  );
};
