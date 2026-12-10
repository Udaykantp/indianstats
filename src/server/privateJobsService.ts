import type {
  PrivateJob,
  PrivateJobDepartment,
  PrivateJobDetailPayload,
  PrivateJobDetailSection,
  PrivateJobWorkMode,
  PrivateJobsPayload,
} from '../types/privateJobs.ts';

interface JobLookupMeta {
  platform: 'Greenhouse' | 'Lever' | 'Remotive';
  sourceKey: string;
  rawId: string;
}

interface ParsedSourceResult {
  jobs: PrivateJob[];
  lookupEntries: Array<[string, JobLookupMeta]>;
}

interface GreenhouseJobRaw {
  id?: number | string;
  title?: string;
  absolute_url?: string;
  updated_at?: string;
  first_published?: string;
  location?: { name?: string };
  departments?: Array<{ name?: string }>;
  content?: string;
}

interface LeverPostingRaw {
  id?: string;
  text?: string;
  hostedUrl?: string;
  applyUrl?: string;
  createdAt?: number;
  workplaceType?: string;
  categories?: {
    commitment?: string;
    department?: string;
    location?: string;
    team?: string;
  };
  descriptionPlain?: string;
  lists?: Array<{ text?: string; content?: string }>;
}

interface RemotiveJobRaw {
  id?: number | string;
  title?: string;
  company_name?: string;
  category?: string;
  job_type?: string;
  publication_date?: string;
  candidate_required_location?: string;
  url?: string;
  description?: string;
}

interface GreenhouseBoardSource {
  company: string;
  slug: string;
  boardToken: string;
  careersUrl: string;
  indiaFilterRequired: boolean;
  maxJobs: number;
}

interface LeverBoardSource {
  company: string;
  slug: string;
  site: string;
  careersUrl: string;
  indiaFilterRequired: boolean;
  maxJobs: number;
}

const SYNC_INTERVAL_MS = 10 * 60 * 1000; // Background refresh every 10 minutes
const MIN_MANUAL_REFRESH_GAP_MS = 20 * 1000; // Rate limit manual refreshes
const REQUEST_TIMEOUT_MS = 9_000;

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/i;

const INDIA_LOCATION_REGEX =
  /\b(india|bengaluru|bangalore|mumbai|pune|hyderabad|gurugram|gurgaon|noida|new\s*delhi|delhi|chennai|kolkata|ahmedabad|jaipur|kochi|indore|chandigarh|coimbatore|thiruvananthapuram|bhubaneswar|lucknow|nagpur|surat|vadodara|mysuru|visakhapatnam|remote\s*-\s*india|india\s*remote)\b/i;

const WORLDWIDE_REMOTE_REGEX = /\b(worldwide|anywhere|global|apac|asia)\b/i;

const GREENHOUSE_SOURCES: GreenhouseBoardSource[] = [
  {
    company: 'Razorpay',
    slug: 'razorpay',
    boardToken: 'razorpaysoftwareprivatelimited',
    careersUrl: 'https://razorpay.com/jobs/',
    indiaFilterRequired: false,
    maxJobs: 20,
  },
  {
    company: 'Groww',
    slug: 'groww',
    boardToken: 'groww',
    careersUrl: 'https://groww.in/careers',
    indiaFilterRequired: false,
    maxJobs: 15,
  },
  {
    company: 'Stripe',
    slug: 'stripe',
    boardToken: 'stripe',
    careersUrl: 'https://stripe.com/jobs',
    indiaFilterRequired: true,
    maxJobs: 20,
  },
  {
    company: 'Databricks',
    slug: 'databricks',
    boardToken: 'databricks',
    careersUrl: 'https://www.databricks.com/company/careers',
    indiaFilterRequired: true,
    maxJobs: 18,
  },
  {
    company: 'Rubrik',
    slug: 'rubrik',
    boardToken: 'rubrik',
    careersUrl: 'https://www.rubrik.com/company/careers',
    indiaFilterRequired: true,
    maxJobs: 15,
  },
  {
    company: 'Twilio',
    slug: 'twilio',
    boardToken: 'twilio',
    careersUrl: 'https://www.twilio.com/en-us/company/jobs',
    indiaFilterRequired: true,
    maxJobs: 15,
  },
  {
    company: 'Airbnb',
    slug: 'airbnb',
    boardToken: 'airbnb',
    careersUrl: 'https://careers.airbnb.com/',
    indiaFilterRequired: true,
    maxJobs: 12,
  },
  {
    company: 'Coinbase',
    slug: 'coinbase',
    boardToken: 'coinbase',
    careersUrl: 'https://www.coinbase.com/careers',
    indiaFilterRequired: true,
    maxJobs: 14,
  },
];

const LEVER_SOURCES: LeverBoardSource[] = [
  {
    company: 'Meesho',
    slug: 'meesho',
    site: 'meesho',
    careersUrl: 'https://www.meesho.io/jobs',
    indiaFilterRequired: false,
    maxJobs: 32,
  },
  {
    company: 'CRED',
    slug: 'cred',
    site: 'cred',
    careersUrl: 'https://careers.cred.club/',
    indiaFilterRequired: false,
    maxJobs: 15,
  },
];

function decodeHtmlEntities(input: string): string {
  if (!input) return '';
  return input
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 31 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 31 && code <= 0x10ffff
        ? String.fromCodePoint(code)
        : ' ';
    });
}

function stripTagsToPlainText(html: string, maxLen = 400): string {
  if (!html) return '';
  return decodeHtmlEntities(
    html
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  )
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, maxLen);
}

const COMPENSATION_LINE_REGEX =
  /\b(base\s+salary|salary\s+range|annual\s+salary|compensation\s+range|pay\s+range|ctc|usd\s*\d|\$\s*\d{2,3},\d{3}|₹\s*\d+\s*(lpa|lakhs?|crores?))\b/i;

function isCompensationLine(text: string): boolean {
  return COMPENSATION_LINE_REGEX.test(text);
}

function parseRichHtmlToStructuredDetail(rawHtml: string): {
  paragraphs: string[];
  sections: PrivateJobDetailSection[];
} {
  if (!rawHtml) return { paragraphs: [], sections: [] };

  // Decode twice safely when ATS APIs return HTML-escaped markup (common in Greenhouse content)
  const unescaped = rawHtml.includes('&lt;') ? decodeHtmlEntities(rawHtml) : rawHtml;
  const cleaned = unescaped
    .replace(/<script[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style[\s\S]*?<\/style>/gi, ' ');

  // Extract list items into structured section bullets
  const bulletItems: string[] = [];
  const liMatches = cleaned.match(/<li\b[^>]*>[\s\S]*?<\/li>/gi) || [];
  for (const li of liMatches) {
    const text = stripTagsToPlainText(li, 320);
    if (text.length >= 12 && !isCompensationLine(text) && !bulletItems.includes(text)) {
      bulletItems.push(text);
    }
    if (bulletItems.length >= 16) break;
  }

  // Extract clean paragraphs (excluding list blocks)
  const withoutLists = cleaned
    .replace(/<ul\b[^>]*>[\s\S]*?<\/ul>/gi, '\n')
    .replace(/<ol\b[^>]*>[\s\S]*?<\/ol>/gi, '\n');

  const blocks = withoutLists
    .replace(/<\/(p|div|h1|h2|h3|h4|h5|h6|br)>/gi, '\n')
    .replace(/<br\s*\/?>/gi, '\n')
    .split('\n')
    .map((chunk) => stripTagsToPlainText(chunk, 500))
    .filter((line) => line.length >= 35 && !isCompensationLine(line));

  const paragraphs: string[] = [];
  for (const line of blocks) {
    if (!paragraphs.includes(line)) {
      paragraphs.push(line);
    }
    if (paragraphs.length >= 6) break;
  }

  const sections: PrivateJobDetailSection[] = [];
  if (bulletItems.length > 0) {
    sections.push({
      heading: 'Key Responsibilities & Qualifications',
      items: bulletItems,
    });
  }

  return { paragraphs, sections };
}

function sanitizeSafeHttpsUrl(rawUrl: string | undefined | null): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed || trimmed.length > 500) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') return '';
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.') || PRIVATE_OR_LOCAL_HOST_REGEX.test(host)) {
      return '';
    }
    return parsed.toString();
  } catch {
    return '';
  }
}

function sanitizeJobId(prefix: string, raw: string | number | undefined): string {
  const clean = String(raw ?? '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 42);
  const full = `${prefix}_${clean || Date.now().toString(36)}`.slice(0, 64);
  return full;
}

function extractPrimaryCity(rawLocation: string): string {
  const loc = rawLocation.trim();
  const lower = loc.toLowerCase();
  if (/\b(bengaluru|bangalore)\b/.test(lower)) return 'Bengaluru';
  if (/\bmumbai\b/.test(lower)) return 'Mumbai';
  if (/\b(gurugram|gurgaon)\b/.test(lower)) return 'Gurugram';
  if (/\bhyderabad\b/.test(lower)) return 'Hyderabad';
  if (/\bpune\b/.test(lower)) return 'Pune';
  if (/\bnoida\b/.test(lower)) return 'Noida';
  if (/\b(new\s*delhi|delhi|ncr)\b/.test(lower)) return 'Delhi NCR';
  if (/\bchennai\b/.test(lower)) return 'Chennai';
  if (/\bkolkata\b/.test(lower)) return 'Kolkata';
  if (/\bahmedabad\b/.test(lower)) return 'Ahmedabad';
  if (/\bjaipur\b/.test(lower)) return 'Jaipur';
  if (/\bremote\b|\bworldwide\b|\banywhere\b/.test(lower)) return 'Remote (India)';
  if (/\bindia\b/.test(lower)) return 'Pan India';
  return 'Remote (India)';
}

function inferWorkMode(location: string, workplaceType?: string): PrivateJobWorkMode {
  const combined = `${location} ${workplaceType || ''}`.toLowerCase();
  if (/\bhybrid\b/.test(combined)) return 'Hybrid';
  if (/\bremote\b|\bworldwide\b|\banywhere\b|\bwork from home\b|\bwfh\b/.test(combined)) {
    return 'Remote';
  }
  return 'Onsite';
}

function inferDepartment(title: string, deptHint = ''): PrivateJobDepartment {
  const text = `${title} ${deptHint}`.toLowerCase();
  if (/\b(data|machine learning|ml\b|ai\b|analytics|analyst|scientist|bi\b|llm|gen\s*ai)\b/.test(text)) {
    return 'Data & AI';
  }
  if (
    /\b(engineer|developer|software|sde|backend|frontend|fullstack|full\s*stack|devops|sre|qa|test|mobile|android|ios|cloud|security|architect|platform|infrastructure|systems|embedded|tech)\b/.test(
      text
    )
  ) {
    return 'Engineering';
  }
  if (/\b(product|design|ux|ui\b|researcher|creative|brand\s*design)\b/.test(text)) {
    return 'Product & Design';
  }
  if (/\b(finance|account|tax|audit|legal|counsel|compliance|risk|treasury|chartered|ca\b|payroll)\b/.test(text)) {
    return 'Finance & Legal';
  }
  if (/\b(marketing|growth|seo|content|social\s*media|brand|performance\s*marketing|communications|pr\b)\b/.test(text)) {
    return 'Marketing & Growth';
  }
  if (/\b(support|customer\s*success|service\s*desk|helpdesk|solutions\s*consultant|technical\s*support)\b/.test(text)) {
    return 'Customer Support';
  }
  if (/\b(hr\b|human\s*resource|recruit|talent|people|workplace)\b/.test(text)) {
    return 'HR & People';
  }
  if (/\b(operations|supply\s*chain|logistics|warehouse|fulfillment|catalog|category|vendor|procurement|program\s*manager)\b/.test(text)) {
    return 'Operations & Supply Chain';
  }
  if (/\b(sales|business\s*development|account\s*executive|partnerships|enterprise|revenue|commercial|bdr|sdr|key\s*account)\b/.test(text)) {
    return 'Business & Sales';
  }
  return 'General';
}

function inferExperienceLevel(title: string): string {
  const lower = title.toLowerCase();
  if (/\b(intern|internship|trainee|apprentice|fresher|campus|entry|graduate)\b/.test(lower)) {
    return 'Fresher / Entry';
  }
  if (/\b(director|vp\b|vice\s*president|head\s*of|principal|distinguished|chief)\b/.test(lower)) {
    return 'Leadership';
  }
  if (/\b(staff|lead|senior|sr\.?|manager|architect|iii|iv|3|4)\b/.test(lower)) {
    return 'Mid – Senior';
  }
  if (/\b(ii|2|associate|specialist|executive|analyst)\b/.test(lower)) {
    return '1 – 4 Years';
  }
  return 'Experienced / Open';
}

async function fetchJsonWithTimeout<T>(url: string): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'IndianStatsPortal/1.0 (+https://indianstats.app)',
        Accept: 'application/json',
      },
      redirect: 'follow',
      signal: controller.signal,
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function fetchGreenhouseSource(src: GreenhouseBoardSource): Promise<ParsedSourceResult> {
  const url = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(src.boardToken)}/jobs`;
  const data = await fetchJsonWithTimeout<{ jobs?: GreenhouseJobRaw[] }>(url);
  if (!data || !Array.isArray(data.jobs)) return { jobs: [], lookupEntries: [] };

  const results: PrivateJob[] = [];
  const lookupEntries: Array<[string, JobLookupMeta]> = [];
  for (const raw of data.jobs) {
    const title = decodeHtmlEntities(raw.title || '').replace(/\s+/g, ' ').trim();
    if (!title || title.length < 3) continue;

    const locationRaw = decodeHtmlEntities(raw.location?.name || '').replace(/\s+/g, ' ').trim() || 'India';
    if (src.indiaFilterRequired && !INDIA_LOCATION_REGEX.test(locationRaw)) {
      continue;
    }

    const applyUrl = sanitizeSafeHttpsUrl(raw.absolute_url);
    if (!applyUrl) continue;

    const deptRaw = (raw.departments || [])
      .map((d) => decodeHtmlEntities(d.name || '').trim())
      .filter(Boolean)
      .join(', ');
    const department = inferDepartment(title, deptRaw);
    const city = extractPrimaryCity(locationRaw);
    const workMode = inferWorkMode(locationRaw);
    const updatedMs = Date.parse(raw.updated_at || raw.first_published || '');
    const postedAtMs = Number.isFinite(updatedMs) ? updatedMs : Date.now();
    const jobId = sanitizeJobId(`pj_${src.slug}`, raw.id);

    results.push({
      id: jobId,
      title: title.slice(0, 160),
      company: src.company,
      companySlug: src.slug,
      location: locationRaw.slice(0, 100),
      city,
      workMode,
      department,
      employmentType: /\bintern\b/i.test(title) ? 'Internship' : 'Full-Time',
      experienceLevel: inferExperienceLevel(title),
      applyUrl,
      companyCareersUrl: src.careersUrl,
      sourcePlatform: 'Greenhouse',
      postedAtMs,
      summary: `${src.company} is hiring for ${title} (${city}, ${workMode}). Apply directly on the official ${src.company} careers portal.`,
      highlights: [
        `Department: ${deptRaw || department}`,
        `Location: ${locationRaw.slice(0, 80)}`,
        `Work Mode: ${workMode}`,
      ],
    });

    if (raw.id !== undefined && raw.id !== null) {
      lookupEntries.push([
        jobId,
        { platform: 'Greenhouse', sourceKey: src.boardToken, rawId: String(raw.id) },
      ]);
    }

    if (results.length >= src.maxJobs) break;
  }

  return { jobs: results, lookupEntries };
}

async function fetchLeverSource(src: LeverBoardSource): Promise<ParsedSourceResult> {
  const url = `https://api.lever.co/v0/postings/${encodeURIComponent(src.site)}?mode=json`;
  const data = await fetchJsonWithTimeout<LeverPostingRaw[]>(url);
  if (!Array.isArray(data)) return { jobs: [], lookupEntries: [] };

  const results: PrivateJob[] = [];
  const lookupEntries: Array<[string, JobLookupMeta]> = [];
  for (const raw of data) {
    const title = decodeHtmlEntities(raw.text || '').replace(/\s+/g, ' ').trim();
    if (!title || title.length < 3) continue;

    const locationRaw =
      decodeHtmlEntities(raw.categories?.location || '').replace(/\s+/g, ' ').trim() || 'Bengaluru, India';
    if (src.indiaFilterRequired && !INDIA_LOCATION_REGEX.test(locationRaw)) {
      continue;
    }

    const applyUrl = sanitizeSafeHttpsUrl(raw.applyUrl || raw.hostedUrl);
    if (!applyUrl) continue;

    const deptRaw = [raw.categories?.department, raw.categories?.team]
      .filter(Boolean)
      .map((s) => decodeHtmlEntities(String(s)).trim())
      .join(' · ');
    const department = inferDepartment(title, deptRaw);
    const city = extractPrimaryCity(locationRaw);
    const workMode = inferWorkMode(locationRaw, raw.workplaceType);
    const commitment = decodeHtmlEntities(raw.categories?.commitment || '').trim() || 'Full-Time';
    const postedAtMs =
      typeof raw.createdAt === 'number' && Number.isFinite(raw.createdAt) ? raw.createdAt : Date.now();
    const plainDesc = stripTagsToPlainText(raw.descriptionPlain || '', 260);
    const fullParagraphs = (raw.descriptionPlain || '')
      .split(/\n{2,}/)
      .map((p) => stripTagsToPlainText(p, 500))
      .filter((p) => p.length >= 30 && !isCompensationLine(p))
      .slice(0, 6);
    const detailSections: PrivateJobDetailSection[] = [];
    if (Array.isArray(raw.lists)) {
      for (const list of raw.lists.slice(0, 5)) {
        const heading = stripTagsToPlainText(list.text || '', 90);
        if (!heading || isCompensationLine(heading)) continue;
        const parsed = parseRichHtmlToStructuredDetail(list.content || '');
        const items = parsed.sections[0]?.items || parsed.paragraphs;
        if (items.length > 0) {
          detailSections.push({ heading, items: items.slice(0, 12) });
        }
      }
    }

    const jobId = sanitizeJobId(`pj_${src.slug}`, raw.id);

    results.push({
      id: jobId,
      title: title.slice(0, 160),
      company: src.company,
      companySlug: src.slug,
      location: locationRaw.slice(0, 100),
      city,
      workMode,
      department,
      employmentType: commitment.slice(0, 40),
      experienceLevel: inferExperienceLevel(title),
      applyUrl,
      companyCareersUrl: src.careersUrl,
      sourcePlatform: 'Lever',
      postedAtMs,
      summary:
        plainDesc && plainDesc.length > 40 && !isCompensationLine(plainDesc)
          ? plainDesc
          : `${src.company} is hiring for ${title} in ${city}. Apply directly via the official ${src.company} application portal.`,
      highlights: [
        `Team: ${deptRaw || department}`,
        `Location: ${locationRaw.slice(0, 80)}`,
        `Type: ${commitment}`,
      ],
      descriptionParagraphs: fullParagraphs.length > 0 ? fullParagraphs : undefined,
      detailSections: detailSections.length > 0 ? detailSections : undefined,
    });

    if (raw.id) {
      lookupEntries.push([
        jobId,
        { platform: 'Lever', sourceKey: src.site, rawId: String(raw.id) },
      ]);
    }

    if (results.length >= src.maxJobs) break;
  }

  return { jobs: results, lookupEntries };
}

async function fetchRemotiveIndiaRemote(): Promise<ParsedSourceResult> {
  const url = 'https://remotive.com/api/remote-jobs?limit=35';
  const data = await fetchJsonWithTimeout<{ jobs?: RemotiveJobRaw[] }>(url);
  if (!data || !Array.isArray(data.jobs)) return { jobs: [], lookupEntries: [] };

  const results: PrivateJob[] = [];
  const lookupEntries: Array<[string, JobLookupMeta]> = [];
  for (const raw of data.jobs) {
    const title = decodeHtmlEntities(raw.title || '').replace(/\s+/g, ' ').trim();
    const company = decodeHtmlEntities(raw.company_name || '').replace(/\s+/g, ' ').trim();
    if (!title || !company) continue;

    const reqLoc = decodeHtmlEntities(raw.candidate_required_location || '').trim() || 'Worldwide';
    if (!INDIA_LOCATION_REGEX.test(reqLoc) && !WORLDWIDE_REMOTE_REGEX.test(reqLoc)) {
      continue;
    }

    const applyUrl = sanitizeSafeHttpsUrl(raw.url);
    if (!applyUrl) continue;

    const deptHint = decodeHtmlEntities(raw.category || '').trim();
    const department = inferDepartment(title, deptHint);
    const postedMs = Date.parse(raw.publication_date || '');
    const postedAtMs = Number.isFinite(postedMs) ? postedMs : Date.now();
    const employmentType = decodeHtmlEntities(raw.job_type || 'Full-Time')
      .replace(/_/g, ' ')
      .replace(/\b\w/g, (c) => c.toUpperCase());
    const parsedRich = parseRichHtmlToStructuredDetail(raw.description || '');
    const jobId = sanitizeJobId('pj_remote', raw.id);

    results.push({
      id: jobId,
      title: title.slice(0, 160),
      company: company.slice(0, 100),
      companySlug: company.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 32),
      location: reqLoc.slice(0, 100),
      city: 'Remote (India)',
      workMode: 'Remote',
      department,
      employmentType: employmentType.slice(0, 40),
      experienceLevel: inferExperienceLevel(title),
      applyUrl,
      companyCareersUrl: applyUrl,
      sourcePlatform: 'Remotive',
      postedAtMs,
      summary: `${company} is hiring remotely (${reqLoc}) for ${title}. Open the verified listing to review full eligibility and apply online.`,
      highlights: [
        `Category: ${deptHint || department}`,
        `Eligibility: ${reqLoc.slice(0, 80)}`,
        `Work Mode: Remote`,
      ],
      descriptionParagraphs: parsedRich.paragraphs.length > 0 ? parsedRich.paragraphs : undefined,
      detailSections: parsedRich.sections.length > 0 ? parsedRich.sections : undefined,
    });

    if (raw.id !== undefined && raw.id !== null) {
      lookupEntries.push([
        jobId,
        { platform: 'Remotive', sourceKey: 'remotive', rawId: String(raw.id) },
      ]);
    }

    if (results.length >= 16) break;
  }

  return { jobs: results, lookupEntries };
}

class PrivateJobsSyncService {
  private jobs: PrivateJob[] = [];
  private lookupIndex = new Map<string, JobLookupMeta>();
  private hydratedDetailCache = new Map<
    string,
    { descriptionParagraphs?: string[]; detailSections?: PrivateJobDetailSection[] }
  >();
  private lastSyncedAt = 0;
  private lastManualTriggerAt = 0;
  private syncing = false;
  private timer: ReturnType<typeof setInterval> | null = null;
  private activePromise: Promise<PrivateJobsPayload> | null = null;

  public startBackgroundScheduler(): void {
    if (this.timer) return;
    void this.syncNow(false);
    this.timer = setInterval(() => {
      void this.syncNow(false);
    }, SYNC_INTERVAL_MS);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  public getSnapshot(): PrivateJobsPayload {
    const companies = Array.from(new Set(this.jobs.map((j) => j.company))).sort((a, b) =>
      a.localeCompare(b)
    );
    const cities = Array.from(new Set(this.jobs.map((j) => j.city))).sort((a, b) =>
      a.localeCompare(b)
    );
    const departments = Array.from(new Set(this.jobs.map((j) => j.department)));
    return {
      jobs: this.jobs,
      companies,
      cities,
      departments,
      lastSyncedAt: this.lastSyncedAt,
      nextSyncAt: this.lastSyncedAt > 0 ? this.lastSyncedAt + SYNC_INTERVAL_MS : Date.now() + SYNC_INTERVAL_MS,
      totalJobs: this.jobs.length,
      syncing: this.syncing,
    };
  }

  public async ensureFreshSnapshot(): Promise<PrivateJobsPayload> {
    if (this.jobs.length > 0 && Date.now() - this.lastSyncedAt < SYNC_INTERVAL_MS) {
      return this.getSnapshot();
    }
    return this.syncNow(false);
  }

  public async getJobDetailById(jobId: string): Promise<PrivateJobDetailPayload | null> {
    await this.ensureFreshSnapshot();
    const baseJob = this.jobs.find((j) => j.id === jobId);
    if (!baseJob) return null;

    let enrichedJob: PrivateJob = { ...baseJob };
    let hydrated = Boolean(
      (enrichedJob.descriptionParagraphs && enrichedJob.descriptionParagraphs.length > 0) ||
        (enrichedJob.detailSections && enrichedJob.detailSections.length > 0)
    );

    const cached = this.hydratedDetailCache.get(jobId);
    if (cached) {
      enrichedJob = {
        ...enrichedJob,
        descriptionParagraphs: cached.descriptionParagraphs ?? enrichedJob.descriptionParagraphs,
        detailSections: cached.detailSections ?? enrichedJob.detailSections,
      };
      hydrated = true;
    } else if (!hydrated) {
      const meta = this.lookupIndex.get(jobId);
      if (meta && meta.platform === 'Greenhouse' && /^\d+$/.test(meta.rawId)) {
        const detailUrl = `https://boards-api.greenhouse.io/v1/boards/${encodeURIComponent(meta.sourceKey)}/jobs/${encodeURIComponent(meta.rawId)}`;
        const detailRaw = await fetchJsonWithTimeout<GreenhouseJobRaw>(detailUrl);
        if (detailRaw?.content) {
          const parsed = parseRichHtmlToStructuredDetail(detailRaw.content);
          const payload = {
            descriptionParagraphs: parsed.paragraphs.length > 0 ? parsed.paragraphs : undefined,
            detailSections: parsed.sections.length > 0 ? parsed.sections : undefined,
          };
          this.hydratedDetailCache.set(jobId, payload);
          if (this.hydratedDetailCache.size > 300) {
            const keys = Array.from(this.hydratedDetailCache.keys());
            for (const k of keys.slice(0, keys.length - 250)) {
              this.hydratedDetailCache.delete(k);
            }
          }
          enrichedJob = {
            ...enrichedJob,
            ...payload,
          };
          hydrated = true;
        }
      }
    }

    const relatedJobs = this.jobs
      .filter((other) => other.id !== baseJob.id)
      .map((other) => ({
        job: other,
        score:
          (other.company === baseJob.company ? 3 : 0) +
          (other.department === baseJob.department ? 2 : 0) +
          (other.city === baseJob.city ? 1 : 0),
      }))
      .filter((entry) => entry.score > 0)
      .sort((a, b) => b.score - a.score || b.job.postedAtMs - a.job.postedAtMs)
      .slice(0, 5)
      .map((entry) => entry.job);

    return {
      job: enrichedJob,
      relatedJobs,
      hydrated,
    };
  }

  public async syncNow(manual = false): Promise<PrivateJobsPayload> {
    if (manual && this.lastManualTriggerAt > 0 && Date.now() - this.lastManualTriggerAt < MIN_MANUAL_REFRESH_GAP_MS) {
      return this.getSnapshot();
    }
    if (this.activePromise) {
      return this.activePromise;
    }
    if (manual) {
      this.lastManualTriggerAt = Date.now();
    }
    this.activePromise = this.runSyncCycle().finally(() => {
      this.activePromise = null;
    });
    return this.activePromise;
  }

  private async runSyncCycle(): Promise<PrivateJobsPayload> {
    this.syncing = true;
    try {
      const settled = await Promise.allSettled([
        ...GREENHOUSE_SOURCES.map((src) => fetchGreenhouseSource(src)),
        ...LEVER_SOURCES.map((src) => fetchLeverSource(src)),
        fetchRemotiveIndiaRemote(),
      ]);

      const map = new Map<string, PrivateJob>();
      const nextLookup = new Map<string, JobLookupMeta>();
      for (const item of settled) {
        if (item.status !== 'fulfilled') continue;
        for (const job of item.value.jobs) {
          if (!map.has(job.id)) {
            map.set(job.id, job);
          }
        }
        for (const [id, meta] of item.value.lookupEntries) {
          if (!nextLookup.has(id)) {
            nextLookup.set(id, meta);
          }
        }
      }

      if (map.size > 0) {
        const merged = Array.from(map.values()).sort((a, b) => b.postedAtMs - a.postedAtMs);
        this.jobs = merged.slice(0, 180);
        this.lookupIndex = nextLookup;
        this.lastSyncedAt = Date.now();
      }
    } catch (error) {
      console.error('Private jobs sync cycle error:', error);
    } finally {
      this.syncing = false;
    }
    return this.getSnapshot();
  }
}

export const privateJobsSyncService = new PrivateJobsSyncService();
