import { PrivateJob, PrivateJobsPayload } from '../types/privateJobs';
import { SarkariPost } from '../types/portal';
import { resolveOfficialUrl } from './officialLinks';
import { formatSafeIsoDate } from './safeHelpers';

export const LS_PRIVATE_JOBS_CACHE = 'indian_stats_private_jobs_cache_v1';

export function readCachedPrivateJobsPayload(): PrivateJobsPayload | null {
  try {
    const raw = localStorage.getItem(LS_PRIVATE_JOBS_CACHE);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PrivateJobsPayload;
    return parsed && Array.isArray(parsed.jobs) ? parsed : null;
  } catch {
    return null;
  }
}

export function writeCachedPrivateJobsPayload(payload: PrivateJobsPayload): void {
  try {
    localStorage.setItem(LS_PRIVATE_JOBS_CACHE, JSON.stringify(payload));
  } catch {
    // ignore storage quota errors
  }
}

export function findCachedPrivateJobById(jobId: string): PrivateJob | null {
  const cached = readCachedPrivateJobsPayload();
  if (!cached) return null;
  return cached.jobs.find((j) => j.id === jobId) ?? null;
}

export function formatPrivateJobDate(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0 || ms > 8.64e15) return 'Recently';
  try {
    return new Date(ms).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return 'Recently';
  }
}

export function mapPrivateJobToSavablePost(job: PrivateJob): SarkariPost {
  const safeApply = resolveOfficialUrl(job.applyUrl, 'https://www.india.gov.in/');
  const safeCareers = resolveOfficialUrl(job.companyCareersUrl, safeApply);
  const postedIso = formatSafeIsoDate(job.postedAtMs, formatSafeIsoDate(Date.now(), ''));

  return {
    id: job.id,
    title: `${job.company} — ${job.title}`.slice(0, 180),
    titleHi: `${job.company} — ${job.title}`.slice(0, 180),
    titleMr: `${job.company} — ${job.title}`.slice(0, 180),
    organization: job.company.slice(0, 120),
    section: 'latest_job',
    category: 'Engineering',
    state: job.city.slice(0, 60),
    qualification: 'Graduate',
    vacancies: 1,
    ageLimit: job.experienceLevel,
    applicationFee: 'No Application Fee',
    salaryRange: '',
    startDate: postedIso,
    lastDate: '',
    examDate: 'Direct Interview',
    admitCardDate: '',
    applyUrl: safeApply,
    admitCardUrl: '',
    notificationUrl: safeCareers,
    officialWebsite: safeCareers,
    summary: job.summary.slice(0, 500),
    summaryHi: job.summary.slice(0, 500),
    isNew: true,
    isFeatured: false,
    isPublic: true,
    status: 'active',
    viewCount: 0,
    createdBy: 'private_jobs_sync',
    createdAtMs: job.postedAtMs,
    updatedAtMs: job.postedAtMs,
    source: 'live_sync',
  };
}
