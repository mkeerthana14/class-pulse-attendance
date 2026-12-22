import { CalendarDays, MapPin, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { EnrichedClass, SafeUser } from '../types';

export function ClassesPage({ user }: { user: SafeUser }) {
  const [classes, setClasses] = useState<EnrichedClass[]>([]);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    apiRequest<{ classes: EnrichedClass[] }>('/api/classes')
      .then((res) => setClasses(res.classes))
      .finally(() => setLoading(false));
  }, []);

  if (loading) {
    return <div className="h-64 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Classes &amp; Schedules</h1>
        <p className="text-sm text-slate-500 mt-1">
          {user.role === 'student'
            ? 'Your enrolled subjects, lecture rooms, and attendance averages.'
            : 'Assigned course sections, weekly schedules, and enrolled student rosters.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
        {classes.map((cls) => {
          const isOpen = expandedId === cls.id;
          return (
            <div key={cls.id} className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
              <div>
                <p className="text-xs font-mono text-slate-500">
                  {cls.subjectCode} · {cls.department} · Sem {cls.semester}
                </p>
                <h2 className="text-base font-semibold text-[#172554] mt-1">{cls.name}</h2>
                <p className="text-xs text-slate-600 mt-1">Instructor: {cls.teacherName}</p>

                <div className="mt-4 space-y-2 text-xs text-slate-600">
                  <p className="flex items-center gap-2">
                    <CalendarDays className="w-3.5 h-3.5 text-slate-400" />
                    {cls.scheduleDay} · {cls.scheduleTime}
                  </p>
                  <p className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400" />
                    {cls.room}
                  </p>
                  <p className="flex items-center gap-2">
                    <Users className="w-3.5 h-3.5 text-slate-400" />
                    {cls.enrolledCount} enrolled students
                  </p>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 space-y-3">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-slate-500">Class Attendance Avg</span>
                  <span className="font-mono font-semibold text-[#172554] tabular-nums">{cls.attendanceRate}%</span>
                </div>
                <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div
                    className={`h-full rounded-full ${cls.attendanceRate >= 75 ? 'bg-[#22C55E]' : 'bg-[#F59E0B]'}`}
                    style={{ width: `${Math.min(100, cls.attendanceRate)}%` }}
                  />
                </div>

                {user.role !== 'student' && cls.students.length > 0 && (
                  <div>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : cls.id)}
                      className="text-xs font-semibold text-[#7164EC] hover:text-[#172554] cursor-pointer"
                    >
                      {isOpen ? 'Hide student roster' : 'View student roster'}
                    </button>
                    {isOpen && (
                      <div className="mt-3 pt-2 border-t border-slate-100 space-y-1.5 max-h-48 overflow-y-auto">
                        {cls.students.map((st) => (
                          <div key={st.id} className="flex items-center justify-between text-xs">
                            <span className="text-slate-800">{st.name}</span>
                            <span className="font-mono text-slate-500">{st.rollNumber}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
