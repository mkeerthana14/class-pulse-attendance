import {
  Activity,
  ArrowRight,
  BookOpen,
  CalendarClock,
  FileSpreadsheet,
  QrCode,
  UserCheck,
  UserX,
  Users,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type { NavTab, SafeUser } from '../types';
import { StatusText } from './UiPrimitives';

interface DashboardPayload {
  role: 'admin' | 'teacher' | 'student';
  kpis: {
    totalStudents: number;
    totalClasses: number;
    presentStudents: number;
    absentStudents: number;
    overallAttendancePct: number;
    engagementScore: number;
    snapshotDate: string;
    activeQrCount: number;
    openQuizCount: number;
    openPollCount: number;
    unreadNotifications: number;
    personalStats: {
      presentCount: number;
      lateCount: number;
      absentCount: number;
      totalSessions: number;
      quizzesCompleted: number;
      quizzesTotal: number;
      pollsCompleted: number;
      pollsTotal: number;
      supportLevel: 'on_track' | 'monitor' | 'needs_support';
      faceConsentGranted: boolean;
    } | null;
  };
  attendanceOverview: { date: string; label: string; present: number; late: number; absent: number; rate: number }[];
  weeklyEngagement: { label: string; attendance: number; quiz: number; poll: number; discussion: number; total: number }[];
  recentActivity: {
    id: string;
    studentName: string;
    rollNumber: string;
    className: string;
    subjectCode: string;
    status: 'present' | 'late' | 'absent';
    method: string;
    date: string;
    markedAt: string;
  }[];
  upcomingClasses: {
    id: string;
    name: string;
    subjectCode: string;
    room: string;
    scheduleDay: string;
    scheduleTime: string;
    teacherName: string;
    enrolledCount: number;
    activeQrCode: string | null;
  }[];
}

export function DashboardPage({
  user,
  onNavigate,
  onUnreadUpdate,
}: {
  user: SafeUser;
  onNavigate: (tab: NavTab) => void;
  onUnreadUpdate: (count: number) => void;
}) {
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    setLoading(true);
    apiRequest<DashboardPayload>('/api/dashboard')
      .then((res) => {
        if (!active) return;
        setData(res);
        onUnreadUpdate(res.kpis.unreadNotifications);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : 'Unable to load dashboard metrics.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [onUnreadUpdate]);

  if (loading) {
    return (
      <div className="space-y-6 animate-pulse">
        <div className="h-24 bg-white rounded-xl border border-slate-200" />
        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-28 bg-white rounded-xl border border-slate-200" />
          ))}
        </div>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="h-80 bg-white rounded-xl border border-slate-200" />
          <div className="h-80 bg-white rounded-xl border border-slate-200" />
        </div>
      </div>
    );
  }

  if (error || !data) {
    return (
      <div className="bg-white border border-red-200 rounded-xl p-6 text-sm text-red-700">
        {error ?? 'Dashboard data unavailable.'}
      </div>
    );
  }

  const { kpis } = data;
  const isStudent = user.role === 'student';

  const metricCards = isStudent
    ? [
        { label: 'My Attendance', value: `${kpis.overallAttendancePct}%`, sub: `${kpis.personalStats?.presentCount ?? 0} present · ${kpis.personalStats?.lateCount ?? 0} late`, icon: UserCheck, accent: kpis.overallAttendancePct >= 75 ? 'text-[#15803D]' : 'text-[#B91C1C]' },
        { label: 'Enrolled Classes', value: String(kpis.totalClasses), sub: `${kpis.activeQrCount} open QR window`, icon: BookOpen, accent: 'text-[#172554]' },
        { label: 'Sessions Present', value: String((kpis.personalStats?.presentCount ?? 0) + (kpis.personalStats?.lateCount ?? 0)), sub: `of ${kpis.personalStats?.totalSessions ?? 0} recorded`, icon: CalendarClock, accent: 'text-[#15803D]' },
        { label: 'Sessions Absent', value: String(kpis.personalStats?.absentCount ?? 0), sub: kpis.overallAttendancePct < 75 ? 'Below 75% threshold' : 'Within policy', icon: UserX, accent: 'text-[#B45309]' },
        { label: 'Engagement Score', value: `${kpis.engagementScore}`, sub: 'out of 100 voluntary pts', icon: Activity, accent: 'text-[#7164EC]' },
        { label: 'Quizzes & Polls', value: `${kpis.personalStats?.quizzesCompleted ?? 0}/${kpis.personalStats?.quizzesTotal ?? 0}`, sub: `${kpis.openQuizCount} quiz · ${kpis.openPollCount} poll open`, icon: FileSpreadsheet, accent: 'text-[#172554]' },
      ]
    : [
        { label: 'Total Students', value: String(kpis.totalStudents), sub: 'Active enrolled records', icon: Users, accent: 'text-[#172554]' },
        { label: 'Total Classes', value: String(kpis.totalClasses), sub: `${kpis.activeQrCount} live QR sessions`, icon: BookOpen, accent: 'text-[#172554]' },
        { label: 'Present Students', value: String(kpis.presentStudents), sub: `Snapshot ${kpis.snapshotDate}`, icon: UserCheck, accent: 'text-[#15803D]' },
        { label: 'Absent Students', value: String(kpis.absentStudents), sub: `Snapshot ${kpis.snapshotDate}`, icon: UserX, accent: 'text-[#B45309]' },
        { label: 'Overall Attendance', value: `${kpis.overallAttendancePct}%`, sub: 'Weighted incl. grace late', icon: CalendarClock, accent: kpis.overallAttendancePct >= 75 ? 'text-[#15803D]' : 'text-[#B91C1C]' },
        { label: 'Engagement Score', value: `${kpis.engagementScore}%`, sub: 'Transparent participation avg', icon: Activity, accent: 'text-[#7164EC]' },
      ];

  return (
    <div className="space-y-6">
      {/* Greeting & Quick Actions */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-[28px] font-bold text-[#172554] tracking-tight">
            Welcome back, {user.name.split(' ')[0] === 'Dr.' || user.name.split(' ')[0] === 'Prof.' ? `${user.name.split(' ')[0]} ${user.name.split(' ')[1]}` : user.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            {isStudent
              ? 'Track your attendance, join open QR sessions, and participate in voluntary class activities.'
              : 'Live summary of attendance, voluntary participation, and classroom support trends.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => onNavigate('attendance')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <QrCode className="w-4 h-4" />
            {isStudent ? 'Scan QR Code' : 'Generate QR Session'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('engagement')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-[#8B80F9] text-[#172554] text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <Activity className="w-4 h-4 text-[#8B80F9]" />
            {isStudent ? 'Quizzes & Polls' : 'Launch Quiz / Poll'}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-white border border-slate-300 hover:border-slate-400 text-slate-700 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
          >
            <FileSpreadsheet className="w-4 h-4" />
            Reports
          </button>
        </div>
      </section>

      {/* Low attendance alert for student */}
      {isStudent && kpis.overallAttendancePct > 0 && kpis.overallAttendancePct < 75 && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-amber-900">
            Your current attendance ({kpis.overallAttendancePct}%) is below the 75% college threshold. Attending upcoming sessions or speaking with your faculty advisor can help keep you on track.
          </p>
          <button
            type="button"
            onClick={() => onNavigate('reports')}
            className="text-xs font-semibold text-amber-900 underline underline-offset-2 whitespace-nowrap cursor-pointer"
          >
            View history
          </button>
        </div>
      )}

      {/* 6 KPI Cards */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
        {metricCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 flex flex-col justify-between transition-shadow hover:shadow-sm"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500">{card.label}</span>
                <Icon className="w-4 h-4 text-slate-400 shrink-0" />
              </div>
              <div className="mt-3">
                <p className={`text-2xl font-bold tabular-nums font-mono ${card.accent}`}>{card.value}</p>
                <p className="text-xs text-slate-500 mt-1 truncate">{card.sub}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Charts Row */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#172554]">Attendance Overview</h2>
              <p className="text-xs text-slate-500 mt-0.5">Daily present, late, and absent counts</p>
            </div>
            <div className="flex items-center gap-3 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#172554]" />Present</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#F59E0B]" />Late</span>
              <span className="inline-flex items-center gap-1.5"><span className="w-2.5 h-2.5 rounded-sm bg-[#CBD5E1]" />Absent</span>
            </div>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={data.attendanceOverview} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(23,37,84,0.08)',
                    fontSize: 12,
                  }}
                />
                <Bar dataKey="present" stackId="a" fill="#172554" name="Present" radius={[0, 0, 0, 0]} />
                <Bar dataKey="late" stackId="a" fill="#F59E0B" name="Late" />
                <Bar dataKey="absent" stackId="a" fill="#CBD5E1" name="Absent" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-baseline justify-between gap-4 mb-5">
            <div>
              <h2 className="text-base font-semibold text-[#172554]">Weekly Engagement Trend</h2>
              <p className="text-xs text-slate-500 mt-0.5">Recorded points from check-ins, quizzes, polls &amp; discussion</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('engagement')}
              className="text-xs font-semibold text-[#7164EC] hover:text-[#172554] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Details <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="h-[260px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={data.weeklyEngagement} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="engGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#8B80F9" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="#8B80F9" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <Tooltip
                  contentStyle={{
                    borderRadius: 10,
                    border: '1px solid #E2E8F0',
                    boxShadow: '0 4px 12px rgba(23,37,84,0.08)',
                    fontSize: 12,
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="total"
                  name="Total Points"
                  stroke="#8B80F9"
                  strokeWidth={2.2}
                  fill="url(#engGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      {/* Bottom Split: Recent Activity + Upcoming Classes */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-base font-semibold text-[#172554]">Recent Attendance Activity</h2>
              <p className="text-xs text-slate-500 mt-0.5">Latest verified classroom check-ins and entries</p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="text-xs font-semibold text-[#172554] hover:text-[#7164EC] inline-flex items-center gap-1 cursor-pointer whitespace-nowrap"
            >
              Full report <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-[12px] font-medium text-slate-500">
                  <th className="py-3 px-6">Student</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-4">Date</th>
                  <th className="py-3 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {data.recentActivity.map((row) => (
                  <tr key={row.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900">{row.studentName}</p>
                      <p className="text-xs text-slate-500 font-mono tabular-nums">{row.rollNumber}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800">{row.subjectCode}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[180px]">{row.className}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {row.method === 'qr_face_verified' ? 'QR + Consented Check' : row.method === 'qr' ? 'QR Code' : 'Manual'}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600 font-mono tabular-nums">{row.date}</td>
                    <td className="py-3 px-6 text-right">
                      <StatusText status={row.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-4">
            <h2 className="text-base font-semibold text-[#172554]">Upcoming Classes</h2>
            <button
              type="button"
              onClick={() => onNavigate('classes')}
              className="text-xs font-semibold text-[#7164EC] hover:text-[#172554] cursor-pointer"
            >
              See all
            </button>
          </div>
          <div className="divide-y divide-slate-100 flex-1">
            {data.upcomingClasses.map((cls) => (
              <div key={cls.id} className="py-3.5 first:pt-0 last:pb-0">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-xs font-mono text-slate-500">
                      {cls.subjectCode} · {cls.room}
                    </p>
                    <p className="text-sm font-semibold text-[#172554] truncate mt-0.5">{cls.name}</p>
                    <p className="text-xs text-slate-500 mt-1">
                      {cls.scheduleDay} · {cls.scheduleTime}
                    </p>
                  </div>
                  {cls.activeQrCode && (
                    <button
                      type="button"
                      onClick={() => onNavigate('attendance')}
                      className="text-[11px] font-mono font-semibold text-[#15803D] bg-emerald-50 hover:bg-emerald-100 px-2 py-1 rounded shrink-0 cursor-pointer transition-colors"
                    >
                      {cls.activeQrCode}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
