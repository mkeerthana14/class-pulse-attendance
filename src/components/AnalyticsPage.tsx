import { BrainCircuit, ShieldCheck, TrendingDown, TrendingUp } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { AiNarrativeInsight, ClassAnalyticsRow, StudentAnalyticsRow } from '../types';
import { StatusText } from './UiPrimitives';

interface AnalyticsPayload {
  metrics: {
    avgAttendance: number;
    avgEngagement: number;
    avgQuizAccuracy: number;
    attendanceDelta: number;
    attendanceVsEngagementCorr: number;
    studentsNeedingSupport: number;
    studentsToMonitor: number;
    totalStudents: number;
    totalClasses: number;
    totalRecordsAnalyzed: number;
  };
  formula: {
    attendanceWeight: number;
    quizWeight: number;
    pollAndDiscussionWeight: number;
    description: string;
  };
  supportQueue: StudentAnalyticsRow[];
  classRows: ClassAnalyticsRow[];
  attendanceTrend: { label: string; rate: number; present: number; late: number; absent: number }[];
}

export function AnalyticsPage({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [aiInsight, setAiInsight] = useState<AiNarrativeInsight | null>(null);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    apiRequest<AnalyticsPayload>('/api/analytics')
      .then((res) => {
        if (active) setData(res);
      })
      .catch((err) => {
        if (active) onNotify('error', err instanceof Error ? err.message : 'Unable to load analytics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onNotify]);

  const handleGenerateAi = async () => {
    setGeneratingAi(true);
    setAiError(null);
    try {
      const res = await apiRequest<{ insight: AiNarrativeInsight }>('/api/analytics/ai-insights', {
        method: 'POST',
      });
      setAiInsight(res.insight);
      onNotify('success', 'AI academic insights generated from anonymized aggregate records.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Could not generate AI insights.';
      setAiError(msg);
      onNotify('error', msg);
    } finally {
      setGeneratingAi(false);
    }
  };

  if (loading || !data) {
    return <div className="h-80 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  const { metrics } = data;

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172554] tracking-tight">AI Analytics &amp; Academic Support</h1>
          <p className="text-sm text-slate-500 mt-1">
            Explainable insights derived strictly from recorded attendance, quiz participation, and live polls.
          </p>
        </div>

        <button
          type="button"
          disabled={generatingAi}
          onClick={handleGenerateAi}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#8B80F9] hover:bg-[#7164EC] disabled:opacity-60 text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap self-start"
        >
          <BrainCircuit className="w-4 h-4" />
          {generatingAi ? 'Generating Insights...' : 'Generate AI Insights'}
        </button>
      </div>

      {/* Statistical Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Attendance Trend (5-day Δ)</p>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-bold font-mono tabular-nums text-[#172554]">
              {metrics.avgAttendance}%
            </span>
            <span
              className={`inline-flex items-center gap-0.5 text-xs font-mono font-semibold ${
                metrics.attendanceDelta >= 0 ? 'text-[#15803D]' : 'text-[#B91C1C]'
              }`}
            >
              {metrics.attendanceDelta >= 0 ? <TrendingUp className="w-3.5 h-3.5" /> : <TrendingDown className="w-3.5 h-3.5" />}
              {metrics.attendanceDelta >= 0 ? `+${metrics.attendanceDelta}` : metrics.attendanceDelta}%
            </span>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Attendance–Engagement r</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#7164EC] mt-2">
            {metrics.attendanceVsEngagementCorr}
          </p>
          <p className="text-xs text-slate-500 mt-1">Pearson correlation ({metrics.totalStudents} students)</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Students Below 75% Support Flag</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-2">
            {metrics.studentsNeedingSupport}
          </p>
          <p className="text-xs text-slate-500 mt-1">{metrics.studentsToMonitor} additional to monitor</p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-medium text-slate-500">Quiz Accuracy Average</p>
          <p className="text-2xl font-bold font-mono tabular-nums text-[#172554] mt-2">
            {metrics.avgQuizAccuracy}%
          </p>
          <p className="text-xs text-slate-500 mt-1">{metrics.totalRecordsAnalyzed} records analyzed</p>
        </div>
      </div>

      {/* AI Generated Narrative Panel */}
      {aiError && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-4 text-sm text-amber-900">
          {aiError}
        </div>
      )}

      {aiInsight && (
        <section className="bg-white border border-[#8B80F9]/40 rounded-xl p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <BrainCircuit className="w-5 h-5 text-[#7164EC]" />
              <h2 className="text-base font-semibold text-[#172554]">AI-Generated Academic Intelligence</h2>
            </div>
            <span className="text-xs text-slate-500 font-mono">
              Anonymized aggregate analysis · {new Date(aiInsight.generatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </div>

          <p className="text-sm text-slate-700 leading-relaxed">{aiInsight.summary}</p>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {aiInsight.keyFindings.map((f, idx) => (
              <div key={idx} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
                <p className="text-xs font-mono font-semibold text-[#7164EC]">{f.metric}</p>
                <p className="text-sm font-semibold text-[#172554] mt-1">{f.title}</p>
                <p className="text-xs text-slate-600 mt-1.5 leading-relaxed">{f.detail}</p>
              </div>
            ))}
          </div>

          <div className="pt-2 border-t border-slate-100 space-y-3">
            <h3 className="text-xs font-semibold text-slate-500">Recommended Actions</h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {aiInsight.recommendations.map((rec, idx) => (
                <div key={idx} className="p-3.5 rounded-lg bg-[#F6F5FF] border border-[#8B80F9]/25 text-xs">
                  <p className="font-semibold text-[#172554]">
                    {rec.audience} · {rec.action}
                  </p>
                  <p className="text-slate-600 mt-1 leading-relaxed">{rec.rationale}</p>
                </div>
              ))}
            </div>
          </div>

          <p className="text-xs text-slate-500 flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-[#22C55E] shrink-0" />
            {aiInsight.privacyNote}
          </p>
        </section>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#172554] mb-1">Attendance Rate Trend</h2>
          <p className="text-xs text-slate-500 mb-4">Percentage of recorded check-ins marked present or late</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={data.attendanceTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Line
                  type="monotone"
                  dataKey="rate"
                  name="Attendance %"
                  stroke="#172554"
                  strokeWidth={2.5}
                  dot={{ r: 3, fill: '#172554' }}
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6">
          <h2 className="text-base font-semibold text-[#172554] mb-1">Course Comparison</h2>
          <p className="text-xs text-slate-500 mb-4">Attendance % vs Engagement Score across active courses</p>
          <div className="h-[260px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.classRows} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="subjectCode" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis domain={[0, 100]} tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                <Bar dataKey="attendanceRate" name="Attendance %" fill="#172554" radius={[4, 4, 0, 0]} />
                <Bar dataKey="engagementScore" name="Engagement" fill="#8B80F9" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Explainable Support Queue */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#172554]">Students Who May Need Academic Support</h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Flagged transparently using recorded attendance percentages and voluntary quiz/poll participation—never facial analysis.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                <th className="py-3 px-6">Student</th>
                <th className="py-3 px-4 text-right">Attendance</th>
                <th className="py-3 px-4 text-right">Engagement</th>
                <th className="py-3 px-4">Recorded Factors</th>
                <th className="py-3 px-6 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {data.supportQueue.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-8 px-6 text-center text-slate-500 text-sm">
                    All enrolled students are currently on track.
                  </td>
                </tr>
              ) : (
                data.supportQueue.map((row) => (
                  <tr key={row.studentId} className="hover:bg-slate-50/80">
                    <td className="py-3.5 px-6">
                      <p className="font-medium text-slate-900">{row.name}</p>
                      <p className="text-xs text-slate-500 font-mono">
                        {row.rollNumber} · {row.program}
                      </p>
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums font-semibold text-[#172554]">
                      {row.attendanceRate}%
                    </td>
                    <td className="py-3.5 px-4 text-right font-mono tabular-nums text-[#7164EC]">
                      {row.engagementScore}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-md">
                      {row.reasons.join(' · ')}
                    </td>
                    <td className="py-3.5 px-6 text-right">
                      <StatusText status={row.supportLevel} />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
