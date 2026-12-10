import React, { useMemo, useState } from 'react';
import {
  Area,
  Bar,
  BarChart,
  CartesianGrid,
  ComposedChart,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, Trash2 } from 'lucide-react';
import { usePortal } from '../contexts/PortalContext';
import { ALL_CATEGORIES, StudyActivityType } from '../types/portal';

export const AnalyticsDashboardView: React.FC = () => {
  const { t, savedJobs, studyLogs, addStudyLog, deleteStudyLog, resolvedTheme, pushToast } =
    usePortal();

  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [category, setCategory] = useState<string>('SSC');
  const [studyMinutes, setStudyMinutes] = useState<number>(90);
  const [mockScore, setMockScore] = useState<number>(78);
  const [activityType, setActivityType] = useState<StudyActivityType>('study');
  const [note, setNote] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);

  const isDark = resolvedTheme === 'dark';
  const gridStroke = isDark ? '#28303D' : '#E7E5E4';
  const axisColor = isDark ? '#9CA3AF' : '#57534E';
  const tooltipBg = isDark ? '#161B22' : '#FFFFFF';
  const tooltipBorder = isDark ? '#30363D' : '#E7E5E4';

  const summary = useMemo(() => {
    const totalMinutes = studyLogs.reduce((acc, l) => acc + l.studyMinutes, 0);
    const totalHours = (totalMinutes / 60).toFixed(1);
    const scoredLogs = studyLogs.filter((l) => l.mockScore > 0);
    const avgMock =
      scoredLogs.length > 0
        ? Math.round(scoredLogs.reduce((acc, l) => acc + l.mockScore, 0) / scoredLogs.length)
        : 0;
    const avgReadiness =
      savedJobs.length > 0
        ? Math.round(
            savedJobs.reduce((acc, j) => acc + j.preparationProgress, 0) / savedJobs.length
          )
        : 0;
    const examsAttempted = savedJobs.filter((j) =>
      ['exam_given', 'selected'].includes(j.stage)
    ).length;

    return {
      totalHours,
      avgMock,
      avgReadiness,
      examsAttempted,
    };
  }, [studyLogs, savedJobs]);

  const funnelData = useMemo(() => {
    const stages = [
      { key: 'saved', label: t.stageSaved },
      { key: 'applied', label: t.stageApplied },
      { key: 'admit_card_downloaded', label: t.stageAdmitCard },
      { key: 'exam_given', label: t.stageExamGiven },
      { key: 'selected', label: t.stageSelected },
    ];
    return stages.map((st) => ({
      name: st.label,
      count: savedJobs.filter((j) => j.stage === st.key).length,
    }));
  }, [savedJobs, t]);

  const trendData = useMemo(() => {
    const grouped = new Map<string, { date: string; hours: number; scores: number[] }>();
    for (const log of studyLogs) {
      const existing = grouped.get(log.date) || { date: log.date, hours: 0, scores: [] };
      existing.hours += Number((log.studyMinutes / 60).toFixed(2));
      if (log.mockScore > 0) existing.scores.push(log.mockScore);
      grouped.set(log.date, existing);
    }
    return Array.from(grouped.values())
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(-14)
      .map((item) => ({
        date: item.date.slice(5),
        hours: Number(item.hours.toFixed(1)),
        mockScore:
          item.scores.length > 0
            ? Math.round(item.scores.reduce((a, b) => a + b, 0) / item.scores.length)
            : 0,
      }));
  }, [studyLogs]);

  const categoryBreakdown = useMemo(() => {
    const map = new Map<string, { minutes: number; jobs: number; progressSum: number }>();
    for (const log of studyLogs) {
      const row = map.get(log.category) || { minutes: 0, jobs: 0, progressSum: 0 };
      row.minutes += log.studyMinutes;
      map.set(log.category, row);
    }
    for (const job of savedJobs) {
      const row = map.get(job.category) || { minutes: 0, jobs: 0, progressSum: 0 };
      row.jobs += 1;
      row.progressSum += job.preparationProgress;
      map.set(job.category, row);
    }
    return Array.from(map.entries())
      .map(([cat, data]) => ({
        category: cat,
        hours: Number((data.minutes / 60).toFixed(1)),
        jobs: data.jobs,
        avgProgress: data.jobs > 0 ? Math.round(data.progressSum / data.jobs) : 0,
      }))
      .sort((a, b) => b.hours - a.hours);
  }, [studyLogs, savedJobs]);

  const handleAddLog = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      await addStudyLog({
        date,
        category,
        studyMinutes,
        mockScore,
        activityType,
        note,
      });
      setNote('');
    } catch {
      pushToast('Unable to save log', 'Please check your connection and try again.', 'alert');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 sm:space-y-8">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-stone-900 dark:text-stone-100">
          {t.analyticsTitle}
        </h1>
        <p className="mt-1.5 text-sm text-stone-600 dark:text-stone-400 max-w-2xl">
          {t.analyticsSubtitle}
        </p>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {[
          { label: 'Total Study Hours', value: `${summary.totalHours}h`, sub: 'Logged across sessions' },
          { label: 'Average Mock Score', value: `${summary.avgMock}%`, sub: 'Scored practice tests' },
          { label: 'Avg Exam Readiness', value: `${summary.avgReadiness}%`, sub: 'Across saved vacancies' },
          { label: 'Exams Attempted', value: String(summary.examsAttempted), sub: 'Completed or selected' },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className="min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] hover:border-stone-300 dark:hover:border-stone-700 px-3.5 py-3.5 sm:px-5 sm:py-4 transition-colors duration-150"
          >
            <p className="text-xs font-medium text-stone-500 dark:text-stone-400 truncate">{kpi.label}</p>
            <p className="mt-1.5 text-xl sm:text-2xl lg:text-3xl font-bold text-stone-900 dark:text-stone-100 font-mono-tabular">
              {kpi.value}
            </p>
            <p className="mt-1 text-[11px] text-stone-500 dark:text-stone-400 leading-snug">{kpi.sub}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 sm:gap-6">
        <div className="min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
                Study Hours &amp; Mock Score Trend
              </h2>
              <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
                Daily study hours compared with mock test percentage
              </p>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-medium text-stone-600 dark:text-stone-400">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#8B1E24] inline-block" aria-hidden="true" />
                Hours
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-0.5 bg-[#1D4ED8] inline-block" aria-hidden="true" />
                Mock %
              </span>
            </div>
          </div>
          <div className="h-56 sm:h-64 w-full min-w-0">
            {trendData.length === 0 ? (
              <div className="h-full flex items-center justify-center text-sm text-stone-500">
                Log your first study session below to visualize trends.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={224}>
                <ComposedChart data={trendData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                  <XAxis dataKey="date" tick={{ fill: axisColor, fontSize: 11 }} />
                  <YAxis yAxisId="left" tick={{ fill: axisColor, fontSize: 11 }} />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    domain={[0, 100]}
                    tick={{ fill: axisColor, fontSize: 11 }}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: tooltipBg,
                      borderColor: tooltipBorder,
                      borderRadius: '0.5rem',
                      fontSize: '12px',
                    }}
                  />
                  <Area
                    yAxisId="left"
                    type="monotone"
                    dataKey="hours"
                    name="Study Hours"
                    fill="#8B1E24"
                    fillOpacity={0.18}
                    stroke="#8B1E24"
                    strokeWidth={2}
                  />
                  <Line
                    yAxisId="right"
                    type="monotone"
                    dataKey="mockScore"
                    name="Mock Score (%)"
                    stroke="#1D4ED8"
                    strokeWidth={2.5}
                    dot={{ r: 3.5 }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5">
          <div className="mb-4">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
              Application Pipeline Breakdown
            </h2>
            <p className="text-xs text-stone-500 dark:text-stone-400 mt-0.5">
              Distribution of saved government recruitments across exam stages
            </p>
          </div>
          <div className="h-56 sm:h-64 w-full min-w-0">
            <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={224}>
              <BarChart data={funnelData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke={gridStroke} vertical={false} />
                <XAxis dataKey="name" tick={{ fill: axisColor, fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: axisColor, fontSize: 11 }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: tooltipBg,
                    borderColor: tooltipBorder,
                    borderRadius: '0.5rem',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="count" name="Exams" fill="#8B1E24" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
        <form
          onSubmit={(e) => void handleAddLog(e)}
          className="lg:col-span-5 min-w-0 rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5 space-y-4"
        >
          <h2 className="text-base font-bold text-stone-900 dark:text-stone-100">
            {t.logActivityTitle}
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                Date
              </label>
              <input
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                {t.filterCategory}
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
              >
                {ALL_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                {t.studyMinutes}
              </label>
              <input
                type="number"
                min={0}
                max={1440}
                required
                value={studyMinutes}
                onChange={(e) => setStudyMinutes(Number(e.target.value) || 0)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                {t.mockScore}
              </label>
              <input
                type="number"
                min={0}
                max={100}
                value={mockScore}
                onChange={(e) => setMockScore(Number(e.target.value) || 0)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs font-mono-tabular text-stone-900 dark:text-stone-100"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
                {t.activityType}
              </label>
              <select
                value={activityType}
                onChange={(e) => setActivityType(e.target.value as StudyActivityType)}
                className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-2 text-xs text-stone-900 dark:text-stone-100"
              >
                <option value="study">Study</option>
                <option value="mock_test">Mock Test</option>
                <option value="application">Application</option>
                <option value="admit_card">Admit Card</option>
                <option value="result_check">Result Check</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-stone-500 dark:text-stone-400 mb-1">
              Session Note
            </label>
            <input
              type="text"
              maxLength={200}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="e.g. Indian Polity Laxmikanth Ch 1–5 + PYQ practice"
              className="w-full h-10 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-[#0D1117] px-3 text-xs text-stone-900 dark:text-stone-100"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="w-full h-10 inline-flex items-center justify-center gap-2 rounded-lg bg-[#8B1E24] hover:bg-[#73171D] text-white text-xs font-semibold transition-colors disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>{t.logEntry}</span>
          </button>
        </form>

        <div className="lg:col-span-7 min-w-0 space-y-5 sm:space-y-6">
          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] p-4 sm:p-5">
            <h2 className="text-base font-bold text-stone-900 dark:text-stone-100 mb-4">
              Exam Category Focus
            </h2>
            {categoryBreakdown.length === 0 ? (
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Save jobs or log study sessions to compare focus across categories.
              </p>
            ) : (
              <div className="space-y-3.5">
                {categoryBreakdown.map((row) => (
                  <div key={row.category} className="space-y-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5 text-xs">
                      <span className="font-semibold text-stone-800 dark:text-stone-200">
                        {row.category}
                      </span>
                      <span className="font-mono-tabular text-stone-500 dark:text-stone-400">
                        {row.hours}h logged · {row.jobs} saved · {row.avgProgress}% ready
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-stone-100 dark:bg-stone-800 overflow-hidden">
                      <div
                        className="h-full bg-[#8B1E24] dark:bg-[#E05A5F] transition-all"
                        style={{
                          width: `${Math.min(100, Math.max(8, row.avgProgress || row.hours * 10))}%`,
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-xl border border-stone-200 dark:border-stone-800 bg-white dark:bg-[#161B22] overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-stone-200 dark:border-stone-800">
              <h2 className="text-sm font-bold text-stone-900 dark:text-stone-100">
                Recent Preparation Logs ({studyLogs.length})
              </h2>
            </div>
            {studyLogs.length === 0 ? (
              <p className="p-4 sm:p-5 text-sm text-stone-500 dark:text-stone-400">
                No study logs recorded yet.
              </p>
            ) : (
              <ul className="divide-y divide-stone-200/80 dark:divide-stone-800/80">
                {[...studyLogs]
                  .reverse()
                  .slice(0, 8)
                  .map((log) => (
                    <li
                      key={log.id}
                      className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 sm:gap-4 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-stone-900 dark:text-stone-100 truncate">
                          {log.note || `${log.category} — ${log.activityType.replace('_', ' ')}`}
                        </p>
                        <p className="text-stone-500 dark:text-stone-400 font-mono-tabular mt-0.5">
                          {log.date} · {log.category} · {log.studyMinutes} mins
                          {log.mockScore > 0 ? ` · Score: ${log.mockScore}%` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void deleteStudyLog(log.id).catch(() => {
                            pushToast('Unable to delete log', 'Please try again.', 'alert');
                          });
                        }}
                        aria-label="Delete log"
                        className="p-2 sm:p-1.5 text-stone-400 hover:text-red-600 dark:hover:text-red-400 cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </li>
                  ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
