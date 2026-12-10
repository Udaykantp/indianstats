import type {
  ExamCategory,
  LiveNotification,
  PostSection,
  PostStatus,
  QualificationLevel,
  SarkariPost,
} from '../types/portal';

export interface LiveSyncPayload {
  posts: SarkariPost[];
  notifications: LiveNotification[];
  lastSyncedAt: number;
  nextSyncAt: number;
  syncIntervalMs: number;
  sourceLabel: string;
  totalSynced: number;
  hydratedCount: number;
  syncing: boolean;
}

interface WpPostRaw {
  id: number;
  slug: string;
  date_gmt?: string;
  date?: string;
  modified_gmt?: string;
  modified?: string;
  link?: string;
  title?: { rendered?: string };
  categories?: number[];
}

interface HydratedDetails {
  modifiedKey: string;
  applyUrl: string;
  admitCardUrl: string;
  notificationUrl: string;
  officialWebsite: string;
  importantLinks: Array<{ label: string; url: string }>;
  startDate: string;
  lastDate: string;
  examDate: string;
  admitCardDate: string;
  vacancies: number;
  ageLimit: string;
  applicationFee: string;
  qualification: QualificationLevel | null;
  organization: string;
  summary: string;
}

const SYNC_INTERVAL_MS = 5 * 60 * 1000; // Automatic background sync every 5 minutes
const MIN_MANUAL_REFRESH_GAP_MS = 15 * 1000; // Rate-limit forced refreshes
const REQUEST_TIMEOUT_MS = 12_000;

const ALLOWED_UPSTREAM_HOSTS = new Set([
  'www.sarkariresult.com',
  'sarkariresult.com',
  'sarkariresult.com.cm',
]);

const BLOCKED_SOCIAL_HOSTS = [
  'sarkariresult.com.cm',
  'sarkariresult.com',
  'whatsapp.com',
  'chat.whatsapp.com',
  't.me',
  'telegram.me',
  'telegram.org',
  'youtube.com',
  'youtu.be',
  'instagram.com',
  'facebook.com',
  'fb.com',
  'twitter.com',
  'x.com',
  'play.google.com',
  'apps.apple.com',
  'pinterest.com',
  'linkedin.com',
  'arattai.in',
];

const PRIVATE_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/i;

const WP_CATEGORY_MAP: Array<{ id: number; section: PostSection; perPage: number }> = [
  { id: 5, section: 'latest_job', perPage: 20 },
  { id: 6, section: 'result', perPage: 20 },
  { id: 3, section: 'admit_card', perPage: 20 },
  { id: 4, section: 'answer_key', perPage: 12 },
  { id: 10, section: 'syllabus', perPage: 10 },
  { id: 2, section: 'admission', perPage: 12 },
];

const MONTH_MAP: Record<string, string> = {
  jan: '01',
  january: '01',
  feb: '02',
  february: '02',
  mar: '03',
  march: '03',
  apr: '04',
  april: '04',
  may: '05',
  jun: '06',
  june: '06',
  jul: '07',
  july: '07',
  aug: '08',
  august: '08',
  sep: '09',
  sept: '09',
  september: '09',
  oct: '10',
  october: '10',
  nov: '11',
  november: '11',
  dec: '12',
  december: '12',
};

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,application/json;q=0.8,*/*;q=0.7',
  'Accept-Language': 'en-IN,en-US;q=0.9,en;q=0.8',
};

export function decodeHtmlEntities(raw: string): string {
  return (raw || '')
    .replace(/&#(\d+);/g, (_m, dec: string) => {
      const code = Number(dec);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex: string) => {
      const code = parseInt(hex, 16);
      return Number.isFinite(code) && code > 0 && code < 0x10ffff
        ? String.fromCodePoint(code)
        : '';
    })
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"')
    .replace(/&apos;|&#039;/gi, "'")
    .replace(/&nbsp;/gi, ' ')
    .replace(/&ndash;/gi, '–')
    .replace(/&mdash;/gi, '—')
    .replace(/\s+/g, ' ')
    .trim();
}

function stripTags(html: string): string {
  return decodeHtmlEntities(
    (html || '')
      .replace(/<script[\s\S]*?<\/script>/gi, ' ')
      .replace(/<style[\s\S]*?<\/style>/gi, ' ')
      .replace(/<[^>]+>/g, ' ')
  );
}

function sanitizeSafeExternalUrl(raw: string): string {
  const trimmed = decodeHtmlEntities(raw || '').trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return '';
    const host = parsed.hostname.toLowerCase();
    if (!host || !host.includes('.') || PRIVATE_HOST_REGEX.test(host)) return '';
    if (BLOCKED_SOCIAL_HOSTS.some((blocked) => host === blocked || host.endsWith(`.${blocked}`))) {
      return '';
    }
    return parsed.toString().slice(0, 300);
  } catch {
    return '';
  }
}

export function isAllowedUpstreamSourceUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') return false;
    const host = parsed.hostname.toLowerCase();
    if (PRIVATE_HOST_REGEX.test(host)) return false;
    return ALLOWED_UPSTREAM_HOSTS.has(host);
  } catch {
    return false;
  }
}

function parseIndianDateToIso(raw: string): string {
  const clean = decodeHtmlEntities(raw || '').trim();
  if (!clean) return '';

  // Already YYYY-MM-DD
  const iso = clean.match(/\b(20\d{2})-(\d{2})-(\d{2})\b/);
  if (iso) return `${iso[1]}-${iso[2]}-${iso[3]}`;

  // DD/MM/YYYY or DD-MM-YYYY
  const dmy = clean.match(/\b(\d{1,2})[/-](\d{1,2})[/-](20\d{2})\b/);
  if (dmy) {
    const dd = dmy[1].padStart(2, '0');
    const mm = dmy[2].padStart(2, '0');
    return `${dmy[3]}-${mm}-${dd}`;
  }

  // DD Month YYYY (e.g. 11 December 2025 or 05 Dec 2026)
  const dMonY = clean.match(/\b(\d{1,2})\s+([A-Za-z]{3,9})\.?,?\s+(20\d{2})\b/);
  if (dMonY) {
    const month = MONTH_MAP[dMonY[2].toLowerCase()];
    if (month) {
      return `${dMonY[3]}-${month}-${dMonY[1].padStart(2, '0')}`;
    }
  }

  // Month DD, YYYY
  const monDY = clean.match(/\b([A-Za-z]{3,9})\.?\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (monDY) {
    const month = MONTH_MAP[monDY[1].toLowerCase()];
    if (month) {
      return `${monDY[3]}-${month}-${monDY[2].padStart(2, '0')}`;
    }
  }

  return clean.slice(0, 32);
}

function inferCategoryAndBoard(title: string): {
  category: ExamCategory;
  organization: string;
  state: string;
  fallbackUrl: string;
} {
  const t = title.toLowerCase();

  if (/\bupsc\b|\bias\b|\bnda\b|\bcds\b|\bcapf\b|\bese\b|\bepfo\b/.test(t)) {
    return {
      category: /\bnda\b|\bcds\b|\bcapf\b/.test(t) ? 'Defence' : 'UPSC',
      organization: 'Union Public Service Commission (UPSC)',
      state: 'All India',
      fallbackUrl: 'https://www.upsc.gov.in/',
    };
  }
  if (/\bssc\b|\bcgl\b|\bchsl\b|\bmts\b|\bcpo\b|\bstenographer\b|\bgd constable\b/.test(t)) {
    return {
      category: 'SSC',
      organization: 'Staff Selection Commission (SSC)',
      state: 'All India',
      fallbackUrl: 'https://ssc.gov.in/',
    };
  }
  if (/\brrb\b|\brailway\b|\bntpc\b|\bgroup d\b|\balp\b|\brpf\b|\brcr\b|\brrc\b|\bdfccil\b/.test(t)) {
    return {
      category: 'Railway',
      organization: 'Railway Recruitment Board (RRB)',
      state: 'All India',
      fallbackUrl: 'https://www.rrbcdg.gov.in/',
    };
  }
  if (/\bsbi\b|\bibps\b|\brbi\b|\bnabard\b|\bbank\b|\bcanara\b|\bpnb\b|\bbob\b|\bunion bank\b|\bindian bank\b|\blic\b|\bniacl\b|\boicl\b/.test(t)) {
    const org = /\bsbi\b/.test(t)
      ? 'State Bank of India (SBI)'
      : /\brbi\b/.test(t)
        ? 'Reserve Bank of India (RBI)'
        : /\bibps\b/.test(t)
          ? 'Institute of Banking Personnel Selection (IBPS)'
          : /\bunion bank\b/.test(t)
            ? 'Union Bank of India'
            : 'Public Sector Banking & Insurance Board';
    const url = /\bsbi\b/.test(t)
      ? 'https://sbi.co.in/web/careers'
      : /\brbi\b/.test(t)
        ? 'https://opportunities.rbi.org.in/'
        : 'https://www.ibps.in/';
    return { category: 'Banking', organization: org, state: 'All India', fallbackUrl: url };
  }
  if (/\barmy\b|\bnavy\b|\bair force\b|\bairforce\b|\bafcat\b|\bcoast guard\b|\bbsf\b|\bcisf\b|\bcrpf\b|\bitbp\b|\bassam rifles\b|\bagniveer\b|\bdrdo\b|\bmes\b/.test(t)) {
    return {
      category: 'Defence',
      organization: /\bcisf\b/.test(t)
        ? 'Central Industrial Security Force (CISF)'
        : /\bbsf\b/.test(t)
          ? 'Border Security Force (BSF)'
          : /\bcrpf\b/.test(t)
            ? 'Central Reserve Police Force (CRPF)'
            : /\bnavy\b/.test(t)
              ? 'Indian Navy'
              : /\bair\s?force\b|\bafcat\b/.test(t)
                ? 'Indian Air Force'
                : 'Ministry of Defence Recruitment',
      state: 'All India',
      fallbackUrl: /\bnavy\b/.test(t)
        ? 'https://www.joinindiannavy.gov.in/'
        : /\bafcat\b/.test(t)
          ? 'https://afcat.edcil.co.in/'
          : 'https://joinindianarmy.nic.in/',
    };
  }
  if (/\bpolice\b|\bconstable\b|\bsub inspector\b|\bsi\b|\bhome guard\b|\bjail warder\b|\buppbpb\b|\bcsbc\b|\bbpssc\b/.test(t)) {
    const state = /\bup\b|uttar pradesh|uppbpb/.test(t)
      ? 'Uttar Pradesh'
      : /\bbihar\b|csbc|bpssc/.test(t)
        ? 'Bihar'
        : /\brajasthan\b/.test(t)
          ? 'Rajasthan'
          : /\bmp\b|madhya pradesh/.test(t)
            ? 'Madhya Pradesh'
            : /\bdelhi\b/.test(t)
              ? 'Delhi'
              : /\bharyana\b/.test(t)
                ? 'Haryana'
                : 'All India';
    return {
      category: 'Police',
      organization: state === 'All India' ? 'Police Recruitment Board' : `${state} Police Recruitment Board`,
      state,
      fallbackUrl:
        state === 'Uttar Pradesh'
          ? 'https://uppbpb.gov.in/'
          : state === 'Bihar'
            ? 'https://csbc.bihar.gov.in/'
            : 'https://www.india.gov.in/',
    };
  }
  if (/\bkvs\b|\bnvs\b|\bctet\b|\btet\b|\btgt\b|\bpgt\b|\bprt\b|\bteacher\b|\bteaching\b|\bbed\b|\bb\.ed\b|\bdsssb\b|\bhtet\b|\buptet\b|\breet\b|\bbstet\b|\bnet\b|\bnta\b|\bcuet\b|\bneet\b|\bjee\b|\bgate\b|\bcat\b|\bclat\b/.test(t)) {
    const state = /\bup\b|uttar pradesh|uptet/.test(t)
      ? 'Uttar Pradesh'
      : /\bbihar\b|bstet/.test(t)
        ? 'Bihar'
        : /\brajasthan\b|reet/.test(t)
          ? 'Rajasthan'
          : /\bdelhi\b|dsssb/.test(t)
            ? 'Delhi'
            : /\bharyana\b|htet/.test(t)
              ? 'Haryana'
              : 'All India';
    return {
      category: /\bneet\b|\baiims\b|\bmedical\b|\bnursing\b/.test(t) ? 'Medical' : 'Teaching',
      organization: /\bkvs\b|\bnvs\b/.test(t)
        ? 'Kendriya Vidyalaya / Navodaya Vidyalaya Sangathan'
        : /\bnta\b|\bcuet\b|\bneet\b|\bjee\b|\bnet\b/.test(t)
          ? 'National Testing Agency (NTA)'
          : /\bdsssb\b/.test(t)
            ? 'Delhi Subordinate Services Selection Board (DSSSB)'
            : 'Education & Teaching Recruitment Board',
      state,
      fallbackUrl: /\bnta\b|\bcuet\b|\bneet\b|\bjee\b/.test(t)
        ? 'https://www.nta.ac.in/'
        : /\bdsssb\b/.test(t)
          ? 'https://dsssb.delhi.gov.in/'
          : 'https://navodaya.gov.in/',
    };
  }
  if (/\baiims\b|\bnursing\b|\bmedical\b|\bdoctor\b|\bmbbs\b|\bcho\b|\banm\b|\bgnm\b|\bnhm\b|\bpharmacist\b|\besic\b|\bnorcet\b/.test(t)) {
    return {
      category: 'Medical',
      organization: /\baiims\b|\bnorcet\b/.test(t)
        ? 'All India Institute of Medical Sciences (AIIMS)'
        : 'National Health & Medical Recruitment Board',
      state: inferState(title),
      fallbackUrl: /\baiims\b|\bnorcet\b/.test(t)
        ? 'https://www.aiimsexams.ac.in/'
        : 'https://www.india.gov.in/',
    };
  }
  if (/\bisro\b|\bbhel\b|\bntpc\b|\bongc\b|\biocl\b|\bgail\b|\bpgcil\b|\bjunior engineer\b|\bje\b|\bapprentice\b|\bengineer\b|\bdiploma\b|\biti\b|\bbarc\b|\bnpcil\b|\baai\b/.test(t)) {
    return {
      category: 'Engineering',
      organization: /\bisro\b/.test(t)
        ? 'Indian Space Research Organisation (ISRO)'
        : /\baai\b/.test(t)
          ? 'Airports Authority of India (AAI)'
          : 'Public Sector Technical & Engineering Board',
      state: inferState(title),
      fallbackUrl: /\bisro\b/.test(t) ? 'https://www.isro.gov.in/' : 'https://www.india.gov.in/',
    };
  }

  const state = inferState(title);
  const org = /\buppsc\b/.test(t)
    ? 'Uttar Pradesh Public Service Commission (UPPSC)'
    : /\bupsssc\b/.test(t)
      ? 'UP Subordinate Services Selection Commission (UPSSSC)'
      : /\bbpsc\b/.test(t)
        ? 'Bihar Public Service Commission (BPSC)'
        : /\bbssc\b/.test(t)
          ? 'Bihar Staff Selection Commission (BSSC)'
          : /\brpsc\b/.test(t)
            ? 'Rajasthan Public Service Commission (RPSC)'
            : /\brsmssb\b|\brssb\b/.test(t)
              ? 'Rajasthan Staff Selection Board (RSSB)'
              : /\bmppsc\b|\bmpesb\b/.test(t)
                ? 'Madhya Pradesh Recruitment Board'
                : /\bhssc\b|\bhpsc\b/.test(t)
                  ? 'Haryana Recruitment Commission'
                  : /\bhigh court\b/.test(t)
                    ? `${state === 'All India' ? 'High' : `${state} High`} Court Recruitment`
                    : state !== 'All India'
                      ? `${state} State Recruitment Commission`
                      : 'Government of India Recruitment Board';

  const fallbackUrl = /\buppsc\b/.test(t)
    ? 'https://uppsc.up.nic.in/'
    : /\bupsssc\b/.test(t)
      ? 'https://upsssc.gov.in/'
      : /\bbpsc\b/.test(t)
        ? 'https://bpsc.bihar.gov.in/'
        : /\brpsc\b/.test(t)
          ? 'https://rpsc.rajasthan.gov.in/'
          : /\brssb\b|\brsmssb\b/.test(t)
            ? 'https://rssb.rajasthan.gov.in/'
            : 'https://www.india.gov.in/';

  return {
    category: 'State PSC',
    organization: org,
    state,
    fallbackUrl,
  };
}

function inferState(title: string): string {
  const t = title.toLowerCase();
  if (/\bup\b|uttar pradesh|uppsc|upsssc|uppbpb|allahabad/.test(t)) return 'Uttar Pradesh';
  if (/\bbihar\b|bpsc|bssc|csbc|bpssc|patna/.test(t)) return 'Bihar';
  if (/\brajasthan\b|rpsc|rsmssb|rssb|reet/.test(t)) return 'Rajasthan';
  if (/\bmaharashtra\b|mpsc|mumbai/.test(t)) return 'Maharashtra';
  if (/\bmp\b|madhya pradesh|mppsc|mpesb/.test(t)) return 'Madhya Pradesh';
  if (/\bdelhi\b|dsssb/.test(t)) return 'Delhi';
  if (/\bharyana\b|hssc|hpsc|htet/.test(t)) return 'Haryana';
  if (/\bgujarat\b|gpsc|gsssb/.test(t)) return 'Gujarat';
  if (/\bwest bengal\b|wbpsc|wbcs/.test(t)) return 'West Bengal';
  if (/\btamil nadu\b|tnpsc/.test(t)) return 'Tamil Nadu';
  if (/\bkarnataka\b|kpsc/.test(t)) return 'Karnataka';
  return 'All India';
}

function inferQualification(text: string): QualificationLevel {
  const t = text.toLowerCase();
  if (/\bb\.?ed\b|\bctet\b|\btet\b|\btgt\b|\bpgt\b|\bprt\b/.test(t)) return 'B.Ed / TET';
  if (/\bb\.?tech\b|\bb\.?e\.?\b|\bengineering degree\b/.test(t)) return 'B.Tech / BE';
  if (/\bpost graduate\b|\bmaster\b|\bm\.?sc\b|\bm\.?a\.?\b|\bmba\b|\bphd\b|\bnet\b/.test(t)) {
    return 'Post Graduate';
  }
  if (/\bdiploma\b|\biti\b|\bapprentice\b|\bpolytechnic\b/.test(t)) return 'Diploma / ITI';
  if (/\b10th\b|\bmatric\b|\bhigh school\b|\bgroup d\b|\bmts\b/.test(t)) return '10th Pass';
  if (/\b12th\b|\b10\+2\b|\bintermediate\b|\bchsl\b|\bconstable\b|\bnda\b/.test(t)) {
    return '12th Pass';
  }
  return 'Graduate';
}

function inferSectionFromTitleOrCats(title: string, wpCats: number[]): PostSection {
  const t = title.toLowerCase();
  if (wpCats.includes(6) || /\bresult\b|\bmerit list\b|\bscore card\b|\bscorecard\b|\bcutoff\b|\bcut off\b/.test(t)) {
    return 'result';
  }
  if (wpCats.includes(3) || /\badmit card\b|\bexam city\b|\bexam date\b|\bhall ticket\b|\bcall letter\b|\binterview letter\b/.test(t)) {
    return 'admit_card';
  }
  if (wpCats.includes(4) || /\banswer key\b|\bresponse sheet\b/.test(t)) {
    return 'answer_key';
  }
  if (wpCats.includes(10) || /\bsyllabus\b|\bexam pattern\b/.test(t)) {
    return 'syllabus';
  }
  if (wpCats.includes(2) || /\badmission\b|\bcounselling\b|\bcounseling\b|\bentrance\b|\bcuet\b|\bneet\b|\bjee\b|\bbed\b/.test(t)) {
    return 'admission';
  }
  return 'latest_job';
}

function inferStatus(section: PostSection, lastDateIso: string): PostStatus {
  if (section === 'result' || section === 'admit_card' || section === 'answer_key') {
    return 'released';
  }
  if (/^\d{4}-\d{2}-\d{2}$/.test(lastDateIso)) {
    const targetMs = new Date(`${lastDateIso}T23:59:59Z`).getTime();
    if (Number.isFinite(targetMs)) {
      const daysLeft = Math.ceil((targetMs - Date.now()) / 86_400_000);
      if (daysLeft >= 0 && daysLeft <= 10) return 'closing_soon';
    }
  }
  return 'active';
}

async function fetchWithTimeout(url: string, timeoutMs = REQUEST_TIMEOUT_MS): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      headers: BROWSER_HEADERS,
      redirect: 'follow',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Parses a Sarkari Result detail page to extract all official government URLs,
 * dates, vacancies, application fee, age limit, and important links table.
 */
async function hydratePostFromPage(
  sourceUrl: string,
  section: PostSection,
  modifiedKey: string
): Promise<HydratedDetails | null> {
  if (!isAllowedUpstreamSourceUrl(sourceUrl)) return null;

  try {
    const res = await fetchWithTimeout(sourceUrl, 9000);
    if (!res.ok) return null;
    const html = await res.text();
    if (!html || html.length < 500) return null;

    // Extract all official link rows from HTML tables
    const importantLinks: Array<{ label: string; url: string }> = [];
    const seenLinkUrls = new Set<string>();

    const trMatches = html.matchAll(/<tr[^>]*>([\s\S]*?)<\/tr>/gi);
    for (const trMatch of trMatches) {
      const trHtml = trMatch[1];
      const anchorMatches = [...trHtml.matchAll(/<a[^>]+href=["'](https?:\/\/[^"']+)["'][^>]*>([\s\S]*?)<\/a>/gi)];
      if (anchorMatches.length === 0) continue;

      const rowLabelRaw = stripTags(trHtml.replace(/<a[^>]*>[\s\S]*?<\/a>/gi, ' '))
        .replace(/[|:]+$/g, '')
        .trim();

      // Skip narrative instruction/prose paragraphs embedded in wrapper tables
      if (
        rowLabelRaw.length > 85 ||
        /interested candidates|can submit their|read the full|before applying|how to (apply|fill|download)|follow the steps|official website\s+through/i.test(
          rowLabelRaw
        )
      ) {
        continue;
      }

      for (const a of anchorMatches) {
        const safeUrl = sanitizeSafeExternalUrl(a[1]);
        if (!safeUrl) continue;
        const anchorText = stripTags(a[2]);
        if (
          anchorText.length > 70 ||
          /follow|join|telegram|whatsapp|youtube|instagram|facebook|twitter|download app/i.test(
            `${rowLabelRaw} ${anchorText}`
          )
        ) {
          continue;
        }
        const combinedLabel =
          rowLabelRaw && anchorText && !/^click here$/i.test(anchorText)
            ? `${rowLabelRaw} (${anchorText})`
            : rowLabelRaw || anchorText || 'Official Link';

        const dedupeKey = `${combinedLabel.toLowerCase()}|${safeUrl.toLowerCase()}`;
        if (!seenLinkUrls.has(dedupeKey)) {
          seenLinkUrls.add(dedupeKey);
          importantLinks.push({
            label: combinedLabel.slice(0, 90),
            url: safeUrl,
          });
        }
      }
    }

    // Pick prioritized official URLs from extracted table links
    const findLink = (pattern: RegExp) =>
      importantLinks.find((l) => pattern.test(l.label))?.url || '';

    const officialWebsite =
      findLink(/official\s*website|official\s*portal|home\s*page/i) || '';
    const notificationUrl =
      findLink(/notification|notice|advertisement|advt|brochure|press\s*note|syllabus/i) ||
      importantLinks.find((l) => /\.pdf(\?|$)/i.test(l.url))?.url ||
      '';
    const admitCardUrl =
      findLink(/admit\s*card|hall\s*ticket|call\s*letter|exam\s*city|interview\s*letter/i) || '';

    let applyUrl = '';
    if (section === 'result') {
      applyUrl =
        findLink(/final\s*result|download\s*result|check\s*result|result|merit\s*list|score\s*card/i) ||
        importantLinks[0]?.url ||
        officialWebsite;
    } else if (section === 'admit_card') {
      applyUrl = admitCardUrl || findLink(/exam\s*date|exam\s*city|admit/i) || importantLinks[0]?.url || officialWebsite;
    } else if (section === 'answer_key') {
      applyUrl =
        findLink(/answer\s*key|response\s*sheet|objection/i) ||
        importantLinks[0]?.url ||
        officialWebsite;
    } else if (section === 'syllabus') {
      applyUrl =
        findLink(/syllabus|exam\s*pattern/i) || notificationUrl || importantLinks[0]?.url || officialWebsite;
    } else {
      applyUrl =
        findLink(/apply\s*online|registration|candidate\s*login|online\s*form/i) ||
        importantLinks[0]?.url ||
        officialWebsite;
    }

    // Parse structured text fields cleanly
    const plain = stripTags(html);

    const extractAfter = (regex: RegExp, maxLen: number): string => {
      const m = plain.match(regex);
      return m && m[1] ? m[1].trim().slice(0, maxLen) : '';
    };

    const startDateRaw = extractAfter(
      /(?:Online\s*Apply\s*Start\s*Date|Application\s*Begin|Start\s*Date)\s*[:–-]\s*([0-9A-Za-z ,/-]{4,30})/i,
      32
    );
    const lastDateRaw = extractAfter(
      /(?:Online\s*Apply\s*Last\s*Date|Last\s*Date\s*for\s*Apply\s*Online|Last\s*Date)\s*[:–-]\s*([0-9A-Za-z ,/-]{4,30})/i,
      32
    );
    const examDateRaw = extractAfter(
      /(?:Exam\s*Date|CBT\s*Exam\s*Date|Written\s*Exam\s*Date)\s*[:–-]\s*([0-9A-Za-z ,–-]{4,48})/i,
      55
    );
    const admitDateRaw = extractAfter(
      /(?:Admit\s*Card(?:\s*Available)?|Admit\s*Card\s*Date)\s*[:–-]\s*([0-9A-Za-z ,–-]{4,48})/i,
      55
    );

    const vacancyMatch = plain.match(
      /(?:Total\s*(?:Post|Posts|Vacancy|Vacancies)|Vacancy\s*Details\s*Total)\s*[:–-]?\s*([0-9,]{1,9})\s*(?:Post|Posts|Vacanc)?/i
    );
    const vacancies = vacancyMatch
      ? Math.min(10_000_000, parseInt(vacancyMatch[1].replace(/,/g, ''), 10) || 0)
      : 0;

    const minAge = extractAfter(/Minimum\s*Age\s*[:–-]\s*([0-9]{2}\s*Years?)/i, 20);
    const maxAge = extractAfter(/Maximum\s*Age\s*[:–-]\s*([0-9]{2}\s*Years?)/i, 20);
    const ageLimit =
      minAge && maxAge
        ? `${minAge} – ${maxAge}`
        : extractAfter(/Age\s*Limit\s*[:–-]\s*([0-9A-Za-z –-]{4,45})/i, 60) || 'As per official notification';

    const feeSnippet = extractAfter(
      /Application\s*Fee\s*[:–-]?\s*([^]{10,140}?)(?:Payment\s*Mode|Age\s*Limit|Important\s*Dates|Total\s*Post)/i,
      140
    );
    const applicationFee = feeSnippet
      ? feeSnippet.replace(/\s+/g, ' ').slice(0, 140)
      : 'Check official notification';

    const qualificationText = extractAfter(
      /(?:Eligibility|Qualification|Educational\s*Qualification)\s*[:–-]?\s*([^]{10,200}?)(?:Important\s*Links|How\s*to|Selection|Mode\s*of)/i,
      200
    );

    const summarySnippet = extractAfter(
      /(?:Short\s*Information|Brief\s*Information)\s*[:–-]?\s*([^]{20,320})/i,
      280
    )
      .replace(/https?:\/\/(?:www\.)?sarkariresult\.com(?:\.cm)?\/?/gi, '')
      .replace(/\bSarkari\s*Result(?:\.Com|\.com\.cm)?\b/gi, 'Indian Stats')
      .replace(/\s+/g, ' ')
      .trim();

    return {
      modifiedKey,
      applyUrl,
      admitCardUrl,
      notificationUrl,
      officialWebsite: officialWebsite || applyUrl,
      importantLinks: importantLinks.slice(0, 12),
      startDate: parseIndianDateToIso(startDateRaw),
      lastDate: parseIndianDateToIso(lastDateRaw),
      examDate: examDateRaw.replace(/\s+/g, ' ').trim(),
      admitCardDate: admitDateRaw.replace(/\s+/g, ' ').trim(),
      vacancies,
      ageLimit,
      applicationFee,
      qualification: qualificationText ? inferQualification(qualificationText) : null,
      organization: '',
      summary: summarySnippet,
    };
  } catch {
    return null;
  }
}

/**
 * Fetches live site:sarkariresult.com updates from Google News RSS to catch any
 * breaking SarkariResult.Com item not yet present in the primary feed.
 */
async function fetchSarkariResultRssSupplemental(): Promise<
  Array<{ title: string; pubMs: number }>
> {
  try {
    const res = await fetchWithTimeout(
      'https://news.google.com/rss/search?q=site:sarkariresult.com&hl=en-IN&gl=IN&ceid=IN:en',
      8000
    );
    if (!res.ok) return [];
    const xml = await res.text();
    const items: Array<{ title: string; pubMs: number }> = [];
    const itemMatches = xml.matchAll(/<item>([\s\S]*?)<\/item>/gi);
    for (const match of itemMatches) {
      const block = match[1];
      const titleMatch = block.match(/<title>([\s\S]*?)<\/title>/i);
      const dateMatch = block.match(/<pubDate>([\s\S]*?)<\/pubDate>/i);
      if (!titleMatch) continue;
      const cleanTitle = decodeHtmlEntities(titleMatch[1])
        .replace(/\s*[-–|]\s*Sarkari\s*Result(?:\.Com)?\s*$/i, '')
        .trim();
      if (!cleanTitle || cleanTitle.length < 8) continue;
      const pubMs = dateMatch ? Date.parse(dateMatch[1]) : Date.now();
      items.push({
        title: cleanTitle,
        pubMs: Number.isFinite(pubMs) ? pubMs : Date.now(),
      });
      if (items.length >= 25) break;
    }
    return items;
  } catch {
    return [];
  }
}

class SarkariLiveSyncService {
  private posts: SarkariPost[] = [];
  private notifications: LiveNotification[] = [];
  private hydrationCache = new Map<string, HydratedDetails>();
  private knownSignatures = new Map<string, string>();
  private hasInitialSync = false;
  private syncing = false;
  private lastSyncedAt = 0;
  private lastManualTriggerAt = 0;
  private sourceLabel = 'Indian Stats Live Sync';
  private timer: ReturnType<typeof setInterval> | null = null;
  private activePromise: Promise<LiveSyncPayload> | null = null;

  public startBackgroundScheduler(): void {
    if (this.timer) return;
    // Initial warm sync immediately on boot
    void this.syncNow(false);
    // Automatic periodic sync every 5 minutes
    this.timer = setInterval(() => {
      void this.syncNow(false);
    }, SYNC_INTERVAL_MS);
    if (typeof this.timer.unref === 'function') {
      this.timer.unref();
    }
  }

  public getSnapshot(): LiveSyncPayload {
    const hydratedCount = this.posts.filter(
      (p) => (p.importantLinks && p.importantLinks.length > 0) || Boolean(p.notificationUrl)
    ).length;
    return {
      posts: this.posts,
      notifications: this.notifications,
      lastSyncedAt: this.lastSyncedAt,
      nextSyncAt: this.lastSyncedAt ? this.lastSyncedAt + SYNC_INTERVAL_MS : Date.now() + SYNC_INTERVAL_MS,
      syncIntervalMs: SYNC_INTERVAL_MS,
      sourceLabel: this.sourceLabel,
      totalSynced: this.posts.length,
      hydratedCount,
      syncing: this.syncing,
    };
  }

  public async ensureFreshSnapshot(): Promise<LiveSyncPayload> {
    if (this.posts.length === 0 || Date.now() - this.lastSyncedAt > SYNC_INTERVAL_MS) {
      return this.syncNow(false);
    }
    return this.getSnapshot();
  }

  public async syncNow(manual = false): Promise<LiveSyncPayload> {
    if (this.activePromise) {
      return this.activePromise;
    }
    if (manual && Date.now() - this.lastManualTriggerAt < MIN_MANUAL_REFRESH_GAP_MS && this.posts.length > 0) {
      return this.getSnapshot();
    }
    if (manual) {
      this.lastManualTriggerAt = Date.now();
    }

    this.activePromise = this.runSyncCycle().finally(() => {
      this.activePromise = null;
    });
    return this.activePromise;
  }

  public async hydrateSinglePostById(postId: string): Promise<SarkariPost | null> {
    const idx = this.posts.findIndex((p) => p.id === postId);
    if (idx === -1) return null;
    const post = this.posts[idx];
    if (!post.sourcePageUrl || !isAllowedUpstreamSourceUrl(post.sourcePageUrl)) {
      return post;
    }

    const cacheKey = `${post.id}|${post.updatedAtMs}`;
    const existing = this.hydrationCache.get(cacheKey);
    const details =
      existing ?? (await hydratePostFromPage(post.sourcePageUrl, post.section, cacheKey));
    if (!details) return post;

    this.hydrationCache.set(cacheKey, details);
    const merged = this.applyHydrationToPost(post, details);
    this.posts[idx] = merged;
    return merged;
  }

  private applyHydrationToPost(post: SarkariPost, details: HydratedDetails): SarkariPost {
    const nextApply = details.applyUrl || post.applyUrl;
    const isGenericFallback = (url: string) =>
      !url || /^https:\/\/(www\.)?india\.gov\.in\/?$/i.test(url.trim());
    const nextAdmit =
      details.admitCardUrl ||
      (post.section === 'admit_card' && !isGenericFallback(nextApply)
        ? nextApply
        : isGenericFallback(post.admitCardUrl)
          ? ''
          : post.admitCardUrl);
    const nextNotif = details.notificationUrl || post.notificationUrl;
    const nextOfficial =
      details.officialWebsite ||
      (isGenericFallback(post.officialWebsite) && !isGenericFallback(nextApply)
        ? nextApply
        : post.officialWebsite);
    const nextLastDate = details.lastDate || post.lastDate;
    return {
      ...post,
      applyUrl: nextApply,
      admitCardUrl: nextAdmit,
      notificationUrl: nextNotif,
      officialWebsite: nextOfficial,
      importantLinks: details.importantLinks.length > 0 ? details.importantLinks : post.importantLinks,
      startDate: details.startDate || post.startDate,
      lastDate: nextLastDate,
      examDate: details.examDate || post.examDate,
      admitCardDate: details.admitCardDate || post.admitCardDate,
      vacancies: details.vacancies > 0 ? details.vacancies : post.vacancies,
      ageLimit: details.ageLimit || post.ageLimit,
      applicationFee: details.applicationFee || post.applicationFee,
      qualification: details.qualification || post.qualification,
      status: inferStatus(post.section, nextLastDate),
      summary: details.summary || post.summary,
      summaryHi: details.summary || post.summaryHi,
    };
  }

  private async runSyncCycle(): Promise<LiveSyncPayload> {
    this.syncing = true;
    try {
      const postMap = new Map<string, { post: SarkariPost; modifiedKey: string; priority: number }>();

      // 1. Fetch live structured updates across all 6 Sarkari Result categories in parallel
      const categoryResults = await Promise.allSettled(
        WP_CATEGORY_MAP.map(async (cat) => {
          const url = `https://sarkariresult.com.cm/wp-json/wp/v2/posts?categories=${cat.id}&per_page=${cat.perPage}&orderby=modified&order=desc`;
          const res = await fetchWithTimeout(url, REQUEST_TIMEOUT_MS);
          if (!res.ok) return [];
          const rawList = (await res.json()) as WpPostRaw[];
          return rawList.map((raw, idx) => ({ raw, section: cat.section, rank: idx }));
        })
      );

      for (const result of categoryResults) {
        if (result.status !== 'fulfilled') continue;
        for (const { raw, section, rank } of result.value) {
          const cleanTitle = decodeHtmlEntities(raw.title?.rendered || '').slice(0, 180);
          if (
            !cleanTitle ||
            cleanTitle.length < 5 ||
            /sarkari\s*result|sarkariresult\.com/i.test(cleanTitle)
          ) {
            continue;
          }

          const slugClean = (raw.slug || `sr_${raw.id}`).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 52);
          const id = `sr_live_${slugClean}`;
          const modifiedIso = raw.modified_gmt || raw.modified || raw.date_gmt || raw.date || '';
          const createdIso = raw.date_gmt || raw.date || modifiedIso;
          const updatedAtMs = Number.isFinite(Date.parse(modifiedIso))
            ? Date.parse(modifiedIso)
            : Date.now();
          const createdAtMs = Number.isFinite(Date.parse(createdIso))
            ? Date.parse(createdIso)
            : updatedAtMs;
          const modifiedKey = `${id}|${updatedAtMs}`;

          const inferred = inferCategoryAndBoard(cleanTitle);
          const effectiveSection = inferSectionFromTitleOrCats(
            cleanTitle,
            Array.isArray(raw.categories) ? raw.categories : []
          );
          const finalSection = rank < 15 ? section : effectiveSection;

          const sourcePageUrl = raw.link && isAllowedUpstreamSourceUrl(raw.link) ? raw.link : '';

          const basePost: SarkariPost = {
            id,
            title: cleanTitle,
            titleHi: cleanTitle,
            titleMr: cleanTitle,
            organization: inferred.organization,
            section: finalSection,
            category: inferred.category,
            state: inferred.state,
            qualification: inferQualification(cleanTitle),
            vacancies: 0,
            ageLimit: 'As per official notification',
            applicationFee: 'Check official notification',
            salaryRange: '',
            startDate: '',
            lastDate: '',
            examDate: 'As per schedule',
            admitCardDate: 'Before Exam',
            applyUrl: inferred.fallbackUrl,
            admitCardUrl: finalSection === 'admit_card' ? inferred.fallbackUrl : '',
            notificationUrl: '',
            officialWebsite: inferred.fallbackUrl,
            summary: `${inferred.organization} — Live synced update for ${cleanTitle}. Open official links below to apply or download.`,
            summaryHi: `${inferred.organization} — ${cleanTitle} का लाइव अपडेट। आधिकारिक लिंक नीचे देखें।`,
            isNew: Date.now() - updatedAtMs < 5 * 86_400_000,
            isFeatured: rank < 3,
            isPublic: true,
            status: inferStatus(finalSection, ''),
            viewCount: 0,
            createdBy: 'sarkari_auto_sync',
            createdAtMs,
            updatedAtMs,
            source: 'live_sync',
            sourcePageUrl,
            importantLinks: [],
          };

          const existing = postMap.get(id);
          if (!existing || updatedAtMs > existing.post.updatedAtMs) {
            postMap.set(id, { post: basePost, modifiedKey, priority: rank });
          }
        }
      }

      // 2. Hydrate top fresh/changed posts (extract real .gov.in Apply/Result/Admit/PDF links & dates)
      const allEntries = Array.from(postMap.values()).sort(
        (a, b) => b.post.updatedAtMs - a.post.updatedAtMs
      );

      // Apply cached hydration immediately for unchanged posts
      const needsHydration: Array<{ post: SarkariPost; modifiedKey: string }> = [];
      for (const entry of allEntries) {
        const cached = this.hydrationCache.get(entry.modifiedKey);
        if (cached) {
          entry.post = this.applyHydrationToPost(entry.post, cached);
        } else if (entry.post.sourcePageUrl && needsHydration.length < 36) {
          needsHydration.push(entry);
        }
      }

      // Hydrate up to 36 newest/changed posts in parallel batches of 6
      const BATCH_SIZE = 6;
      for (let i = 0; i < needsHydration.length; i += BATCH_SIZE) {
        const chunk = needsHydration.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
          chunk.map(async (entry) => {
            if (!entry.post.sourcePageUrl) return;
            const details = await hydratePostFromPage(
              entry.post.sourcePageUrl,
              entry.post.section,
              entry.modifiedKey
            );
            if (details) {
              this.hydrationCache.set(entry.modifiedKey, details);
              entry.post = this.applyHydrationToPost(entry.post, details);
            }
          })
        );
      }

      // Keep hydration cache bounded
      if (this.hydrationCache.size > 300) {
        const keys = Array.from(this.hydrationCache.keys());
        for (const k of keys.slice(0, keys.length - 250)) {
          this.hydrationCache.delete(k);
        }
      }

      // 3. Cross-check live site:sarkariresult.com RSS feed for any breaking headline not yet listed
      const rssItems = await fetchSarkariResultRssSupplemental();
      const normalizedTitleSet = new Set(
        allEntries.map((e) => e.post.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim())
      );

      const finalPosts: SarkariPost[] = allEntries.map((e) => e.post);
      for (const rss of rssItems) {
        if (/sarkari\s*result|sarkariresult\.com/i.test(rss.title)) continue;
        const norm = rss.title.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        const prefix = norm.slice(0, 28);
        const alreadyPresent =
          normalizedTitleSet.has(norm) ||
          Array.from(normalizedTitleSet).some((t) => t.includes(prefix) || prefix.includes(t.slice(0, 28)));
        if (alreadyPresent) continue;
        normalizedTitleSet.add(norm);

        const inferred = inferCategoryAndBoard(rss.title);
        const section = inferSectionFromTitleOrCats(rss.title, []);
        const slug = norm.replace(/\s+/g, '_').slice(0, 44);
        finalPosts.push({
          id: `sr_rss_${slug}`,
          title: rss.title.slice(0, 180),
          titleHi: rss.title.slice(0, 180),
          titleMr: rss.title.slice(0, 180),
          organization: inferred.organization,
          section,
          category: inferred.category,
          state: inferred.state,
          qualification: inferQualification(rss.title),
          vacancies: 0,
          ageLimit: 'As per official notification',
          applicationFee: 'Check official notification',
          salaryRange: '',
          startDate: '',
          lastDate: '',
          examDate: 'As per schedule',
          admitCardDate: 'Before Exam',
          applyUrl: inferred.fallbackUrl,
          admitCardUrl: section === 'admit_card' ? inferred.fallbackUrl : '',
          notificationUrl: '',
          officialWebsite: inferred.fallbackUrl,
          summary: `${inferred.organization} — Live synced official notice for ${rss.title}.`,
          summaryHi: `${inferred.organization} — ${rss.title} का नवीनतम लाइव अपडेट।`,
          isNew: Date.now() - rss.pubMs < 5 * 86_400_000,
          isFeatured: false,
          isPublic: true,
          status: inferStatus(section, ''),
          viewCount: 0,
          createdBy: 'sarkari_auto_sync',
          createdAtMs: rss.pubMs,
          updatedAtMs: rss.pubMs,
          source: 'live_sync',
          importantLinks: [],
        });
      }

      if (finalPosts.length > 0) {
        finalPosts.sort((a, b) => b.updatedAtMs - a.updatedAtMs);
        const boundedPosts = finalPosts.slice(0, 140);

        // Detect newly published or link-updated posts since previous cycle
        const freshNotifs: LiveNotification[] = [];
        for (const p of boundedPosts) {
          const sig = `${p.updatedAtMs}|${p.applyUrl}|${p.admitCardUrl}|${p.notificationUrl}|${p.importantLinks?.length || 0}`;
          const prevSig = this.knownSignatures.get(p.id);

          if (this.hasInitialSync && prevSig !== sig) {
            const notifType: LiveNotification['type'] =
              p.section === 'result'
                ? 'result'
                : p.section === 'admit_card'
                  ? 'admit_card'
                  : p.section === 'answer_key'
                    ? 'answer_key'
                    : 'job';

            freshNotifs.push({
              id: `autosync_${p.id.slice(0, 32)}_${Date.now().toString().slice(-6)}`,
              postId: p.id,
              title: prevSig ? `Link Updated: ${p.title}` : `New Update: ${p.title}`,
              titleHi: prevSig ? `लिंक अपडेट: ${p.title}` : `नया अपडेट: ${p.title}`,
              message: `${p.organization} — Automatically updated on Indian Stats live board.`,
              messageHi: `${p.organization} — Indian Stats लाइव बोर्ड पर स्वतः अपडेट किया गया।`,
              type: notifType,
              priority: 'high',
              isPublic: true,
              createdBy: 'sarkari_auto_sync',
              createdAtMs: Date.now(),
            });
          }
          this.knownSignatures.set(p.id, sig);
        }

        // On first boot, populate top 6 freshest synced notices into the live alerts stream
        if (!this.hasInitialSync) {
          for (const p of boundedPosts.slice(0, 6)) {
            const notifType: LiveNotification['type'] =
              p.section === 'result'
                ? 'result'
                : p.section === 'admit_card'
                  ? 'admit_card'
                  : p.section === 'answer_key'
                    ? 'answer_key'
                    : 'job';

            freshNotifs.push({
              id: `autosync_init_${p.id.slice(0, 36)}`,
              postId: p.id,
              title: p.title,
              titleHi: p.title,
              message: `${p.organization} — Auto-synced live official link ready${p.lastDate ? ` · Last Date: ${p.lastDate}` : ''}.`,
              messageHi: `${p.organization} — आधिकारिक लाइव लिंक उपलब्ध${p.lastDate ? ` · अंतिम तिथि: ${p.lastDate}` : ''}।`,
              type: notifType,
              priority: 'normal',
              isPublic: true,
              createdBy: 'sarkari_auto_sync',
              createdAtMs: p.updatedAtMs,
            });
          }
          this.hasInitialSync = true;
        }

        if (freshNotifs.length > 0) {
          this.notifications = [...freshNotifs, ...this.notifications].slice(0, 40);
        }

        this.posts = boundedPosts;
        this.lastSyncedAt = Date.now();
        this.sourceLabel = 'Indian Stats Live Auto-Sync';
      }
    } catch (error) {
      console.error('SarkariResult live sync error:', error);
    } finally {
      this.syncing = false;
    }

    return this.getSnapshot();
  }
}

export const sarkariSyncService = new SarkariLiveSyncService();
