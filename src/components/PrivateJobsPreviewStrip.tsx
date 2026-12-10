import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2 } from 'lucide-react';
import { PrivateJob, PrivateJobsPayload } from '../types/privateJobs';
import { resolveOfficialUrl } from '../utils/officialLinks';
import { getPrivateJobPath } from '../utils/routes';

function getCompanyInitials(company: string): string {
  const words = company.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return 'CO';
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

export const PrivateJobsPreviewStrip: React.FC = () => {
  const [jobs, setJobs] = useState<PrivateJob[]>([]);
  const [totalCount, setTotalCount] = useState<number>(0);
  const [companiesCount, setCompaniesCount] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let active = true;
    fetch('/api/private-jobs', { headers: { Accept: 'application/json' } })
      .then((res) => (res.ok ? res.json() : null))
      .then((data: PrivateJobsPayload | null) => {
        if (!active || !data || !Array.isArray(data.jobs)) return;
        const diverse: PrivateJob[] = [];
        const seenCompany = new Set<string>();
        for (const item of data.jobs) {
          if (diverse.length >= 6) break;
          if (!seenCompany.has(item.company)) {
            seenCompany.add(item.company);
            diverse.push(item);
          }
        }
        if (diverse.length < 6) {
          const pickedIds = new Set(diverse.map((j) => j.id));
          for (const item of data.jobs) {
            if (diverse.length >= 6) break;
            if (!pickedIds.has(item.id)) {
              diverse.push(item);
            }
          }
        }
        setJobs(diverse);
        setTotalCount(data.totalJobs || data.jobs.length);
        setCompaniesCount(data.companies?.length || 0);
      })
      .catch(() => {
        // Silently degrade if feed is temporarily unavailable
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (!loading && jobs.length === 0) {
    return null;
  }

  return (
    <section
      aria-label="Live Private Sector Openings"
      className="rounded-[22px] border border-slate-200/90 dark:border-slate-800 bg-white dark:bg-[#11161D] shadow-sm overflow-hidden"
    >
      {/* Inset Concentric Rounded Obsidian-Teal Gradient Header */}
      <div className="p-2.5 pb-2 border-b border-stone-100 dark:border-stone-800/80">
        <div className="relative overflow-hidden rounded-[14px] bg-gradient-to-r from-[#0F172A] via-[#113542] to-[#0D4A47] px-4 sm:px-5 py-4 text-white ring-1 ring-inset ring-white/15 shadow-xs">
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.11] to-transparent"
          />
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-10 -top-10 w-36 h-36 rounded-full bg-teal-300/15 blur-3xl"
          />

          <div className="relative flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-start gap-3.5 min-w-0">
              <span className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-white/15 ring-1 ring-inset ring-white/25 text-white shrink-0 mt-0.5">
                <Building2 className="w-5 h-5" aria-hidden="true" />
              </span>
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-teal-200">
                  Private Sector Career Desk
                </p>
                <h2 className="mt-0.5 font-display text-base sm:text-xl font-extrabold tracking-tight text-white">
                  Live Private Company Openings across India &amp; Remote
                </h2>
                {totalCount > 0 && (
                  <p className="mt-1 text-xs text-slate-300 font-mono-tabular">
                    {totalCount.toLocaleString('en-IN')} active roles · {companiesCount} verified
                    employers · Direct company career portals
                  </p>
                )}
              </div>
            </div>

            <Link
              to="/private-jobs"
              className="group/all inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg bg-white hover:bg-teal-50 px-4 py-2.5 min-h-[42px] sm:min-h-0 text-xs font-bold text-[#0B2D30] shadow-xs transform-gpu transition-all duration-150 ease-out hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap shrink-0 w-full sm:w-auto"
            >
              <span>Explore All Private Jobs</span>
              <ArrowRight
                className="w-3.5 h-3.5 transition-transform duration-150 group-hover/all:translate-x-0.5"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </div>

      {/* Clean Architectural 3x2 Hairline Matrix (Zero Nested Cards) */}
      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-stone-200/75 dark:bg-stone-800/80">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div
              key={idx}
              className="bg-white dark:bg-[#11161D] p-5 space-y-2.5 animate-pulse"
            >
              <div className="h-3 w-36 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-4 w-4/5 rounded bg-stone-200 dark:bg-stone-800" />
              <div className="h-3 w-28 rounded bg-stone-100 dark:bg-stone-800/70" />
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-px bg-stone-200/75 dark:bg-stone-800/80">
          {jobs.map((job) => {
            const safeApplyUrl = resolveOfficialUrl(job.applyUrl, '');
            return (
              <article
                key={job.id}
                className="group bg-white dark:bg-[#11161D] hover:bg-teal-50/35 dark:hover:bg-teal-950/15 p-5 flex flex-col justify-between gap-4 transition-colors duration-150 min-w-0"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      aria-hidden="true"
                      className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-slate-900 dark:bg-slate-800 text-white text-[11px] font-mono-tabular font-bold shrink-0"
                    >
                      {getCompanyInitials(job.company)}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-[#0F5E59] dark:text-teal-300 truncate">
                        {job.company}
                      </p>
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        {job.city} · {job.workMode}
                      </p>
                    </div>
                  </div>

                  <h3 className="mt-3 font-display text-sm sm:text-[15px] font-bold text-stone-950 dark:text-stone-50 leading-snug line-clamp-2">
                    <Link
                      to={getPrivateJobPath(job.id)}
                      state={{ job }}
                      className="group-hover:text-[#0F5E59] dark:group-hover:text-teal-300 transition-colors"
                    >
                      {job.title}
                    </Link>
                  </h3>
                  <p className="mt-1.5 text-xs text-stone-500 dark:text-stone-400 truncate">
                    {job.department} · {job.experienceLevel}
                  </p>
                </div>

                <div className="pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between gap-2 text-xs">
                  <Link
                    to={getPrivateJobPath(job.id)}
                    state={{ job }}
                    className="inline-flex items-center min-h-[38px] sm:min-h-0 font-semibold text-stone-600 dark:text-stone-300 hover:text-stone-950 dark:hover:text-white transition-colors whitespace-nowrap"
                  >
                    View Details
                  </Link>
                  {safeApplyUrl && (
                    <a
                      href={safeApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1 rounded-lg sm:rounded-md border border-teal-200/90 dark:border-teal-800/70 bg-teal-50/60 dark:bg-teal-950/35 hover:bg-[#115E59] hover:border-[#115E59] hover:text-white dark:hover:bg-teal-600 px-3 sm:px-2.5 min-h-[38px] sm:min-h-0 py-1 text-[11px] font-semibold text-[#0F5E59] dark:text-teal-200 transform-gpu transition-all duration-150 hover:scale-[1.03] active:scale-[0.98] whitespace-nowrap shrink-0"
                    >
                      <span>Apply</span>
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </a>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
};
