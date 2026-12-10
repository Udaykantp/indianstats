import { SarkariPost } from '../types/portal';

/**
 * Normalizes and repairs legacy, moved, or dead Indian government recruitment URLs
 * so both freshly seeded catalog entries and existing Firestore/cached posts always
 * open working official portals.
 */

const DEAD_OR_MOVED_URL_MAP: Array<{ match: RegExp; replacement: string }> = [
  // Punjab & Sind Bank migrated to RBI .bank.in domain (old .co.in returns ENOTFOUND)
  {
    match: /^https?:\/\/(www\.)?punjabandsindbank\.co\.in(\/.*)?$/i,
    replacement: 'https://punjabandsind.bank.in/',
  },
  // AFCAT moved candidate portal from afcat.cdac.in (ENOTFOUND) to afcat.edcil.co.in
  {
    match: /^https?:\/\/(www\.)?afcat\.cdac\.in(\/.*)?$/i,
    replacement: 'https://afcat.edcil.co.in/',
  },
  // BPSC migrated from bpsc.bih.nic.in to bpsc.bihar.gov.in
  {
    match: /^https?:\/\/(www\.)?bpsc\.bih\.nic\.in(\/.*)?$/i,
    replacement: 'https://bpsc.bihar.gov.in/',
  },
  // UPSC removed old /examinations/active-exams and /revised-syllabus-scheme paths (404)
  {
    match: /^https?:\/\/(www\.)?upsc\.gov\.in\/examinations\/(active-exams|revised-syllabus-scheme)\/?$/i,
    replacement: 'https://www.upsc.gov.in/',
  },
  // MPSC online portal blocks direct landing (403); mpsc.gov.in is 200 OK with direct portal link
  {
    match: /^https?:\/\/(www\.)?mpsconline\.gov\.in(\/.*)?$/i,
    replacement: 'https://mpsc.gov.in/',
  },
  // DRDO CEPTAM old path -> official DRDO portal
  {
    match: /^https?:\/\/(www\.)?drdo\.gov\.in\/ceptam-notice-board\/?$/i,
    replacement: 'https://www.drdo.gov.in/drdo/',
  },
  // RRB Apply root returns 404 without SPA route -> RRB Chandigarh official board hub
  {
    match: /^https?:\/\/(www\.)?rrbapply\.gov\.in\/?$/i,
    replacement: 'https://www.rrbcdg.gov.in/',
  },
  // UPESSC main domain frequently times out -> active UPESSC official application portal
  {
    match: /^https?:\/\/(www\.)?upessc\.up\.gov\.in(\/.*)?$/i,
    replacement: 'https://apply.upessc.org/',
  },
  // Bare ibps.in fails TLS handshake -> www.ibps.in works cleanly
  {
    match: /^https?:\/\/ibps\.in(\/.*)?$/i,
    replacement: 'https://www.ibps.in/',
  },
];

const PRIVATE_OR_LOCAL_HOST_REGEX =
  /^(localhost|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[0-1])\.\d+\.\d+|0\.0\.0\.0|\[::1\])$/i;

const OFFICIAL_GOV_DOMAIN_REGEX =
  /\.(gov\.in|nic\.in|ac\.in|res\.in|edu\.in|bank\.in|org\.in)$/i;

export interface ExtractedPostUrl {
  url: string;
  host: string;
  sourceLabel: string;
  isPrimary: boolean;
}

export interface UrlValidationResult {
  valid: boolean;
  normalizedUrl: string;
  host: string;
  isHttps: boolean;
  isOfficialDomain: boolean;
  reason?: string;
}

export interface QuickApplyValidationOutcome {
  status: 'verified' | 'fallback_verified' | 'slow_valid' | 'invalid';
  targetUrl: string;
  host: string;
  sourceLabel: string;
  isHttps: boolean;
  isOfficialDomain: boolean;
  fallbackCandidate: ExtractedPostUrl | null;
  allCandidates: ExtractedPostUrl[];
  message: string;
}

export function resolveOfficialUrl(rawUrl: string | undefined | null, fallback = ''): string {
  const trimmed = (rawUrl ?? '').trim();
  if (!trimmed) return fallback;

  let candidate = trimmed;
  if (!/^https?:\/\//i.test(candidate)) {
    if (/^[a-z0-9.-]+\.[a-z]{2,}(\/.*)?$/i.test(candidate)) {
      candidate = `https://${candidate}`;
    } else {
      return fallback;
    }
  }

  for (const rule of DEAD_OR_MOVED_URL_MAP) {
    if (rule.match.test(candidate)) {
      return rule.replacement;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return fallback;
    }
    return parsed.toString();
  } catch {
    return fallback;
  }
}

export function getDisplayHost(rawUrl: string | undefined | null): string {
  const resolved = resolveOfficialUrl(rawUrl);
  if (!resolved) return '';
  try {
    return new URL(resolved).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
}

/**
 * Strictly validates a candidate URL's protocol, syntax, and hostname safety.
 */
export function validateTargetUrl(rawUrl: string | undefined | null): UrlValidationResult {
  const resolved = resolveOfficialUrl(rawUrl, '');
  if (!resolved) {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      isHttps: false,
      isOfficialDomain: false,
      reason: 'Missing or unsupported link format.',
    };
  }

  try {
    const parsed = new URL(resolved);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
      return {
        valid: false,
        normalizedUrl: '',
        host: '',
        isHttps: false,
        isOfficialDomain: false,
        reason: 'Only secure HTTP/HTTPS links are permitted.',
      };
    }

    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || !hostname.includes('.') || PRIVATE_OR_LOCAL_HOST_REGEX.test(hostname)) {
      return {
        valid: false,
        normalizedUrl: '',
        host: '',
        isHttps: false,
        isOfficialDomain: false,
        reason: 'Invalid or non-public destination domain.',
      };
    }

    const cleanHost = hostname.replace(/^www\./, '');
    return {
      valid: true,
      normalizedUrl: parsed.toString(),
      host: cleanHost,
      isHttps: parsed.protocol === 'https:',
      isOfficialDomain: OFFICIAL_GOV_DOMAIN_REGEX.test(cleanHost),
    };
  } catch {
    return {
      valid: false,
      normalizedUrl: '',
      host: '',
      isHttps: false,
      isOfficialDomain: false,
      reason: 'Malformed destination URL.',
    };
  }
}

/**
 * Extracts and deduplicates all valid candidate official URLs for a SarkariPost
 * in section-aware priority order.
 */
export function extractCandidateApplyUrls(post: SarkariPost): ExtractedPostUrl[] {
  const orderedRaw: Array<{ raw: string | undefined; label: string }> =
    post.section === 'admit_card'
      ? [
          { raw: post.admitCardUrl, label: 'Admit Card Portal' },
          { raw: post.applyUrl, label: 'Direct Portal Link' },
          { raw: post.officialWebsite, label: 'Official Board Website' },
          { raw: post.notificationUrl, label: 'Official Notice Page' },
        ]
      : [
          { raw: post.applyUrl, label: 'Direct Application Portal' },
          { raw: post.officialWebsite, label: 'Official Board Website' },
          { raw: post.notificationUrl, label: 'Official Notice Page' },
          { raw: post.admitCardUrl, label: 'Candidate Login Portal' },
        ];

  const seen = new Set<string>();
  const extracted: ExtractedPostUrl[] = [];

  for (const item of orderedRaw) {
    const check = validateTargetUrl(item.raw);
    if (!check.valid) continue;
    const dedupeKey = check.normalizedUrl.replace(/\/+$/, '').toLowerCase();
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    extracted.push({
      url: check.normalizedUrl,
      host: check.host,
      sourceLabel: item.label,
      isPrimary: extracted.length === 0,
    });
  }

  return extracted;
}

/**
 * Performs a lightweight client-side reachability check using no-cors fetch.
 * Resolves to 'reachable' when DNS + TLS + server respond, 'timeout' if the
 * government server is slow, or 'unreachable' if DNS/TLS/connection fails.
 */
async function probeUrlReachability(
  url: string,
  timeoutMs = 3500
): Promise<'reachable' | 'timeout' | 'unreachable'> {
  if (typeof fetch !== 'function') return 'reachable';
  const controller = new AbortController();
  const timer = globalThis.setTimeout(() => controller.abort(), timeoutMs);

  try {
    await fetch(url, {
      method: 'GET',
      mode: 'no-cors',
      cache: 'no-store',
      redirect: 'follow',
      signal: controller.signal,
    });
    globalThis.clearTimeout(timer);
    return 'reachable';
  } catch (err) {
    globalThis.clearTimeout(timer);
    if (err instanceof DOMException && err.name === 'AbortError') {
      return 'timeout';
    }
    return 'unreachable';
  }
}

/**
 * Extracts, validates, and probes a post's application URL before navigation.
 * Automatically falls back to the next valid official URL if the primary fails.
 */
export async function validateQuickApplyTarget(
  post: SarkariPost
): Promise<QuickApplyValidationOutcome> {
  const candidates = extractCandidateApplyUrls(post);

  if (candidates.length === 0) {
    return {
      status: 'invalid',
      targetUrl: '',
      host: '',
      sourceLabel: '',
      isHttps: false,
      isOfficialDomain: false,
      fallbackCandidate: null,
      allCandidates: [],
      message: 'No valid official HTTPS link is attached to this notice yet.',
    };
  }

  const primary = candidates[0];
  const fallback = candidates.length > 1 ? candidates[1] : null;
  const primaryValidation = validateTargetUrl(primary.url);

  // If browser reports offline, skip live probe and return syntax-verified URL
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return {
      status: 'slow_valid',
      targetUrl: primary.url,
      host: primary.host,
      sourceLabel: primary.sourceLabel,
      isHttps: primaryValidation.isHttps,
      isOfficialDomain: primaryValidation.isOfficialDomain,
      fallbackCandidate: fallback,
      allCandidates: candidates,
      message: 'URL format verified offline. Reconnect to open the official portal.',
    };
  }

  const primaryProbe = await probeUrlReachability(primary.url, 3200);
  if (primaryProbe === 'reachable') {
    return {
      status: 'verified',
      targetUrl: primary.url,
      host: primary.host,
      sourceLabel: primary.sourceLabel,
      isHttps: primaryValidation.isHttps,
      isOfficialDomain: primaryValidation.isOfficialDomain,
      fallbackCandidate: fallback,
      allCandidates: candidates,
      message: 'Official application portal verified and ready to open.',
    };
  }

  // Primary failed or timed out — test alternate extracted candidates if available
  for (let i = 1; i < candidates.length; i++) {
    const alt = candidates[i];
    const altProbe = await probeUrlReachability(alt.url, 2800);
    if (altProbe === 'reachable') {
      const altValidation = validateTargetUrl(alt.url);
      return {
        status: 'fallback_verified',
        targetUrl: alt.url,
        host: alt.host,
        sourceLabel: alt.sourceLabel,
        isHttps: altValidation.isHttps,
        isOfficialDomain: altValidation.isOfficialDomain,
        fallbackCandidate: primary,
        allCandidates: candidates,
        message: `Primary link was unresponsive; switched to verified ${alt.sourceLabel.toLowerCase()}.`,
      };
    }
  }

  // Government portals often block/throttle cross-origin probes even when live in a full tab
  if (primaryProbe === 'timeout' || primaryValidation.valid) {
    return {
      status: 'slow_valid',
      targetUrl: primary.url,
      host: primary.host,
      sourceLabel: primary.sourceLabel,
      isHttps: primaryValidation.isHttps,
      isOfficialDomain: primaryValidation.isOfficialDomain,
      fallbackCandidate: fallback,
      allCandidates: candidates,
      message:
        'Secure official URL validated. The government server responded slowly to preview check—open directly in a new tab.',
    };
  }

  return {
    status: 'invalid',
    targetUrl: '',
    host: '',
    sourceLabel: '',
    isHttps: false,
    isOfficialDomain: false,
    fallbackCandidate: null,
    allCandidates: candidates,
    message: 'Unable to reach a valid application portal for this notice.',
  };
}
