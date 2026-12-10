import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Award,
  BarChart3,
  Bell,
  BookOpen,
  Briefcase,
  Building2,
  CalendarDays,
  ChevronDown,
  FileCheck2,
  Globe,
  GraduationCap,
  HelpCircle,
  Home,
  KeyRound,
  LogIn,
  LogOut,
  Menu,
  Moon,
  Search,
  Shield,
  Sun,
  X,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { ActiveTab, LanguageCode, PostSection } from '../types/portal';
import { PWAInstallButton } from './PWAControls';
import { PortalSearchBar } from './PortalSearchBar';

interface HeaderProps {
  activeTab: ActiveTab;
  activeSection: PostSection | 'all';
  searchQuery: string;
  onSearchChange: (value: string) => void;
  onNavigatePortal: (section: PostSection | 'all') => void;
  onSelectTab: (tab: ActiveTab) => void;
}

export const Header: React.FC<HeaderProps> = ({
  activeTab,
  activeSection,
  searchQuery,
  onSearchChange,
  onNavigatePortal,
  onSelectTab,
}) => {
  const {
    user,
    isAdmin,
    language,
    setLanguage,
    t,
    resolvedTheme,
    toggleDarkMode,
    unreadCount,
    savedJobs,
    signInWithGoogle,
    signOut,
  } = usePortal();

  const location = useLocation();
  const navigate = useNavigate();
  const [mobileSheetOpen, setMobileSheetOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);

  useEffect(() => {
    setMobileSheetOpen(false);
    setAccountMenuOpen(false);
    setMobileSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!mobileSheetOpen && !accountMenuOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileSheetOpen(false);
        setAccountMenuOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileSheetOpen, accountMenuOpen]);

  // Lock body scroll when mobile bottom sheet is open
  useEffect(() => {
    if (!mobileSheetOpen) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = prev;
    };
  }, [mobileSheetOpen]);

  const path = location.pathname;
  const isHomeRoute = path === '/';
  const isPostDetail = path.startsWith('/post/') || /^\/jobs\/[^/]+/.test(path);
  const isPrivateJobDetail = /^\/private-jobs\/[^/]+/.test(path);
  const isFeedRoute =
    isHomeRoute ||
    path === '/jobs' ||
    path === '/results' ||
    path === '/admit-cards' ||
    path === '/answer-keys' ||
    path === '/syllabus' ||
    path === '/admissions' ||
    path === '/private-jobs';

  const sectorParam = new URLSearchParams(location.search).get('sector');

  const mobileScreenTitle = (() => {
    if (isPostDetail) return 'Notice Details';
    if (isPrivateJobDetail) return 'Role Details';
    if (path === '/jobs') {
      if (sectorParam === 'govt') return t.sectionLatestJob;
      if (sectorParam === 'private') return t.navPrivateJobs;
      return language === 'hi'
        ? 'सरकारी और प्राइवेट जॉब्स'
        : language === 'mr'
          ? 'सरकारी व खाजगी नोकऱ्या'
          : 'Govt & Private Jobs';
    }
    if (path === '/results') return t.sectionResult;
    if (path === '/admit-cards') return t.sectionAdmitCard;
    if (path === '/answer-keys') return t.sectionAnswerKey;
    if (path === '/syllabus') return t.sectionSyllabus;
    if (path === '/admissions') return t.sectionAdmission;
    if (path === '/private-jobs') return t.navPrivateJobs;
    if (path === '/dashboard') return t.navDashboard;
    if (path === '/exam-calendar') return t.navCalendar;
    if (path === '/analytics') return t.navAnalytics;
    if (path === '/alerts') return t.navAlerts;
    if (path === '/daily-quiz') return 'Daily Quiz';
    if (path === '/admin') return t.navAdmin;
    return t.brandName;
  })();

  const handleMobileBack = () => {
    if (window.history.length > 1) {
      navigate(-1);
    } else if (isPrivateJobDetail) {
      navigate('/private-jobs');
    } else {
      navigate('/');
    }
  };

  const primaryNavItems: {
    id: string;
    label: string;
    to: string;
    isActive: boolean;
    onClick: () => void;
  }[] = [
    {
      id: 'job-search',
      label: language === 'hi' ? 'सरकारी नौकरी' : language === 'mr' ? 'सरकारी नोकरी' : 'Govt Jobs',
      to: '/jobs?sector=govt',
      isActive:
        !isPostDetail &&
        (location.pathname === '/' ||
          (location.pathname === '/jobs' && sectorParam !== 'private')),
      onClick: () => onNavigatePortal('latest_job'),
    },
    {
      id: 'private-jobs',
      label: t.navPrivateJobs,
      to: '/private-jobs',
      isActive:
        activeTab === 'private_jobs' ||
        (location.pathname === '/jobs' && sectorParam === 'private'),
      onClick: () => onSelectTab('private_jobs'),
    },
    {
      id: 'results',
      label: t.sectionResult,
      to: '/results',
      isActive: location.pathname === '/results',
      onClick: () => onNavigatePortal('result'),
    },
    {
      id: 'admit-cards',
      label: t.sectionAdmitCard,
      to: '/admit-cards',
      isActive: location.pathname === '/admit-cards',
      onClick: () => onNavigatePortal('admit_card'),
    },
    {
      id: 'dashboard',
      label: t.navDashboard,
      to: '/dashboard',
      isActive: activeTab === 'dashboard',
      onClick: () => onSelectTab('dashboard'),
    },
  ];

  const handleAction = (fn: () => void) => {
    fn();
    setMobileSheetOpen(false);
  };

  const userInitial = (user?.displayName || user?.email || 'U').trim().charAt(0).toUpperCase();

  return (
    <div className="no-print">
      {/* Persistent Top Bar: Native 52px App Bar on Mobile (<lg), Strict 3-Zone Header on Desktop (lg+) */}
      <header className="sticky top-0 z-40 pt-safe border-b border-stone-200/75 dark:border-stone-800/85 bg-white/95 dark:bg-[#11161D]/95 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 h-[52px] lg:h-16 flex items-center justify-between gap-2 sm:gap-6 lg:gap-8">
          {/* Mobile Contextual Left Slot: Logo on Home, Native Back + Title on Sub-pages */}
          <div className="flex lg:hidden items-center gap-1.5 min-w-0 flex-1">
            {isHomeRoute ? (
              <Link
                to="/"
                aria-label={`${t.brandName} — Home`}
                className="inline-flex items-center shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#135E5A]/40 active:scale-[0.98] transition-transform"
              >
                <span className="relative inline-flex items-center justify-center w-[92px] h-[40px] overflow-hidden rounded-lg dark:bg-white/95 dark:px-1.5 dark:ring-1 dark:ring-white/20">
                  <img
                    src="/assets/aistudio/image_5280c925.png"
                    alt={t.brandName}
                    className="w-full h-full object-cover scale-[1.12] mix-blend-multiply dark:mix-blend-normal select-none"
                    draggable={false}
                  />
                </span>
              </Link>
            ) : (
              <>
                <button
                  type="button"
                  onClick={handleMobileBack}
                  aria-label="Go back"
                  className="-ml-1.5 inline-flex items-center justify-center w-10 h-10 rounded-full text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 active:scale-95 transition-all cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-5 h-5" aria-hidden="true" />
                </button>
                <span className="font-display text-[15px] font-bold tracking-tight text-stone-950 dark:text-stone-50 truncate">
                  {mobileScreenTitle}
                </span>
              </>
            )}
          </div>

          {/* Desktop Zone 1: Company Logo & Brand Mark */}
          <Link
            to="/"
            aria-label={`${t.brandName} — Home`}
            className="hidden lg:inline-flex items-center shrink-0 rounded-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#135E5A]/40 transition-opacity hover:opacity-90"
          >
            <span className="relative inline-flex items-center justify-center w-[116px] h-[54px] overflow-hidden rounded-lg dark:bg-white/95 dark:px-1.5 dark:ring-1 dark:ring-white/20">
              <img
                src="/assets/aistudio/image_5280c925.png"
                alt={t.brandName}
                className="w-full h-full object-cover scale-[1.12] mix-blend-multiply dark:mix-blend-normal select-none"
                draggable={false}
              />
            </span>
          </Link>

          {/* Desktop Zone 2: 5 concise single-line text links */}
          <nav
            aria-label="Primary Navigation"
            className="hidden lg:flex items-center gap-6 xl:gap-7 text-sm font-medium"
          >
            {primaryNavItems.map((item) => (
              <Link
                key={item.id}
                to={item.to}
                className={`group relative py-5 transition-colors duration-150 whitespace-nowrap shrink-0 ${
                  item.isActive
                    ? 'text-stone-950 dark:text-white font-semibold'
                    : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                {item.label}
                <span
                  className={`absolute inset-x-0 bottom-0 h-0.5 rounded-full transition-transform duration-150 origin-center ${
                    item.isActive
                      ? 'bg-[#8B1E24] dark:bg-[#E05A5F] scale-x-100'
                      : 'bg-stone-300 dark:bg-stone-600 scale-x-0 group-hover:scale-x-100'
                  }`}
                />
              </Link>
            ))}
          </nav>

          {/* Mobile Right App Controls (<lg) */}
          <div className="flex lg:hidden items-center gap-1 shrink-0">
            {!isFeedRoute && (
              <button
                type="button"
                onClick={() => setMobileSearchOpen((v) => !v)}
                aria-label="Toggle Search"
                aria-expanded={mobileSearchOpen}
                className={`inline-flex items-center justify-center w-10 h-10 rounded-full transition-all active:scale-95 cursor-pointer ${
                  mobileSearchOpen
                    ? 'bg-[#8B1E24]/10 text-[#8B1E24] dark:bg-[#E05A5F]/20 dark:text-[#F87171]'
                    : 'text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800'
                }`}
              >
                {mobileSearchOpen ? (
                  <X className="w-[18px] h-[18px]" aria-hidden="true" />
                ) : (
                  <Search className="w-[18px] h-[18px]" aria-hidden="true" />
                )}
              </button>
            )}

            <button
              type="button"
              onClick={toggleDarkMode}
              aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full text-stone-600 dark:text-stone-300 hover:bg-stone-100 dark:hover:bg-stone-800 active:scale-95 transition-all cursor-pointer"
            >
              {resolvedTheme === 'dark' ? (
                <Sun className="w-[18px] h-[18px] text-amber-400" aria-hidden="true" />
              ) : (
                <Moon className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setMobileSheetOpen(true)}
              aria-label="Open App Menu & Preferences"
              aria-expanded={mobileSheetOpen}
              className="inline-flex items-center justify-center w-10 h-10 rounded-full border border-stone-200/90 dark:border-stone-700/90 bg-stone-50 dark:bg-[#161B22] text-stone-800 dark:text-stone-100 active:scale-95 transition-all cursor-pointer shrink-0"
            >
              {user ? (
                <span className="w-7 h-7 rounded-full bg-[#8B1E24] dark:bg-[#C8373E] text-white text-xs font-bold flex items-center justify-center">
                  {userInitial}
                </span>
              ) : (
                <Menu className="w-[18px] h-[18px]" aria-hidden="true" />
              )}
            </button>
          </div>

          {/* Desktop Zone 3: Primary Account / Sign In action */}
          <div className="hidden lg:flex items-center gap-3 shrink-0">
            {user ? (
              <div className="relative">
                <button
                  type="button"
                  onClick={() => setAccountMenuOpen((o) => !o)}
                  className="inline-flex items-center gap-2 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-stone-50/80 dark:bg-stone-900 px-3 py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-stone-300 dark:hover:border-stone-600 transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
                >
                  <span className="max-w-[120px] truncate">
                    {user.displayName || user.email?.split('@')[0]}
                  </span>
                  <ChevronDown
                    className={`w-3.5 h-3.5 text-stone-400 transition-transform duration-150 ${
                      accountMenuOpen ? 'rotate-180' : ''
                    }`}
                    aria-hidden="true"
                  />
                </button>
                {accountMenuOpen && (
                  <>
                    <div
                      className="fixed inset-0 z-40"
                      onClick={() => setAccountMenuOpen(false)}
                    />
                    <div className="animate-modal-in absolute right-0 mt-2 w-64 max-w-[calc(100vw-1.5rem)] z-50 rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#161B22] p-3.5 shadow-lg">
                      <div className="pb-2.5 border-b border-stone-200/80 dark:border-stone-800">
                        <p className="text-sm font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {user.displayName || 'Aspirant'}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate mt-0.5">
                          {user.email}
                        </p>
                        <p className="text-xs text-[#8B1E24] dark:text-[#F87171] font-medium mt-1.5">
                          {isAdmin ? 'Verified Admin · Cloud Sync On' : 'Verified Member · Cloud Sync On'}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setAccountMenuOpen(false);
                          void signOut();
                        }}
                        className="mt-2.5 w-full flex items-center gap-2 rounded-lg px-3 py-2.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors duration-150 cursor-pointer"
                      >
                        <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{t.signOut}</span>
                      </button>
                    </div>
                  </>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="inline-flex items-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2 text-xs font-semibold text-white transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer min-h-[38px]"
              >
                <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.signIn}</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Native Mobile Bottom Sheet Menu & App Preferences (<lg) */}
      {mobileSheetOpen && (
        <div
          className="lg:hidden fixed inset-0 z-50 flex items-end bg-black/50 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-label="App Menu and Preferences"
          onClick={() => setMobileSheetOpen(false)}
        >
          <div
            className="animate-sheet-up w-full max-h-[86dvh] flex flex-col rounded-t-3xl border-t border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] shadow-2xl overflow-hidden pb-safe"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Native Drag Handle + Sheet Header */}
            <div className="pt-2.5 pb-2 px-4 border-b border-stone-100 dark:border-stone-800/80 shrink-0">
              <div
                aria-hidden="true"
                className="w-10 h-1.5 rounded-full bg-stone-300 dark:bg-stone-700 mx-auto mb-2.5"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="font-display text-sm font-bold text-stone-950 dark:text-stone-50">
                  Explore &amp; Settings
                </span>
                <button
                  type="button"
                  onClick={() => setMobileSheetOpen(false)}
                  aria-label="Close menu"
                  className="inline-flex items-center justify-center w-9 h-9 rounded-full bg-stone-100 dark:bg-stone-800 text-stone-600 dark:text-stone-300 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="p-4 space-y-5 overflow-y-auto subtle-scroll">
              {/* Account Card */}
              <div className="rounded-2xl border border-stone-200/85 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0D1117] p-3.5 flex items-center justify-between gap-3">
                {user ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-10 h-10 rounded-full bg-[#8B1E24] dark:bg-[#C8373E] text-white text-sm font-bold flex items-center justify-center shrink-0">
                        {userInitial}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-stone-900 dark:text-stone-100 truncate">
                          {user.displayName || 'Aspirant'}
                        </p>
                        <p className="text-xs text-stone-500 dark:text-stone-400 truncate">
                          {user.email}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        void signOut();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 shrink-0 cursor-pointer"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.signOut}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="min-w-0">
                      <p className="text-sm font-bold text-stone-900 dark:text-stone-100">
                        Sync Saved Jobs &amp; Alerts
                      </p>
                      <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                        Sign in to back up bookmarks across devices.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setMobileSheetOpen(false);
                        void signInWithGoogle();
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] px-3.5 py-2.5 text-xs font-semibold text-white shrink-0 whitespace-nowrap cursor-pointer"
                    >
                      <LogIn className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.signIn}</span>
                    </button>
                  </>
                )}
              </div>

              {/* All App Destinations Grid */}
              <div className="space-y-2">
                <p className="text-xs font-semibold text-stone-500 dark:text-stone-400 px-0.5">
                  All Sections &amp; Tools
                </p>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    {
                      key: 'home',
                      label: 'Home Portal',
                      Icon: Home,
                      active: isHomeRoute,
                      onClick: () => handleAction(() => onNavigatePortal('all')),
                    },
                    {
                      key: 'jobs',
                      label:
                        language === 'hi'
                          ? 'सभी जॉब्स (सरकारी+प्राइवेट)'
                          : language === 'mr'
                            ? 'सर्व नोकऱ्या (सरकारी+खाजगी)'
                            : 'All Jobs (Govt+Pvt)',
                      Icon: Briefcase,
                      active: path === '/jobs',
                      onClick: () => handleAction(() => onNavigatePortal('latest_job')),
                    },
                    {
                      key: 'private',
                      label: t.navPrivateJobs,
                      Icon: Building2,
                      active: activeTab === 'private_jobs',
                      onClick: () => handleAction(() => onSelectTab('private_jobs')),
                    },
                    {
                      key: 'results',
                      label: t.sectionResult,
                      Icon: Award,
                      active: path === '/results',
                      onClick: () => handleAction(() => onNavigatePortal('result')),
                    },
                    {
                      key: 'admit',
                      label: t.sectionAdmitCard,
                      Icon: FileCheck2,
                      active: path === '/admit-cards',
                      onClick: () => handleAction(() => onNavigatePortal('admit_card')),
                    },
                    {
                      key: 'answer',
                      label: t.sectionAnswerKey,
                      Icon: KeyRound,
                      active: path === '/answer-keys',
                      onClick: () => handleAction(() => onNavigatePortal('answer_key')),
                    },
                    {
                      key: 'syllabus',
                      label: t.sectionSyllabus,
                      Icon: BookOpen,
                      active: path === '/syllabus',
                      onClick: () => handleAction(() => onNavigatePortal('syllabus')),
                    },
                    {
                      key: 'admission',
                      label: t.sectionAdmission,
                      Icon: GraduationCap,
                      active: path === '/admissions',
                      onClick: () => handleAction(() => onNavigatePortal('admission')),
                    },
                    {
                      key: 'calendar',
                      label: t.navCalendar,
                      Icon: CalendarDays,
                      active: activeTab === 'calendar',
                      onClick: () => handleAction(() => onSelectTab('calendar')),
                    },
                    {
                      key: 'quiz',
                      label: 'Daily Quiz',
                      Icon: HelpCircle,
                      active: path === '/daily-quiz',
                      onClick: () => {
                        setMobileSheetOpen(false);
                        navigate('/daily-quiz');
                      },
                    },
                    {
                      key: 'analytics',
                      label: t.navAnalytics,
                      Icon: BarChart3,
                      active: activeTab === 'analytics',
                      onClick: () => handleAction(() => onSelectTab('analytics')),
                    },
                    {
                      key: 'admin',
                      label: t.navAdmin,
                      Icon: Shield,
                      active: activeTab === 'admin',
                      onClick: () => handleAction(() => onSelectTab('admin')),
                    },
                  ].map((item) => {
                    const ItemIcon = item.Icon;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={item.onClick}
                        className={`min-h-[48px] flex items-center gap-2.5 px-3 py-2.5 rounded-xl border text-left text-xs font-semibold transition-all active:scale-[0.98] cursor-pointer ${
                          item.active
                            ? 'border-[#8B1E24]/40 bg-[#8B1E24]/8 text-[#8B1E24] dark:border-[#E05A5F]/40 dark:bg-[#E05A5F]/15 dark:text-[#F87171]'
                            : 'border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#161B22] text-stone-800 dark:text-stone-200'
                        }`}
                      >
                        <ItemIcon className="w-4 h-4 shrink-0 opacity-85" aria-hidden="true" />
                        <span className="truncate">{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Language & Install Controls */}
              <div className="pt-3 border-t border-stone-200/80 dark:border-stone-800 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Globe className="w-4 h-4 text-stone-500 dark:text-stone-400" aria-hidden="true" />
                  <div
                    role="group"
                    aria-label="Language Selector"
                    className="inline-flex items-center rounded-xl bg-stone-100 dark:bg-stone-900 p-1"
                  >
                    {([
                      { code: 'en', label: 'EN' },
                      { code: 'hi', label: 'हिन्दी' },
                      { code: 'mr', label: 'मराठी' },
                    ] as { code: LanguageCode; label: string }[]).map((opt) => (
                      <button
                        key={opt.code}
                        type="button"
                        onClick={() => setLanguage(opt.code)}
                        className={`min-h-[34px] px-3 py-1 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                          language === opt.code
                            ? 'bg-white text-stone-950 shadow-xs dark:bg-stone-800 dark:text-stone-100'
                            : 'text-stone-500 dark:text-stone-400'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                <PWAInstallButton label={t.installApp} />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Search & Utility Strip: Clean App Search on Mobile Feeds, Full Utility Bar on Desktop (lg+) */}
      <div
        className={`border-b border-stone-200/60 dark:border-stone-800/70 bg-white/75 dark:bg-[#0D1117] ${
          isFeedRoute || mobileSearchOpen ? 'block' : 'hidden lg:block'
        }`}
      >
        <div className="max-w-6xl mx-auto px-3 sm:px-6 lg:px-8 py-2 lg:py-2.5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5 sm:gap-3 text-xs">
          {/* Primary Search Bar with Dynamic Category & Recent Search Suggestions */}
          <PortalSearchBar
            activeTab={activeTab}
            activeSection={activeSection}
            searchQuery={searchQuery}
            onSearchChange={onSearchChange}
            onNavigatePortal={onNavigatePortal}
          />

          {/* Desktop-Only Compact Utility Links & Preferences (On mobile these live in Bottom Nav + Bottom Sheet) */}
          <div className="hidden lg:flex items-center justify-between flex-wrap gap-x-3 gap-y-2 text-stone-500 dark:text-stone-400">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onSelectTab('alerts')}
                className={`inline-flex items-center gap-1.5 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'alerts'
                    ? 'text-[#8B1E24] dark:text-[#F87171] font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                <span>
                  {t.navAlerts}{' '}
                  <span className="font-mono-tabular text-stone-900 dark:text-stone-100 font-semibold">
                    {unreadCount}
                  </span>
                </span>
              </button>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('dashboard')}
                className="py-1 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.savedJob}{' '}
                <span className="font-mono-tabular text-stone-900 dark:text-stone-100 font-semibold">
                  {savedJobs.length}
                </span>
              </button>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('calendar')}
                className={`inline-flex items-center gap-1 py-1 font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'calendar'
                    ? 'text-[#8B1E24] dark:text-[#F87171] font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <CalendarDays className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.navCalendar}</span>
              </button>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('analytics')}
                className={`inline-flex items-center gap-1 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'analytics'
                    ? 'text-[#8B1E24] dark:text-[#F87171] font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <BarChart3 className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.navAnalytics}</span>
              </button>
              <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
                ·
              </span>
              <button
                type="button"
                onClick={() => onSelectTab('admin')}
                className={`inline-flex items-center gap-1 py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  activeTab === 'admin'
                    ? 'text-[#8B1E24] dark:text-[#F87171] font-semibold'
                    : 'text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100'
                }`}
              >
                <Shield className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{t.navAdmin}</span>
              </button>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              {/* Clean Multi-Language Switcher */}
              <div
                role="group"
                aria-label="Language Selector"
                className="inline-flex items-center rounded-lg bg-stone-100/90 dark:bg-stone-900 p-0.5"
              >
                <Globe className="w-3.5 h-3.5 text-stone-400 mx-1.5" aria-hidden="true" />
                {([
                  { code: 'en', label: 'EN' },
                  { code: 'hi', label: 'हिन्दी' },
                  { code: 'mr', label: 'मराठी' },
                ] as { code: LanguageCode; label: string }[]).map((opt) => (
                  <button
                    key={opt.code}
                    type="button"
                    onClick={() => setLanguage(opt.code)}
                    className={`px-2 py-1 text-[11px] font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      language === opt.code
                        ? 'bg-white text-stone-900 shadow-xs dark:bg-stone-800 dark:text-stone-100'
                        : 'text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              {/* Minimal Theme Toggle */}
              <button
                type="button"
                onClick={toggleDarkMode}
                aria-label={resolvedTheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center justify-center w-8 h-8 rounded-lg bg-stone-100/90 dark:bg-stone-900 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 transition-colors shrink-0 cursor-pointer"
              >
                {resolvedTheme === 'dark' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                ) : (
                  <Moon className="w-3.5 h-3.5" aria-hidden="true" />
                )}
              </button>

              <PWAInstallButton label={t.installApp} />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

