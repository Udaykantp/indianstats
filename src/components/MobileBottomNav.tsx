import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Award, Bell, Bookmark, Briefcase, Home } from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';

export const MobileBottomNav: React.FC = () => {
  const { language, unreadCount, savedJobs } = usePortal();
  const location = useLocation();
  const path = location.pathname;

  // Hide the main tab bar on detail pages where a contextual Sticky Action Bar takes the thumb zone
  const isDetailRoute =
    /^\/(jobs|post|private-jobs)\/[^/]+/.test(path);

  if (isDetailRoute) {
    return null;
  }

  const tabs = [
    {
      id: 'home',
      to: '/',
      label: language === 'hi' ? 'होम' : language === 'mr' ? 'होम' : 'Home',
      Icon: Home,
      isActive: path === '/',
      badge: 0,
    },
    {
      id: 'jobs',
      to: '/jobs',
      label: language === 'hi' ? 'नौकरी' : language === 'mr' ? 'नोकरी' : 'Jobs',
      Icon: Briefcase,
      isActive:
        path === '/jobs' || path === '/private-jobs' || path === '/admissions',
      badge: 0,
    },
    {
      id: 'results',
      to: '/results',
      label: language === 'hi' ? 'परिणाम' : language === 'mr' ? 'निकाल' : 'Results',
      Icon: Award,
      isActive:
        path === '/results' ||
        path === '/admit-cards' ||
        path === '/exam-calendar' ||
        path === '/answer-keys' ||
        path === '/syllabus',
      badge: 0,
    },
    {
      id: 'saved',
      to: '/dashboard',
      label: language === 'hi' ? 'सेव्ड' : language === 'mr' ? 'सेव्ह' : 'Saved',
      Icon: Bookmark,
      isActive: path === '/dashboard' || path === '/analytics' || path === '/daily-quiz',
      badge: savedJobs.length,
    },
    {
      id: 'alerts',
      to: '/alerts',
      label: language === 'hi' ? 'अलर्ट' : language === 'mr' ? 'अलर्ट' : 'Alerts',
      Icon: Bell,
      isActive: path === '/alerts',
      badge: unreadCount,
    },
  ] as const;

  return (
    <nav
      aria-label="Mobile App Navigation"
      className="lg:hidden no-print fixed bottom-0 inset-x-0 z-40 border-t border-stone-200/90 dark:border-stone-800/90 bg-white/95 dark:bg-[#11161D]/95 backdrop-blur-md pb-safe shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.08)] dark:shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.45)]"
    >
      <div className="grid grid-cols-5 items-stretch h-[60px] max-w-xl mx-auto">
        {tabs.map((tab) => {
          const IconComp = tab.Icon;
          return (
            <Link
              key={tab.id}
              to={tab.to}
              aria-current={tab.isActive ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 min-h-[48px] select-none transition-transform duration-150 active:scale-95 ${
                tab.isActive
                  ? 'text-[#8B1E24] dark:text-[#F87171]'
                  : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-200'
              }`}
            >
              {/* Crisp top active bar */}
              <span
                aria-hidden="true"
                className={`absolute top-0 left-1/2 -translate-x-1/2 h-[2.5px] w-7 rounded-b-full transition-opacity duration-150 ${
                  tab.isActive
                    ? 'bg-[#8B1E24] dark:bg-[#F87171] opacity-100'
                    : 'opacity-0'
                }`}
              />

              <span className="relative inline-flex items-center justify-center">
                <IconComp
                  className="w-[21px] h-[21px]"
                  strokeWidth={tab.isActive ? 2.3 : 1.85}
                  aria-hidden="true"
                />
                {tab.badge > 0 && (
                  <span className="absolute -top-1.5 -right-2.5 min-w-[16px] h-4 px-1 rounded-full bg-[#8B1E24] dark:bg-[#E05A5F] text-white text-[9.5px] font-bold font-mono-tabular flex items-center justify-center leading-none ring-2 ring-white dark:ring-[#11161D]">
                    {tab.badge > 99 ? '99+' : tab.badge}
                  </span>
                )}
              </span>

              <span
                className={`text-[10.5px] leading-tight tracking-tight whitespace-nowrap ${
                  tab.isActive ? 'font-bold' : 'font-medium'
                }`}
              >
                {tab.label}
              </span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
};
