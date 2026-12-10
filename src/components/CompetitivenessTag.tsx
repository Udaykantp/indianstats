import React from 'react';
import { Flame, Gauge, ShieldCheck } from 'lucide-react';
import { SarkariPost } from '../types/portal';
import {
  CompetitivenessLevel,
  JobCompetitiveness,
  getJobCompetitiveness,
} from '../utils/competitiveness';

interface CompetitivenessTagProps {
  post?: Pick<
    SarkariPost,
    'title' | 'category' | 'qualification' | 'state' | 'vacancies' | 'section'
  >;
  metrics?: JobCompetitiveness;
  showRatio?: boolean;
  tone?: 'surface' | 'dark';
  className?: string;
}

const SURFACE_STYLES: Record<CompetitivenessLevel, string> = {
  easy: 'bg-emerald-50 text-emerald-800 border-emerald-200/90 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800/70',
  moderate:
    'bg-amber-50 text-amber-800 border-amber-200/90 dark:bg-amber-950/50 dark:text-amber-300 dark:border-amber-800/70',
  competitive:
    'bg-rose-50 text-[#9F1239] border-rose-200/90 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800/70',
};

const DARK_STYLES: Record<CompetitivenessLevel, string> = {
  easy: 'bg-emerald-500/20 text-emerald-100 border-emerald-300/35',
  moderate: 'bg-amber-500/20 text-amber-100 border-amber-300/35',
  competitive: 'bg-rose-500/25 text-rose-100 border-rose-300/40',
};

export const CompetitivenessTag: React.FC<CompetitivenessTagProps> = ({
  post,
  metrics,
  showRatio = false,
  tone = 'surface',
  className = '',
}) => {
  const info = metrics ?? (post ? getJobCompetitiveness(post) : null);
  if (!info) return null;

  const Icon =
    info.level === 'easy'
      ? ShieldCheck
      : info.level === 'moderate'
        ? Gauge
        : Flame;

  const colorClass =
    tone === 'dark' ? DARK_STYLES[info.level] : SURFACE_STYLES[info.level];

  const tooltip = `${info.label} competitiveness · Historical ${info.ratioLabel} applicants per seat (${info.basis})`;

  return (
    <span
      title={tooltip}
      aria-label={tooltip}
      className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold leading-tight whitespace-nowrap shrink-0 ${colorClass} ${className}`}
    >
      <Icon className="w-3 h-3 shrink-0" aria-hidden="true" />
      <span>{info.label}</span>
      {showRatio && (
        <span className="font-mono-tabular opacity-80 font-medium">
          {info.ratioLabel}
        </span>
      )}
    </span>
  );
};
