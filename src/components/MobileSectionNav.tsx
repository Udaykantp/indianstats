import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Award,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  FileCheck2,
  GraduationCap,
  HelpCircle,
  KeyRound,
  Layers,
  Shield,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';

interface SubNavLink {
  to: string;
  label: string;
  Icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  match: (pathname: string) => boolean;
}

export const MobileSectionNav: React.FC = () => {
  const { t, isAdmin } = usePortal();
  const { pathname } = useLocation();

  // Hide on Home (has Quick App Shortcuts rail), Jobs/Private Jobs (has JobsHubView sector bar), and detail pages
  if (
    pathname === '/' ||
    pathname === '/jobs' ||
    pathname === '/private-jobs' ||
    /^\/(jobs|post|private-jobs)\/[^/]+/.test(pathname)
  ) {
    return null;
  }

  let items: SubNavLink[] = [];
  let ariaLabel = 'Section Sub-Navigation';

  if (
    pathname === '/results' ||
    pathname === '/admit-cards' ||
    pathname === '/exam-calendar' ||
    pathname === '/answer-keys' ||
    pathname === '/syllabus'
  ) {
    ariaLabel = 'Exams and Results Sections';
    items = [
      {
        to: '/results',
        label: t.sectionResult,
        Icon: Award,
        match: (p) => p === '/results',
      },
      {
        to: '/admit-cards',
        label: t.sectionAdmitCard,
        Icon: FileCheck2,
        match: (p) => p === '/admit-cards',
      },
      {
        to: '/exam-calendar',
        label: t.navCalendar,
        Icon: CalendarDays,
        match: (p) => p === '/exam-calendar',
      },
      {
        to: '/answer-keys',
        label: t.sectionAnswerKey,
        Icon: KeyRound,
        match: (p) => p === '/answer-keys',
      },
      {
        to: '/syllabus',
        label: t.sectionSyllabus,
        Icon: BookOpen,
        match: (p) => p === '/syllabus',
      },
    ];
  } else if (pathname === '/admissions') {
    ariaLabel = 'Jobs and Admissions Sections';
    items = [
      {
        to: '/jobs',
        label: 'All Jobs',
        Icon: Layers,
        match: (p) => p === '/jobs',
      },
      {
        to: '/jobs?sector=govt',
        label: 'Govt Jobs',
        Icon: Briefcase,
        match: () => false,
      },
      {
        to: '/private-jobs',
        label: t.navPrivateJobs,
        Icon: Building2,
        match: (p) => p === '/private-jobs',
      },
      {
        to: '/admissions',
        label: t.sectionAdmission,
        Icon: GraduationCap,
        match: (p) => p === '/admissions',
      },
    ];
  } else if (
    pathname === '/dashboard' ||
    pathname === '/analytics' ||
    pathname === '/daily-quiz'
  ) {
    ariaLabel = 'Saved and Study Sections';
    items = [
      {
        to: '/dashboard',
        label: t.navDashboard,
        Icon: Bookmark,
        match: (p) => p === '/dashboard',
      },
      {
        to: '/analytics',
        label: t.navAnalytics,
        Icon: BarChart3,
        match: (p) => p === '/analytics',
      },
      {
        to: '/daily-quiz',
        label: 'Daily Quiz',
        Icon: HelpCircle,
        match: (p) => p === '/daily-quiz',
      },
    ];
  } else if (pathname === '/alerts' || pathname === '/admin') {
    ariaLabel = 'Alerts and Tools Sections';
    items = [
      {
        to: '/alerts',
        label: t.navAlerts,
        Icon: Bell,
        match: (p) => p === '/alerts',
      },
      {
        to: '/exam-calendar',
        label: t.navCalendar,
        Icon: CalendarDays,
        match: (p) => p === '/exam-calendar',
      },
      {
        to: '/dashboard',
        label: t.navDashboard,
        Icon: Bookmark,
        match: (p) => p === '/dashboard',
      },
      ...(isAdmin || pathname === '/admin'
        ? [
            {
              to: '/admin',
              label: t.navAdmin,
              Icon: Shield,
              match: (p: string) => p === '/admin',
            },
          ]
        : []),
    ];
  }

  if (items.length === 0) return null;

  return (
    <nav
      aria-label={ariaLabel}
      className="lg:hidden no-print mb-4 -mx-3 sm:-mx-5 px-3 sm:px-5 flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
    >
      {items.map((item) => {
        const active = item.match(pathname);
        const IconComp = item.Icon;
        return (
          <Link
            key={item.to}
            to={item.to}
            aria-current={active ? 'page' : undefined}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 min-h-[40px] text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'border-[#8B1E24] bg-[#8B1E24] text-white dark:border-[#C8373E] dark:bg-[#C8373E]'
                : 'border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] text-stone-700 dark:text-stone-200 hover:border-stone-400'
            }`}
          >
            <IconComp className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
            <span>{item.label}</span>
          </Link>
        );
      })}
    </nav>
  );
};
