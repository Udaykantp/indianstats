import React, { Suspense, lazy, useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { ArrowUp, Bell, X } from 'lucide-react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { PortalProvider, usePortal } from './contexts/PortalContext';
import { Header } from './components/Header';
import { PortalBoardView } from './components/PortalBoardView';
import { DailyQuiz } from './components/DailyQuiz';
import { OfflineIndicator } from './components/PWAControls';
import { MobileBottomNav } from './components/MobileBottomNav';
import { MobileSectionNav } from './components/MobileSectionNav';

const PostDetailPage = lazy(() =>
  import('./components/PostDetailPage').then((m) => ({ default: m.PostDetailPage }))
);
const UserDashboardView = lazy(() =>
  import('./components/UserDashboardView').then((m) => ({ default: m.UserDashboardView }))
);
const AnalyticsDashboardView = lazy(() =>
  import('./components/AnalyticsDashboardView').then((m) => ({ default: m.AnalyticsDashboardView }))
);
const AlertsView = lazy(() =>
  import('./components/AlertsView').then((m) => ({ default: m.AlertsView }))
);
const AdminView = lazy(() =>
  import('./components/AdminView').then((m) => ({ default: m.AdminView }))
);
const JobsHubView = lazy(() =>
  import('./components/JobsHubView').then((m) => ({ default: m.JobsHubView }))
);
const PrivateJobDetailPage = lazy(() =>
  import('./components/PrivateJobDetailPage').then((m) => ({ default: m.PrivateJobDetailPage }))
);
const ExamCalendarView = lazy(() =>
  import('./components/ExamCalendarView').then((m) => ({ default: m.ExamCalendarView }))
);
import { ActiveTab, PostSection, SarkariPost } from './types/portal';
import {
  getActiveTabFromPathname,
  getPostPath,
  getSectionFromPathname,
  SECTION_PATHS,
  TAB_PATHS,
} from './utils/routes';

const PortalShell: React.FC = () => {
  const { t, toast, dismissToast } = usePortal();
  const location = useLocation();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [showScrollTop, setShowScrollTop] = useState(false);

  const activeTab = getActiveTabFromPathname(location.pathname);
  const activeSection = getSectionFromPathname(location.pathname);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  useEffect(() => {
    const onScroll = () => {
      setShowScrollTop(window.scrollY > 450);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  const handleNavigatePortal = (section: PostSection | 'all') => {
    navigate(SECTION_PATHS[section]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectTab = (tab: ActiveTab) => {
    navigate(TAB_PATHS[tab]);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchChange = (value: string) => {
    setSearchQuery(value);
    const isBoardRoute = Object.values(SECTION_PATHS).includes(location.pathname);
    const isPrivateJobsList = location.pathname === '/private-jobs';
    const isPrivateJobDetail = location.pathname.startsWith('/private-jobs/');
    if (value.trim() !== '' && isPrivateJobDetail) {
      navigate('/private-jobs');
      return;
    }
    if (value.trim() !== '' && !isBoardRoute && !isPrivateJobsList) {
      navigate('/');
    }
  };

  const handleSelectPost = (post: SarkariPost, openAdmitCardTab = false) => {
    navigate(getPostPath(post.id, openAdmitCardTab));
  };

  const renderBoard = (section: PostSection | 'all') => (
    <PortalBoardView
      sectionFilter={section}
      onSectionFilterChange={handleNavigatePortal}
      searchQuery={searchQuery}
      onSearchQueryChange={setSearchQuery}
      onSelectPost={handleSelectPost}
    />
  );

  return (
    <div className="min-h-screen flex flex-col overflow-x-clip bg-[#FAFAF8] text-stone-900 dark:bg-[#0B0F14] dark:text-stone-100 transition-colors">
      {/* Persistent Navigation Header & Utility Bar */}
      <Header
        activeTab={activeTab}
        activeSection={activeSection}
        searchQuery={searchQuery}
        onSearchChange={handleSearchChange}
        onNavigatePortal={handleNavigatePortal}
        onSelectTab={handleSelectTab}
      />

      {/* Responsive Main Content Area with Real Client-Side Routing */}
      <main className="flex-1 w-full max-w-6xl mx-auto px-3 sm:px-5 md:px-6 lg:px-8 pt-4 pb-24 sm:pt-6 sm:pb-24 lg:py-10 min-w-0">
        <MobileSectionNav />
        <div key={location.pathname} className="animate-view-in min-w-0">
          <Suspense
            fallback={
              <div className="py-12 space-y-4">
                <div className="h-6 w-48 rounded-lg bg-stone-200/80 dark:bg-stone-800 animate-pulse" />
                <div className="h-44 w-full rounded-xl bg-stone-200/60 dark:bg-stone-800/70 animate-pulse" />
              </div>
            }
          >
            <Routes>
              <Route path="/" element={renderBoard('all')} />
              <Route
                path="/jobs"
                element={
                  <JobsHubView
                    defaultSector="all"
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    onNavigatePortal={handleNavigatePortal}
                    onSelectPost={handleSelectPost}
                  />
                }
              />
              <Route path="/results" element={renderBoard('result')} />
              <Route path="/admit-cards" element={renderBoard('admit_card')} />
              <Route path="/answer-keys" element={renderBoard('answer_key')} />
              <Route path="/syllabus" element={renderBoard('syllabus')} />
              <Route path="/admissions" element={renderBoard('admission')} />
              <Route
                path="/private-jobs"
                element={
                  <JobsHubView
                    defaultSector="private"
                    searchQuery={searchQuery}
                    onSearchQueryChange={setSearchQuery}
                    onNavigatePortal={handleNavigatePortal}
                    onSelectPost={handleSelectPost}
                  />
                }
              />
              <Route path="/private-jobs/:jobId" element={<PrivateJobDetailPage />} />
              <Route path="/jobs/:postId" element={<PostDetailPage />} />
              <Route path="/post/:postId" element={<PostDetailPage />} />
              <Route
                path="/dashboard"
                element={
                  <UserDashboardView
                    onSelectPost={handleSelectPost}
                    onGoToPortal={() => handleNavigatePortal('all')}
                  />
                }
              />
              <Route path="/exam-calendar" element={<ExamCalendarView />} />
              <Route path="/analytics" element={<AnalyticsDashboardView />} />
              <Route path="/daily-quiz" element={<DailyQuiz variant="page" />} />
              <Route path="/alerts" element={<AlertsView onSelectPost={handleSelectPost} />} />
              <Route path="/admin" element={<AdminView />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
        </div>
      </main>

      {/* Compact Mobile/Tablet App Disclaimer (Replaces bulky web footer below lg) */}
      <p className="lg:hidden no-print px-4 pt-1 pb-[calc(5rem+env(safe-area-inset-bottom,0px))] text-center text-[11px] text-stone-400 dark:text-stone-500 leading-relaxed">
        {t.brandName} · Verify dates &amp; fees on the official government notice before applying.
      </p>

      {/* Clean Minimal Institutional Footer (Desktop lg+) */}
      <footer className="hidden lg:block no-print border-t border-stone-200/70 dark:border-stone-800/80 bg-white/70 dark:bg-[#11161D]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-7 flex flex-col md:flex-row items-start md:items-center justify-between gap-4 text-xs text-stone-500 dark:text-stone-400">
          <div className="min-w-0 flex items-center gap-3.5">
            <Link
              to="/"
              aria-label={t.brandName}
              className="inline-flex items-center justify-center w-[84px] h-[40px] sm:w-[94px] sm:h-[44px] overflow-hidden rounded-lg shrink-0 dark:bg-white/95 dark:px-1 dark:ring-1 dark:ring-white/20"
            >
              <img
                src="/assets/aistudio/image_5280c925.png"
                alt={t.brandName}
                className="w-full h-full object-cover scale-[1.12] mix-blend-multiply dark:mix-blend-normal select-none"
                draggable={false}
              />
            </Link>
            <div className="min-w-0">
              <p className="font-display text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100">
                {t.brandName}
              </p>
              <p className="mt-0.5 max-w-lg leading-relaxed">
                Always verify exam dates, fees, and roll numbers on the linked official government
                notification before applying.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 font-medium">
            <Link
              to="/jobs"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.sectionLatestJob}
            </Link>
            <Link
              to="/private-jobs"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.navPrivateJobs}
            </Link>
            <Link
              to="/results"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.sectionResult}
            </Link>
            <Link
              to="/admit-cards"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.sectionAdmitCard}
            </Link>
            <Link
              to="/answer-keys"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.sectionAnswerKey}
            </Link>
            <Link
              to="/exam-calendar"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.navCalendar}
            </Link>
            <Link
              to="/daily-quiz"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              Daily Quiz
            </Link>
            <Link
              to="/alerts"
              className="py-1 hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
            >
              {t.navAlerts}
            </Link>
          </div>
        </div>
      </footer>

      {/* Real-Time Toast Notification (Lifted cleanly above mobile bottom bar) */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] inset-x-3 lg:inset-x-auto lg:bottom-4 lg:right-4 z-50 no-print lg:max-w-sm lg:w-full rounded-2xl lg:rounded-xl border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#161B22] p-3.5 sm:p-4 shadow-lg flex items-start gap-3"
        >
          <Bell
            className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="flex-1 min-w-0">
            <p className="text-xs font-semibold text-stone-900 dark:text-stone-100">{toast.title}</p>
            {toast.description && (
              <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400 line-clamp-2 break-words">
                {toast.description}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="p-1.5 -m-0.5 text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Compact Scroll-to-Top Control */}
      {showScrollTop && !toast && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
          aria-label="Scroll to top"
          className="animate-modal-in no-print fixed bottom-[calc(4.75rem+env(safe-area-inset-bottom,0px))] right-3.5 lg:bottom-5 lg:right-5 z-40 inline-flex items-center justify-center w-11 h-11 lg:w-9 lg:h-9 rounded-full border border-stone-200 dark:border-stone-800 bg-white/95 dark:bg-[#161B22]/95 text-stone-600 dark:text-stone-300 hover:text-stone-900 dark:hover:text-stone-100 hover:border-stone-400 shadow-md lg:shadow-sm backdrop-blur-sm transition-all active:scale-95 cursor-pointer"
        >
          <ArrowUp className="w-4 h-4" aria-hidden="true" />
        </button>
      )}

      {/* Native Mobile Bottom Tab Navigation (<lg) */}
      <MobileBottomNav />

      {/* Offline Mode Indicator */}
      <OfflineIndicator message={t.offlineBanner} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <PortalProvider>
        <PortalShell />
      </PortalProvider>
    </ErrorBoundary>
  );
}
