import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  Check,
  ChevronRight,
  Copy,
  Printer,
  Share2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { PrivateJob, PrivateJobDetailPayload } from '../types/privateJobs';
import { getDisplayHost, resolveOfficialUrl } from '../utils/officialLinks';
import { getPrivateJobPath } from '../utils/routes';
import { copyTextToClipboard } from '../utils/safeHelpers';
import {
  findCachedPrivateJobById,
  formatPrivateJobDate,
  mapPrivateJobToSavablePost,
} from '../utils/privateJobHelpers';

const APPLICATION_CHECKLIST_ITEMS = [
  'Updated resume tailored to the listed role and skills (PDF)',
  'LinkedIn profile, portfolio, or GitHub links verified and public',
  'Recent work samples, certifications, or project summary ready',
  'Notice period, availability, and preferred location confirmed',
];

interface LocationState {
  job?: PrivateJob;
}

export const PrivateJobDetailPage: React.FC = () => {
  const { jobId } = useParams<{ jobId: string }>();
  const location = useLocation();
  const navigate = useNavigate();
  const { isJobSaved, toggleSaveJob, pushToast } = usePortal();

  const decodedId = useMemo(() => {
    if (!jobId) return '';
    try {
      return decodeURIComponent(jobId);
    } catch {
      return jobId;
    }
  }, [jobId]);

  const initialJob = useMemo(() => {
    const stateJob = (location.state as LocationState | null)?.job;
    if (stateJob && stateJob.id === decodedId) return stateJob;
    return decodedId ? findCachedPrivateJobById(decodedId) : null;
  }, [location.state, decodedId]);

  const [job, setJob] = useState<PrivateJob | null>(initialJob);
  const [relatedJobs, setRelatedJobs] = useState<PrivateJob[]>([]);
  const [loading, setLoading] = useState<boolean>(!initialJob);
  const [hydratingDetails, setHydratingDetails] = useState<boolean>(false);
  const [notFound, setNotFound] = useState<boolean>(false);
  const [copiedApply, setCopiedApply] = useState<boolean>(false);
  const [copiedPage, setCopiedPage] = useState<boolean>(false);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});
  const copiedPageTimerRef = useRef<number | null>(null);
  const copiedApplyTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (copiedPageTimerRef.current !== null) window.clearTimeout(copiedPageTimerRef.current);
      if (copiedApplyTimerRef.current !== null) window.clearTimeout(copiedApplyTimerRef.current);
    };
  }, []);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [decodedId]);

  useEffect(() => {
    if (!decodedId) return;
    try {
      const saved = localStorage.getItem(`indian_stats_pj_checklist_${decodedId}`);
      setCheckedItems(saved ? (JSON.parse(saved) as Record<string, boolean>) : {});
    } catch {
      setCheckedItems({});
    }
  }, [decodedId]);

  useEffect(() => {
    if (!decodedId) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    let cancelled = false;
    const seed = initialJob;
    setJob(seed);
    setNotFound(false);
    setLoading(!seed);
    setHydratingDetails(true);

    fetch(`/api/private-jobs/${encodeURIComponent(decodedId)}`, {
      headers: { Accept: 'application/json' },
      cache: 'no-store',
    })
      .then(async (res) => {
        if (res.status === 404 || res.status === 400) {
          return { status: res.status, data: null as PrivateJobDetailPayload | null };
        }
        if (!res.ok) {
          throw new Error('Failed to load job details');
        }
        const data = (await res.json()) as PrivateJobDetailPayload;
        return { status: 200, data };
      })
      .then(({ status, data }) => {
        if (cancelled) return;
        if (status === 200 && data?.job) {
          setJob(data.job);
          setRelatedJobs(Array.isArray(data.relatedJobs) ? data.relatedJobs : []);
          setNotFound(false);
        } else if (!seed) {
          setNotFound(true);
        }
      })
      .catch(() => {
        if (!cancelled && !seed) {
          setNotFound(true);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setHydratingDetails(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [decodedId, initialJob]);

  useEffect(() => {
    if (!job) return;
    const previousTitle = document.title;
    document.title = `${job.title} at ${job.company} | Indian Stats`;
    return () => {
      document.title = previousTitle;
    };
  }, [job]);

  const toggleChecklistItem = (item: string) => {
    setCheckedItems((prev) => {
      const next = { ...prev, [item]: !prev[item] };
      if (decodedId) {
        try {
          localStorage.setItem(`indian_stats_pj_checklist_${decodedId}`, JSON.stringify(next));
        } catch {
          // ignore quota error
        }
      }
      return next;
    });
  };

  const handleCopyPageUrl = async () => {
    const pageUrl = window.location.href;
    const copied = await copyTextToClipboard(pageUrl);
    if (copied) {
      setCopiedPage(true);
      pushToast('Job link copied', 'Share this direct page link with friends or colleagues.', 'success');
      if (copiedPageTimerRef.current !== null) window.clearTimeout(copiedPageTimerRef.current);
      copiedPageTimerRef.current = window.setTimeout(() => setCopiedPage(false), 2000);
    } else {
      pushToast('Page link ready', pageUrl, 'info');
    }
  };

  const handleCopyOfficialApply = async (applyUrl: string, title: string, company: string) => {
    if (!applyUrl) return;
    const copied = await copyTextToClipboard(applyUrl);
    if (copied) {
      setCopiedApply(true);
      pushToast('Official apply link copied', `${company} — ${title}`, 'success');
      if (copiedApplyTimerRef.current !== null) window.clearTimeout(copiedApplyTimerRef.current);
      copiedApplyTimerRef.current = window.setTimeout(() => setCopiedApply(false), 2000);
    } else {
      pushToast('Apply link ready', applyUrl, 'info');
    }
  };

  const handleToggleSave = async (target: PrivateJob) => {
    try {
      await toggleSaveJob(mapPrivateJobToSavablePost(target));
    } catch {
      pushToast('Unable to save role', 'Please check your connection and try again.', 'alert');
    }
  };

  if (loading && !job) {
    return (
      <div className="space-y-6">
        <div className="h-5 w-52 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-6 space-y-4">
            <div className="h-4 w-48 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
            <div className="h-8 w-3/4 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
            <div className="h-4 w-full rounded bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
            <div className="h-48 w-full rounded-lg bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
          </div>
          <div className="lg:col-span-4 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-6 space-y-3 h-64 animate-pulse" />
        </div>
      </div>
    );
  }

  if (notFound || !job) {
    return (
      <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-10 sm:p-12 text-center space-y-4">
        <p className="text-xs font-semibold text-[#135E5A] dark:text-teal-400">
          Private Job Not Found
        </p>
        <h1 className="font-display text-xl sm:text-2xl font-bold text-stone-950 dark:text-stone-50">
          This private sector opening is no longer active.
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto leading-relaxed">
          The employer may have filled or closed this listing during the latest live sync. Browse
          all active India and remote openings in the Private Jobs directory.
        </p>
        <div className="pt-2 flex flex-wrap items-center justify-center gap-2.5">
          <Link
            to="/private-jobs"
            className="inline-flex items-center gap-2 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Browse All Private Jobs</span>
          </Link>
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg border border-stone-300 dark:border-stone-700 px-4 py-2.5 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-stone-400 transition-colors whitespace-nowrap"
          >
            <span>Back to Home Board</span>
          </Link>
        </div>
      </div>
    );
  }

  const saved = isJobSaved(job.id);
  const safeApplyUrl = resolveOfficialUrl(job.applyUrl, '');
  const safeCareersUrl = resolveOfficialUrl(job.companyCareersUrl, safeApplyUrl);
  const applyHost = getDisplayHost(safeApplyUrl);
  const completedChecks = APPLICATION_CHECKLIST_ITEMS.filter((item) => checkedItems[item]).length;
  const printedDateLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
  const currentPageUrl = typeof window !== 'undefined' ? window.location.href : '';

  return (
    <div className="space-y-5 sm:space-y-6 print-job-document">
      {/* Breadcrumb & Back Navigation (Desktop lg+; mobile uses native Top App Bar Back) */}
      <div className="hidden lg:flex no-print flex-wrap items-center justify-between gap-2 text-xs text-stone-500 dark:text-stone-400">
        <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 min-w-0">
          <Link to="/" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
          <Link
            to="/private-jobs"
            className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors whitespace-nowrap"
          >
            Private Jobs
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-stone-400 shrink-0" aria-hidden="true" />
          <span className="text-stone-700 dark:text-stone-200 font-medium truncate max-w-[200px] sm:max-w-xs">
            {job.company}
          </span>
        </nav>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#11161D] px-3 py-1.5 font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] hover:text-[#135E5A] dark:hover:border-teal-400 dark:hover:text-teal-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Job</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('/private-jobs')}
            className="inline-flex items-center gap-1.5 font-semibold text-stone-700 dark:text-stone-200 hover:text-[#135E5A] dark:hover:text-teal-400 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>All Private Jobs</span>
          </button>
        </div>
      </div>

      {/* Main Two-Column Institutional Layout */}
      <div className="print-layout-grid grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Main Content Column (8 cols; full width on print) */}
        <article className="lg:col-span-8 space-y-6 min-w-0">
          {/* Print-Only Institutional Masthead */}
          <div className="print-only-flex items-center justify-between gap-4 pb-3 border-b-2 border-[#135E5A] text-xs">
            <div>
              <p className="font-display font-extrabold text-sm tracking-tight text-stone-900">
                Indian Stats · Private Sector Job Brief
              </p>
              <p className="print-muted text-[10pt] mt-0.5">
                {job.company} · {job.department} · {job.city} ({job.workMode})
              </p>
            </div>
            <div className="text-right font-mono-tabular text-[9pt] print-muted">
              <p>Printed: {printedDateLabel}</p>
              <p>Updated: {formatPrivateJobDate(job.postedAtMs)}</p>
            </div>
          </div>

          {/* Primary Header Card */}
          <header className="print-sheet-card print-avoid-break rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-5 sm:p-7 space-y-4">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
              <span className="font-semibold text-[#135E5A] dark:text-teal-400">{job.company}</span>
              <span aria-hidden="true">·</span>
              <span>{job.department}</span>
              <span aria-hidden="true">·</span>
              <span>{job.city}</span>
              <span aria-hidden="true">·</span>
              <span>{job.workMode}</span>
            </div>

            <h1 className="font-display text-2xl sm:text-3xl font-extrabold tracking-tight text-stone-950 dark:text-stone-50 leading-tight [text-wrap:balance]">
              {job.title}
            </h1>

            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone-500 dark:text-stone-400">
              <span>{job.employmentType}</span>
              <span aria-hidden="true">·</span>
              <span>{job.experienceLevel}</span>
              <span aria-hidden="true">·</span>
              <span className="font-mono-tabular">Updated {formatPrivateJobDate(job.postedAtMs)}</span>
              {applyHost && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular text-stone-400 dark:text-stone-500">
                    {applyHost}
                  </span>
                </>
              )}
            </div>

            {/* Action Row */}
            <div className="no-print pt-3 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center gap-2.5">
              {safeApplyUrl && (
                <a
                  href={safeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-5 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                >
                  <span>Apply on {job.company} Portal</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}

              <button
                type="button"
                onClick={() => void handleToggleSave(job)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  saved
                    ? 'border-[#135E5A] bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400 dark:text-teal-300'
                    : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-100 hover:border-stone-400'
                }`}
              >
                {saved ? (
                  <BookmarkCheck className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{saved ? 'Saved to Dashboard' : 'Save Role'}</span>
              </button>

              <button
                type="button"
                onClick={() => void handleCopyPageUrl()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {copiedPage ? (
                  <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                ) : (
                  <Share2 className="w-3.5 h-3.5" aria-hidden="true" />
                )}
                <span>{copiedPage ? 'Link Copied' : 'Share Page'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] hover:text-[#135E5A] dark:hover:border-teal-400 dark:hover:text-teal-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Print Job</span>
              </button>
            </div>
          </header>

          {/* Structured Role Specifications (No Salary / CTC Fields) */}
          <section
            aria-label="Job Specifications"
            className="print-sheet-card rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden"
          >
            <div className="px-5 sm:px-6 py-3.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-[#161B22]">
              <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                Role Specifications
              </h2>
            </div>
            <dl className="divide-y divide-stone-100 dark:divide-stone-800/80 text-xs sm:text-sm">
              {[
                { label: 'Employer', value: job.company },
                { label: 'Location', value: `${job.location} (${job.workMode})` },
                { label: 'Primary Hub', value: job.city },
                { label: 'Department', value: job.department },
                { label: 'Employment Type', value: job.employmentType },
                { label: 'Experience Level', value: job.experienceLevel },
                {
                  label: 'Last Synced Update',
                  value: formatPrivateJobDate(job.postedAtMs),
                  mono: true,
                },
                {
                  label: 'Official Portal',
                  value: applyHost || job.company,
                  mono: true,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="print-spec-row grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-5 sm:px-6 py-3"
                >
                  <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
                    {row.label}
                  </dt>
                  <dd
                    className={`sm:col-span-2 font-medium text-stone-900 dark:text-stone-100 break-words ${
                      row.mono ? 'font-mono-tabular' : ''
                    }`}
                  >
                    {row.value}
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Full Role Description & Responsibilities */}
          <section
            aria-label="Role Description"
            className="print-sheet-card rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-5 sm:p-7 space-y-5"
          >
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-stone-200/80 dark:border-stone-800">
              <h2 className="font-display text-base sm:text-lg font-bold text-stone-950 dark:text-stone-50">
                Role Overview &amp; Responsibilities
              </h2>
              {hydratingDetails && (
                <span className="text-xs text-stone-400 dark:text-stone-500">
                  Loading full brief...
                </span>
              )}
            </div>

            <div className="space-y-3.5 max-w-2xl text-sm sm:text-[15px] text-stone-700 dark:text-stone-300 leading-relaxed">
              {job.descriptionParagraphs && job.descriptionParagraphs.length > 0 ? (
                job.descriptionParagraphs.map((paragraph, idx) => <p key={idx}>{paragraph}</p>)
              ) : (
                <p>{job.summary}</p>
              )}
            </div>

            {job.detailSections && job.detailSections.length > 0 && (
              <div className="space-y-5 pt-2">
                {job.detailSections.map((sec) => (
                  <div
                    key={sec.heading}
                    className="space-y-2.5 pt-4 border-t border-stone-100 dark:border-stone-800/80"
                  >
                    <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                      {sec.heading}
                    </h3>
                    <ul className="space-y-2 text-sm text-stone-700 dark:text-stone-300 leading-relaxed list-disc pl-5">
                      {sec.items.map((bullet, idx) => (
                        <li key={idx}>{bullet}</li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            )}

            {job.highlights && job.highlights.length > 0 && (
              <div className="pt-4 border-t border-stone-100 dark:border-stone-800/80 space-y-2">
                <h3 className="text-xs font-semibold text-stone-500 dark:text-stone-400">
                  Listing Highlights
                </h3>
                <ul className="space-y-1.5 text-xs sm:text-sm text-stone-700 dark:text-stone-300">
                  {job.highlights.map((item, idx) => (
                    <li key={idx} className="flex items-start gap-2">
                      <span aria-hidden="true" className="text-[#135E5A] dark:text-teal-400 font-bold">
                        ·
                      </span>
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </section>

          {/* Interactive Application Readiness Checklist */}
          <section
            aria-label="Application Readiness Checklist"
            className="no-print rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-5 sm:p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-sm sm:text-base font-bold text-stone-900 dark:text-stone-100">
                  Pre-Application Readiness Checklist
                </h2>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  Track your preparation locally before submitting your application on {job.company}&apos;s portal.
                </p>
              </div>
              <span className="text-xs font-mono-tabular font-semibold text-[#135E5A] dark:text-teal-400 whitespace-nowrap shrink-0">
                {completedChecks}/{APPLICATION_CHECKLIST_ITEMS.length} ready
              </span>
            </div>

            <div className="divide-y divide-stone-100 dark:divide-stone-800/80">
              {APPLICATION_CHECKLIST_ITEMS.map((item) => {
                const isChecked = Boolean(checkedItems[item]);
                return (
                  <label
                    key={item}
                    className="flex items-start gap-3 py-2.5 text-xs sm:text-sm text-stone-700 dark:text-stone-300 cursor-pointer select-none"
                  >
                    <input
                      type="checkbox"
                      checked={isChecked}
                      onChange={() => toggleChecklistItem(item)}
                      className="mt-0.5 h-4 w-4 rounded border-stone-300 dark:border-stone-600 accent-[#135E5A] cursor-pointer shrink-0"
                    />
                    <span className={isChecked ? 'line-through text-stone-400 dark:text-stone-500' : ''}>
                      {item}
                    </span>
                  </label>
                );
              })}
            </div>
          </section>
          {/* Print-Only Direct Application Links & Footer */}
          <section className="print-only print-sheet-card print-avoid-break rounded-xl border border-stone-300 p-4 space-y-2">
            <h2 className="font-display text-xs font-bold uppercase tracking-wider text-stone-900 border-b border-stone-200 pb-1.5">
              Official Application Links
            </h2>
            <dl className="space-y-1.5 text-xs">
              {safeApplyUrl && (
                <div className="print-spec-row">
                  <dt className="font-semibold">Direct Apply URL</dt>
                  <dd className="font-mono-tabular print-url">{safeApplyUrl}</dd>
                </div>
              )}
              {safeCareersUrl && safeCareersUrl !== safeApplyUrl && (
                <div className="print-spec-row">
                  <dt className="font-semibold">Company Careers</dt>
                  <dd className="font-mono-tabular print-url">{safeCareersUrl}</dd>
                </div>
              )}
              {currentPageUrl && (
                <div className="print-spec-row">
                  <dt className="font-semibold">Portal Listing URL</dt>
                  <dd className="font-mono-tabular print-url">{currentPageUrl}</dd>
                </div>
              )}
            </dl>
            <p className="pt-2 border-t border-stone-200 text-[9pt] print-muted">
              Indian Stats redirects directly to the employer&apos;s official career portal and
              never charges any fee for job applications.
            </p>
          </section>
        </article>

        {/* Right Sticky Sidebar (4 cols) */}
        <aside className="no-print lg:col-span-4 space-y-5 lg:sticky lg:top-20 min-w-0">
          {/* Direct Official Portal Card */}
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-5 space-y-4">
            <div>
              <p className="text-xs font-semibold text-[#135E5A] dark:text-teal-400">
                Verified Direct Application
              </p>
              <h2 className="mt-1 font-display text-base font-bold text-stone-950 dark:text-stone-50">
                Apply Directly at {job.company}
              </h2>
              <p className="mt-1 text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
                You will be redirected to the employer&apos;s official career application page. Indian
                Stats never charges any fee for job applications.
              </p>
            </div>

            {safeApplyUrl && (
              <div className="space-y-2.5">
                <a
                  href={safeApplyUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 dark:hover:bg-teal-500 px-4 py-2.5 text-xs font-semibold text-white transition-colors whitespace-nowrap"
                >
                  <span>Proceed to Official Application</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>

                <button
                  type="button"
                  onClick={() => void handleCopyOfficialApply(safeApplyUrl, job.title, job.company)}
                  className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-stone-50/70 dark:bg-[#161B22] px-4 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer whitespace-nowrap"
                >
                  {copiedApply ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>{copiedApply ? 'Apply URL Copied' : 'Copy Official Apply Link'}</span>
                </button>
              </div>
            )}

            {safeCareersUrl && safeCareersUrl !== safeApplyUrl && (
              <div className="pt-3 border-t border-stone-100 dark:border-stone-800/80 flex items-center justify-between gap-2 text-xs">
                <span className="text-stone-500 dark:text-stone-400">Company Careers Home</span>
                <a
                  href={safeCareersUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#135E5A] dark:text-teal-400 hover:underline whitespace-nowrap"
                >
                  <span>{getDisplayHost(safeCareersUrl) || 'Careers'}</span>
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>

          {/* Related Private Openings */}
          {relatedJobs.length > 0 && (
            <section
              aria-label="Related Private Openings"
              className="no-print rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] overflow-hidden"
            >
              <div className="px-5 py-3.5 border-b border-stone-200/80 dark:border-stone-800 bg-stone-50/70 dark:bg-[#161B22]">
                <h2 className="font-display text-sm font-bold text-stone-900 dark:text-stone-100">
                  Related Private Openings
                </h2>
              </div>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800/80">
                {relatedJobs.map((rel) => (
                  <li key={rel.id}>
                    <Link
                      to={getPrivateJobPath(rel.id)}
                      state={{ job: rel }}
                      className="block px-5 py-3.5 hover:bg-[#FAFAF8] dark:hover:bg-[#161C24]/70 transition-colors"
                    >
                      <p className="text-[11px] text-stone-500 dark:text-stone-400 truncate">
                        <span className="font-semibold text-[#135E5A] dark:text-teal-400">
                          {rel.company}
                        </span>{' '}
                        · {rel.city} · {rel.workMode}
                      </p>
                      <p className="mt-1 text-xs sm:text-sm font-semibold text-stone-900 dark:text-stone-100 leading-snug line-clamp-2">
                        {rel.title}
                      </p>
                    </Link>
                  </li>
                ))}
              </ul>
              <div className="px-5 py-3 border-t border-stone-100 dark:border-stone-800/80 bg-stone-50/50 dark:bg-[#0D1117]">
                <Link
                  to="/private-jobs"
                  className="text-xs font-semibold text-[#135E5A] dark:text-teal-400 hover:underline"
                >
                  Browse all private jobs →
                </Link>
              </div>
            </section>
          )}
        </aside>
      </div>

      {/* Native Mobile Sticky Bottom Action Bar (<lg) */}
      <div className="lg:hidden no-print fixed bottom-0 inset-x-0 z-40 pb-safe border-t border-stone-200/90 dark:border-stone-800/90 bg-white/95 dark:bg-[#11161D]/95 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] dark:shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.5)]">
        <div className="px-3 py-2.5 flex items-center gap-2 max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => void handleToggleSave(job)}
            aria-label={saved ? 'Remove from saved' : 'Save role'}
            className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border transition-all active:scale-95 shrink-0 cursor-pointer ${
              saved
                ? 'border-[#135E5A] bg-[#135E5A]/10 text-[#135E5A] dark:border-teal-400 dark:bg-teal-500/15 dark:text-teal-300'
                : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200'
            }`}
          >
            {saved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => void handleCopyPageUrl()}
            aria-label="Copy share link"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            {copiedPage ? (
              <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Share2 className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            aria-label="Print Job"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Printer className="w-5 h-5" />
          </button>

          {safeApplyUrl ? (
            <a
              href={safeApplyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-0 h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#135E5A] hover:bg-[#0E4A47] dark:bg-teal-600 px-4 text-sm font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <span className="truncate">Apply on Company Portal</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => navigate('/private-jobs')}
              className="flex-1 min-w-0 h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#135E5A] dark:bg-teal-600 px-4 text-sm font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <span>Browse More Roles</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
