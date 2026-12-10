import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Clock,
  SlidersHorizontal,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_QUALIFICATIONS,
  ALL_STATES,
  QualificationLevel,
} from '../types/portal';
import { getPostPath } from '../utils/routes';
import { resolveOfficialUrl } from '../utils/officialLinks';
import {
  AGE_RANGE_PRESETS,
  AgeRangePresetId,
  ELIGIBILITY_QUALIFICATION_RANK,
  QUALIFICATION_DISPLAY_LABELS,
  formatCompactAgeLimit,
  matchesAgeEligibility,
} from '../utils/eligibilityFilter';
import { DailyQuiz } from './DailyQuiz';
import { CompetitivenessTag } from './CompetitivenessTag';

interface StudentEngagementDeskProps {
  onApplyEligibilityFilter: (
    qualification: string,
    state: string,
    agePreset: Exclude<AgeRangePresetId, 'custom'>
  ) => void;
}

function getDeadlineMeta(lastDate: string): { label: string; urgent: boolean } | null {
  if (!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(lastDate)) return null;
  const target = new Date(`${lastDate}T23:59:59`).getTime();
  if (!Number.isFinite(target)) return null;
  const diffDays = Math.ceil((target - Date.now()) / 86400000);
  if (diffDays < 0) return { label: `Closed ${lastDate}`, urgent: false };
  if (diffDays === 0) return { label: 'Closes Today', urgent: true };
  if (diffDays === 1) return { label: '1 day left', urgent: true };
  if (diffDays <= 20) return { label: `${diffDays} days left`, urgent: true };
  return { label: `Last Date ${lastDate}`, urgent: false };
}

export const StudentEngagementDesk: React.FC<StudentEngagementDeskProps> = ({
  onApplyEligibilityFilter,
}) => {
  const {
    posts,
    language,
    t,
    isJobSaved,
    toggleSaveJob,
    getLocalizedTitle,
    pushToast,
  } = usePortal();

  const [selectedQual, setSelectedQual] = useState<QualificationLevel>('Graduate');
  const [selectedState, setSelectedState] = useState<string>('All India');
  const [selectedAgePreset, setSelectedAgePreset] =
    useState<Exclude<AgeRangePresetId, 'custom'>>('all');

  const eligiblePosts = useMemo(() => {
    const allowedQuals = ELIGIBILITY_QUALIFICATION_RANK[selectedQual] || [selectedQual];
    return posts
      .filter((p) => {
        if (/sarkari\s*result|sarkariresult\.com/i.test(p.title)) return false;
        if (p.section !== 'latest_job' && p.section !== 'admission') return false;
        if (!allowedQuals.includes(p.qualification)) return false;
        if (selectedState !== 'All India' && p.state !== 'All India' && p.state !== selectedState) {
          return false;
        }
        if (
          !matchesAgeEligibility(p.ageLimit, {
            preset: selectedAgePreset,
            customAge: '',
            includeUnspecified: false,
          })
        ) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.status === 'closing_soon' && b.status !== 'closing_soon') return -1;
        if (b.status === 'closing_soon' && a.status !== 'closing_soon') return 1;
        return b.vacancies - a.vacancies;
      });
  }, [posts, selectedQual, selectedState, selectedAgePreset]);

  const eligibleVacancies = useMemo(
    () => eligiblePosts.reduce((sum, p) => sum + p.vacancies, 0),
    [eligiblePosts]
  );

  const headingEligibility =
    language === 'hi'
      ? 'अपनी योग्यता से सही फॉर्म खोजें'
      : language === 'mr'
        ? 'तुमच्या पात्रतेनुसार योग्य फॉर्म शोधा'
        : 'Check Eligible Forms for You';

  return (
    <section
      aria-label="Student Eligibility Finder and Daily Exam Practice"
      className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-stretch"
    >
      {/* Left 7 Columns: Concentric Luxury Eligibility & Deadline Matcher */}
      <div className="lg:col-span-7 min-w-0 flex flex-col rounded-[22px] border border-teal-200/85 dark:border-teal-950/75 bg-white dark:bg-[#11161D] shadow-sm overflow-hidden">
        {/* Inset Concentric Rounded Emerald-Teal Gradient Header */}
        <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
          <div className="relative overflow-hidden rounded-[14px] bg-gradient-to-br from-[#0F766E] via-[#115E59] to-[#082F2D] dark:from-[#0D9488]/90 dark:via-[#115E59] dark:to-[#072625] px-4 py-3.5 text-white ring-1 ring-inset ring-white/20 shadow-xs">
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.13] to-transparent"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full bg-teal-200/20 blur-2xl"
            />

            <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-start gap-3 min-w-0">
                <span className="inline-flex items-center justify-center w-9 h-9 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0 mt-0.5">
                  <SlidersHorizontal className="w-[18px] h-[18px]" aria-hidden="true" />
                </span>
                <div className="min-w-0">
                  <p className="text-[11px] font-semibold text-teal-100/95">
                    Eligibility Matcher
                  </p>
                  <h2 className="mt-0.5 font-display text-base sm:text-[18px] font-extrabold tracking-tight text-white leading-snug">
                    {headingEligibility}
                  </h2>
                </div>
              </div>

              <div className="rounded-xl bg-black/20 ring-1 ring-inset ring-white/15 px-3 py-1.5 text-left sm:text-right shrink-0 self-start sm:self-auto">
                <p className="text-sm sm:text-base font-extrabold font-mono-tabular text-white leading-none">
                  {eligiblePosts.length} Forms
                </p>
                <p className="mt-1 text-[10.5px] font-mono-tabular text-teal-100/85">
                  {eligibleVacancies.toLocaleString('en-IN')} Seats matched
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Interactive Qualification Selector + State Filter */}
        <div className="px-5 py-3.5 border-b border-stone-100 dark:border-stone-800/80 bg-[#F7F5F0]/75 dark:bg-[#0D1219] space-y-2.5">
          <div
            role="group"
            aria-label="Select Highest Qualification"
            className="flex flex-wrap items-center gap-1.5"
          >
            {ALL_QUALIFICATIONS.map((qual) => {
              const active = selectedQual === qual;
              return (
                <button
                  key={qual}
                  type="button"
                  onClick={() => setSelectedQual(qual)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-semibold transform-gpu transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#115E59] text-white dark:bg-teal-500 dark:text-stone-950 shadow-xs'
                      : 'bg-white dark:bg-[#151B24] border border-stone-200/90 dark:border-stone-700/80 text-stone-700 dark:text-stone-300 hover:border-teal-400/80 dark:hover:border-teal-500/70 hover:text-[#0F5E59] dark:hover:text-teal-300'
                  }`}
                >
                  {QUALIFICATION_DISPLAY_LABELS[qual] || qual}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              id="elig-state"
              aria-label="Preferred State or All India"
              value={selectedState}
              onChange={(e) => setSelectedState(e.target.value)}
              className="h-9 flex-1 min-w-[130px] rounded-lg border border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#11161D] px-3 text-xs font-medium text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#135E5A]/25"
            >
              {ALL_STATES.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>

            <select
              id="elig-age-range"
              aria-label="Candidate Age Range"
              value={selectedAgePreset}
              onChange={(e) =>
                setSelectedAgePreset(e.target.value as Exclude<AgeRangePresetId, 'custom'>)
              }
              className="h-9 min-w-[120px] rounded-lg border border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#11161D] px-3 text-xs font-medium font-mono-tabular text-stone-800 dark:text-stone-100 focus:outline-none focus:ring-2 focus:ring-[#135E5A]/25"
            >
              {AGE_RANGE_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => onApplyEligibilityFilter(selectedQual, selectedState, selectedAgePreset)}
              className="group/flt h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border border-teal-200/90 dark:border-teal-800/70 bg-white dark:bg-teal-950/35 hover:bg-[#115E59] hover:border-[#115E59] hover:text-white dark:hover:bg-teal-600 dark:hover:border-teal-500 px-3.5 text-xs font-semibold text-[#0F5E59] dark:text-teal-200 transform-gpu transition-all duration-150 ease-out hover:scale-[1.02] active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>Filter Full Board</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover/flt:translate-x-0.5"
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {/* Matched Live Vacancies */}
        <ul className="divide-y divide-stone-100 dark:divide-stone-800/80 flex-1">
          {eligiblePosts.length === 0 ? (
            <li className="p-6 text-sm text-stone-500 dark:text-stone-400">
              No active vacancies match this combination right now. Try switching state to All India.
            </li>
          ) : (
            eligiblePosts.slice(0, 4).map((post) => {
              const saved = isJobSaved(post.id);
              const deadline = getDeadlineMeta(post.lastDate);
              const applyHref = resolveOfficialUrl(post.applyUrl || post.officialWebsite, '');
              return (
                <li
                  key={post.id}
                  className="group px-5 py-3.5 hover:bg-teal-50/40 dark:hover:bg-teal-950/20 transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <Link
                      to={getPostPath(post.id)}
                      className="block text-left text-sm font-semibold text-stone-950 dark:text-stone-50 group-hover:text-[#0F5E59] dark:group-hover:text-teal-300 leading-snug transition-colors"
                    >
                      {getLocalizedTitle(post)}
                    </Link>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400 font-mono-tabular">
                      <CompetitivenessTag post={post} showRatio />
                      <span className="font-medium text-stone-700 dark:text-stone-300">
                        {QUALIFICATION_DISPLAY_LABELS[post.qualification] || post.qualification}
                      </span>
                      {formatCompactAgeLimit(post.ageLimit) && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>Age {formatCompactAgeLimit(post.ageLimit)}</span>
                        </>
                      )}
                      <span aria-hidden="true">·</span>
                      <span className="font-semibold text-[#0F5E59] dark:text-teal-300">
                        {post.vacancies > 0
                          ? `${post.vacancies.toLocaleString('en-IN')} ${t.vacanciesLabel}`
                          : post.state}
                      </span>
                      {deadline && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span
                            className={`inline-flex items-center gap-1 ${
                              deadline.urgent
                                ? 'text-amber-700 dark:text-amber-400 font-semibold'
                                : ''
                            }`}
                          >
                            <Clock className="w-3 h-3" aria-hidden="true" />
                            <span>{deadline.label}</span>
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {applyHref && (
                      <a
                        href={applyHref}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg bg-[#115E59] hover:bg-[#0D4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-3.5 py-2 sm:py-1.5 text-xs font-semibold text-white transform-gpu transition-all duration-150 hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap shrink-0"
                      >
                        <span>{t.applyNow}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        void toggleSaveJob(post).catch(() => {
                          pushToast('Unable to save job', 'Please try again.', 'alert');
                        });
                      }}
                      aria-label={saved ? t.savedJob : t.saveJob}
                      className={`p-2 rounded-lg transition-colors cursor-pointer ${
                        saved
                          ? 'text-[#0F5E59] dark:text-teal-300'
                          : 'text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                      }`}
                    >
                      {saved ? (
                        <BookmarkCheck className="w-4 h-4" />
                      ) : (
                        <Bookmark className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </li>
              );
            })
          )}
        </ul>
      </div>

      {/* Right 5 Columns: Standalone Daily Polity & GK Quiz Component */}
      <DailyQuiz className="lg:col-span-5" />
    </section>
  );
};
