import React from 'react';
import {
  Flame,
  Gauge,
  GraduationCap,
  RotateCcw,
  ShieldCheck,
  SlidersHorizontal,
  UserCheck,
} from 'lucide-react';
import { ALL_QUALIFICATIONS, QualificationLevel } from '../types/portal';
import {
  AGE_RANGE_PRESETS,
  AgeFilterSelection,
  AgeRangePresetId,
  QUALIFICATION_DISPLAY_LABELS,
  resolveAgeFilterBounds,
} from '../utils/eligibilityFilter';
import { CompetitivenessLevel } from '../utils/competitiveness';

interface EligibilityFilterBarProps {
  qualificationFilter: string;
  onQualificationChange: (qual: string) => void;
  includeLowerEligible: boolean;
  onIncludeLowerEligibleChange: (val: boolean) => void;
  ageFilter: AgeFilterSelection;
  onAgeFilterChange: (next: AgeFilterSelection) => void;
  competitivenessFilter: CompetitivenessLevel | 'all';
  onCompetitivenessChange: (level: CompetitivenessLevel | 'all') => void;
  matchedCount: number;
  matchedVacancies: number;
  unspecifiedAgeCount: number;
  isJobsSection: boolean;
  onResetEligibility: () => void;
}

const COMPETITIVENESS_OPTIONS: Array<{
  id: CompetitivenessLevel;
  label: string;
  ratioHint: string;
  Icon: typeof ShieldCheck;
  activeClass: string;
  idleClass: string;
}> = [
  {
    id: 'easy',
    label: 'Easy',
    ratioHint: '<85:1',
    Icon: ShieldCheck,
    activeClass:
      'bg-emerald-700 text-white border-emerald-700 dark:bg-emerald-500 dark:text-stone-950 dark:border-emerald-500',
    idleClass:
      'border-emerald-200/90 dark:border-emerald-900/70 bg-emerald-50/55 dark:bg-emerald-950/30 text-emerald-800 dark:text-emerald-300 hover:border-emerald-400 dark:hover:border-emerald-600',
  },
  {
    id: 'moderate',
    label: 'Moderate',
    ratioHint: '85–220:1',
    Icon: Gauge,
    activeClass:
      'bg-amber-600 text-white border-amber-600 dark:bg-amber-400 dark:text-stone-950 dark:border-amber-400',
    idleClass:
      'border-amber-200/90 dark:border-amber-900/70 bg-amber-50/60 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:border-amber-400 dark:hover:border-amber-600',
  },
  {
    id: 'competitive',
    label: 'Competitive',
    ratioHint: '>220:1',
    Icon: Flame,
    activeClass:
      'bg-[#9F1239] text-white border-[#9F1239] dark:bg-rose-500 dark:text-white dark:border-rose-500',
    idleClass:
      'border-rose-200/90 dark:border-rose-900/70 bg-rose-50/60 dark:bg-rose-950/30 text-[#9F1239] dark:text-rose-300 hover:border-rose-400 dark:hover:border-rose-600',
  },
];

export const EligibilityFilterBar: React.FC<EligibilityFilterBarProps> = ({
  qualificationFilter,
  onQualificationChange,
  includeLowerEligible,
  onIncludeLowerEligibleChange,
  ageFilter,
  onAgeFilterChange,
  competitivenessFilter,
  onCompetitivenessChange,
  matchedCount,
  matchedVacancies,
  unspecifiedAgeCount,
  isJobsSection,
  onResetEligibility,
}) => {
  const activeAgeBounds = resolveAgeFilterBounds(ageFilter);
  const hasEligibilityFilter =
    qualificationFilter !== 'all' ||
    activeAgeBounds !== null ||
    competitivenessFilter !== 'all';

  const handleSelectAgePreset = (presetId: Exclude<AgeRangePresetId, 'custom'>) => {
    onAgeFilterChange({
      ...ageFilter,
      preset: presetId,
      customAge: '',
    });
  };

  const handleCustomAgeInput = (raw: string) => {
    const cleaned = raw.replace(/[^0-9]/g, '').slice(0, 2);
    if (!cleaned) {
      onAgeFilterChange({
        ...ageFilter,
        preset: 'all',
        customAge: '',
      });
      return;
    }
    onAgeFilterChange({
      ...ageFilter,
      preset: 'custom',
      customAge: cleaned,
    });
  };

  const qualDisplayLabel = (qual: QualificationLevel) =>
    QUALIFICATION_DISPLAY_LABELS[qual] || qual;

  return (
    <section
      aria-label="Government Job Eligibility Filter"
      className="rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] p-4 sm:p-5 space-y-4"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-3 border-b border-stone-200/75 dark:border-stone-800/80">
        <div className="flex items-start gap-2.5 min-w-0">
          <span className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-[#135E5A]/10 dark:bg-teal-500/15 text-[#135E5A] dark:text-teal-300 shrink-0 mt-0.5">
            <SlidersHorizontal className="w-4 h-4" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h2 className="font-display text-sm sm:text-base font-bold tracking-tight text-stone-950 dark:text-stone-50">
              {isJobsSection ? 'Job Eligibility & Competition Filter' : 'Eligibility & Competition Filter'}
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400">
              Filter government opportunities by education level, age range, and historical applicant-to-seat competition.
            </p>
          </div>
        </div>

        <div className="w-full sm:w-auto flex items-center justify-between sm:justify-end gap-3 text-xs font-mono-tabular shrink-0">
          <div className="text-left sm:text-right">
            <span className="font-semibold text-stone-900 dark:text-stone-100">
              {matchedCount.toLocaleString('en-IN')}
            </span>{' '}
            <span className="text-stone-500 dark:text-stone-400">
              {matchedCount === 1 ? 'opportunity' : 'opportunities'}
            </span>
            {matchedVacancies > 0 && (
              <>
                <span className="text-stone-300 dark:text-stone-700 mx-1.5" aria-hidden="true">
                  ·
                </span>
                <span className="font-semibold text-[#135E5A] dark:text-teal-300">
                  {matchedVacancies.toLocaleString('en-IN')} seats
                </span>
              </>
            )}
          </div>

          {hasEligibilityFilter && (
            <button
              type="button"
              onClick={onResetEligibility}
              className="inline-flex items-center gap-1 rounded-lg border border-stone-200 dark:border-stone-700 px-2.5 py-1.5 font-sans text-xs font-semibold text-[#8B1E24] dark:text-[#F87171] hover:border-[#8B1E24]/50 dark:hover:border-[#E05A5F]/50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Clear</span>
            </button>
          )}
        </div>
      </div>

      {/* Filter Controls Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-6">
        {/* Qualification Filter (7 cols) */}
        <div className="lg:col-span-7 space-y-2.5 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200">
              <GraduationCap className="w-3.5 h-3.5 text-[#135E5A] dark:text-teal-400" aria-hidden="true" />
              <span>Qualification</span>
            </span>

            {qualificationFilter !== 'all' && qualificationFilter !== '10th Pass' && (
              <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-stone-600 dark:text-stone-400 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={includeLowerEligible}
                  onChange={(e) => onIncludeLowerEligibleChange(e.target.checked)}
                  className="accent-[#135E5A] rounded cursor-pointer"
                />
                <span>Include 10th/12th eligible jobs too</span>
              </label>
            )}
          </div>

          <div
            role="group"
            aria-label="Filter by qualification"
            className="flex flex-nowrap overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 items-center gap-1.5"
          >
            <button
              type="button"
              onClick={() => onQualificationChange('all')}
              className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                qualificationFilter === 'all'
                  ? 'bg-[#135E5A] text-white dark:bg-teal-500 dark:text-stone-950'
                  : 'border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
              }`}
            >
              All Levels
            </button>
            {ALL_QUALIFICATIONS.map((qual) => {
              const active = qualificationFilter === qual;
              return (
                <button
                  key={qual}
                  type="button"
                  onClick={() => onQualificationChange(active ? 'all' : qual)}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#135E5A] text-white dark:bg-teal-500 dark:text-stone-950'
                      : 'border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
                  }`}
                >
                  {qualDisplayLabel(qual)}
                </button>
              );
            })}
          </div>
        </div>

        {/* Age Range & Exact Age Filter (5 cols) */}
        <div className="lg:col-span-5 space-y-2.5 min-w-0 lg:border-l lg:border-stone-200/75 lg:dark:border-stone-800/80 lg:pl-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200">
              <UserCheck className="w-3.5 h-3.5 text-[#8B1E24] dark:text-[#F87171]" aria-hidden="true" />
              <span>Age Range</span>
            </span>

            <div className="inline-flex items-center gap-1.5">
              <label
                htmlFor="eligibility-exact-age"
                className="text-[11px] font-medium text-stone-500 dark:text-stone-400 whitespace-nowrap"
              >
                Or exact age:
              </label>
              <input
                id="eligibility-exact-age"
                type="text"
                inputMode="numeric"
                maxLength={2}
                value={ageFilter.customAge}
                onChange={(e) => handleCustomAgeInput(e.target.value)}
                placeholder="e.g. 24"
                aria-label="Enter exact age in years"
                className={`w-16 h-9 sm:h-8 rounded-md border px-2 text-xs font-mono-tabular text-center focus:outline-none focus:ring-2 focus:ring-[#8B1E24]/25 ${
                  ageFilter.preset === 'custom' && activeAgeBounds
                    ? 'border-[#8B1E24] dark:border-[#E05A5F] bg-[#8B1E24]/5 dark:bg-[#8B1E24]/15 text-stone-950 dark:text-white font-semibold'
                    : 'border-stone-200/90 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-800 dark:text-stone-100'
                }`}
              />
              <span className="text-[11px] text-stone-400 dark:text-stone-500">yrs</span>
            </div>
          </div>

          <div
            role="group"
            aria-label="Filter by age range"
            className="flex flex-nowrap overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 items-center gap-1.5"
          >
            {AGE_RANGE_PRESETS.map((preset) => {
              const active = ageFilter.preset === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleSelectAgePreset(preset.id)}
                  className={`min-h-[40px] sm:min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold font-mono-tabular transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-[#8B1E24] text-white dark:bg-[#C8373E]'
                      : 'border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {activeAgeBounds && unspecifiedAgeCount > 0 && (
            <label className="pt-0.5 inline-flex items-center gap-1.5 text-[11px] text-stone-500 dark:text-stone-400 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={ageFilter.includeUnspecified}
                onChange={(e) =>
                  onAgeFilterChange({
                    ...ageFilter,
                    includeUnspecified: e.target.checked,
                  })
                }
                className="accent-[#8B1E24] rounded cursor-pointer"
              />
              <span>
                Include notices with &ldquo;As per notification&rdquo; age ({unspecifiedAgeCount})
              </span>
            </label>
          )}
        </div>
      </div>

      {/* Competitiveness Tier Filter Row */}
      <div className="pt-3.5 border-t border-stone-200/75 dark:border-stone-800/80 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-stone-700 dark:text-stone-200 whitespace-nowrap">
            <Gauge className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
            <span>Competitiveness</span>
          </span>
          <span className="text-[11px] text-stone-500 dark:text-stone-400">
            Historical applicants-to-seat ratio:
          </span>
        </div>

        <div
          role="group"
          aria-label="Filter by job competitiveness"
          className="w-full sm:w-auto flex flex-nowrap overflow-x-auto no-scrollbar pb-0.5 sm:flex-wrap sm:overflow-visible sm:pb-0 items-center gap-1.5"
        >
          <button
            type="button"
            onClick={() => onCompetitivenessChange('all')}
            className={`min-h-[40px] sm:min-h-[34px] px-3 py-1 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              competitivenessFilter === 'all'
                ? 'bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-950'
                : 'border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] text-stone-700 dark:text-stone-300 hover:border-stone-400 dark:hover:border-stone-500'
            }`}
          >
            All Tiers
          </button>

          {COMPETITIVENESS_OPTIONS.map((opt) => {
            const active = competitivenessFilter === opt.id;
            const IconComp = opt.Icon;
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onCompetitivenessChange(active ? 'all' : opt.id)}
                className={`min-h-[40px] sm:min-h-[34px] inline-flex items-center gap-1.5 px-3 py-1 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active ? opt.activeClass : opt.idleClass
                }`}
              >
                <IconComp className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{opt.label}</span>
                <span className="font-mono-tabular text-[11px] opacity-80">{opt.ratioHint}</span>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
};

