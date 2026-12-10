import { QualificationLevel, SarkariPost } from '../types/portal';

export type AgeRangePresetId =
  | 'all'
  | '18-21'
  | '22-25'
  | '26-30'
  | '31-35'
  | '36-60'
  | 'custom';

export interface AgeRangePreset {
  id: Exclude<AgeRangePresetId, 'custom'>;
  label: string;
  min: number | null;
  max: number | null;
}

export const AGE_RANGE_PRESETS: AgeRangePreset[] = [
  { id: 'all', label: 'Any Age', min: null, max: null },
  { id: '18-21', label: '18–21 yrs', min: 18, max: 21 },
  { id: '22-25', label: '22–25 yrs', min: 22, max: 25 },
  { id: '26-30', label: '26–30 yrs', min: 26, max: 30 },
  { id: '31-35', label: '31–35 yrs', min: 31, max: 35 },
  { id: '36-60', label: '36+ yrs', min: 36, max: 60 },
];

export const QUALIFICATION_DISPLAY_LABELS: Record<QualificationLevel, string> = {
  '10th Pass': '10th Pass',
  '12th Pass': '12th Pass',
  Graduate: 'Graduation',
  'Post Graduate': 'Post Graduation',
  'Diploma / ITI': 'Diploma / ITI',
  'B.Tech / BE': 'B.Tech / BE',
  'B.Ed / TET': 'B.Ed / TET',
};

/**
 * Cumulative Indian government exam qualification hierarchy:
 * Higher degrees are generally eligible for lower-tier recruitment exams too.
 */
export const ELIGIBILITY_QUALIFICATION_RANK: Record<QualificationLevel, QualificationLevel[]> = {
  '10th Pass': ['10th Pass'],
  '12th Pass': ['10th Pass', '12th Pass'],
  'Diploma / ITI': ['10th Pass', '12th Pass', 'Diploma / ITI'],
  Graduate: ['10th Pass', '12th Pass', 'Graduate'],
  'B.Tech / BE': ['10th Pass', '12th Pass', 'Graduate', 'B.Tech / BE'],
  'B.Ed / TET': ['10th Pass', '12th Pass', 'Graduate', 'B.Ed / TET'],
  'Post Graduate': ['10th Pass', '12th Pass', 'Graduate', 'Post Graduate'],
};

export interface ParsedAgeLimit {
  min: number | null;
  max: number | null;
  noUpperLimit: boolean;
  unspecified: boolean;
}

const VALID_MIN_AGE = 14;
const VALID_MAX_AGE = 65;

/**
 * Parses diverse Indian government recruitment age-limit strings such as:
 * - "18 – 32 Years (Relaxation as per rules)"
 * - "21 Years – 28 Years"
 * - "18 / 21 – 37 Years (Male) · 40 Years (Female)"
 * - "Born between 02 Jul 2008 – 01 Jul 2011"
 * - "JRF Max 30 Years · Assistant Professor: No Limit"
 * - "No Upper Age Limit"
 * - "As per official notification"
 */
export function parseAgeLimit(raw: string | undefined | null): ParsedAgeLimit {
  const text = (raw || '').trim();
  if (!text) {
    return { min: null, max: null, noUpperLimit: false, unspecified: true };
  }

  const lower = text.toLowerCase();

  // Explicit "no age limit" / "no upper age limit" / "no limit"
  if (
    /no\s+upper\s+age\s+limit|no\s+age\s+limit|:\s*no\s+limit\b/.test(lower) &&
    !/max\s+\d{2}/.test(lower)
  ) {
    return { min: 15, max: null, noUpperLimit: true, unspecified: false };
  }

  // Birth-date range format (e.g., "Born between 02 Jul 2008 – 01 Jul 2011")
  if (lower.includes('born between') || lower.includes('dob')) {
    const years = Array.from(text.matchAll(/\b(19[6-9]\d|20[0-2]\d)\b/g)).map((m) =>
      Number(m[1])
    );
    if (years.length >= 2) {
      const currentYear = new Date().getFullYear();
      const ages = years
        .map((y) => currentYear - y)
        .filter((a) => a >= VALID_MIN_AGE && a <= VALID_MAX_AGE);
      if (ages.length >= 2) {
        return {
          min: Math.min(...ages),
          max: Math.max(...ages),
          noUpperLimit: false,
          unspecified: false,
        };
      }
    }
  }

  // Strip calendar years (19xx / 20xx) and ordinal tokens like "12th" so they aren't parsed as ages
  const scrubbed = text
    .replace(/\b(?:19|20)\d{2}\b/g, ' ')
    .replace(/\b\d+(?:st|nd|rd|th)\b/gi, ' ');

  const hasPartialNoLimit = /no\s+(?:upper\s+)?(?:age\s+)?limit/i.test(lower);

  // Explicit "Max XX" without a minimum (e.g. "JRF Max 30 Years")
  const maxOnlyMatch = scrubbed.match(/\b(?:max(?:imum)?|up\s*to|below)\s*[:.]?\s*(\d{2})\b/i);
  const minOnlyMatch = scrubbed.match(/\b(?:min(?:imum)?|at\s*least|above)\s*[:.]?\s*(\d{2})\b/i);

  // Extract all plausible two-digit age numbers (14..65)
  const numericMatches = Array.from(scrubbed.matchAll(/\b(\d{2})\b/g))
    .map((m) => Number(m[1]))
    .filter((n) => n >= VALID_MIN_AGE && n <= VALID_MAX_AGE);

  if (numericMatches.length >= 2) {
    return {
      min: Math.min(...numericMatches),
      max: hasPartialNoLimit ? null : Math.max(...numericMatches),
      noUpperLimit: hasPartialNoLimit,
      unspecified: false,
    };
  }

  if (numericMatches.length === 1) {
    const val = numericMatches[0];
    if (maxOnlyMatch && !minOnlyMatch) {
      return {
        min: 18,
        max: hasPartialNoLimit ? null : val,
        noUpperLimit: hasPartialNoLimit,
        unspecified: false,
      };
    }
    if (minOnlyMatch && !maxOnlyMatch) {
      return {
        min: val,
        max: null,
        noUpperLimit: true,
        unspecified: false,
      };
    }
    return {
      min: Math.min(18, val),
      max: hasPartialNoLimit ? null : val,
      noUpperLimit: hasPartialNoLimit,
      unspecified: false,
    };
  }

  if (hasPartialNoLimit) {
    return { min: 15, max: null, noUpperLimit: true, unspecified: false };
  }

  return { min: null, max: null, noUpperLimit: false, unspecified: true };
}

export interface AgeFilterSelection {
  preset: AgeRangePresetId;
  customAge: string;
  includeUnspecified: boolean;
}

export function resolveAgeFilterBounds(
  selection: AgeFilterSelection
): { min: number; max: number; label: string } | null {
  if (selection.preset === 'custom') {
    const trimmed = selection.customAge.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed) || parsed < VALID_MIN_AGE || parsed > VALID_MAX_AGE) {
      return null;
    }
    const age = Math.round(parsed);
    return { min: age, max: age, label: `Age ${age} yrs` };
  }

  if (selection.preset === 'all') return null;
  const preset = AGE_RANGE_PRESETS.find((p) => p.id === selection.preset);
  if (!preset || preset.min === null || preset.max === null) return null;
  return { min: preset.min, max: preset.max, label: `Age ${preset.label}` };
}

export function matchesQualificationEligibility(
  postQualification: QualificationLevel,
  selectedQualification: string,
  includeLowerEligible: boolean
): boolean {
  if (!selectedQualification || selectedQualification === 'all') return true;
  if (!includeLowerEligible) {
    return postQualification === selectedQualification;
  }
  const allowed =
    ELIGIBILITY_QUALIFICATION_RANK[selectedQualification as QualificationLevel];
  if (!allowed) return postQualification === selectedQualification;
  return allowed.includes(postQualification);
}

export function matchesAgeEligibility(
  ageLimit: string | undefined,
  selection: AgeFilterSelection
): boolean {
  const bounds = resolveAgeFilterBounds(selection);
  if (!bounds) return true;

  const parsed = parseAgeLimit(ageLimit);
  if (parsed.unspecified) {
    return selection.includeUnspecified;
  }

  const postMin = parsed.min ?? 15;
  const postMax = parsed.noUpperLimit ? null : parsed.max;

  // Ranges [postMin, postMax ?? Infinity] and [bounds.min, bounds.max] overlap
  const meetsMin = postMin <= bounds.max;
  const meetsMax = postMax === null || postMax >= bounds.min;
  return meetsMin && meetsMax;
}

export function formatCompactAgeLimit(ageLimit: string | undefined): string {
  const parsed = parseAgeLimit(ageLimit);
  if (parsed.unspecified) return '';
  if (parsed.noUpperLimit) {
    return parsed.min && parsed.min > 15 ? `${parsed.min}+ yrs` : 'No age limit';
  }
  if (parsed.min !== null && parsed.max !== null) {
    return `${parsed.min}–${parsed.max} yrs`;
  }
  return '';
}

export function countUnspecifiedAgePosts(posts: SarkariPost[]): number {
  let count = 0;
  for (const post of posts) {
    if (parseAgeLimit(post.ageLimit).unspecified) {
      count += 1;
    }
  }
  return count;
}
