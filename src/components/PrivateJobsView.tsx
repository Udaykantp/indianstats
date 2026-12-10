import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import {
  ALL_PRIVATE_DEPARTMENTS,
  PrivateJob,
  PrivateJobDepartment,
  PrivateJobWorkMode,
  PrivateJobsPayload,
} from '../types/privateJobs';
import { getDisplayHost, resolveOfficialUrl } from '../utils/officialLinks';
import { getPrivateJobPath } from '../utils/routes';
import {
  formatPrivateJobDate,
  mapPrivateJobToSavablePost,
  readCachedPrivateJobsPayload,
  writeCachedPrivateJobsPayload,
} from '../utils/privateJobHelpers';

interface PrivateJobsViewProps {
  externalSearchQuery?: string;
}

export const PrivateJobsView: React.FC<PrivateJobsViewProps> = ({ externalSearchQuery = '' }) => {
  const { language, isJobSaved, toggleSaveJob, pushToast } = usePortal();

  const [payload, setPayload] = useState<PrivateJobsPayload | null>(() =>
    readCachedPrivateJobsPayload()
  );
  const [loading, setLoading] = useState<boolean>(() => !readCachedPrivateJobsPayload());
  const [refreshing, setRefreshing] = useState(false);
  const [fetchError, setFetchError] = useState<string | null>(null);

  const [localSearch, setLocalSearch] = useState('');
  const [selectedWorkMode, setSelectedWorkMode] = useState<'All' | PrivateJobWorkMode>('All');
  const [selectedCompany, setSelectedCompany] = useState<string>('All');
  const [selectedDepartment, setSelectedDepartment] = useState<'All' | PrivateJobDepartment>('All');
  const [selectedCity, setSelectedCity] = useState<string>('All');
  const [visibleCount, setVisibleCount] = useState(24);

  const loadJobs = useCallback(async (forceRefresh = false) => {
    if (forceRefresh) {
      setRefreshing(true);
    }
    setFetchError(null);
    try {
      const res = await fetch(forceRefresh ? '/api/private-jobs/refresh' : '/api/private-jobs', {
        method: forceRefresh ? 'POST' : 'GET',
        headers: { Accept: 'application/json' },
        cache: 'no-store',
      });
      if (!res.ok) {
        throw new Error('Could not fetch live private job openings.');
      }
      const data = (await res.json()) as PrivateJobsPayload;
      if (data && Array.isArray(data.jobs)) {
        setPayload(data);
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
      setFetchError('Unable to reach live company career boards right now. Please try again.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [pushToast]);

  useEffect(() => {
    void loadJobs(false);
  }, [loadJobs]);

  const effectiveSearch = (localSearch || externalSearchQuery).trim().toLowerCase();
  const jobs = payload?.jobs ?? [];

  const companyCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const j of jobs) {
      counts.set(j.company, (counts.get(j.company) || 0) + 1);
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [jobs]);

  const filteredJobs = useMemo(() => {
    return jobs.filter((job) => {
      if (selectedWorkMode !== 'All' && job.workMode !== selectedWorkMode) return false;
      if (selectedCompany !== 'All' && job.company !== selectedCompany) return false;
      if (selectedDepartment !== 'All' && job.department !== selectedDepartment) return false;
      if (selectedCity !== 'All' && job.city !== selectedCity) return false;
      if (effectiveSearch) {
        const hay =
          `${job.title} ${job.company} ${job.department} ${job.location} ${job.city} ${job.workMode} ${job.experienceLevel}`.toLowerCase();
        if (!hay.includes(effectiveSearch)) return false;
      }
      return true;
    });
  }, [jobs, selectedWorkMode, selectedCompany, selectedDepartment, selectedCity, effectiveSearch]);

  const hasActiveFilters =
    localSearch.trim() !== '' ||
    selectedWorkMode !== 'All' ||
    selectedCompany !== 'All' ||
    selectedDepartment !== 'All' ||
    selectedCity !== 'All';

  const resetFilters = () => {
    setLocalSearch('');
    setSelectedWorkMode('All');
    setSelectedCompany('All');
    setSelectedDepartment('All');
    setSelectedCity('All');
    setVisibleCount(24);
  };

  const remoteOrHybridCount = useMemo(
    () => jobs.filter((j) => j.workMode === 'Remote' || j.workMode === 'Hybrid').length,
    [jobs]
  );

  const handleToggleSave = async (job: PrivateJob) => {
    try {
      await toggleSaveJob(mapPrivateJobToSavablePost(job));
    } catch {
      pushToast('Unable to save role', 'Please check your connection and try again.', 'alert');
    }
  };

  const heading =
    language === 'hi'
      ? 'प्राइवेट सेक्टर जॉब्स — भारत एवं रिमोट'
      : language === 'mr'
        ? 'खाजगी क्षेत्रातील नोकऱ्या — भारत व रिमोट'
        : 'Private Sector Jobs — India & Remote';

  const subheading =
    language === 'hi'
      ? 'प्रमुख टेक, फिनटेक और कॉर्पोरेट कंपनियों के सीधे आधिकारिक करियर पोर्टल से लाइव भर्तियां।'
      : language === 'mr'
        ? 'आघाडीच्या टेक, फिनटेक आणि कॉर्पोरेट कंपन्यांच्या अधिकृत करिअर पोर्टलवरील थेट नोकऱ्या.'
        : 'Live openings synced directly from official corporate career portals across Bengaluru, Mumbai, Delhi NCR, Hyderabad, Pune, and Remote India.';

  return (
    <div className="space-y-6 sm:space-y-8">
      {/* Editorial Hero Header */}
      <section className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] px-4 sm:px-7 py-5 sm:py-7">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
          <div className="min-w-0 max-w-2xl">
            <p className="text-xs font-semibold text-[#135E5A] dark:text-teal-400">
              Indian Stats Career Desk · Direct Official Company Portals
            </p>
            <h1 className="mt-1.5 font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-950 dark:text-stone-50 [text-wrap:balance]">
              {heading}
            </h1>
            <p className="mt-2 text-sm text-stone-600 dark:text-stone-400 leading-relaxed">
              {subheading}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void loadJobs(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-4 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] dark:hover:border-teal-400 transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              <span>{refreshing ? 'Refreshing...' : 'Refresh Openings'}</span>
            </button>
          </div>
        </div>

        {/* 4-Column Tabular KPI Strip */}
        <div className="mt-5 pt-5 border-t border-stone-200/80 dark:border-stone-800 grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          {[
            { label: 'Active Private Openings', value: jobs.length.toLocaleString('en-IN') },
            { label: 'Hiring Companies', value: (payload?.companies.length ?? 0).toLocaleString('en-IN') },
            { label: 'Cities & Hubs', value: (payload?.cities.length ?? 0).toLocaleString('en-IN') },
            { label: 'Remote & Hybrid Roles', value: remoteOrHybridCount.toLocaleString('en-IN') },
          ].map((metric) => (
            <div
              key={metric.label}
              className="rounded-lg border border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0B0F14] px-3.5 py-3 min-w-0"
            >
              <p className="text-[11px] font-medium text-stone-500 dark:text-stone-400 truncate">
                {metric.label}
              </p>
              <p className="mt-0.5 text-lg sm:text-xl font-bold font-mono-tabular text-stone-900 dark:text-stone-100">
                {metric.value}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Quick Company Filter Strip */}
      {companyCounts.length > 0 && (
        <section aria-label="Filter by Hiring Company" className="space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-xs font-semibold text-stone-500 dark:text-stone-400">
              Top Hiring Companies
            </h2>
            {selectedCompany !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCompany('All')}
                className="text-xs font-semibold text-[#135E5A] dark:text-teal-400 hover:underline cursor-pointer"
              >
                Show All Companies
              </button>
            )}
          </div>
          <div className="flex items-center gap-2 overflow-x-auto subtle-scroll pb-1">
            <button
              type="button"
              onClick={() => {
                setSelectedCompany('All');
                setVisibleCount(24);
              }}
              className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                selectedCompany === 'All'
                  ? 'border-[#135E5A] bg-[#135E5A] text-white dark:border-teal-500 dark:bg-teal-600'
                  : 'border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] text-stone-700 dark:text-stone-300 hover:border-stone-400'
              }`}
            >
              All ({jobs.length})
            </button>
            {companyCounts.slice(0, 12).map(([company, count]) => (
              <button
                key={company}
                type="button"
                onClick={() => {
                  setSelectedCompany((prev) => (prev === company ? 'All' : company));
                  setVisibleCount(24);
                }}
                className={`px-3 py-2 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedCompany === company
                    ? 'border-[#135E5A] bg-[#135E5A] text-white dark:border-teal-500 dark:bg-teal-600'
                    : 'border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] text-stone-700 dark:text-stone-300 hover:border-stone-400'
                }`}
              >
                {company} <span className="font-mono-tabular opacity-80">({count})</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Interactive Filter Toolbar */}
      <section
        aria-label="Filter Private Jobs"
        className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-4 space-y-3.5"
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Segmented Work Mode Filter */}
          <div
            role="group"
            aria-label="Work Mode Filter"
            className="inline-flex items-center gap-1 p-1 rounded-lg bg-stone-100/90 dark:bg-[#0B0F14] overflow-x-auto subtle-scroll"
          >
            {(['All', 'Onsite', 'Hybrid', 'Remote'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => {
                  setSelectedWorkMode(mode);
                  setVisibleCount(24);
                }}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedWorkMode === mode
                    ? 'bg-white dark:bg-[#1C232E] text-stone-950 dark:text-white shadow-xs'
                    : 'text-stone-600 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {mode === 'All' ? 'All Modes' : mode}
              </button>
            ))}
          </div>

          {/* Inline Search Input */}
          <div className="relative flex-1 lg:max-w-sm">
            <Search
              className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={localSearch}
              onChange={(e) => {
                setLocalSearch(e.target.value);
                setVisibleCount(24);
              }}
              placeholder="Search role, skill, company, or city..."
              aria-label="Search private sector jobs"
              className="w-full h-10 sm:h-9 pl-9 pr-3 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0B0F14] text-xs text-stone-900 dark:text-stone-100 placeholder:text-stone-400 focus:bg-white dark:focus:bg-[#161B22] focus:outline-none focus:ring-2 focus:ring-[#135E5A]/25 focus:border-[#135E5A]"
            />
          </div>
        </div>

        {/* Dropdown Filters Row */}
        <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-4 gap-2.5 items-center">
          <select
            aria-label="Filter by Department"
            value={selectedDepartment}
            onChange={(e) => {
              setSelectedDepartment(e.target.value as 'All' | PrivateJobDepartment);
              setVisibleCount(24);
            }}
            className="h-10 sm:h-9 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0B0F14] px-3 text-xs font-medium text-stone-800 dark:text-stone-100"
          >
            <option value="All">All Departments</option>
            {ALL_PRIVATE_DEPARTMENTS.map((dept) => (
              <option key={dept} value={dept}>
                {dept}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by City"
            value={selectedCity}
            onChange={(e) => {
              setSelectedCity(e.target.value);
              setVisibleCount(24);
            }}
            className="h-10 sm:h-9 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0B0F14] px-3 text-xs font-medium text-stone-800 dark:text-stone-100"
          >
            <option value="All">All Cities</option>
            {(payload?.cities ?? []).map((city) => (
              <option key={city} value={city}>
                {city}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter by Company"
            value={selectedCompany}
            onChange={(e) => {
              setSelectedCompany(e.target.value);
              setVisibleCount(24);
            }}
            className="h-10 sm:h-9 rounded-lg border border-stone-200/90 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0B0F14] px-3 text-xs font-medium text-stone-800 dark:text-stone-100"
          >
            <option value="All">All Companies</option>
            {(payload?.companies ?? []).map((company) => (
              <option key={company} value={company}>
                {company}
              </option>
            ))}
          </select>

          <div className="flex items-center justify-between sm:justify-end gap-3 text-xs text-stone-500 dark:text-stone-400">
            <span className="font-mono-tabular font-semibold text-stone-800 dark:text-stone-200">
              {filteredJobs.length} {filteredJobs.length === 1 ? 'opening' : 'openings'}
            </span>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 font-semibold text-[#8B1E24] dark:text-[#F87171] hover:underline cursor-pointer whitespace-nowrap"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Main Directory List */}
      {loading && jobs.length === 0 ? (
        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] divide-y divide-stone-100 dark:divide-stone-800/80">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="p-4 sm:p-5 space-y-2.5 animate-pulse">
              <div className="h-3.5 w-48 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-5 w-2/3 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-3.5 w-full max-w-xl rounded bg-stone-100 dark:bg-stone-800/70" />
            </div>
          ))}
        </div>
      ) : fetchError && jobs.length === 0 ? (
        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-10 text-center space-y-3">
          <p className="text-sm font-semibold text-stone-900 dark:text-stone-100">{fetchError}</p>
          <button
            type="button"
            onClick={() => void loadJobs(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0F4C49] px-4 py-2 text-xs font-semibold text-white transition-colors cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Retry Sync</span>
          </button>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-10 text-center space-y-3">
          <p className="text-base font-bold text-stone-900 dark:text-stone-100">
            No matching private job openings found
          </p>
          <p className="text-xs text-stone-500 dark:text-stone-400">
            Try clearing a city, company, or department filter to view all live corporate roles.
          </p>
          <button
            type="button"
            onClick={resetFilters}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Filters</span>
          </button>
        </div>
      ) : (
        <section className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden">
          <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
            {filteredJobs.slice(0, visibleCount).map((job) => {
              const saved = isJobSaved(job.id);
              const safeApplyUrl = resolveOfficialUrl(job.applyUrl, '');
              const host = getDisplayHost(safeApplyUrl);

              return (
                <li
                  key={job.id}
                  className="px-4 sm:px-6 py-4 sm:py-5 hover:bg-[#FAFAF8]/90 dark:hover:bg-[#161C24]/70 transition-colors"
                >
                  <div className="flex flex-col md:flex-row md:items-start justify-between gap-3.5 sm:gap-5">
                    <div className="min-w-0 flex-1 space-y-1.5">
                      {/* Unboxed Metadata Kicker */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-stone-500 dark:text-stone-400">
                        <span className="font-semibold text-[#135E5A] dark:text-teal-400">
                          {job.company}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{job.department}</span>
                        <span aria-hidden="true">·</span>
                        <span>{job.city}</span>
                        <span aria-hidden="true">·</span>
                        <span>{job.workMode}</span>
                      </div>

                      {/* Primary Role Title */}
                      <h3 className="font-display text-base sm:text-lg font-bold tracking-tight text-stone-950 dark:text-stone-50 leading-snug">
                        <Link
                          to={getPrivateJobPath(job.id)}
                          state={{ job }}
                          className="hover:text-[#135E5A] dark:hover:text-teal-400 transition-colors"
                        >
                          {job.title}
                        </Link>
                      </h3>

                      {/* Concise Role Brief */}
                      <p className="text-xs sm:text-sm text-stone-600 dark:text-stone-400 line-clamp-2 max-w-3xl leading-relaxed">
                        {job.summary}
                      </p>

                      {/* Quiet Tabular Footer Metadata */}
                      <div className="pt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] sm:text-xs text-stone-500 dark:text-stone-400">
                        <span>{job.employmentType}</span>
                        <span aria-hidden="true">·</span>
                        <span>{job.experienceLevel}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono-tabular">
                          Updated {formatPrivateJobDate(job.postedAtMs)}
                        </span>
                        {host && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono-tabular text-stone-400 dark:text-stone-500">
                              {host}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Action Controls */}
                    <div className="flex flex-wrap sm:flex-nowrap md:flex-col lg:flex-row items-center gap-2 shrink-0 md:pt-1">
                      <Link
                        to={getPrivateJobPath(job.id)}
                        state={{ job }}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0"
                      >
                        Details
                      </Link>
                      <button
                        type="button"
                        onClick={() => void handleToggleSave(job)}
                        aria-label={saved ? `Remove ${job.title} from saved` : `Save ${job.title}`}
                        className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          saved
                            ? 'border-[#135E5A] bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400 dark:text-teal-300'
                            : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-700 dark:text-stone-200 hover:border-stone-400'
                        }`}
                      >
                        {saved ? (
                          <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{saved ? 'Saved' : 'Save'}</span>
                      </button>
                      {safeApplyUrl && (
                        <a
                          href={safeApplyUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-4 py-2 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                        >
                          <span>Apply Now</span>
                          <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                        </a>
                      )}
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>

          {filteredJobs.length > visibleCount && (
            <div className="px-4 sm:px-6 py-4 border-t border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] flex items-center justify-between gap-3">
              <p className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400">
                Showing {Math.min(visibleCount, filteredJobs.length)} of {filteredJobs.length} openings
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 24)}
                className="inline-flex items-center justify-center rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-4 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
              >
                Load More Openings
              </button>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
