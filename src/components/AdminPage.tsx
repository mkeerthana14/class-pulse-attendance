import { Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { SafeUser } from '../types';

interface AdminOverview {
  users: SafeUser[];
  students: {
    id: string;
    userId: string;
    name: string;
    email: string;
    rollNumber: string;
    program: string;
    department: string;
    section: string;
    semester: number;
    isActive: boolean;
    attendanceRate: number;
    engagementScore: number;
  }[];
  teachers: {
    id: string;
    userId: string;
    name: string;
    email: string;
    employeeCode: string;
    department: string;
    designation: string;
    officeRoom: string;
    classCount: number;
  }[];
  subjects: { id: string; code: string; name: string; department: string; credits: number; semester: number }[];
  classes: { id: string; subjectId: string; teacherId: string; name: string; section: string; room: string; scheduleDay: string; scheduleTime: string }[];
}

export function AdminPage({
  onNotify,
}: {
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [tab, setTab] = useState<'students' | 'teachers' | 'courses' | 'permissions'>('students');
  const [data, setData] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(true);

  // Add student state
  const [stuName, setStuName] = useState('');
  const [stuEmail, setStuEmail] = useState('');
  const [stuRoll, setStuRoll] = useState('');
  const [stuProgram, setStuProgram] = useState('B.Tech Computer Science');
  const [stuDept, setStuDept] = useState('Computer Science');

  // Add teacher state
  const [tchName, setTchName] = useState('');
  const [tchEmail, setTchEmail] = useState('');
  const [tchCode, setTchCode] = useState('');
  const [tchDept, setTchDept] = useState('Computer Science');
  const [tchDesignation, setTchDesignation] = useState('Assistant Professor');

  // Add subject state
  const [subCode, setSubCode] = useState('');
  const [subName, setSubName] = useState('');
  const [subDept, setSubDept] = useState('Computer Science');
  const [subCredits, setSubCredits] = useState(3);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<AdminOverview>('/api/admin/overview');
      setData(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load admin records.');
    } finally {
      setLoading(false);
    }
  }, [onNotify]);

  useEffect(() => {
    void loadOverview();
  }, [loadOverview]);

  const handleAddStudent = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/students', {
        method: 'POST',
        body: JSON.stringify({
          name: stuName,
          email: stuEmail,
          rollNumber: stuRoll,
          program: stuProgram,
          department: stuDept,
        }),
      });
      setStuName('');
      setStuEmail('');
      setStuRoll('');
      onNotify('success', 'Student record added.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add student.');
    }
  };

  const handleDeleteStudent = async (id: string) => {
    try {
      await apiRequest(`/api/admin/students/${id}`, { method: 'DELETE' });
      onNotify('info', 'Student record removed.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove student.');
    }
  };

  const handleAddTeacher = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/admin/teachers', {
        method: 'POST',
        body: JSON.stringify({
          name: tchName,
          email: tchEmail,
          employeeCode: tchCode,
          department: tchDept,
          designation: tchDesignation,
        }),
      });
      setTchName('');
      setTchEmail('');
      setTchCode('');
      onNotify('success', 'Faculty account created.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add teacher.');
    }
  };

  const handleDeleteTeacher = async (id: string) => {
    try {
      await apiRequest(`/api/admin/teachers/${id}`, { method: 'DELETE' });
      onNotify('info', 'Faculty account removed.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove teacher.');
    }
  };

  const handleAddSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/subjects', {
        method: 'POST',
        body: JSON.stringify({
          code: subCode,
          name: subName,
          department: subDept,
          credits: subCredits,
          semester: 4,
        }),
      });
      setSubCode('');
      setSubName('');
      onNotify('success', 'Subject added to catalog.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to add subject.');
    }
  };

  const handleDeleteSubject = async (id: string) => {
    try {
      await apiRequest(`/api/subjects/${id}`, { method: 'DELETE' });
      onNotify('info', 'Subject removed.');
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to remove subject.');
    }
  };

  const handleToggleUserPermission = async (
    user: SafeUser,
    field: 'isActive' | keyof SafeUser['permissions'],
    value: boolean,
  ) => {
    try {
      if (field === 'isActive') {
        await apiRequest(`/api/admin/users/${user.id}/permissions`, {
          method: 'PATCH',
          body: JSON.stringify({ isActive: value }),
        });
      } else {
        await apiRequest(`/api/admin/users/${user.id}/permissions`, {
          method: 'PATCH',
          body: JSON.stringify({ permissions: { ...user.permissions, [field]: value } }),
        });
      }
      onNotify('success', `Updated permissions for ${user.name}.`);
      void loadOverview();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update permission.');
    }
  };

  if (loading || !data) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172554] tracking-tight">College Administration</h1>
          <p className="text-sm text-slate-500 mt-1">Manage student records, faculty accounts, subjects, and role permissions.</p>
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start overflow-x-auto max-w-full">
          {([
            { id: 'students', label: `Students (${data.students.length})` },
            { id: 'teachers', label: `Teachers (${data.teachers.length})` },
            { id: 'courses', label: `Subjects (${data.subjects.length})` },
            { id: 'permissions', label: 'Permissions' },
          ] as const).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer ${
                tab === t.id ? 'bg-[#172554] text-white' : 'text-slate-600 hover:text-[#172554]'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {tab === 'students' && (
        <div className="space-y-5">
          <form onSubmit={handleAddStudent} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <input required value={stuName} onChange={(e) => setStuName(e.target.value)} placeholder="Full name" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required type="email" value={stuEmail} onChange={(e) => setStuEmail(e.target.value)} placeholder="Email address" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required value={stuRoll} onChange={(e) => setStuRoll(e.target.value)} placeholder="Roll (e.g. CS24-015)" className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono" />
            <input required value={stuProgram} onChange={(e) => setStuProgram(e.target.value)} placeholder="Program" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required value={stuDept} onChange={(e) => setStuDept(e.target.value)} placeholder="Department" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer">
              <Plus className="w-4 h-4" /> Add Student
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Student</th>
                    <th className="py-3 px-4">Roll No.</th>
                    <th className="py-3 px-4">Program</th>
                    <th className="py-3 px-4 text-right">Attendance</th>
                    <th className="py-3 px-4 text-right">Engagement</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.students.map((s) => (
                    <tr key={s.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6">
                        <p className="font-medium text-slate-900">{s.name}</p>
                        <p className="text-xs text-slate-500">{s.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{s.rollNumber}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{s.program}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{s.attendanceRate}%</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-[#7164EC]">{s.engagementScore}</td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteStudent(s.id)}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                          aria-label={`Remove ${s.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'teachers' && (
        <div className="space-y-5">
          <form onSubmit={handleAddTeacher} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 items-end">
            <input required value={tchName} onChange={(e) => setTchName(e.target.value)} placeholder="Faculty name" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required type="email" value={tchEmail} onChange={(e) => setTchEmail(e.target.value)} placeholder="College email" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required value={tchCode} onChange={(e) => setTchCode(e.target.value)} placeholder="Code (FAC-201)" className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono" />
            <input required value={tchDept} onChange={(e) => setTchDept(e.target.value)} placeholder="Department" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required value={tchDesignation} onChange={(e) => setTchDesignation(e.target.value)} placeholder="Designation" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer">
              <Plus className="w-4 h-4" /> Add Faculty
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Faculty Member</th>
                    <th className="py-3 px-4">Code</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4">Designation</th>
                    <th className="py-3 px-4 text-right">Classes</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.teachers.map((t) => (
                    <tr key={t.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6">
                        <p className="font-medium text-slate-900">{t.name}</p>
                        <p className="text-xs text-slate-500">{t.email}</p>
                      </td>
                      <td className="py-3 px-4 font-mono text-xs">{t.employeeCode}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{t.department}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{t.designation}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{t.classCount}</td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteTeacher(t.id)}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                          aria-label={`Remove ${t.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'courses' && (
        <div className="space-y-5">
          <form onSubmit={handleAddSubject} className="bg-white border border-slate-200 rounded-xl p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end">
            <input required value={subCode} onChange={(e) => setSubCode(e.target.value)} placeholder="Code (CS320)" className="px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono" />
            <input required value={subName} onChange={(e) => setSubName(e.target.value)} placeholder="Subject name" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <input required value={subDept} onChange={(e) => setSubDept(e.target.value)} placeholder="Department" className="px-3 py-2 rounded-lg border border-slate-300 text-sm" />
            <select value={subCredits} onChange={(e) => setSubCredits(Number(e.target.value))} className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm">
              <option value={2}>2 Credits</option>
              <option value={3}>3 Credits</option>
              <option value={4}>4 Credits</option>
            </select>
            <button type="submit" className="inline-flex items-center justify-center gap-1.5 py-2 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer">
              <Plus className="w-4 h-4" /> Add Subject
            </button>
          </form>

          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                    <th className="py-3 px-6">Code</th>
                    <th className="py-3 px-4">Subject Name</th>
                    <th className="py-3 px-4">Department</th>
                    <th className="py-3 px-4 text-right">Credits</th>
                    <th className="py-3 px-6 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 text-sm">
                  {data.subjects.map((sub) => (
                    <tr key={sub.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-6 font-mono font-semibold text-[#172554]">{sub.code}</td>
                      <td className="py-3 px-4 text-slate-900">{sub.name}</td>
                      <td className="py-3 px-4 text-xs text-slate-600">{sub.department}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{sub.credits}</td>
                      <td className="py-3 px-6 text-right">
                        <button
                          type="button"
                          onClick={() => handleDeleteSubject(sub.id)}
                          className="text-slate-400 hover:text-red-600 p-1 cursor-pointer"
                          aria-label={`Remove ${sub.name}`}
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {tab === 'permissions' && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                  <th className="py-3 px-6">User</th>
                  <th className="py-3 px-3">Role</th>
                  <th className="py-3 px-3 text-center">Active</th>
                  <th className="py-3 px-3 text-center">Generate QR</th>
                  <th className="py-3 px-3 text-center">Quizzes/Polls</th>
                  <th className="py-3 px-3 text-center">Export Reports</th>
                  <th className="py-3 px-6 text-center">AI Analytics</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 text-xs">
                {data.users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-6">
                      <p className="font-medium text-slate-900 text-sm">{u.name}</p>
                      <p className="text-xs text-slate-500">{u.email}</p>
                    </td>
                    <td className="py-3 px-3 capitalize font-medium text-slate-700">{u.role}</td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={u.isActive}
                        onChange={(e) => handleToggleUserPermission(u, 'isActive', e.target.checked)}
                        className="accent-[#172554] cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={u.permissions.canGenerateQr}
                        onChange={(e) => handleToggleUserPermission(u, 'canGenerateQr', e.target.checked)}
                        className="accent-[#172554] cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={u.permissions.canCreateAssessments}
                        onChange={(e) => handleToggleUserPermission(u, 'canCreateAssessments', e.target.checked)}
                        className="accent-[#172554] cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-3 text-center">
                      <input
                        type="checkbox"
                        checked={u.permissions.canExportReports}
                        onChange={(e) => handleToggleUserPermission(u, 'canExportReports', e.target.checked)}
                        className="accent-[#172554] cursor-pointer"
                      />
                    </td>
                    <td className="py-3 px-6 text-center">
                      <input
                        type="checkbox"
                        checked={u.permissions.canViewAiAnalytics}
                        onChange={(e) => handleToggleUserPermission(u, 'canViewAiAnalytics', e.target.checked)}
                        className="accent-[#172554] cursor-pointer"
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
