import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowLeft,
  ArrowUpRight,
  Bookmark,
  BookmarkCheck,
  BookOpen,
  Check,
  ChevronRight,
  Copy,
  Eye,
  FileDown,
  FileText,
  Link2,
  Printer,
  Share2,
} from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { PostSection, PostStatus } from '../types/portal';
import { getPostPath, SECTION_PATHS } from '../utils/routes';
import { getDisplayHost, resolveOfficialUrl } from '../utils/officialLinks';
import { formatSafeIsoDate } from '../utils/safeHelpers';
import { getJobCompetitiveness } from '../utils/competitiveness';
import { detectSyllabusDocumentUrl, isDirectPdfUrl } from '../utils/pdfGenerator';
import { CompetitivenessTag } from './CompetitivenessTag';
import {
  NotificationPdfModal,
  NotificationPdfPreviewer,
  PdfDocumentKind,
} from './NotificationPdfPreviewer';

export const PostDetailPage: React.FC = () => {
  const { postId } = useParams<{ postId: string }>();
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();

  const {
    posts,
    postsLoading,
    t,
    isAdmin,
    isJobSaved,
    toggleSaveJob,
    updatePostLinks,
    hydratePostDetails,
    getLocalizedTitle,
    getLocalizedSummary,
    pushToast,
    user,
  } = usePortal();

  const decodedId = useMemo(() => {
    if (!postId) return '';
    try {
      return decodeURIComponent(postId);
    } catch {
      return postId;
    }
  }, [postId]);
  const post = useMemo(
    () => posts.find((p) => p.id === decodedId) ?? null,
    [posts, decodedId]
  );

  const competitiveness = useMemo(
    () => (post ? getJobCompetitiveness(post) : null),
    [post]
  );

  const tabParam = searchParams.get('tab');
  const activeSubTab: 'overview' | 'notification_pdf' | 'admit_card' =
    tabParam === 'admit_card'
      ? 'admit_card'
      : tabParam === 'notification_pdf'
        ? 'notification_pdf'
        : 'overview';

  const setActiveSubTab = (tab: 'overview' | 'notification_pdf' | 'admit_card') => {
    if (tab === 'admit_card') {
      setSearchParams({ tab: 'admit_card' }, { replace: true });
    } else if (tab === 'notification_pdf') {
      setSearchParams({ tab: 'notification_pdf' }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const [candidateName, setCandidateName] = useState(user?.displayName || '');
  const [regNumber, setRegNumber] = useState('');
  const [dob, setDob] = useState('');
  const [examCenter, setExamCenter] = useState('');
  const [copiedUrl, setCopiedUrl] = useState(false);
  const [copiedPage, setCopiedPage] = useState(false);
  const [checkedDocs, setCheckedDocs] = useState<Record<string, boolean>>({});
  const copyPageTimerRef = useRef<number | null>(null);
  const copyUrlTimerRef = useRef<number | null>(null);
  const printTimerRef = useRef<number | null>(null);

  const [editingLinks, setEditingLinks] = useState(false);
  const [savingLinks, setSavingLinks] = useState(false);
  const [hydratingLinks, setHydratingLinks] = useState(false);
  const hydratedIdsRef = useRef<Set<string>>(new Set());
  const [linkApplyUrl, setLinkApplyUrl] = useState('');
  const [linkAdmitUrl, setLinkAdmitUrl] = useState('');
  const [linkNotifUrl, setLinkNotifUrl] = useState('');
  const [linkOfficialUrl, setLinkOfficialUrl] = useState('');
  const [linkLastDate, setLinkLastDate] = useState('');
  const [linkStatus, setLinkStatus] = useState<PostStatus>('active');
  const [linkBroadcast, setLinkBroadcast] = useState(true);
  const [pdfModal, setPdfModal] = useState<{
    open: boolean;
    docType: PdfDocumentKind;
    externalUrl?: string;
    label?: string;
  }>({ open: false, docType: 'notification' });

  const openPdfModal = (docType: PdfDocumentKind, externalUrl?: string, label?: string) => {
    setPdfModal({
      open: true,
      docType,
      externalUrl,
      label,
    });
  };

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [decodedId]);

  useEffect(() => {
    if (!post) return;
    const previousTitle = document.title;
    document.title = `${getLocalizedTitle(post)} | ${t.brandName}`;
    return () => {
      document.title = previousTitle;
    };
  }, [post, getLocalizedTitle, t.brandName]);

  useEffect(() => {
    return () => {
      if (copyPageTimerRef.current !== null) {
        window.clearTimeout(copyPageTimerRef.current);
      }
      if (copyUrlTimerRef.current !== null) {
        window.clearTimeout(copyUrlTimerRef.current);
      }
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (user?.displayName) {
      setCandidateName((prev) => prev || user.displayName || '');
    }
  }, [user?.displayName]);

  const currentPostId = post?.id ?? '';

  useEffect(() => {
    if (!currentPostId) return;
    setEditingLinks(false);
    setPdfModal({ open: false, docType: 'notification' });
    try {
      const savedChecklist = localStorage.getItem(`sarkari_checklist_${currentPostId}`);
      setCheckedDocs(savedChecklist ? (JSON.parse(savedChecklist) as Record<string, boolean>) : {});
    } catch {
      setCheckedDocs({});
    }
  }, [currentPostId]);

  useEffect(() => {
    if (!post || editingLinks) return;
    setLinkApplyUrl(post.applyUrl || '');
    setLinkAdmitUrl(post.admitCardUrl || '');
    setLinkNotifUrl(post.notificationUrl || '');
    setLinkOfficialUrl(post.officialWebsite || '');
    setLinkLastDate(post.lastDate || '');
    setLinkStatus(post.status);
  }, [post, editingLinks]);

  // Automatically hydrate full official links for live-synced posts on open
  useEffect(() => {
    if (
      !post ||
      post.source !== 'live_sync' ||
      !post.sourcePageUrl ||
      (post.importantLinks && post.importantLinks.length > 0) ||
      hydratedIdsRef.current.has(post.id)
    ) {
      return;
    }

    let cancelled = false;
    hydratedIdsRef.current.add(post.id);
    setHydratingLinks(true);

    void hydratePostDetails(post.id).finally(() => {
      if (!cancelled) {
        setHydratingLinks(false);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [post, hydratePostDetails]);

  const relatedPosts = useMemo(() => {
    if (!post) return [];
    return posts
      .filter((p) => p.id !== post.id && (p.section === post.section || p.category === post.category))
      .sort((a, b) => {
        const scoreA = (a.section === post.section ? 2 : 0) + (a.category === post.category ? 1 : 0);
        const scoreB = (b.section === post.section ? 2 : 0) + (b.category === post.category ? 1 : 0);
        if (scoreB !== scoreA) return scoreB - scoreA;
        return b.updatedAtMs - a.updatedAtMs;
      })
      .slice(0, 5);
  }, [posts, post]);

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

  if (postsLoading && !post) {
    return (
      <div className="space-y-6">
        <div className="h-5 w-48 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
        <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-6 space-y-4">
          <div className="h-7 w-3/4 rounded bg-stone-200 dark:bg-stone-800 animate-pulse" />
          <div className="h-4 w-full rounded bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
          <div className="h-48 w-full rounded-xl bg-stone-100 dark:bg-stone-800/70 animate-pulse" />
        </div>
      </div>
    );
  }

  if (!post) {
    return (
      <div className="rounded-xl border border-stone-200/80 dark:border-stone-800 bg-white dark:bg-[#11161D] p-12 text-center space-y-4">
        <p className="text-xs font-medium text-[#8B1E24] dark:text-[#F87171]">Notice Not Found</p>
        <h1 className="text-xl font-bold text-stone-900 dark:text-stone-100">
          This recruitment notice is no longer available.
        </h1>
        <p className="text-sm text-stone-500 dark:text-stone-400 max-w-md mx-auto">
          The link may have expired or been removed by the portal admin. Browse all active
          government notices on the main board.
        </p>
        <div className="pt-2">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-5 py-2.5 text-xs font-semibold text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to Live Portal</span>
          </Link>
        </div>
      </div>
    );
  }

  const saved = isJobSaved(post.id);
  const sectionPath = SECTION_PATHS[post.section] || '/';
  const officialApplyUrl = resolveOfficialUrl(post.applyUrl || post.officialWebsite, '');
  const officialAdmitUrl = resolveOfficialUrl(post.admitCardUrl, '');
  const officialNotifUrl = resolveOfficialUrl(post.notificationUrl || post.officialWebsite || post.applyUrl, '');
  const officialSyllabusUrl = detectSyllabusDocumentUrl(post);
  const officialSiteUrl = resolveOfficialUrl(post.officialWebsite || post.applyUrl, '');
  const officialHost = getDisplayHost(officialApplyUrl);

  const primaryActionLabel =
    post.section === 'result'
      ? 'Check Official Result'
      : post.section === 'admit_card'
        ? t.downloadAdmitCard
        : post.section === 'answer_key'
          ? 'Download Answer Key'
          : post.section === 'syllabus'
            ? 'Download Official Syllabus'
            : post.section === 'admission'
              ? 'Apply Online (Admission)'
              : t.applyNow;

  const extraImportantLinks = (() => {
    if (!Array.isArray(post.importantLinks) || post.importantLinks.length === 0) {
      return [];
    }
    const baseUrls = new Set(
      [officialApplyUrl, officialAdmitUrl, officialNotifUrl, officialSiteUrl].filter(Boolean)
    );
    const seen = new Set<string>();
    const rows: Array<{ label: string; url: string }> = [];
    for (const item of post.importantLinks) {
      const safeUrl = resolveOfficialUrl(item.url, '');
      const cleanLabel = item.label.trim();
      if (!safeUrl || !cleanLabel) continue;
      const dedupeKey = `${cleanLabel.toLowerCase()}|${safeUrl}`;
      if (seen.has(dedupeKey)) continue;
      // Keep distinct official URLs or distinct action labels (e.g., Download Result / Exam City / Syllabus)
      if (baseUrls.has(safeUrl) && rows.length >= 2) continue;
      seen.add(dedupeKey);
      rows.push({ label: cleanLabel, url: safeUrl });
    }
    return rows.slice(0, 10);
  })();

  const handleSaveLiveLinks = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingLinks(true);
    try {
      const ok = await updatePostLinks(post, {
        applyUrl: linkApplyUrl,
        admitCardUrl: linkAdmitUrl,
        notificationUrl: linkNotifUrl,
        officialWebsite: linkOfficialUrl,
        lastDate: linkLastDate,
        status: linkStatus,
        broadcastAlert: linkBroadcast,
      });
      if (ok) {
        setEditingLinks(false);
      }
    } catch {
      pushToast('Unable to sync links', 'Please verify your admin sign-in and try again.', 'alert');
    } finally {
      setSavingLinks(false);
    }
  };

  const copyTextToClipboard = async (text: string): Promise<boolean> => {
    if (navigator.clipboard?.writeText) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch {
        // Fall through to legacy copy helper for restricted iframe contexts
      }
    }
    try {
      const textarea = document.createElement('textarea');
      textarea.value = text;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      textarea.style.pointerEvents = 'none';
      document.body.appendChild(textarea);
      textarea.select();
      const copied = document.execCommand('copy');
      document.body.removeChild(textarea);
      return copied;
    } catch {
      return false;
    }
  };

  const localizedTitle = getLocalizedTitle(post);
  const sharePageUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${getPostPath(post.id, activeSubTab === 'admit_card')}`
      : getPostPath(post.id, activeSubTab === 'admit_card');

  const shareMetaParts = [
    post.organization,
    post.vacancies > 0 ? `${post.vacancies.toLocaleString('en-IN')} ${t.vacanciesLabel}` : '',
    post.lastDate ? `${t.lastDateLabel}: ${post.lastDate}` : '',
  ].filter(Boolean);

  const shareSummaryLine =
    shareMetaParts.length > 0
      ? `${localizedTitle} (${shareMetaParts.join(' · ')})`
      : localizedTitle;

  const whatsappShareUrl = `https://wa.me/?text=${encodeURIComponent(
    `${shareSummaryLine}\n\nCheck official details & apply link on ${t.brandName}:\n${sharePageUrl}`
  )}`;

  const telegramShareUrl = `https://t.me/share/url?url=${encodeURIComponent(
    sharePageUrl
  )}&text=${encodeURIComponent(`${shareSummaryLine} — ${t.brandName}`)}`;

  const handleCopyOfficialLink = async () => {
    if (!officialApplyUrl) return;
    const ok = await copyTextToClipboard(officialApplyUrl);
    if (ok) {
      setCopiedUrl(true);
      pushToast('Official link copied', officialApplyUrl, 'success');
      if (copyUrlTimerRef.current !== null) {
        window.clearTimeout(copyUrlTimerRef.current);
      }
      copyUrlTimerRef.current = window.setTimeout(() => setCopiedUrl(false), 2000);
    } else {
      pushToast('Official link ready', officialApplyUrl, 'info');
    }
  };

  const handleSharePageUrl = async () => {
    const ok = await copyTextToClipboard(sharePageUrl);
    if (ok) {
      setCopiedPage(true);
      pushToast('Job alert link copied', 'Share this direct page URL with friends', 'success');
      if (copyPageTimerRef.current !== null) {
        window.clearTimeout(copyPageTimerRef.current);
      }
      copyPageTimerRef.current = window.setTimeout(() => setCopiedPage(false), 2000);
    } else {
      pushToast('Job alert link ready', sharePageUrl, 'info');
    }
  };

  const toggleExamDoc = (key: string) => {
    setCheckedDocs((prev) => {
      const next = { ...prev, [key]: !prev[key] };
      try {
        localStorage.setItem(`sarkari_checklist_${post.id}`, JSON.stringify(next));
      } catch {
        // ignore storage limits
      }
      return next;
    });
  };

  const examChecklistItems = [
    {
      key: 'admit_card',
      label: `Printed copy of Official Admit Card downloaded from ${post.admitCardUrl || post.applyUrl}`,
    },
    {
      key: 'govt_id',
      label: 'Original Government Photo ID (Aadhaar / PAN / Voter ID / Driving License)',
    },
    {
      key: 'photos',
      label: 'Two recent passport-size photographs matching your application form',
    },
    {
      key: 'center_route',
      label: 'Reporting time, gate closing time, and exam center location verified',
    },
  ];
  const checkedCount = examChecklistItems.filter((item) => checkedDocs[item.key]).length;
  const printedDateLabel = new Date().toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  const handlePrintJob = () => {
    if (activeSubTab === 'notification_pdf') {
      setActiveSubTab('overview');
      if (printTimerRef.current !== null) {
        window.clearTimeout(printTimerRef.current);
      }
      printTimerRef.current = window.setTimeout(() => {
        printTimerRef.current = null;
        window.print();
      }, 60);
      return;
    }
    window.print();
  };

  return (
    <div className="space-y-6 print-job-document">
      {/* Top Breadcrumb & Back Bar (Desktop lg+; mobile uses the native Top App Bar Back control) */}
      <div className="hidden lg:flex no-print flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 text-xs text-stone-500 dark:text-stone-400">
          <button
            type="button"
            onClick={() => {
              if (window.history.length > 1) {
                navigate(-1);
              } else {
                navigate(sectionPath);
              }
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-3 py-1.5 font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back</span>
          </button>
          <span aria-hidden="true" className="text-stone-300 dark:text-stone-700">
            /
          </span>
          <Link to="/" className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors">
            Home
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
          <Link
            to={sectionPath}
            className="hover:text-stone-900 dark:hover:text-stone-100 transition-colors"
          >
            {getSectionLabel(post.section)}
          </Link>
          <ChevronRight className="w-3.5 h-3.5 text-stone-400" aria-hidden="true" />
          <span className="text-stone-800 dark:text-stone-200 font-medium">{post.category}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Share job alert">
          <a
            href={whatsappShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Share on WhatsApp"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-emerald-500/60 hover:text-emerald-700 dark:hover:border-emerald-500/50 dark:hover:text-emerald-400 transition-colors whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0"
              aria-hidden="true"
            >
              <path d="M12.03 2C6.51 2 2.04 6.47 2.04 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.93 9.93 0 0 0 12.03 22C17.54 22 22 17.52 22 12S17.54 2 12.03 2Zm5.84 14.12c-.25.7-1.45 1.34-2 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.1 1.33 2.4 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.72-.18 1.42Z" />
            </svg>
            <span>WhatsApp</span>
          </a>

          <a
            href={telegramShareUrl}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Share on Telegram"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-sky-500/60 hover:text-sky-700 dark:hover:border-sky-400/50 dark:hover:text-sky-400 transition-colors whitespace-nowrap shrink-0"
          >
            <svg
              viewBox="0 0 24 24"
              fill="currentColor"
              className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400 shrink-0"
              aria-hidden="true"
            >
              <path d="M21.94 4.66a1.5 1.5 0 0 0-1.64-.24L3.02 11.17a1.1 1.1 0 0 0 .06 2.07l4.26 1.38 1.64 5.14a.9.9 0 0 0 1.5.36l2.37-2.43 4.35 3.19a1.25 1.25 0 0 0 1.96-.74l2.99-14.12a1.5 1.5 0 0 0-.21-1.36ZM18.4 7.7l-7.9 7.12-.32 2.94-1.14-3.57 9.36-6.49Z" />
            </svg>
            <span>Telegram</span>
          </a>

          <button
            type="button"
            onClick={() => void handleSharePageUrl()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200/90 dark:border-stone-800 bg-white dark:bg-[#11161D] px-2.5 py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 dark:hover:border-stone-600 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedPage ? (
              <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            ) : (
              <Link2 className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400" aria-hidden="true" />
            )}
            <span>{copiedPage ? 'Link Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrintJob}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#11161D] px-3 py-1.5 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] hover:text-[#8B1E24] dark:hover:border-[#E05A5F] dark:hover:text-[#F87171] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Job</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Editorial Detail Layout */}
      <div className="print-layout-grid grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        {/* Primary Content Column (8 cols; expands to full width on print) */}
        <article className="print-sheet-card lg:col-span-8 min-w-0 rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#11161D] overflow-hidden">
          {/* Print-Only Institutional Masthead */}
          <div className="print-only-flex items-center justify-between gap-4 px-5 py-3 border-b-2 border-[#8B1E24] text-xs">
            <div>
              <p className="font-display font-extrabold text-sm tracking-tight text-stone-900">
                {t.brandName} · Official Recruitment Summary
              </p>
              <p className="print-muted text-[10pt] mt-0.5">
                {getSectionLabel(post.section)} · {post.category} · {post.state}
              </p>
            </div>
            <div className="text-right font-mono-tabular text-[9pt] print-muted">
              <p>Printed: {printedDateLabel}</p>
              <p>Ref: {post.id}</p>
            </div>
          </div>

          {/* Page Header */}
          <div className="print-avoid-break px-4 sm:px-6 pt-5 sm:pt-6 pb-4 sm:pb-5 border-b border-stone-100 dark:border-stone-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="print-accent-govt text-xs font-medium text-[#8B1E24] dark:text-[#F87171]">
                {getSectionLabel(post.section)} · {post.organization} · {post.state}
              </p>
              {competitiveness && (
                <CompetitivenessTag metrics={competitiveness} showRatio />
              )}
            </div>
            <h1 className="mt-2 text-xl sm:text-2xl lg:text-3xl font-extrabold tracking-tight text-stone-900 dark:text-stone-100 leading-tight [text-wrap:balance]">
              {getLocalizedTitle(post)}
            </h1>
            <p className="mt-3 text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
              {getLocalizedSummary(post)}
            </p>
          </div>

          {/* Sub-Tabs */}
          <div className="no-print px-4 sm:px-6 border-b border-stone-100 dark:border-stone-800/80 flex items-center gap-4 sm:gap-6 overflow-x-auto subtle-scroll">
            <button
              type="button"
              onClick={() => setActiveSubTab('overview')}
              className={`py-3.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSubTab === 'overview'
                  ? 'border-[#8B1E24] text-stone-950 dark:border-[#E05A5F] dark:text-white'
                  : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {t.viewDetails}
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('notification_pdf')}
              className={`inline-flex items-center gap-1.5 py-3.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSubTab === 'notification_pdf'
                  ? 'border-[#8B1E24] text-stone-950 dark:border-[#E05A5F] dark:text-white'
                  : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.previewNotificationPdf}</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveSubTab('admit_card')}
              className={`py-3.5 text-xs font-semibold border-b-2 -mb-px transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                activeSubTab === 'admit_card'
                  ? 'border-[#8B1E24] text-stone-950 dark:border-[#E05A5F] dark:text-white'
                  : 'border-transparent text-stone-500 dark:text-stone-400 hover:text-stone-900 dark:hover:text-stone-100'
              }`}
            >
              {t.admitCardSlipTitle}
            </button>
          </div>

          <div className="p-4 sm:p-6 space-y-5 sm:space-y-6">
            {activeSubTab === 'overview' ? (
              <>
                {/* Official Portal Primary Action Banner */}
                {officialApplyUrl && (
                  <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-3.5 sm:gap-4 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0B0F14] px-4 sm:px-5 py-4">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">
                        {t.officialPortal}
                        {officialHost ? ` · ${officialHost}` : ''}
                      </p>
                      <p className="mt-0.5 text-sm font-medium text-stone-900 dark:text-stone-100 truncate">
                        {post.lastDate
                          ? `${t.lastDateLabel}: ${post.lastDate}`
                          : post.organization}
                        {post.vacancies > 0
                          ? ` · ${post.vacancies.toLocaleString('en-IN')} ${t.vacanciesLabel}`
                          : ''}
                      </p>
                      <p className="mt-0.5 text-[11px] font-mono-tabular text-stone-400 dark:text-stone-500">
                        Updated {formatSafeIsoDate(post.updatedAtMs, 'Recently')}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleCopyOfficialLink()}
                        aria-label={copiedUrl ? 'Link Copied' : 'Copy Official Link'}
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 py-2.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        {copiedUrl ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{copiedUrl ? 'Copied' : 'Copy Link'}</span>
                      </button>
                      <a
                        href={officialApplyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 sm:px-5 py-2.5 text-sm font-semibold text-white transition-colors whitespace-nowrap shrink-0"
                      >
                        <span>{t.applyNow}</span>
                        <ArrowUpRight className="w-4 h-4" aria-hidden="true" />
                      </a>
                    </div>
                  </div>
                )}

                {/* Complete Specification Definition List */}
                <div className="print-sheet-card rounded-xl border border-stone-200/80 dark:border-stone-800 overflow-hidden">
                  <div className="print-only px-4 py-2 border-b border-stone-200 font-display text-xs font-bold uppercase tracking-wider text-stone-700">
                    Key Notice Specifications
                  </div>
                  <dl className="divide-y divide-stone-100 dark:divide-stone-800/80 text-sm">
                    {[
                      {
                        k: t.vacanciesLabel,
                        v:
                          post.vacancies > 0
                            ? `${post.vacancies.toLocaleString('en-IN')} Posts`
                            : 'Eligibility / Exam Notice',
                        mono: true,
                      },
                      { k: 'Organization', v: post.organization },
                      { k: 'Category & State', v: `${post.category} · ${post.state}` },
                      ...(competitiveness
                        ? [
                            {
                              k: 'Historical Competition',
                              v: `${competitiveness.label} (${competitiveness.ratioLabel} applicants/seat · ${competitiveness.basis})`,
                              mono: false,
                            },
                          ]
                        : []),
                      { k: t.filterQualification, v: post.qualification },
                      { k: 'Age Limit', v: post.ageLimit || 'As per notification' },
                      { k: 'Application Fee', v: post.applicationFee || 'Check official notice' },
                      { k: 'Application Begin', v: post.startDate || '—', mono: true },
                      { k: t.lastDateLabel, v: post.lastDate || '—', mono: true },
                      { k: t.examDateLabel, v: post.examDate || 'To be notified', mono: true },
                      { k: 'Admit Card Release', v: post.admitCardDate || 'Before Exam', mono: true },
                    ].map((row) => (
                      <div
                        key={row.k}
                        className="print-spec-row grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-4 py-3.5 bg-white dark:bg-[#11161D]"
                      >
                        <dt className="text-xs font-medium text-stone-500 dark:text-stone-400">
                          {row.k}
                        </dt>
                        <dd
                          className={`sm:col-span-2 text-stone-900 dark:text-stone-100 ${
                            row.mono ? 'font-mono-tabular' : ''
                          }`}
                        >
                          {row.v}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </div>

                {/* Print-Only Full Official URLs Directory (Readable on Paper & PDF) */}
                <section className="print-only print-sheet-card print-avoid-break rounded-xl border border-stone-300 p-4 space-y-2.5">
                  <h2 className="font-display text-xs font-bold uppercase tracking-wider text-stone-900 border-b border-stone-200 pb-1.5">
                    Official Reference Links
                  </h2>
                  <dl className="space-y-2 text-xs">
                    {officialApplyUrl && (
                      <div className="print-spec-row">
                        <dt className="font-semibold">{primaryActionLabel}</dt>
                        <dd className="font-mono-tabular print-url">{officialApplyUrl}</dd>
                      </div>
                    )}
                    {officialAdmitUrl && (
                      <div className="print-spec-row">
                        <dt className="font-semibold">{t.downloadAdmitCard}</dt>
                        <dd className="font-mono-tabular print-url">{officialAdmitUrl}</dd>
                      </div>
                    )}
                    {officialNotifUrl && (
                      <div className="print-spec-row">
                        <dt className="font-semibold">{t.officialNotification}</dt>
                        <dd className="font-mono-tabular print-url">{officialNotifUrl}</dd>
                      </div>
                    )}
                    {officialSiteUrl && (
                      <div className="print-spec-row">
                        <dt className="font-semibold">{t.officialPortal}</dt>
                        <dd className="font-mono-tabular print-url">{officialSiteUrl}</dd>
                      </div>
                    )}
                    {extraImportantLinks.map((linkItem) => (
                      <div key={`print-${linkItem.label}-${linkItem.url}`} className="print-spec-row">
                        <dt className="font-semibold">{linkItem.label}</dt>
                        <dd className="font-mono-tabular print-url">{linkItem.url}</dd>
                      </div>
                    ))}
                  </dl>
                </section>

                {/* SarkariResult-Style Important Official Links Table */}
                <section className="no-print rounded-xl border border-[#8C0101]/25 dark:border-stone-800 overflow-hidden">
                  <div className="bg-[#8C0101] dark:bg-[#7F1D1D] px-4 py-2.5 flex items-center justify-between gap-2 text-white">
                    <h2 className="font-display text-xs sm:text-sm font-extrabold tracking-tight text-white">
                      Some Useful Important Official Links
                    </h2>
                    {officialHost && (
                      <span className="text-[11px] font-mono-tabular text-white/85 truncate">
                        {officialHost}
                      </span>
                    )}
                  </div>
                  <div className="divide-y divide-stone-200/80 dark:divide-stone-800/80 bg-white dark:bg-[#11161D] text-xs sm:text-sm">
                    {officialApplyUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3">
                        <span className="font-bold text-stone-800 dark:text-stone-100">
                          {primaryActionLabel}
                        </span>
                        <div className="sm:text-right min-w-0">
                          <a
                            href={officialApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 max-w-full font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2 break-all sm:break-normal"
                          >
                            <span>Click Here ({getDisplayHost(officialApplyUrl)})</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    )}

                    {officialAdmitUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3">
                        <span className="font-bold text-stone-800 dark:text-stone-100">
                          {t.downloadAdmitCard}
                        </span>
                        <div className="sm:text-right min-w-0">
                          <a
                            href={officialAdmitUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 max-w-full font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2 break-all sm:break-normal"
                          >
                            <span>Click Here ({getDisplayHost(officialAdmitUrl)})</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3">
                      <span className="font-bold text-stone-800 dark:text-stone-100">
                        {t.officialNotification}
                      </span>
                      <div className="flex flex-wrap items-center sm:justify-end gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openPdfModal(
                              'notification',
                              officialNotifUrl,
                              `Official Notification Document · ${post.organization}`
                            )
                          }
                          className="inline-flex items-center gap-1 font-semibold text-[#8C0101] dark:text-[#F87171] hover:underline underline-offset-2 cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View PDF</span>
                        </button>
                        {officialNotifUrl && (
                          <a
                            href={officialNotifUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2"
                          >
                            <span>Official Source</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3">
                      <span className="font-bold text-stone-800 dark:text-stone-100">
                        Syllabus &amp; Exam Pattern Brochure
                      </span>
                      <div className="flex flex-wrap items-center sm:justify-end gap-3">
                        <button
                          type="button"
                          onClick={() =>
                            openPdfModal(
                              'syllabus',
                              officialSyllabusUrl,
                              `Syllabus & Exam Pattern Brochure · ${post.organization}`
                            )
                          }
                          className="inline-flex items-center gap-1 font-semibold text-[#135E5A] dark:text-teal-400 hover:underline underline-offset-2 cursor-pointer"
                        >
                          <BookOpen className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>View Syllabus PDF</span>
                        </button>
                        {officialSyllabusUrl && officialSyllabusUrl !== officialNotifUrl && (
                          <a
                            href={officialSyllabusUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2"
                          >
                            <span>Brochure Link</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        )}
                      </div>
                    </div>

                    {officialSiteUrl && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3">
                        <span className="font-bold text-stone-800 dark:text-stone-100">
                          {t.officialPortal}
                        </span>
                        <div className="sm:text-right min-w-0">
                          <a
                            href={officialSiteUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 max-w-full font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2 break-all sm:break-normal"
                          >
                            <span>{getDisplayHost(officialSiteUrl) || 'Official Website'}</span>
                            <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          </a>
                        </div>
                      </div>
                    )}

                    {extraImportantLinks.map((linkItem) => {
                      const looksLikeSyllabus =
                        /(syllabus|brochure|scheme|pattern|curriculum|prospectus|bulletin)/i.test(
                          linkItem.label
                        );
                      const canInlinePreview =
                        isDirectPdfUrl(linkItem.url) ||
                        looksLikeSyllabus ||
                        /(notification|advt|advertisement|notice|pdf)/i.test(linkItem.label);

                      return (
                        <div
                          key={`${linkItem.label}-${linkItem.url}`}
                          className="grid grid-cols-1 sm:grid-cols-2 items-center gap-1.5 sm:gap-2 px-4 py-3"
                        >
                          <span className="font-bold text-stone-800 dark:text-stone-100">
                            {linkItem.label}
                          </span>
                          <div className="flex flex-wrap items-center sm:justify-end gap-3 min-w-0">
                            {canInlinePreview && (
                              <button
                                type="button"
                                onClick={() =>
                                  openPdfModal(
                                    looksLikeSyllabus ? 'syllabus' : 'notification',
                                    linkItem.url,
                                    `${linkItem.label} · ${post.organization}`
                                  )
                                }
                                className="inline-flex items-center gap-1 font-semibold text-[#8C0101] dark:text-[#F87171] hover:underline underline-offset-2 whitespace-nowrap cursor-pointer"
                              >
                                <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Preview PDF</span>
                              </button>
                            )}
                            <a
                              href={linkItem.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 max-w-full font-bold text-[#0000EE] dark:text-blue-400 hover:text-[#8C0101] dark:hover:text-[#F87171] hover:underline underline-offset-2 break-all sm:break-normal"
                            >
                              <span>
                                Click Here ({getDisplayHost(linkItem.url) || 'Official Link'})
                              </span>
                              <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                            </a>
                          </div>
                        </div>
                      );
                    })}

                    {hydratingLinks && (
                      <div className="px-4 py-2.5 text-xs text-stone-500 dark:text-stone-400">
                        Loading additional official links...
                      </div>
                    )}
                  </div>
                </section>

                {/* Secondary Actions Row */}
                <div className="no-print grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 sm:gap-2.5 pt-1">
                  {officialAdmitUrl && (
                    <a
                      href={officialAdmitUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-medium text-stone-800 dark:text-stone-100 hover:border-stone-400 transition-colors whitespace-nowrap shrink-0"
                    >
                      <FileDown
                        className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0"
                        aria-hidden="true"
                      />
                      <span className="truncate">{t.downloadAdmitCard}</span>
                    </a>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      openPdfModal(
                        'notification',
                        officialNotifUrl,
                        `Official Notification Document · ${post.organization}`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] hover:text-[#8B1E24] dark:hover:border-[#E05A5F] dark:hover:text-[#F87171] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <FileText
                      className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">{t.previewNotificationPdf}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      openPdfModal(
                        'syllabus',
                        officialSyllabusUrl,
                        `Syllabus & Exam Pattern Brochure · ${post.organization}`
                      )
                    }
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#135E5A] hover:text-[#135E5A] dark:hover:border-teal-400 dark:hover:text-teal-300 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <BookOpen
                      className="w-4 h-4 text-[#135E5A] dark:text-teal-400 shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">Syllabus Brochure</span>
                  </button>

                  <button
                    type="button"
                    onClick={handlePrintJob}
                    className="inline-flex items-center justify-center gap-1.5 sm:gap-2 rounded-xl sm:rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] hover:text-[#8B1E24] dark:hover:border-[#E05A5F] dark:hover:text-[#F87171] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                    <span>Print Job</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      void toggleSaveJob(post).catch(() => {
                        pushToast('Unable to save job', 'Please check your connection and try again.', 'alert');
                      });
                    }}
                    className={`inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      saved
                        ? 'border-[#8B1E24] bg-[#8B1E24]/8 text-[#8B1E24] dark:border-[#E05A5F] dark:text-[#F87171]'
                        : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-stone-400'
                    }`}
                  >
                    {saved ? (
                      <BookmarkCheck className="w-4 h-4 shrink-0" />
                    ) : (
                      <Bookmark className="w-4 h-4 shrink-0" />
                    )}
                    <span>{saved ? t.savedJob : t.saveJob}</span>
                  </button>

                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => setEditingLinks((v) => !v)}
                      className={`inline-flex items-center justify-center gap-1.5 rounded-xl sm:rounded-lg border px-3 sm:px-4 py-2 min-h-[42px] sm:min-h-0 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                        editingLinks
                          ? 'border-[#8B1E24] bg-[#8B1E24]/8 text-[#8B1E24] dark:border-[#E05A5F] dark:text-[#F87171]'
                          : 'border-stone-200 dark:border-stone-700 text-stone-700 dark:text-stone-200 hover:border-stone-400'
                      }`}
                    >
                      <Link2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span className="truncate">
                        {editingLinks ? 'Close Link Editor' : 'Update Live Links'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Admin Real-Time Live Link Editor */}
                {isAdmin && editingLinks && (
                  <form
                    onSubmit={(e) => void handleSaveLiveLinks(e)}
                    className="no-print rounded-xl border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0B0F14] p-4 space-y-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold text-stone-900 dark:text-stone-100">
                        Update Live Official Links (Syncs Immediately)
                      </p>
                      <span className="text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
                        HTTPS required
                      </span>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Direct Apply / Result URL *
                        </label>
                        <input
                          type="url"
                          required
                          maxLength={300}
                          value={linkApplyUrl}
                          onChange={(e) => setLinkApplyUrl(e.target.value)}
                          placeholder="https://ssc.gov.in/"
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Admit Card Download URL
                        </label>
                        <input
                          type="url"
                          maxLength={300}
                          value={linkAdmitUrl}
                          onChange={(e) => setLinkAdmitUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Official Notification URL
                        </label>
                        <input
                          type="url"
                          maxLength={300}
                          value={linkNotifUrl}
                          onChange={(e) => setLinkNotifUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Official Portal Website
                        </label>
                        <input
                          type="url"
                          maxLength={200}
                          value={linkOfficialUrl}
                          onChange={(e) => setLinkOfficialUrl(e.target.value)}
                          placeholder="https://..."
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Last Date
                        </label>
                        <input
                          type="text"
                          maxLength={32}
                          value={linkLastDate}
                          onChange={(e) => setLinkLastDate(e.target.value)}
                          placeholder="YYYY-MM-DD"
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                          Listing Status
                        </label>
                        <select
                          value={linkStatus}
                          onChange={(e) => setLinkStatus(e.target.value as PostStatus)}
                          className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                        >
                          <option value="active">Active</option>
                          <option value="closing_soon">Closing Soon</option>
                          <option value="released">Released</option>
                          <option value="archived">Archived</option>
                        </select>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-stone-200 dark:border-stone-800">
                      <label className="inline-flex items-center gap-2 text-xs text-stone-700 dark:text-stone-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={linkBroadcast}
                          onChange={(e) => setLinkBroadcast(e.target.checked)}
                          className="accent-[#8B1E24] rounded"
                        />
                        <span>Broadcast real-time link update alert</span>
                      </label>
                      <button
                        type="submit"
                        disabled={savingLinks}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{savingLinks ? 'Syncing...' : 'Save Live Links'}</span>
                      </button>
                    </div>
                  </form>
                )}
              </>
            ) : activeSubTab === 'notification_pdf' ? (
              <NotificationPdfPreviewer post={post} />
            ) : (
              <div className="space-y-6">
                <div className="no-print space-y-3">
                  <p className="text-sm text-stone-600 dark:text-stone-300 leading-relaxed">
                    {t.admitCardSlipDesc}
                  </p>
                  <div className="flex flex-wrap items-center gap-3">
                    <a
                      href={officialAdmitUrl || officialApplyUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
                    >
                      <FileDown className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {t.downloadAdmitCard} ({post.organization})
                      </span>
                      <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </a>
                    {officialSiteUrl && (
                      <a
                        href={officialSiteUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 px-3.5 py-2.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-stone-400 transition-colors"
                      >
                        <span>{t.officialPortal}</span>
                        <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                      </a>
                    )}
                  </div>
                </div>

                {/* Offline Printable Exam-Day Slip Inputs */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 no-print pt-3 border-t border-stone-100 dark:border-stone-800/80">
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.candidateName}
                    </label>
                    <input
                      type="text"
                      value={candidateName}
                      onChange={(e) => setCandidateName(e.target.value)}
                      placeholder="e.g. Aarav Sharma"
                      className="w-full h-10 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-sm text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.registrationNo}
                    </label>
                    <input
                      type="text"
                      value={regNumber}
                      onChange={(e) => setRegNumber(e.target.value)}
                      placeholder="e.g. 2026-REG-884120"
                      className="w-full h-10 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-sm font-mono-tabular text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.dobLabel}
                    </label>
                    <input
                      type="date"
                      value={dob}
                      onChange={(e) => setDob(e.target.value)}
                      className="w-full h-10 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-sm font-mono-tabular text-stone-900 dark:text-stone-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                      {t.examCenter}
                    </label>
                    <input
                      type="text"
                      value={examCenter}
                      onChange={(e) => setExamCenter(e.target.value)}
                      placeholder="e.g. Lucknow Sector-B Ion Digital Zone"
                      className="w-full h-10 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-sm text-stone-900 dark:text-stone-100"
                    />
                  </div>
                </div>

                {/* Printable Candidate Verification Card */}
                <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-[#FAFAF8] dark:bg-[#0B0F14] p-4 sm:p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 sm:gap-4 border-b border-stone-200/80 dark:border-stone-800 pb-3">
                    <div className="min-w-0">
                      <p className="text-xs font-medium text-[#8B1E24] dark:text-[#F87171]">
                        Exam-Day Reference &amp; Admit Card Checklist
                      </p>
                      <h2 className="mt-0.5 text-base font-bold text-stone-900 dark:text-stone-100">
                        {post.title}
                      </h2>
                      <p className="text-xs text-stone-500 dark:text-stone-400">
                        {post.organization}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => window.print()}
                      className="no-print self-start inline-flex items-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 py-2 sm:py-1.5 text-xs font-medium text-stone-800 dark:text-stone-100 hover:border-stone-400 cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{t.printSlip}</span>
                    </button>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                    <div className="min-w-0">
                      <span className="text-stone-500 dark:text-stone-400 block">Candidate</span>
                      <span className="font-semibold text-stone-900 dark:text-stone-100 break-words">
                        {candidateName || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-stone-500 dark:text-stone-400 block">
                        Reg / Roll No.
                      </span>
                      <span className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100 break-all">
                        {regNumber || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-stone-500 dark:text-stone-400 block">Exam Date</span>
                      <span className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100 break-words">
                        {post.examDate || '—'}
                      </span>
                    </div>
                    <div className="min-w-0">
                      <span className="text-stone-500 dark:text-stone-400 block">Exam Center</span>
                      <span className="font-semibold text-stone-900 dark:text-stone-100 break-words">
                        {examCenter || '—'}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-stone-200/80 dark:border-stone-800 text-xs text-stone-600 dark:text-stone-400 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-stone-800 dark:text-stone-200">
                        Interactive Exam-Day Checklist
                      </p>
                      <span className="font-mono-tabular font-semibold text-[#8B1E24] dark:text-[#F87171] shrink-0">
                        {checkedCount} / {examChecklistItems.length} Ready
                      </span>
                    </div>
                    <div className="space-y-2">
                      {examChecklistItems.map((item) => {
                        const done = Boolean(checkedDocs[item.key]);
                        return (
                          <label
                            key={item.key}
                            className="flex items-start gap-2.5 cursor-pointer select-none py-0.5 min-w-0"
                          >
                            <input
                              type="checkbox"
                              checked={done}
                              onChange={() => toggleExamDoc(item.key)}
                              className="mt-0.5 accent-[#8B1E24] rounded cursor-pointer shrink-0"
                            />
                            <span
                              className={`min-w-0 break-words ${
                                done
                                  ? 'line-through text-stone-400 dark:text-stone-500'
                                  : 'text-stone-700 dark:text-stone-300'
                              }`}
                            >
                              {item.label}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Print-Only Footer Disclaimer & Source URL */}
          <footer className="print-only px-5 py-3 border-t border-stone-300 text-[9pt] print-muted space-y-1">
            <p className="font-mono-tabular print-url">Source: {sharePageUrl}</p>
            <p>
              Disclaimer: Always verify application dates, eligibility criteria, fees, and roll
              numbers directly on the linked official recruitment portal before applying.
            </p>
          </footer>
        </article>

        {/* Right Sidebar (4 cols): Quick Facts + Related Notices */}
        <aside className="no-print lg:col-span-4 min-w-0 space-y-5">
          {/* Quick Dates & Key Summary */}
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#11161D] p-4 sm:p-5 space-y-4">
            <h2 className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100">
              Quick Overview
            </h2>
            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400">Category</dt>
                <dd className="font-medium text-stone-900 dark:text-stone-100">{post.category}</dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400">Qualification</dt>
                <dd className="font-medium text-stone-900 dark:text-stone-100">
                  {post.qualification}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400">{t.vacanciesLabel}</dt>
                <dd className="font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                  {post.vacancies > 0 ? post.vacancies.toLocaleString('en-IN') : '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400">{t.lastDateLabel}</dt>
                <dd
                  className={`font-mono-tabular font-semibold ${
                    post.status === 'closing_soon'
                      ? 'text-amber-700 dark:text-amber-400'
                      : 'text-stone-900 dark:text-stone-100'
                  }`}
                >
                  {post.lastDate || '—'}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-3">
                <dt className="text-stone-500 dark:text-stone-400">{t.examDateLabel}</dt>
                <dd className="font-mono-tabular font-medium text-stone-900 dark:text-stone-100">
                  {post.examDate || 'To be notified'}
                </dd>
              </div>
            </dl>
            {officialApplyUrl && (
              <a
                href={officialApplyUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2.5 text-xs font-semibold text-white transition-colors"
              >
                <span>{t.applyNow}</span>
                <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
              </a>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1 border-t border-stone-100 dark:border-stone-800/80">
              <button
                type="button"
                onClick={() =>
                  openPdfModal(
                    'notification',
                    officialNotifUrl,
                    `Official Notification Document · ${post.organization}`
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] hover:border-[#8B1E24] hover:text-[#8B1E24] dark:hover:border-[#E05A5F] dark:hover:text-[#F87171] px-2.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <FileText className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Notice PDF</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  openPdfModal(
                    'syllabus',
                    officialSyllabusUrl,
                    `Syllabus & Exam Pattern Brochure · ${post.organization}`
                  )
                }
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] hover:border-[#135E5A] hover:text-[#135E5A] dark:hover:border-teal-400 dark:hover:text-teal-300 px-2.5 py-2 text-xs font-semibold text-stone-700 dark:text-stone-200 transition-colors cursor-pointer whitespace-nowrap"
              >
                <BookOpen className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Syllabus PDF</span>
              </button>
            </div>
          </div>

          {/* Historical Competitiveness Benchmark Card */}
          {competitiveness && (
            <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#11161D] p-4 sm:p-5 space-y-3.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Competition Index
                </h2>
                <CompetitivenessTag metrics={competitiveness} />
              </div>

              <div className="flex items-baseline justify-between gap-2">
                <p className="text-2xl font-extrabold tracking-tight font-mono-tabular text-stone-950 dark:text-white leading-none">
                  {competitiveness.ratioLabel}
                </p>
                <span className="text-[11px] font-medium text-stone-500 dark:text-stone-400">
                  est. applicants per seat
                </span>
              </div>

              {/* 3-Tier Visual Competition Meter */}
              <div className="space-y-1.5">
                <div
                  className="grid grid-cols-3 gap-1.5"
                  aria-label={`Competition tier: ${competitiveness.label}`}
                >
                  <div
                    className={`h-2 rounded-full transition-colors ${
                      competitiveness.level === 'easy'
                        ? 'bg-emerald-600 dark:bg-emerald-400'
                        : 'bg-emerald-200/70 dark:bg-emerald-950/60'
                    }`}
                  />
                  <div
                    className={`h-2 rounded-full transition-colors ${
                      competitiveness.level === 'moderate'
                        ? 'bg-amber-500 dark:bg-amber-400'
                        : 'bg-amber-200/70 dark:bg-amber-950/60'
                    }`}
                  />
                  <div
                    className={`h-2 rounded-full transition-colors ${
                      competitiveness.level === 'competitive'
                        ? 'bg-[#9F1239] dark:bg-rose-400'
                        : 'bg-rose-200/70 dark:bg-rose-950/60'
                    }`}
                  />
                </div>
                <div className="flex items-center justify-between text-[10.5px] font-mono-tabular text-stone-500 dark:text-stone-400">
                  <span className={competitiveness.level === 'easy' ? 'font-bold text-emerald-700 dark:text-emerald-300' : ''}>
                    Easy &lt;85:1
                  </span>
                  <span className={competitiveness.level === 'moderate' ? 'font-bold text-amber-700 dark:text-amber-300' : ''}>
                    Mod 85–220:1
                  </span>
                  <span className={competitiveness.level === 'competitive' ? 'font-bold text-[#9F1239] dark:text-rose-300' : ''}>
                    High &gt;220:1
                  </span>
                </div>
              </div>

              <div className="pt-2.5 border-t border-stone-100 dark:border-stone-800/80 space-y-1.5 text-xs">
                <p className="text-stone-700 dark:text-stone-300 leading-relaxed">
                  {competitiveness.guidance}
                </p>
                <p className="text-[11px] text-stone-500 dark:text-stone-400">
                  Basis: {competitiveness.basis}
                </p>
              </div>
            </div>
          )}

          {/* Share Job Alert Card */}
          <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#11161D] p-4 sm:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <Share2 className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0" aria-hidden="true" />
                <h2 className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Share Job Alert
                </h2>
              </div>
              <span className="text-[11px] text-stone-500 dark:text-stone-400 shrink-0">
                Direct link
              </span>
            </div>

            <p className="text-xs text-stone-500 dark:text-stone-400 leading-relaxed">
              Send this recruitment notice with dates and official apply details to study groups or friends.
            </p>

            <div className="grid grid-cols-2 gap-2">
              <a
                href={whatsappShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-emerald-200 dark:border-emerald-900/60 bg-emerald-50/70 dark:bg-emerald-950/30 hover:bg-emerald-100/80 dark:hover:bg-emerald-900/40 px-3 py-2 text-xs font-semibold text-emerald-800 dark:text-emerald-300 transition-colors whitespace-nowrap"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M12.03 2C6.51 2 2.04 6.47 2.04 12c0 1.77.46 3.5 1.34 5.02L2 22l5.12-1.34A9.93 9.93 0 0 0 12.03 22C17.54 22 22 17.52 22 12S17.54 2 12.03 2Zm5.84 14.12c-.25.7-1.45 1.34-2 1.42-.51.08-1.15.11-1.86-.12-.43-.14-.98-.32-1.69-.63-2.97-1.28-4.91-4.29-5.06-4.49-.15-.2-1.21-1.61-1.21-3.07 0-1.46.77-2.18 1.04-2.48.27-.3.59-.37.79-.37.2 0 .4 0 .57.01.18.01.43-.07.67.51.25.6.84 2.06.92 2.21.07.15.12.32.02.52-.1.2-.15.32-.3.5-.15.17-.31.39-.45.52-.15.15-.3.31-.13.61.17.3.77 1.27 1.65 2.06 1.14 1.01 2.1 1.33 2.4 1.48.3.15.47.12.64-.07.17-.2.74-.86.94-1.16.2-.3.4-.25.67-.15.27.1 1.73.82 2.03.97.3.15.5.22.57.35.07.12.07.72-.18 1.42Z" />
                </svg>
                <span>WhatsApp</span>
              </a>

              <a
                href={telegramShareUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-sky-200 dark:border-sky-900/60 bg-sky-50/70 dark:bg-sky-950/30 hover:bg-sky-100/80 dark:hover:bg-sky-900/40 px-3 py-2 text-xs font-semibold text-sky-800 dark:text-sky-300 transition-colors whitespace-nowrap"
              >
                <svg
                  viewBox="0 0 24 24"
                  fill="currentColor"
                  className="w-3.5 h-3.5 shrink-0"
                  aria-hidden="true"
                >
                  <path d="M21.94 4.66a1.5 1.5 0 0 0-1.64-.24L3.02 11.17a1.1 1.1 0 0 0 .06 2.07l4.26 1.38 1.64 5.14a.9.9 0 0 0 1.5.36l2.37-2.43 4.35 3.19a1.25 1.25 0 0 0 1.96-.74l2.99-14.12a1.5 1.5 0 0 0-.21-1.36ZM18.4 7.7l-7.9 7.12-.32 2.94-1.14-3.57 9.36-6.49Z" />
                </svg>
                <span>Telegram</span>
              </a>
            </div>

            <button
              type="button"
              onClick={() => void handleSharePageUrl()}
              className="w-full inline-flex items-center justify-center gap-1.5 rounded-lg border border-stone-200 dark:border-stone-700 bg-[#FAFAF8] dark:bg-[#0D1117] hover:border-stone-400 dark:hover:border-stone-500 px-3 py-2 text-xs font-medium text-stone-700 dark:text-stone-200 transition-colors cursor-pointer"
            >
              {copiedPage ? (
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5 text-stone-500 dark:text-stone-400 shrink-0" aria-hidden="true" />
              )}
              <span>{copiedPage ? 'Job Alert Link Copied' : 'Copy Direct Page Link'}</span>
            </button>
          </div>

          {/* Related Notices */}
          {relatedPosts.length > 0 && (
            <div className="rounded-xl border border-stone-200/80 dark:border-stone-800/80 bg-white dark:bg-[#11161D] overflow-hidden">
              <div className="px-5 py-3.5 border-b border-stone-100 dark:border-stone-800/80">
                <h2 className="text-sm font-bold tracking-tight text-stone-900 dark:text-stone-100">
                  Related Notices
                </h2>
              </div>
              <ul className="divide-y divide-stone-100 dark:divide-stone-800/70">
                {relatedPosts.map((rel) => (
                  <li key={rel.id}>
                    <Link
                      to={getPostPath(rel.id, rel.section === 'admit_card')}
                      className="block px-5 py-3.5 hover:bg-stone-50/80 dark:hover:bg-stone-800/30 transition-colors group"
                    >
                      <p className="text-xs font-medium text-stone-900 dark:text-stone-100 group-hover:text-[#8B1E24] dark:group-hover:text-[#F87171] leading-snug transition-colors">
                        {getLocalizedTitle(rel)}
                      </p>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-tabular text-stone-500 dark:text-stone-400">
                        <CompetitivenessTag post={rel} />
                        <span>
                          {rel.category}
                          {rel.vacancies > 0
                            ? ` · ${rel.vacancies.toLocaleString('en-IN')} Posts`
                            : ''}
                          {rel.lastDate ? ` · ${rel.lastDate}` : ''}
                        </span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>

      {/* Native Mobile Sticky Bottom Action Bar (<lg) */}
      <div className="lg:hidden no-print fixed bottom-0 inset-x-0 z-40 pb-safe border-t border-stone-200/90 dark:border-stone-800/90 bg-white/95 dark:bg-[#11161D]/95 backdrop-blur-md shadow-[0_-4px_20px_-6px_rgba(15,23,42,0.12)] dark:shadow-[0_-4px_20px_-6px_rgba(0,0,0,0.5)]">
        <div className="px-3 py-2.5 flex items-center gap-2 max-w-xl mx-auto">
          <button
            type="button"
            onClick={() => {
              void toggleSaveJob(post).catch(() => {
                pushToast('Unable to save job', 'Please check your connection and try again.', 'alert');
              });
            }}
            aria-label={saved ? t.savedJob : t.saveJob}
            className={`inline-flex items-center justify-center w-11 h-11 rounded-xl border transition-all active:scale-95 shrink-0 cursor-pointer ${
              saved
                ? 'border-[#8B1E24] bg-[#8B1E24]/10 text-[#8B1E24] dark:border-[#E05A5F] dark:bg-[#E05A5F]/15 dark:text-[#F87171]'
                : 'border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200'
            }`}
          >
            {saved ? <BookmarkCheck className="w-5 h-5" /> : <Bookmark className="w-5 h-5" />}
          </button>

          <button
            type="button"
            onClick={() => void handleSharePageUrl()}
            aria-label="Copy share link"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            {copiedPage ? (
              <Check className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />
            ) : (
              <Share2 className="w-5 h-5" />
            )}
          </button>

          <button
            type="button"
            onClick={() =>
              openPdfModal(
                post.section === 'syllabus' ? 'syllabus' : 'notification',
                post.section === 'syllabus' ? officialSyllabusUrl : officialNotifUrl
              )
            }
            aria-label="Open Notification & Syllabus PDF Viewer"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <FileText className="w-5 h-5" />
          </button>

          <button
            type="button"
            onClick={handlePrintJob}
            aria-label="Print Job"
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border border-stone-200 dark:border-stone-700 bg-white dark:bg-[#161B22] text-stone-700 dark:text-stone-200 active:scale-95 transition-all shrink-0 cursor-pointer"
          >
            <Printer className="w-5 h-5" />
          </button>

          {officialApplyUrl ? (
            <a
              href={officialApplyUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 min-w-0 h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] px-4 text-sm font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap"
            >
              <span className="truncate">{primaryActionLabel}</span>
              <ArrowUpRight className="w-4 h-4 shrink-0" aria-hidden="true" />
            </a>
          ) : (
            <button
              type="button"
              onClick={() => openPdfModal('notification', officialNotifUrl)}
              className="flex-1 min-w-0 h-11 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#8B1E24] dark:bg-[#C8373E] px-4 text-sm font-semibold text-white active:scale-[0.98] transition-all whitespace-nowrap cursor-pointer"
            >
              <FileText className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{t.previewNotificationPdf}</span>
            </button>
          )}
        </div>
      </div>

      {/* Inline PDF Viewer Modal for Official Notifications & Syllabus Brochures */}
      <NotificationPdfModal
        post={pdfModal.open ? post : null}
        initialDocument={pdfModal.docType}
        initialExternalUrl={pdfModal.externalUrl}
        documentLabel={pdfModal.label}
        onClose={() => setPdfModal((prev) => ({ ...prev, open: false }))}
      />
    </div>
  );
};
