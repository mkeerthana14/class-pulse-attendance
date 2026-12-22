import { Download, FileText, Search } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest, downloadAuthenticatedCsv } from '../lib/api';
import type { AttendanceReportRow, EnrichedClass, SafeUser } from '../types';
import { StatusText } from './UiPrimitives';

interface ReportPayload {
  records: AttendanceReportRow[];
  summary: { present: number; late: number; absent: number; total: number; percentage: number };
  studentSummary: {
    studentId: string;
    studentName: string;
    rollNumber: string;
    present: number;
    late: number;
    absent: number;
    total: number;
    percentage: number;
  }[];
  effectiveDailyFallback: boolean;
}

export function ReportsPage({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly');
  const [classId, setClassId] = useState('');
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [classes, setClasses] = useState<EnrichedClass[]>([]);
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ classes: EnrichedClass[] }>('/api/classes')
      .then((res) => setClasses(res.classes))
      .catch(() => undefined);
  }, []);

  const loadReports = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({ period, status });
      if (classId) qs.set('classId', classId);
      if (search.trim()) qs.set('search', search.trim());
      const res = await apiRequest<ReportPayload>(`/api/attendance/reports?${qs.toString()}`);
      setReport(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load attendance report.');
    } finally {
      setLoading(false);
    }
  }, [period, classId, status, search, onNotify]);

  useEffect(() => {
    void loadReports();
  }, [loadReports]);

  const handleExportCsv = async () => {
    try {
      const qs = new URLSearchParams({ period, status });
      if (classId) qs.set('classId', classId);
      if (search.trim()) qs.set('search', search.trim());
      await downloadAuthenticatedCsv(
        `/api/attendance/export-csv?${qs.toString()}`,
        `classpulse-attendance-${period}.csv`,
      );
      onNotify('success', 'CSV report downloaded.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to export CSV.');
    }
  };

  const handleExportPdf = () => {
    if (!report) return;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(16);
    doc.setTextColor(23, 37, 84);
    doc.text('ClassPulse AI — Attendance Report', 14, 18);
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `Period: ${period.toUpperCase()}  |  Overall Rate: ${report.summary.percentage}%  |  Present: ${report.summary.present}  |  Late: ${report.summary.late}  |  Absent: ${report.summary.absent}`,
      14,
      25,
    );

    autoTable(doc, {
      startY: 32,
      head: [['Date', 'Roll No.', 'Student', 'Course', 'Status', 'Method', 'Consented Check']],
      body: report.records.slice(0, 120).map((r) => [
        r.date,
        r.rollNumber,
        r.studentName,
        `${r.subjectCode} - ${r.className}`,
        r.status.toUpperCase(),
        r.method,
        r.faceVerified ? 'Yes' : 'No',
      ]),
      headStyles: { fillColor: [23, 37, 84], fontSize: 9 },
      styles: { fontSize: 8 },
    });

    doc.save(`classpulse-attendance-${period}.pdf`);
    onNotify('success', 'PDF report generated and downloaded.');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Attendance Reports</h1>
          <p className="text-sm text-slate-500 mt-1">
            {user.role === 'student'
              ? 'Review and export your personal attendance history across enrolled classes.'
              : 'Filter daily, weekly, and monthly attendance logs and export as CSV or PDF.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <Download className="w-4 h-4" /> Download CSV
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:border-[#8B80F9] text-[#172554] text-xs font-semibold cursor-pointer whitespace-nowrap"
          >
            <FileText className="w-4 h-4 text-[#7164EC]" /> Download PDF
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 sm:p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="inline-flex p-1 bg-slate-100 rounded-lg">
          {(['daily', 'weekly', 'monthly', 'all'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`flex-1 py-1.5 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                period === p ? 'bg-[#172554] text-white' : 'text-slate-600 hover:text-[#172554]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>

        <select
          value={classId}
          onChange={(e) => setClassId(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
        >
          <option value="">All Classes</option>
          {classes.map((c) => (
            <option key={c.id} value={c.id}>
              {c.subjectCode} — {c.name}
            </option>
          ))}
        </select>

        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs font-medium text-slate-700"
        >
          <option value="all">All Statuses</option>
          <option value="present">Present</option>
          <option value="late">Late</option>
          <option value="absent">Absent</option>
        </select>

        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search student, roll, course..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
          />
        </div>
      </div>

      {/* Summary Strip */}
      {report && (
        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Attendance Rate</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#172554] mt-1">{report.summary.percentage}%</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Total Records</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-slate-900 mt-1">{report.summary.total}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Present</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#15803D] mt-1">{report.summary.present}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4">
            <p className="text-xs text-slate-500">Late</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B45309] mt-1">{report.summary.late}</p>
          </div>
          <div className="bg-white border border-slate-200 rounded-xl p-4 col-span-2 lg:col-span-1">
            <p className="text-xs text-slate-500">Absent</p>
            <p className="text-2xl font-bold font-mono tabular-nums text-[#B91C1C] mt-1">{report.summary.absent}</p>
          </div>
        </div>
      )}

      {/* Per-student rollup for teachers/admins */}
      {user.role !== 'student' && report && report.studentSummary.length > 0 && (
        <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-6 py-4 border-b border-slate-200">
            <h2 className="text-base font-semibold text-[#172554]">Individual Student Percentages</h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Student</th>
                  <th className="py-3 px-4 text-right">Present</th>
                  <th className="py-3 px-4 text-right">Late</th>
                  <th className="py-3 px-4 text-right">Absent</th>
                  <th className="py-3 px-6 text-right">Percentage</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {report.studentSummary.map((s) => (
                  <tr key={s.studentId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900">{s.studentName}</p>
                      <p className="text-xs font-mono text-slate-500">{s.rollNumber}</p>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803D]">{s.present}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B45309]">{s.late}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums text-[#B91C1C]">{s.absent}</td>
                    <td
                      className={`py-3 px-6 text-right font-mono tabular-nums font-semibold ${
                        s.percentage < 75 ? 'text-[#B91C1C]' : 'text-[#172554]'
                      }`}
                    >
                      {s.percentage}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Detailed Log Table */}
      <section className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <h2 className="text-base font-semibold text-[#172554]">Attendance Log</h2>
          {report?.effectiveDailyFallback && (
            <span className="text-xs text-slate-500">Showing latest recorded class date</span>
          )}
        </div>

        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading attendance records...</div>
        ) : !report || report.records.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No attendance records match the selected filters.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">Date</th>
                  <th className="py-3 px-4">Student</th>
                  <th className="py-3 px-4">Course</th>
                  <th className="py-3 px-4">Method</th>
                  <th className="py-3 px-6 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-sm">
                {report.records.slice(0, 80).map((r) => (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6 text-xs font-mono tabular-nums text-slate-600">{r.date}</td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900">{r.studentName}</p>
                      <p className="text-xs font-mono text-slate-500">{r.rollNumber}</p>
                    </td>
                    <td className="py-3 px-4">
                      <p className="text-slate-800">{r.subjectCode}</p>
                      <p className="text-xs text-slate-500 truncate max-w-[200px]">{r.className}</p>
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {r.method === 'qr_face_verified' ? 'QR + Consented Check' : r.method === 'qr' ? 'QR Code' : 'Manual'}
                    </td>
                    <td className="py-3 px-6 text-right">
                      <StatusText status={r.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
