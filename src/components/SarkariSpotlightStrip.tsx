import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowUpRight,
  Award,
  BookOpen,
  Briefcase,
  FileCheck2,
  GraduationCap,
  KeyRound,
  LucideIcon,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { PostSection, SarkariPost } from '../types/portal';
import { getPostPath } from '../utils/routes';
import { CompetitivenessTag } from './CompetitivenessTag';

function makeCompactTitle(title: string, maxLen = 58): string {
  const cleaned = title
    .replace(/\bDirect Recruitment\b/gi, 'Recruitment')
    .replace(/\bCombined Graduate Level\b/gi, 'CGL')
    .replace(/\bExamination\b/gi, 'Exam')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length <= maxLen) return cleaned;
  return `${cleaned.slice(0, maxLen - 1).trimEnd()}…`;
}

interface LuxuryTileStyle {
  Icon: LucideIcon;
  bg: string;
  glow: string;
  rim: string;
  kicker: string;
  iconBg: string;
  metric: string;
}

/* Disciplined luxury velvet-jewel palette — semantic, deep, cohesive, zero loud rainbow clash */
function getLuxuryTileStyle(section: PostSection, idx: number): LuxuryTileStyle {
  switch (section) {
    case 'admission':
      return {
        Icon: GraduationCap,
        bg: 'bg-gradient-to-br from-[#431407] via-[#7C2D12] to-[#271009] border-amber-500/25 hover:border-amber-400/50',
        glow: 'bg-amber-300/20',
        rim: 'from-transparent via-amber-200/45 to-transparent',
        kicker: 'text-amber-200',
        iconBg: 'bg-amber-400/15 ring-amber-300/25 text-amber-100',
        metric: 'text-amber-100',
      };
    case 'admit_card':
      return {
        Icon: FileCheck2,
        bg: 'bg-gradient-to-br from-[#1E3A8A] via-[#172554] to-[#0B132B] border-indigo-400/25 hover:border-sky-300/50',
        glow: 'bg-sky-300/20',
        rim: 'from-transparent via-sky-200/45 to-transparent',
        kicker: 'text-sky-200',
        iconBg: 'bg-sky-400/15 ring-sky-300/25 text-sky-100',
        metric: 'text-sky-100',
      };
    case 'result':
      return {
        Icon: Award,
        bg: 'bg-gradient-to-br from-[#881337] via-[#6B1222] to-[#2A0810] border-rose-400/25 hover:border-rose-300/50',
        glow: 'bg-rose-300/20',
        rim: 'from-transparent via-rose-200/45 to-transparent',
        kicker: 'text-rose-200',
        iconBg: 'bg-rose-400/15 ring-rose-300/25 text-rose-100',
        metric: 'text-rose-100',
      };
    case 'answer_key':
      return {
        Icon: KeyRound,
        bg: 'bg-gradient-to-br from-[#78350F] via-[#5C280B] to-[#241106] border-amber-400/25 hover:border-amber-300/50',
        glow: 'bg-yellow-300/18',
        rim: 'from-transparent via-amber-200/40 to-transparent',
        kicker: 'text-amber-200',
        iconBg: 'bg-amber-400/15 ring-amber-300/25 text-amber-100',
        metric: 'text-amber-100',
      };
    case 'syllabus':
      return {
        Icon: BookOpen,
        bg: 'bg-gradient-to-br from-[#4C1D95] via-[#3B1478] to-[#1A0B36] border-violet-400/25 hover:border-violet-300/50',
        glow: 'bg-violet-300/20',
        rim: 'from-transparent via-violet-200/45 to-transparent',
        kicker: 'text-violet-200',
        iconBg: 'bg-violet-400/15 ring-violet-300/25 text-violet-100',
        metric: 'text-violet-100',
      };
    default: {
      /* Latest Jobs alternate smoothly between Deep Velvet Emerald and Deep Obsidian-Teal for subtle richness */
      const altTone = idx % 2 === 1;
      return altTone
        ? {
            Icon: Briefcase,
            bg: 'bg-gradient-to-br from-[#134E4A] via-[#0F3D3E] to-[#082224] border-teal-400/25 hover:border-teal-300/50',
            glow: 'bg-teal-300/20',
            rim: 'from-transparent via-teal-200/45 to-transparent',
            kicker: 'text-teal-200',
            iconBg: 'bg-teal-400/15 ring-teal-300/25 text-teal-100',
            metric: 'text-teal-100',
          }
        : {
            Icon: Briefcase,
            bg: 'bg-gradient-to-br from-[#1E293B] via-[#132234] to-[#0B1320] border-slate-500/30 hover:border-teal-300/45',
            glow: 'bg-emerald-300/15',
            rim: 'from-transparent via-white/35 to-transparent',
            kicker: 'text-emerald-200',
            iconBg: 'bg-emerald-400/15 ring-emerald-300/25 text-emerald-100',
            metric: 'text-emerald-100',
          };
    }
  }
}

export const SarkariSpotlightStrip: React.FC = () => {
  const { posts, t, getLocalizedTitle } = usePortal();
  const [tickerPaused, setTickerPaused] = useState(false);

  const { breakingItems, tilePosts } = useMemo(() => {
    const clean = posts.filter((p) => !/sarkari\s*result|sarkariresult\.com/i.test(p.title));
    const sorted = [...clean].sort((a, b) => {
      if (a.isFeatured !== b.isFeatured) return a.isFeatured ? -1 : 1;
      return b.updatedAtMs - a.updatedAtMs;
    });

    const preferredTileIds = [
      'uptet_feb_2027_apply_online',
      'upsssc_lower_pcs_10plus2_2026',
      'htet_2026_apply_online',
      'dsssb_je_mts_2026_form',
      'aees_teaching_post_2026',
      'uppsc_civil_judge_pcsj_2026',
      'up_tgt_teacher_2026_form',
      'ctet_dec_2026_admit_card',
    ];

    const byId = new Map(clean.map((p) => [p.id, p]));
    const tiles: SarkariPost[] = [];
    const tileIds = new Set<string>();

    for (const id of preferredTileIds) {
      const found = byId.get(id);
      if (found) {
        tiles.push(found);
        tileIds.add(found.id);
      }
    }
    for (const item of sorted) {
      if (tiles.length === 8) break;
      if (tileIds.has(item.id)) continue;
      tiles.push(item);
      tileIds.add(item.id);
    }

    const preferredBreakingIds = [
      'up_police_si_2026_form',
      'uppsc_pre_2026_admit_card',
      'nta_csir_ugc_net_dec_2026_city',
      'allahabad_hc_ro_aro_admit_2026',
      'bpsc_aedo_2026_form',
      'rrb_ntpc_cbt2_result_2026',
      'nsc_various_post_2026',
      'nhpc_trainee_engineer_2026',
    ];

    const seen = new Set<string>();
    const breaking: SarkariPost[] = [];
    for (const id of preferredBreakingIds) {
      const found = byId.get(id);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        breaking.push(found);
      }
    }
    const remaining = sorted.filter((p) => !tileIds.has(p.id));
    for (const item of [...remaining, ...sorted]) {
      if (breaking.length === 8) break;
      if (seen.has(item.id)) continue;
      seen.add(item.id);
      breaking.push(item);
    }

    return { breakingItems: breaking, tilePosts: tiles };
  }, [posts]);

  const getSectionLabel = (sec: PostSection) => {
    switch (sec) {
      case 'latest_job':
        return t.sectionLatestJob;
      case 'result':
        return t.sectionResult;
      case 'admit_card':
        return t.sectionAdmitCard;
      case 'answer_key':
        return t.sectionAnswerKey;
      case 'syllabus':
        return t.sectionSyllabus;
      case 'admission':
        return t.sectionAdmission;
    }
  };

  const quickNavLinks = [
    { label: t.sectionLatestJob, to: '/jobs' },
    { label: t.navPrivateJobs, to: '/private-jobs' },
    { label: t.sectionResult, to: '/results' },
    { label: t.sectionAdmitCard, to: '/admit-cards' },
    { label: t.sectionAnswerKey, to: '/answer-keys' },
    { label: t.sectionSyllabus, to: '/syllabus' },
    { label: t.sectionAdmission, to: '/admissions' },
    { label: t.navAlerts, to: '/alerts' },
  ];

  if (tilePosts.length === 0) return null;

  const renderWireCopy = (prefix: string, isDuplicate = false) => (
    <div
      key={prefix}
      aria-hidden={isDuplicate || undefined}
      className="flex items-center shrink-0 pr-6"
    >
      {breakingItems.map((post, idx) => (
        <React.Fragment key={`${prefix}-${post.id}`}>
          {idx > 0 && (
            <span aria-hidden="true" className="mx-3 text-slate-600 select-none">
              ·
            </span>
          )}
          <Link
            to={getPostPath(post.id, post.section === 'admit_card')}
            tabIndex={isDuplicate ? -1 : undefined}
            className="text-xs font-medium text-slate-200 hover:text-white hover:underline underline-offset-2 transition-colors whitespace-nowrap py-1"
          >
            {makeCompactTitle(getLocalizedTitle(post), 62)}
          </Link>
        </React.Fragment>
      ))}
      <span aria-hidden="true" className="ml-6 text-slate-600 select-none">
        ·
      </span>
    </div>
  );

  return (
    <section
      aria-label="Priority Recruitment Dispatch and Featured Notices"
      className="space-y-4"
    >
      {/* Sleek Dispatch Ticker & Stream Jump Bar */}
      <div className="rounded-[18px] border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] shadow-xs overflow-hidden">
        {breakingItems.length > 0 && (
          <div className="bg-gradient-to-r from-[#0B1120] via-[#131C31] to-[#0B1120] border-b border-slate-800/90 flex items-center min-w-0">
            <div className="px-3.5 sm:px-4 py-2.5 bg-gradient-to-r from-[#9F1239] to-[#881337] text-white text-[11px] font-semibold tracking-wide whitespace-nowrap shrink-0">
              Latest Wire
            </div>
            <div
              onMouseEnter={() => setTickerPaused(true)}
              onMouseLeave={() => setTickerPaused(false)}
              onPointerDown={() => setTickerPaused(true)}
              onFocus={() => setTickerPaused(true)}
              onBlur={() => setTickerPaused(false)}
              className="marquee-row marquee-mask flex-1 overflow-hidden py-1.5"
            >
              <div
                className="flex w-max marquee-track-left"
                style={tickerPaused ? { animationPlayState: 'paused' } : undefined}
              >
                {renderWireCopy('wire-a', false)}
                {renderWireCopy('wire-b', true)}
              </div>
            </div>
          </div>
        )}

        <div className="hidden sm:flex px-4 sm:px-5 py-2.5 bg-[#F7F4EE]/90 dark:bg-[#0D1219] flex-wrap items-center justify-between gap-x-5 gap-y-2">
          <span className="text-xs font-bold tracking-tight text-stone-900 dark:text-stone-100 whitespace-nowrap shrink-0">
            Priority Openings &amp; Releases
          </span>
          <nav
            aria-label="Quick Section Links"
            className="subtle-scroll flex items-center gap-x-4 sm:gap-x-5 overflow-x-auto text-xs font-medium text-stone-600 dark:text-stone-400"
          >
            {quickNavLinks.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="py-0.5 hover:text-[#8B1E24] dark:hover:text-[#F87171] hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>
      </div>

      {/* Mobile Swipe Carousel (<sm) -> Luxury 4x2 Velvet-Jewel Spotlight Grid (sm+) */}
      <div className="flex items-center justify-between sm:hidden px-0.5">
        <span className="font-display text-sm font-bold tracking-tight text-stone-950 dark:text-stone-50">
          Priority Openings
        </span>
        <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
          Swipe →
        </span>
      </div>
      <div className="flex sm:grid sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-3.5 overflow-x-auto sm:overflow-visible snap-x snap-mandatory sm:snap-none no-scrollbar -mx-3 px-3 sm:mx-0 sm:px-0 pb-1 sm:pb-0 items-stretch">
        {tilePosts.map((post, idx) => {
          const style = getLuxuryTileStyle(post.section, idx);
          const IconComp = style.Icon;
          return (
            <Link
              key={post.id}
              to={getPostPath(post.id, post.section === 'admit_card')}
              className={`group relative overflow-hidden rounded-[20px] border p-4 sm:p-4.5 text-white shadow-sm hover:shadow-xl ring-1 ring-inset ring-white/10 flex flex-col justify-between gap-4 transform-gpu transition-all duration-150 ease-out hover:-translate-y-1 active:scale-[0.98] min-w-0 w-[78vw] max-w-[292px] snap-start shrink-0 sm:w-auto sm:max-w-none ${style.bg}`}
            >
              {/* Luminous Metallic Top Edge Hairline */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute inset-x-4 top-0 h-px bg-gradient-to-r ${style.rim}`}
              />
              {/* Soft Specular Surface Sheen */}
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-0 top-0 h-1/2 bg-gradient-to-b from-white/[0.09] to-transparent"
              />
              {/* Ambient Corner Light Bloom */}
              <div
                aria-hidden="true"
                className={`pointer-events-none absolute -right-8 -top-8 w-28 h-28 rounded-full blur-2xl opacity-80 group-hover:opacity-100 transition-opacity ${style.glow}`}
              />

              <div className="relative min-w-0">
                <div className="flex items-center justify-between gap-2">
                  <p className={`text-[11px] font-semibold tracking-wide truncate ${style.kicker}`}>
                    <span>{getSectionLabel(post.section)}</span>
                    <span aria-hidden="true" className="opacity-55">
                      {' · '}
                    </span>
                    <span className="font-normal text-white/75">{post.category}</span>
                  </p>
                  <span
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-lg ring-1 ring-inset shrink-0 transition-transform duration-150 group-hover:scale-105 ${style.iconBg}`}
                  >
                    <IconComp className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>

                <h3 className="mt-2.5 font-display text-[14.5px] font-bold tracking-tight text-white leading-snug line-clamp-2">
                  {makeCompactTitle(getLocalizedTitle(post), 56)}
                </h3>
                {post.section === 'latest_job' && (
                  <div className="mt-2">
                    <CompetitivenessTag post={post} showRatio tone="dark" />
                  </div>
                )}
              </div>

              <div className="relative flex items-center justify-between gap-2 pt-3 border-t border-white/12">
                <p className="text-[11px] font-mono-tabular text-white/75 truncate">
                  <span className={`font-bold ${style.metric}`}>
                    {post.vacancies > 0
                      ? `${post.vacancies.toLocaleString('en-IN')} Posts`
                      : post.state}
                  </span>
                  {post.lastDate ? ` · ${post.lastDate}` : ''}
                </p>

                <span className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-white/12 ring-1 ring-inset ring-white/15 group-hover:bg-white text-white group-hover:text-slate-950 transition-all duration-150 shrink-0">
                  <ArrowUpRight
                    className="w-3.5 h-3.5 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
                    aria-hidden="true"
                  />
                </span>
              </div>
            </Link>
          );
        })}
      </div>
    </section>
  );
};
