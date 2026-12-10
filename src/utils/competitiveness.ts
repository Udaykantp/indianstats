import { ExamCategory, QualificationLevel, SarkariPost } from '../types/portal';

export type CompetitivenessLevel = 'easy' | 'moderate' | 'competitive';

export interface JobCompetitiveness {
  level: CompetitivenessLevel;
  label: 'Easy' | 'Moderate' | 'Competitive';
  /** Estimated historical applicants per 1 open seat */
  ratio: number;
  ratioLabel: string;
  basis: string;
  guidance: string;
}

export const ALL_COMPETITIVENESS_LEVELS: CompetitivenessLevel[] = [
  'easy',
  'moderate',
  'competitive',
];

const CATEGORY_BASE_RATIO: Record<ExamCategory, number> = {
  UPSC: 520,
  Railway: 340,
  SSC: 295,
  Banking: 215,
  'State PSC': 180,
  Defence: 165,
  Police: 145,
  Engineering: 92,
  Teaching: 68,
  Medical: 56,
};

const QUALIFICATION_MULTIPLIER: Record<QualificationLevel, number> = {
  '10th Pass': 1.32,
  '12th Pass': 1.18,
  Graduate: 1.0,
  'Post Graduate': 0.76,
  'B.Tech / BE': 0.68,
  'B.Ed / TET': 0.64,
  'Diploma / ITI': 0.58,
};

interface ExamTitleBenchmark {
  pattern: RegExp;
  baseRatio: number;
  label: string;
}

const EXAM_TITLE_BENCHMARKS: ExamTitleBenchmark[] = [
  { pattern: /\bupsc\b.*\b(cse|civil services|ias|ips)\b/i, baseRatio: 960, label: 'UPSC CSE national benchmark' },
  { pattern: /\bupsc\b.*\b(nda|cds|capf)\b/i, baseRatio: 460, label: 'UPSC Defence national benchmark' },
  { pattern: /\bssc\b.*\b(mts|gd|chsl)\b/i, baseRatio: 390, label: 'SSC 10th/12th national benchmark' },
  { pattern: /\bssc\b.*\bcgl\b/i, baseRatio: 265, label: 'SSC CGL national benchmark' },
  { pattern: /\b(rrb|railway)\b.*\b(ntpc|group\s*d|alp|rpf)\b/i, baseRatio: 410, label: 'Indian Railways mass-drive benchmark' },
  { pattern: /\b(rbi|sebi|nabard)\b.*\bgrade\b/i, baseRatio: 420, label: 'Regulatory officer national benchmark' },
  { pattern: /\b(sbi|ibps)\b.*\bpo\b/i, baseRatio: 310, label: 'Public sector bank PO benchmark' },
  { pattern: /\b(sbi|ibps)\b.*\b(clerk|junior associate)\b/i, baseRatio: 185, label: 'Public sector bank clerical benchmark' },
  { pattern: /\b(ctet|uptet|htet|reet|btet)\b/i, baseRatio: 52, label: 'Qualifying eligibility test benchmark' },
  { pattern: /\b(apprentice|iti|tradesman|technician)\b/i, baseRatio: 64, label: 'Technical trade cadre benchmark' },
  { pattern: /\b(tgt|pgt|assistant professor|teacher|aees|kvs|nvs)\b/i, baseRatio: 74, label: 'Specialized teaching cadre benchmark' },
  { pattern: /\b(civil judge|pcs\s*j|judicial|law officer)\b/i, baseRatio: 62, label: 'Specialized judicial cadre benchmark' },
  { pattern: /\b(nurse|nursing|staff nurse|medical|doctor|pharmacist|aiims|norcet)\b/i, baseRatio: 54, label: 'Clinical & medical cadre benchmark' },
  { pattern: /\b(je|junior engineer|assistant engineer|gate|trainee engineer)\b/i, baseRatio: 88, label: 'Engineering cadre benchmark' },
];

function roundDisplayRatio(raw: number): number {
  const clamped = Math.max(18, Math.min(1200, Math.round(raw)));
  if (clamped >= 100) {
    return Math.round(clamped / 5) * 5;
  }
  return Math.round(clamped / 2) * 2;
}

/**
 * Estimates historical application-to-seat competitiveness for a government job notice
 * using Indian public-sector exam benchmarks, qualification pool breadth, state scope,
 * and advertised vacancy volume.
 */
export function getJobCompetitiveness(post: Pick<
  SarkariPost,
  'title' | 'category' | 'qualification' | 'state' | 'vacancies' | 'section'
>): JobCompetitiveness {
  const titleMatch = EXAM_TITLE_BENCHMARKS.find((b) => b.pattern.test(post.title));

  let ratio = titleMatch
    ? titleMatch.baseRatio
    : CATEGORY_BASE_RATIO[post.category] ?? 150;

  // Apply qualification pool breadth adjustment if not already baked into a specific exam benchmark
  if (!titleMatch) {
    ratio *= QUALIFICATION_MULTIPLIER[post.qualification] ?? 1.0;
  }

  // State-level boards typically attract a narrower regional applicant pool than All-India drives
  if (post.state && post.state !== 'All India') {
    ratio *= 0.8;
  }

  // Vacancy volume shifts per-seat competition meaningfully
  if (post.vacancies >= 15000) {
    ratio *= 0.64;
  } else if (post.vacancies >= 5000) {
    ratio *= 0.76;
  } else if (post.vacancies >= 1500) {
    ratio *= 0.88;
  } else if (post.vacancies > 0 && post.vacancies <= 150) {
    ratio *= 1.3;
  } else if (post.vacancies > 150 && post.vacancies <= 400) {
    ratio *= 1.12;
  }

  const finalRatio = roundDisplayRatio(ratio);

  const basis = titleMatch
    ? titleMatch.label
    : `${post.category} · ${post.qualification}${post.state && post.state !== 'All India' ? ` (${post.state})` : ' (All India)'}`;

  if (finalRatio < 85) {
    return {
      level: 'easy',
      label: 'Easy',
      ratio: finalRatio,
      ratioLabel: `~${finalRatio}:1`,
      basis,
      guidance: 'Lower historical applicants per seat due to specialized eligibility or large seat intake.',
    };
  }

  if (finalRatio <= 220) {
    return {
      level: 'moderate',
      label: 'Moderate',
      ratio: finalRatio,
      ratioLabel: `~${finalRatio}:1`,
      basis,
      guidance: 'Balanced historical competition; structured preparation and previous-year papers give a strong edge.',
    };
  }

  return {
    level: 'competitive',
    label: 'Competitive',
    ratio: finalRatio,
    ratioLabel: `~${finalRatio}:1`,
    basis,
    guidance: 'High national applicant-to-seat ratio; top percentile cutoff accuracy is typically required.',
  };
}
