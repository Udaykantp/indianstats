import React, { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Check,
  CloudUpload,
  Download,
  FileSpreadsheet,
  Link2,
  Plus,
  Printer,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
} from 'lucide-react';
import { NewPostInput, usePortal } from '../contexts/PortalContext';
import {
  ALL_CATEGORIES,
  ALL_QUALIFICATIONS,
  ALL_STATES,
  AdminReport,
  ExamCategory,
  PostSection,
  PostStatus,
  QualificationLevel,
  ReportType,
  SarkariPost,
} from '../types/portal';
import { resolveOfficialUrl } from '../utils/officialLinks';
import { formatSafeIsoDate } from '../utils/safeHelpers';

const DEFAULT_FORM: NewPostInput = {
  title: '',
  titleHi: '',
  titleMr: '',
  organization: '',
  section: 'latest_job',
  category: 'SSC',
  state: 'All India',
  qualification: 'Graduate',
  vacancies: 1000,
  ageLimit: '18 – 30 Years',
  applicationFee: 'Gen/OBC: ₹100 · SC/ST/Female: ₹0',
  salaryRange: '',
  payScale: '',
  payLevel: '',
  inHandEstimate: '',
  startDate: new Date().toISOString().slice(0, 10),
  lastDate: '2026-12-31',
  examDate: 'February 2027',
  admitCardDate: '10 Days Before Exam',
  applyUrl: 'https://ssc.gov.in/',
  admitCardUrl: 'https://ssc.gov.in/',
  notificationUrl: 'https://ssc.gov.in/',
  officialWebsite: 'https://ssc.gov.in/',
  summary: '',
  summaryHi: '',
  isFeatured: true,
  status: 'active',
  broadcastAlert: true,
};

export const AdminView: React.FC = () => {
  const {
    user,
    isAdmin,
    t,
    posts,
    firestorePostIds,
    liveSyncMeta,
    refreshLiveSync,
    syncLivePostsToFirestore,
    adminReports,
    publishPost,
    updatePostLinks,
    deletePost,
    syncDefaultCatalogToFirestore,
    generateAdminReport,
    signInWithGoogle,
    pushToast,
  } = usePortal();

  const [form, setForm] = useState<NewPostInput>(DEFAULT_FORM);
  const [publishing, setPublishing] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [pushingLiveCloud, setPushingLiveCloud] = useState(false);

  const [linkSearch, setLinkSearch] = useState('');
  const [editingPostId, setEditingPostId] = useState<string | null>(null);
  const [linkDraft, setLinkDraft] = useState<{
    applyUrl: string;
    admitCardUrl: string;
    notificationUrl: string;
    officialWebsite: string;
    lastDate: string;
    status: PostStatus;
    broadcastAlert: boolean;
  }>({
    applyUrl: '',
    admitCardUrl: '',
    notificationUrl: '',
    officialWebsite: '',
    lastDate: '',
    status: 'active',
    broadcastAlert: true,
  });
  const [savingLinkId, setSavingLinkId] = useState<string | null>(null);

  const [reportType, setReportType] = useState<ReportType>('vacancy_summary');
  const [reportTitle, setReportTitle] = useState('Monthly Recruitment & Vacancy Audit');
  const [reportNotes, setReportNotes] = useState('');
  const [activeReport, setActiveReport] = useState<AdminReport | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const filteredLinkPosts = useMemo(() => {
    const q = linkSearch.trim().toLowerCase();
    if (!q) return posts;
    return posts.filter((p) => {
      const hay = `${p.title} ${p.organization} ${p.category} ${p.section} ${p.applyUrl}`.toLowerCase();
      return hay.includes(q);
    });
  }, [posts, linkSearch]);

  const startEditingLinks = (post: SarkariPost) => {
    if (editingPostId === post.id) {
      setEditingPostId(null);
      return;
    }
    setEditingPostId(post.id);
    setLinkDraft({
      applyUrl: post.applyUrl || '',
      admitCardUrl: post.admitCardUrl || '',
      notificationUrl: post.notificationUrl || '',
      officialWebsite: post.officialWebsite || '',
      lastDate: post.lastDate || '',
      status: post.status,
      broadcastAlert: true,
    });
  };

  const handleSaveRowLinks = async (e: React.FormEvent, post: SarkariPost) => {
    e.preventDefault();
    setSavingLinkId(post.id);
    try {
      const ok = await updatePostLinks(post, linkDraft);
      if (ok) {
        setEditingPostId(null);
      }
    } catch {
      pushToast('Link update failed', 'Please check your admin permissions and try again.', 'alert');
    } finally {
      setSavingLinkId(null);
    }
  };

  const liveMetrics = useMemo(() => {
    const totalVacancies = posts.reduce((acc, p) => acc + p.vacancies, 0);
    const byCategory = new Map<string, { posts: number; vacancies: number }>();
    for (const p of posts) {
      const curr = byCategory.get(p.category) || { posts: 0, vacancies: 0 };
      curr.posts += 1;
      curr.vacancies += p.vacancies;
      byCategory.set(p.category, curr);
    }
    const categoryRows = Array.from(byCategory.entries())
      .map(([cat, data]) => ({ category: cat, ...data }))
      .sort((a, b) => b.vacancies - a.vacancies);

    return {
      totalPosts: posts.length,
      totalVacancies,
      activeJobs: posts.filter((p) => p.section === 'latest_job').length,
      results: posts.filter((p) => p.section === 'result').length,
      admitCards: posts.filter((p) => p.section === 'admit_card').length,
      closingSoon: posts.filter((p) => p.status === 'closing_soon').length,
      categoryRows,
    };
  }, [posts]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.title.trim() || !form.organization.trim()) return;
    setPublishing(true);
    try {
      await publishPost(form);
      setForm(DEFAULT_FORM);
    } catch {
      pushToast('Publish failed', 'Please verify your fields and admin access.', 'alert');
    } finally {
      setPublishing(false);
    }
  };

  const handleSyncCatalog = async () => {
    setSyncing(true);
    try {
      await syncDefaultCatalogToFirestore();
    } catch {
      pushToast('Catalog sync failed', 'Please try syncing again.', 'alert');
    } finally {
      setSyncing(false);
    }
  };

  const handlePushLiveSyncToCloud = async () => {
    setPushingLiveCloud(true);
    try {
      await syncLivePostsToFirestore();
    } catch {
      pushToast('Cloud push failed', 'Could not save live-synced updates right now.', 'alert');
    } finally {
      setPushingLiveCloud(false);
    }
  };

  const handleGenerateReport = async (e: React.FormEvent) => {
    e.preventDefault();
    setGeneratingReport(true);
    try {
      const rep = await generateAdminReport(reportType, reportTitle, reportNotes);
      setActiveReport(rep);
      setReportNotes('');
    } catch {
      pushToast('Report failed', 'Could not archive report right now.', 'alert');
    } finally {
      setGeneratingReport(false);
    }
  };

  const exportCsv = () => {
    const headers = [
      'ID',
      'Title',
      'Organization',
      'Section',
      'Category',
      'State',
      'Qualification',
      'Vacancies',
      'Last Date',
      'Status',
      'Official URL',
    ];
    const escape = (val: string | number) => `"${String(val).replace(/"/g, '""')}"`;
    const rows = posts.map((p) =>
      [
        p.id,
        p.title,
        p.organization,
        p.section,
        p.category,
        p.state,
        p.qualification,
        p.vacancies,
        p.lastDate,
        p.status,
        p.applyUrl,
      ]
        .map(escape)
        .join(',')
    );
    const csv = [headers.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `indian_stats_report_${new Date().toISOString().slice(0, 10)}.csv`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
    pushToast('CSV downloaded', `${posts.length} recruitment rows exported.`, 'success');
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 no-print">
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
            {t.adminTitle}
          </h1>
          <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
            {t.adminSubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={liveSyncMeta.syncing}
            onClick={() => void refreshLiveSync()}
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${liveSyncMeta.syncing ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{liveSyncMeta.syncing ? 'Syncing Live Feed...' : 'Sync Latest Now'}</span>
          </button>
          {isAdmin && (
            <button
              type="button"
              disabled={pushingLiveCloud || liveSyncMeta.totalSynced === 0}
              onClick={() => void handlePushLiveSyncToCloud()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{pushingLiveCloud ? 'Saving...' : 'Save Live Sync to Cloud'}</span>
            </button>
          )}
          {isAdmin && (
            <button
              type="button"
              disabled={syncing}
              onClick={() => void handleSyncCatalog()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3.5 py-2.5 sm:py-2 text-xs font-semibold text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] transition-colors cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              <CloudUpload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.syncCatalog}</span>
            </button>
          )}
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 rounded-lg bg-stone-900 dark:bg-stone-100 text-white dark:text-stone-900 px-3.5 py-2.5 sm:py-2 text-xs font-semibold hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.exportCsv}</span>
          </button>
        </div>
      </div>

      {/* Admin Verification Banner for Non-Admin Users */}
      {!isAdmin && (
        <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 no-print">
          <div className="flex items-start gap-3 min-w-0">
            <ShieldCheck
              className="w-5 h-5 text-[#8B1E24] dark:text-[#F87171] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Admin Publishing Access Restricted
              </h2>
              <p className="mt-0.5 text-xs text-stone-600 dark:text-stone-400 leading-relaxed break-words">
                {user
                  ? `Signed in as ${user.email}. Publishing new live listings and saving cloud reports requires verified admin privileges. You can still generate and export live CSV/Print reports below.`
                  : 'Sign in with a verified portal admin Google account to publish real-time recruitment notices, broadcast alerts, and archive cloud reports.'}
              </p>
            </div>
          </div>
          {!user && (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full sm:w-auto px-4 py-2.5 sm:py-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] text-white text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              {t.signIn}
            </button>
          )}
        </div>
      )}

      {/* Simple Report Generator Studio */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <form
          onSubmit={(e) => void handleGenerateReport(e)}
          className="lg:col-span-5 min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 space-y-4 no-print"
        >
          <div className="flex items-center gap-2">
            <FileSpreadsheet className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171]" aria-hidden="true" />
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              {t.generateReport}
            </h2>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
              Report Title
            </label>
            <input
              type="text"
              required
              minLength={3}
              maxLength={160}
              value={reportTitle}
              onChange={(e) => setReportTitle(e.target.value)}
              className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
              Report Type
            </label>
            <select
              value={reportType}
              onChange={(e) => setReportType(e.target.value as ReportType)}
              className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
            >
              <option value="vacancy_summary">Vacancy Summary Report</option>
              <option value="deadline_audit">Closing Deadlines Audit</option>
              <option value="category_breakdown">Department / Category Breakdown</option>
              <option value="full_portal_snapshot">Full Portal Snapshot</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
              Executive Notes (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={500}
              value={reportNotes}
              onChange={(e) => setReportNotes(e.target.value)}
              placeholder="Key highlights for this audit snapshot..."
              className="w-full rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] p-3 text-xs text-stone-900 dark:text-stone-100"
            />
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="submit"
              disabled={generatingReport}
              className="flex-1 h-10 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
            >
              {t.generateReport}
            </button>
            <button
              type="button"
              onClick={() => window.print()}
              className="h-10 px-3.5 inline-flex items-center gap-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-xs font-semibold text-stone-700 dark:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 cursor-pointer whitespace-nowrap shrink-0"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.printReport}</span>
            </button>
          </div>
        </form>

        {/* Printable Live Report Preview & Saved Cloud Reports */}
        <div className="lg:col-span-7 min-w-0 space-y-5 sm:space-y-6">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 space-y-4 sm:space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 sm:gap-4 border-b border-stone-200 dark:border-stone-800 pb-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-[#8B1E24] dark:text-[#F87171]">
                  Live Portal Analytics Report · {new Date().toISOString().slice(0, 10)}
                </p>
                <h3 className="mt-0.5 text-base sm:text-lg font-bold text-stone-900 dark:text-stone-100">
                  {activeReport ? activeReport.title : reportTitle}
                </h3>
              </div>
              <span className="text-xs font-mono-tabular text-stone-500 dark:text-stone-400 shrink-0">
                {activeReport ? activeReport.reportType : reportType}
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3">
              {[
                { k: 'Total Notices', v: liveMetrics.totalPosts.toLocaleString('en-IN') },
                { k: 'Total Vacancies', v: liveMetrics.totalVacancies.toLocaleString('en-IN') },
                { k: 'Latest Jobs', v: String(liveMetrics.activeJobs) },
                { k: 'Closing Soon', v: String(liveMetrics.closingSoon) },
              ].map((m) => (
                <div
                  key={m.k}
                  className="min-w-0 rounded-lg border border-stone-200/80 dark:border-stone-800 bg-stone-50 dark:bg-[#0D1117] px-3 sm:px-3.5 py-2.5"
                >
                  <span className="text-[11px] text-stone-500 dark:text-stone-400 block truncate">{m.k}</span>
                  <span className="text-base sm:text-lg font-bold font-mono-tabular text-stone-900 dark:text-stone-100">
                    {m.v}
                  </span>
                </div>
              ))}
            </div>

            <div className="overflow-x-auto subtle-scroll">
              <table className="w-full min-w-[300px] text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-stone-200 dark:border-stone-800 text-stone-500 dark:text-stone-400">
                    <th className="py-2 pr-3 font-semibold">Exam Category</th>
                    <th className="py-2 px-3 text-right font-semibold">Notices</th>
                    <th className="py-2 pl-3 text-right font-semibold">Open Vacancies</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-200/70 dark:divide-stone-800/70">
                  {liveMetrics.categoryRows.map((row) => (
                    <tr key={row.category}>
                      <td className="py-2 pr-3 font-medium text-stone-900 dark:text-stone-100">
                        {row.category}
                      </td>
                      <td className="py-2 px-3 text-right font-mono-tabular text-stone-700 dark:text-stone-300">
                        {row.posts}
                      </td>
                      <td className="py-2 pl-3 text-right font-mono-tabular font-semibold text-stone-900 dark:text-stone-100">
                        {row.vacancies.toLocaleString('en-IN')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {activeReport?.notes && (
              <p className="text-xs text-stone-600 dark:text-stone-400 pt-2 border-t border-stone-200 dark:border-stone-800">
                Notes: {activeReport.notes}
              </p>
            )}
          </div>

          {/* Saved Cloud Reports History */}
          {isAdmin && adminReports.length > 0 && (
            <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] overflow-hidden no-print">
              <div className="px-4 sm:px-5 py-3 border-b border-stone-200 dark:border-stone-800">
                <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                  Archived Cloud Reports ({adminReports.length})
                </h3>
              </div>
              <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80 text-xs">
                {adminReports.slice(0, 6).map((rep) => (
                  <li
                    key={rep.id}
                    className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 sm:gap-4 hover:bg-stone-50 dark:hover:bg-stone-800/40"
                  >
                    <button
                      type="button"
                      onClick={() => setActiveReport(rep)}
                      className="text-left min-w-0 cursor-pointer"
                    >
                      <p className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                        {rep.title}
                      </p>
                      <p className="text-stone-500 dark:text-stone-400 font-mono-tabular mt-0.5">
                        {rep.reportType} · {rep.totalPosts} notices ·{' '}
                        {rep.totalVacancies.toLocaleString('en-IN')} vacancies
                      </p>
                    </button>
                    <span className="font-mono-tabular text-stone-400 shrink-0">
                      {formatSafeIsoDate(rep.createdAtMs, '—')}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </section>

      {/* Admin Live Publishing Form & Cloud Post Manager */}
      {isAdmin && (
        <section className="space-y-6 no-print">
          <form
            onSubmit={(e) => void handlePublish(e)}
            className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-6 space-y-5"
          >
            <h2 className="text-lg font-bold text-stone-900 dark:text-stone-100">
              {t.publishPost}
            </h2>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Title (English) *
                </label>
                <input
                  type="text"
                  required
                  minLength={4}
                  maxLength={180}
                  value={form.title}
                  onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
                  placeholder="e.g. SSC Junior Engineer (JE) Recruitment 2026 Online Form"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Title (Hindi)
                </label>
                <input
                  type="text"
                  maxLength={180}
                  value={form.titleHi}
                  onChange={(e) => setForm((f) => ({ ...f, titleHi: e.target.value }))}
                  placeholder="हिंदी शीर्षक (वैकल्पिक)"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Organization *
                </label>
                <input
                  type="text"
                  required
                  minLength={2}
                  maxLength={120}
                  value={form.organization}
                  onChange={(e) => setForm((f) => ({ ...f, organization: e.target.value }))}
                  placeholder="e.g. Staff Selection Commission"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Section
                </label>
                <select
                  value={form.section}
                  onChange={(e) => setForm((f) => ({ ...f, section: e.target.value as PostSection }))}
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                >
                  <option value="latest_job">Latest Job</option>
                  <option value="result">Result</option>
                  <option value="admit_card">Admit Card</option>
                  <option value="answer_key">Answer Key</option>
                  <option value="syllabus">Syllabus</option>
                  <option value="admission">Admission</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Category
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm((f) => ({ ...f, category: e.target.value as ExamCategory }))}
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  State
                </label>
                <select
                  value={form.state}
                  onChange={(e) => setForm((f) => ({ ...f, state: e.target.value }))}
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                >
                  {ALL_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Qualification
                </label>
                <select
                  value={form.qualification}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, qualification: e.target.value as QualificationLevel }))
                  }
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                >
                  {ALL_QUALIFICATIONS.map((q) => (
                    <option key={q} value={q}>
                      {q}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Vacancies
                </label>
                <input
                  type="number"
                  min={0}
                  max={10000000}
                  value={form.vacancies}
                  onChange={(e) => setForm((f) => ({ ...f, vacancies: Number(e.target.value) || 0 }))}
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Last Date
                </label>
                <input
                  type="date"
                  value={form.lastDate}
                  onChange={(e) => setForm((f) => ({ ...f, lastDate: e.target.value }))}
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Direct Official Apply URL (HTTPS) *
                </label>
                <input
                  type="url"
                  required
                  value={form.applyUrl}
                  onChange={(e) => setForm((f) => ({ ...f, applyUrl: e.target.value }))}
                  placeholder="https://ssc.gov.in/"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Admit Card Download URL (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={form.admitCardUrl}
                  onChange={(e) => setForm((f) => ({ ...f, admitCardUrl: e.target.value }))}
                  placeholder="https://ssc.gov.in/"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Official Notification URL (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={300}
                  value={form.notificationUrl}
                  onChange={(e) => setForm((f) => ({ ...f, notificationUrl: e.target.value }))}
                  placeholder="https://ssc.gov.in/"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                  Official Website (HTTPS)
                </label>
                <input
                  type="url"
                  maxLength={200}
                  value={form.officialWebsite}
                  onChange={(e) => setForm((f) => ({ ...f, officialWebsite: e.target.value }))}
                  placeholder="https://ssc.gov.in/"
                  className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-stone-200 dark:border-stone-800">
              <label className="inline-flex items-center gap-2 text-xs font-medium text-stone-700 dark:text-stone-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.broadcastAlert}
                  onChange={(e) => setForm((f) => ({ ...f, broadcastAlert: e.target.checked }))}
                  className="accent-[#8B1E24] rounded"
                />
                <span>Broadcast instant real-time notification to all users</span>
              </label>

              <button
                type="submit"
                disabled={publishing}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] px-5 py-2.5 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>{t.publishPost}</span>
              </button>
            </div>
          </form>

          {/* Live Link Update Manager (All Portal & Cloud Listings) */}
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] overflow-hidden">
            <div className="px-4 sm:px-5 py-4 border-b border-stone-200 dark:border-stone-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <Link2
                    className="w-4 h-4 text-[#8B1E24] dark:text-[#F87171] shrink-0"
                    aria-hidden="true"
                  />
                  <h3 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                    Live Link Update Manager ({filteredLinkPosts.length})
                  </h3>
                </div>
                <p className="mt-0.5 text-xs text-stone-500 dark:text-stone-400">
                  Update Apply, Admit Card, Notification, and Official Portal URLs in real time across all connected users.
                </p>
              </div>
              <div className="relative w-full sm:w-64 shrink-0">
                <Search
                  className="w-3.5 h-3.5 text-stone-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  aria-hidden="true"
                />
                <input
                  type="search"
                  value={linkSearch}
                  onChange={(e) => setLinkSearch(e.target.value)}
                  placeholder="Filter notices by title or URL..."
                  aria-label="Filter notices for link update"
                  className="w-full h-10 sm:h-9 pl-8 pr-3 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-xs text-stone-900 dark:text-stone-100"
                />
              </div>
            </div>

            <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80 text-xs">
              {filteredLinkPosts.map((p) => {
                const isCloud = firestorePostIds.has(p.id);
                const isEditing = editingPostId === p.id;
                const isSaving = savingLinkId === p.id;
                const safeApplyUrl = resolveOfficialUrl(p.applyUrl, p.officialWebsite);

                return (
                  <li key={p.id} className="px-4 sm:px-5 py-3.5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 dark:text-stone-100 sm:truncate">
                          {p.title}
                        </p>
                        <p className="text-stone-500 dark:text-stone-400 font-mono-tabular mt-0.5 break-all sm:truncate">
                          {p.section} · {p.category} ·{' '}
                          {isCloud ? 'Live Cloud' : p.source === 'live_sync' ? 'Auto-Sync' : 'Catalog'}
                          {safeApplyUrl ? (
                            <>
                              {' · '}
                              <a
                                href={safeApplyUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="underline decoration-stone-400 hover:text-[#8B1E24] dark:hover:text-[#F87171]"
                              >
                                {safeApplyUrl}
                              </a>
                            </>
                          ) : null}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        {safeApplyUrl && (
                          <a
                            href={safeApplyUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open live link for ${p.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-stone-300 dark:border-stone-700 px-2.5 py-2 sm:py-1.5 text-xs font-medium text-stone-700 dark:text-stone-200 hover:border-[#8B1E24] dark:hover:border-[#E05A5F] transition-colors whitespace-nowrap shrink-0"
                          >
                            <span>Test</span>
                            <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                          </a>
                        )}
                        <button
                          type="button"
                          onClick={() => startEditingLinks(p)}
                          className={`inline-flex items-center gap-1 rounded-lg border px-3 py-2 sm:py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isEditing
                              ? 'border-[#8B1E24] bg-[#8B1E24]/10 text-[#8B1E24] dark:border-[#E05A5F] dark:text-[#F87171]'
                              : 'border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] text-stone-800 dark:text-stone-100 hover:border-[#8B1E24] dark:hover:border-[#E05A5F]'
                          }`}
                        >
                          <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{isEditing ? 'Cancel' : 'Update Links'}</span>
                        </button>
                        {isCloud && (
                          <button
                            type="button"
                            onClick={() => {
                              void deletePost(p.id).catch(() => {
                                pushToast('Delete failed', 'Could not remove this listing.', 'alert');
                              });
                            }}
                            aria-label={`Delete ${p.title}`}
                            className="p-2 sm:p-1.5 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>

                    {isEditing && (
                      <form
                        onSubmit={(e) => void handleSaveRowLinks(e, p)}
                        className="rounded-xl border border-stone-200 dark:border-stone-700 bg-[#FAF9F6] dark:bg-[#0D1117] p-3.5 sm:p-4 space-y-3"
                      >
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Direct Apply / Result URL (HTTPS) *
                            </label>
                            <input
                              type="url"
                              required
                              maxLength={300}
                              value={linkDraft.applyUrl}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, applyUrl: e.target.value }))
                              }
                              placeholder="https://ssc.gov.in/"
                              className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Admit Card Download URL (HTTPS)
                            </label>
                            <input
                              type="url"
                              maxLength={300}
                              value={linkDraft.admitCardUrl}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, admitCardUrl: e.target.value }))
                              }
                              placeholder="https://..."
                              className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Official Notification URL (HTTPS)
                            </label>
                            <input
                              type="url"
                              maxLength={300}
                              value={linkDraft.notificationUrl}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, notificationUrl: e.target.value }))
                              }
                              placeholder="https://..."
                              className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Official Portal Website (HTTPS)
                            </label>
                            <input
                              type="url"
                              maxLength={200}
                              value={linkDraft.officialWebsite}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, officialWebsite: e.target.value }))
                              }
                              placeholder="https://..."
                              className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs text-stone-900 dark:text-stone-100"
                            />
                          </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Last Date
                            </label>
                            <input
                              type="text"
                              maxLength={32}
                              value={linkDraft.lastDate}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, lastDate: e.target.value }))
                              }
                              placeholder="YYYY-MM-DD"
                              className="w-full h-9 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#161B22] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
                            />
                          </div>
                          <div>
                            <label className="block text-[11px] font-medium text-stone-600 dark:text-stone-400 mb-1">
                              Status
                            </label>
                            <select
                              value={linkDraft.status}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, status: e.target.value as PostStatus }))
                              }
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
                              checked={linkDraft.broadcastAlert}
                              onChange={(e) =>
                                setLinkDraft((d) => ({ ...d, broadcastAlert: e.target.checked }))
                              }
                              className="accent-[#8B1E24] rounded"
                            />
                            <span>Broadcast real-time link update alert to all users</span>
                          </label>
                          <button
                            type="submit"
                            disabled={isSaving}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] dark:bg-[#C8373E] dark:hover:bg-[#B12E34] px-4 py-2 text-xs font-semibold text-white transition-colors disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                          >
                            <Check className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{isSaving ? 'Updating...' : 'Save Live Links'}</span>
                          </button>
                        </div>
                      </form>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </section>
      )}
    </div>
  );
};
