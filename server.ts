import crypto from 'node:crypto';
import path from 'node:path';
import dotenv from 'dotenv';
import express from 'express';
import QRCode from 'qrcode';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import {
  computeAnalyticsSummary,
  computeAttendanceTrend,
  computeStudentAnalytics,
  computeWeeklyEngagementTrend,
  generateGeminiAnalyticsInsights,
} from './server/analytics.ts';
import {
  type AuthenticatedRequest,
  defaultPermissionsForRole,
  hashPassword,
  requireAuth,
  requireRole,
  revokeSessionToken,
  signSessionToken,
  verifyPassword,
  verifySessionToken,
} from './server/auth.ts';
import { getDb, getTodayDateString, persistDb, sanitizeUser } from './server/db.ts';
import type {
  AttendanceMethod,
  AttendanceStatus,
  NotificationRecord,
  UserRole,
} from './server/types.ts';

dotenv.config();

const app = express();
const PORT = Number(process.env.PORT || 3000);

app.use(express.json({ limit: '1mb' }));

// Disable client caching on API responses
app.use('/api', (_req, res, next) => {
  res.setHeader('Cache-Control', 'no-store');
  next();
});

function csvCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replaceAll('"', '""')}"`;
}

function getStudentByUserId(userId: string) {
  return getDb().students.find((s) => s.userId === userId) ?? null;
}

function getTeacherByUserId(userId: string) {
  return getDb().teachers.find((t) => t.userId === userId) ?? null;
}

function pushNotification(notif: Omit<NotificationRecord, 'id' | 'readBy' | 'createdAt'>) {
  const db = getDb();
  db.notifications.unshift({
    ...notif,
    id: `ntf-${crypto.randomUUID().slice(0, 8)}`,
    readBy: [],
    createdAt: new Date().toISOString(),
  });
  if (db.notifications.length > 200) {
    db.notifications = db.notifications.slice(0, 200);
  }
}

function generateSessionCode(subjectCode: string): string {
  const prefix = subjectCode.replace(/[^A-Z]/gi, '').slice(0, 3).toUpperCase() || 'CLS';
  const digits = String(crypto.randomInt(1000, 9999));
  return `${prefix}-${digits}`;
}

function enrichQrSession(s: ReturnType<typeof getDb>['qrSessions'][number]) {
  const db = getDb();
  const cls = db.classes.find((c) => c.id === s.classId);
  const sub = cls ? db.subjects.find((sb) => sb.id === cls.subjectId) : null;
  const teacher = db.teachers.find((t) => t.id === s.teacherId);
  const teacherUser = teacher ? db.users.find((u) => u.id === teacher.userId) : null;
  const attendanceEntries = db.attendance.filter((a) => a.sessionId === s.id);
  const expired = Date.now() > new Date(s.expiresAt).getTime();
  return {
    ...s,
    isExpired: expired,
    effectiveActive: s.isActive && !expired,
    className: cls?.name ?? 'Unknown Class',
    subjectCode: sub?.code ?? 'N/A',
    room: cls?.room ?? '',
    enrolledCount: cls?.studentIds.length ?? 0,
    presentCount: attendanceEntries.filter((a) => a.status !== 'absent').length,
    teacherName: teacherUser?.name ?? 'Faculty',
  };
}

// ============================================================
// Health Check
// ============================================================
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'ClassPulse AI' });
});

// ============================================================
// Authentication Routes
// ============================================================
const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(120),
  password: z.string().min(6).max(100),
  role: z.enum(['student', 'teacher']),
  department: z.string().trim().min(2).max(80).default('Computer Science'),
  rollNumber: z.string().trim().max(30).optional(),
  program: z.string().trim().max(80).optional(),
  section: z.string().trim().max(10).optional(),
  designation: z.string().trim().max(80).optional(),
});

app.post('/api/auth/register', (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid registration data.' });
    return;
  }
  const db = getDb();
  const normalizedEmail = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === normalizedEmail)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }

  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const newUser = {
    id: userId,
    name: parsed.data.name,
    email: normalizedEmail,
    passwordHash: hashPassword(parsed.data.password),
    role: parsed.data.role as UserRole,
    avatarUrl: '',
    department: parsed.data.department,
    isActive: true,
    permissions: defaultPermissionsForRole(parsed.data.role),
    createdAt: new Date().toISOString(),
  };
  db.users.push(newUser);

  if (parsed.data.role === 'student') {
    const stuId = `stu-${crypto.randomUUID().slice(0, 8)}`;
    const roll = parsed.data.rollNumber?.trim() || `CP24-${String(db.students.length + 1).padStart(3, '0')}`;
    db.students.push({
      id: stuId,
      userId,
      rollNumber: roll,
      program: parsed.data.program?.trim() || `B.Tech ${parsed.data.department}`,
      semester: 4,
      section: parsed.data.section?.trim() || 'A',
      faceConsentGranted: false,
      faceConsentUpdatedAt: null,
      advisorId: db.teachers[0]?.id ?? null,
    });
    // Enroll newly registered student into introductory classes so dashboards show useful context immediately
    db.classes.slice(0, 2).forEach((cls) => {
      if (!cls.studentIds.includes(stuId)) cls.studentIds.push(stuId);
    });
  } else {
    db.teachers.push({
      id: `tch-${crypto.randomUUID().slice(0, 8)}`,
      userId,
      employeeCode: `FAC-${crypto.randomInt(200, 999)}`,
      department: parsed.data.department,
      designation: parsed.data.designation?.trim() || 'Assistant Professor',
      officeRoom: 'Academic Block 201',
    });
  }

  pushNotification({
    userId,
    targetRole: null,
    type: 'announcement',
    title: 'Welcome to ClassPulse AI',
    message: 'Your account is ready. Review your privacy preferences anytime from your profile panel.',
  });

  persistDb();
  const token = signSessionToken(newUser);
  res.status(201).json({ token, user: sanitizeUser(newUser, db) });
});

const loginSchema = z.object({
  email: z.string().trim().email(),
  password: z.string().min(1),
  expectedRole: z.enum(['admin', 'teacher', 'student']).optional(),
});

app.post('/api/auth/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please enter a valid email and password.' });
    return;
  }
  const db = getDb();
  const user = db.users.find((u) => u.email.toLowerCase() === parsed.data.email.toLowerCase());
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    res.status(401).json({ error: 'Invalid email or password.' });
    return;
  }
  if (!user.isActive) {
    res.status(403).json({ error: 'Your account has been deactivated. Contact the college administrator.' });
    return;
  }
  if (parsed.data.expectedRole && user.role !== parsed.data.expectedRole) {
    res.status(403).json({
      error: `This account is registered as a ${user.role}. Please switch to the ${user.role} login tab.`,
    });
    return;
  }

  const token = signSessionToken(user);
  res.json({ token, user: sanitizeUser(user, db) });
});

app.post('/api/auth/logout', (req, res) => {
  const header = req.headers.authorization;
  if (header && header.startsWith('Bearer ')) {
    const payload = verifySessionToken(header.slice('Bearer '.length).trim());
    if (payload) revokeSessionToken(payload.jti);
  }
  res.json({ ok: true });
});

app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const user = db.users.find((u) => u.id === req.session!.userId);
  if (!user) {
    res.status(404).json({ error: 'User account not found.' });
    return;
  }
  res.json({ user: sanitizeUser(user, db) });
});

const forgotSchema = z.object({ email: z.string().trim().email() });
app.post('/api/auth/forgot-password', (req, res) => {
  const parsed = forgotSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide a valid email address.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.json({
      message: 'If an account matches that email, a password reset code has been generated.',
      previewResetCode: null,
    });
    return;
  }
  const code = String(crypto.randomInt(100000, 999999));
  db.passwordResets.push({
    id: `rst-${crypto.randomUUID().slice(0, 8)}`,
    email,
    codeHash: hashPassword(code),
    expiresAt: new Date(Date.now() + 15 * 60_000).toISOString(),
    used: false,
  });
  persistDb();
  res.json({
    message: 'Reset code generated. Enter it below to set a new password.',
    // Returned strictly for local demo preview since no external SMTP email service is connected
    previewResetCode: code,
  });
});

const resetSchema = z.object({
  email: z.string().trim().email(),
  code: z.string().trim().length(6),
  newPassword: z.string().min(6).max(100),
});
app.post('/api/auth/reset-password', (req, res) => {
  const parsed = resetSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please provide email, 6-digit code, and a password of at least 6 characters.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  const candidate = [...db.passwordResets]
    .reverse()
    .find((r) => r.email === email && !r.used && Date.now() < new Date(r.expiresAt).getTime());

  if (!candidate || !verifyPassword(parsed.data.code, candidate.codeHash)) {
    res.status(400).json({ error: 'Invalid or expired reset code.' });
    return;
  }

  const user = db.users.find((u) => u.email.toLowerCase() === email);
  if (!user) {
    res.status(404).json({ error: 'Account not found.' });
    return;
  }

  user.passwordHash = hashPassword(parsed.data.newPassword);
  candidate.used = true;
  persistDb();
  res.json({ message: 'Password updated successfully. You can now sign in.' });
});

// ============================================================
// Student Privacy Consent
// ============================================================
app.patch('/api/students/consent', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({ faceConsentGranted: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid consent payload.' });
    return;
  }
  const db = getDb();
  const stu = getStudentByUserId(req.session!.userId);
  if (!stu) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  stu.faceConsentGranted = parsed.data.faceConsentGranted;
  stu.faceConsentUpdatedAt = new Date().toISOString();
  persistDb();
  res.json({ student: stu });
});

// ============================================================
// Dashboard Overview
// ============================================================
app.get('/api/dashboard', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const userId = req.session!.userId;
  const student = role === 'student' ? getStudentByUserId(userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(userId) : null;

  const visibleClasses =
    role === 'admin'
      ? db.classes
      : role === 'teacher' && teacher
        ? db.classes.filter((c) => c.teacherId === teacher.id)
        : student
          ? db.classes.filter((c) => c.studentIds.includes(student.id))
          : [];

  const visibleClassIds = new Set(visibleClasses.map((c) => c.id));
  const today = getTodayDateString();

  const scopedAttendance =
    role === 'student' && student
      ? db.attendance.filter((a) => a.studentId === student.id)
      : db.attendance.filter((a) => visibleClassIds.has(a.classId));

  // Use the latest date with a full batch of records for present/absent snapshot when today only has partial live check-ins
  const dateCounts = new Map<string, number>();
  for (const row of scopedAttendance) {
    dateCounts.set(row.date, (dateCounts.get(row.date) ?? 0) + 1);
  }
  const uniqueDates = Array.from(dateCounts.keys()).sort();
  const fullDates = uniqueDates.filter((d) => (dateCounts.get(d) ?? 0) >= 5);
  const latestSnapshotDate = fullDates[fullDates.length - 1] ?? uniqueDates[uniqueDates.length - 1] ?? today;
  const snapshotRows = scopedAttendance.filter((a) => a.date === latestSnapshotDate);

  const presentCount = scopedAttendance.filter((a) => a.status === 'present').length;
  const lateCount = scopedAttendance.filter((a) => a.status === 'late').length;
  const absentCount = scopedAttendance.filter((a) => a.status === 'absent').length;
  const totalAtt = scopedAttendance.length;
  const overallAttendancePct = totalAtt > 0 ? Math.round(((presentCount + lateCount * 0.8) / totalAtt) * 1000) / 10 : 0;

  const analyticsRows = computeStudentAnalytics(db);
  const relevantAnalytics =
    role === 'student' && student
      ? analyticsRows.filter((r) => r.studentId === student.id)
      : analyticsRows.filter((r) => visibleClasses.some((c) => c.studentIds.includes(r.studentId)));

  const engagementScore =
    relevantAnalytics.length > 0
      ? Math.round((relevantAnalytics.reduce((sum, r) => sum + r.engagementScore, 0) / relevantAnalytics.length) * 10) / 10
      : 0;

  const unreadNotifications = db.notifications.filter(
    (n) =>
      (n.userId === userId || (n.userId === null && (n.targetRole === null || n.targetRole === role))) &&
      !n.readBy.includes(userId),
  ).length;

  const recentActivity = [...scopedAttendance]
    .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime())
    .slice(0, 8)
    .map((a) => {
      const stu = db.students.find((s) => s.id === a.studentId);
      const stuUser = stu ? db.users.find((u) => u.id === stu.userId) : null;
      const cls = db.classes.find((c) => c.id === a.classId);
      const sub = cls ? db.subjects.find((sb) => sb.id === cls.subjectId) : null;
      return {
        id: a.id,
        studentName: stuUser?.name ?? 'Student',
        rollNumber: stu?.rollNumber ?? '',
        className: cls?.name ?? 'Class',
        subjectCode: sub?.code ?? '',
        status: a.status,
        method: a.method,
        date: a.date,
        markedAt: a.markedAt,
      };
    });

  const upcomingClasses = visibleClasses.slice(0, 5).map((c) => {
    const sub = db.subjects.find((sb) => sb.id === c.subjectId);
    const tch = db.teachers.find((t) => t.id === c.teacherId);
    const tchUser = tch ? db.users.find((u) => u.id === tch.userId) : null;
    const activeQr = db.qrSessions.find((q) => q.classId === c.id && q.isActive && Date.now() < new Date(q.expiresAt).getTime());
    return {
      id: c.id,
      name: c.name,
      subjectCode: sub?.code ?? '',
      room: c.room,
      scheduleDay: c.scheduleDay,
      scheduleTime: c.scheduleTime,
      teacherName: tchUser?.name ?? 'Faculty',
      enrolledCount: c.studentIds.length,
      activeQrCode: activeQr?.code ?? null,
    };
  });

  const activeQrCount = db.qrSessions.filter(
    (q) => visibleClassIds.has(q.classId) && q.isActive && Date.now() < new Date(q.expiresAt).getTime(),
  ).length;

  const openQuizCount = db.quizzes.filter((q) => visibleClassIds.has(q.classId) && q.isOpen).length;
  const openPollCount = db.polls.filter((p) => visibleClassIds.has(p.classId) && p.isOpen).length;

  const attendanceOverview = computeAttendanceTrend(
    { ...db, attendance: scopedAttendance },
    10,
  );
  const weeklyEngagement = computeWeeklyEngagementTrend({
    ...db,
    engagementRecords:
      role === 'student' && student
        ? db.engagementRecords.filter((e) => e.studentId === student.id)
        : db.engagementRecords.filter((e) => visibleClassIds.has(e.classId)),
  });

  res.json({
    role,
    kpis: {
      totalStudents:
        role === 'student'
          ? 1
          : role === 'admin'
            ? db.students.length
            : new Set(visibleClasses.flatMap((c) => c.studentIds)).size,
      totalClasses: visibleClasses.length,
      presentStudents: snapshotRows.filter((a) => a.status === 'present' || a.status === 'late').length,
      absentStudents: snapshotRows.filter((a) => a.status === 'absent').length,
      overallAttendancePct,
      engagementScore,
      snapshotDate: latestSnapshotDate,
      activeQrCount,
      openQuizCount,
      openPollCount,
      unreadNotifications,
      personalStats:
        role === 'student' && relevantAnalytics[0]
          ? {
              presentCount: relevantAnalytics[0].presentCount,
              lateCount: relevantAnalytics[0].lateCount,
              absentCount: relevantAnalytics[0].absentCount,
              totalSessions: relevantAnalytics[0].totalSessions,
              quizzesCompleted: relevantAnalytics[0].quizzesCompleted,
              quizzesTotal: relevantAnalytics[0].quizzesTotal,
              pollsCompleted: relevantAnalytics[0].pollsCompleted,
              pollsTotal: relevantAnalytics[0].pollsTotal,
              supportLevel: relevantAnalytics[0].supportLevel,
              faceConsentGranted: student?.faceConsentGranted ?? false,
            }
          : null,
    },
    attendanceOverview,
    weeklyEngagement,
    recentActivity,
    upcomingClasses,
  });
});

// ============================================================
// Classes & Subjects
// ============================================================
app.get('/api/subjects', requireAuth, (_req, res) => {
  res.json({ subjects: getDb().subjects });
});

app.post('/api/subjects', requireAuth, requireRole('admin'), (req, res) => {
  const schema = z.object({
    code: z.string().trim().min(2).max(20),
    name: z.string().trim().min(2).max(100),
    department: z.string().trim().min(2).max(80),
    credits: z.number().int().min(1).max(6),
    semester: z.number().int().min(1).max(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid subject.' });
    return;
  }
  const db = getDb();
  const subject = { id: `sub-${crypto.randomUUID().slice(0, 8)}`, ...parsed.data };
  db.subjects.push(subject);
  persistDb();
  res.status(201).json({ subject });
});

app.delete('/api/subjects/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const idx = db.subjects.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Subject not found.' });
    return;
  }
  db.subjects.splice(idx, 1);
  persistDb();
  res.json({ ok: true });
});

app.get('/api/classes', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const student = role === 'student' ? getStudentByUserId(req.session!.userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(req.session!.userId) : null;

  const list =
    role === 'admin'
      ? db.classes
      : role === 'teacher' && teacher
        ? db.classes.filter((c) => c.teacherId === teacher.id)
        : student
          ? db.classes.filter((c) => c.studentIds.includes(student.id))
          : [];

  const enriched = list.map((c) => {
    const sub = db.subjects.find((s) => s.id === c.subjectId);
    const tch = db.teachers.find((t) => t.id === c.teacherId);
    const tchUser = tch ? db.users.find((u) => u.id === tch.userId) : null;
    const attRows = db.attendance.filter((a) => a.classId === c.id);
    const attRate =
      attRows.length > 0
        ? Math.round(
            ((attRows.filter((a) => a.status === 'present').length +
              attRows.filter((a) => a.status === 'late').length * 0.8) /
              attRows.length) *
              1000,
          ) / 10
        : 0;
    const enrolledStudents = c.studentIds
      .map((sid) => {
        const stu = db.students.find((s) => s.id === sid);
        const u = stu ? db.users.find((usr) => usr.id === stu.userId) : null;
        return stu && u ? { id: stu.id, name: u.name, rollNumber: stu.rollNumber, section: stu.section } : null;
      })
      .filter(Boolean);
    return {
      ...c,
      subjectCode: sub?.code ?? '',
      subjectName: sub?.name ?? '',
      department: sub?.department ?? '',
      teacherName: tchUser?.name ?? 'Faculty',
      enrolledCount: c.studentIds.length,
      attendanceRate: attRate,
      students: role === 'student' ? [] : enrolledStudents,
    };
  });

  res.json({ classes: enriched });
});

app.post('/api/classes', requireAuth, requireRole('admin'), (req, res) => {
  const schema = z.object({
    subjectId: z.string().min(1),
    teacherId: z.string().min(1),
    name: z.string().trim().min(2).max(120),
    section: z.string().trim().min(1).max(10),
    room: z.string().trim().min(1).max(60),
    scheduleDay: z.string().trim().min(1).max(60),
    scheduleTime: z.string().trim().min(1).max(60),
    semester: z.number().int().min(1).max(8),
    studentIds: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid class details.' });
    return;
  }
  const db = getDb();
  const cls = {
    id: `cls-${crypto.randomUUID().slice(0, 8)}`,
    ...parsed.data,
    studentIds: parsed.data.studentIds ?? db.students.slice(0, 6).map((s) => s.id),
  };
  db.classes.push(cls);
  persistDb();
  res.status(201).json({ class: cls });
});

app.patch('/api/classes/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const cls = db.classes.find((c) => c.id === req.params.id);
  if (!cls) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  const schema = z.object({
    name: z.string().trim().min(2).max(120).optional(),
    room: z.string().trim().min(1).max(60).optional(),
    scheduleDay: z.string().trim().min(1).max(60).optional(),
    scheduleTime: z.string().trim().min(1).max(60).optional(),
    teacherId: z.string().min(1).optional(),
    studentIds: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid class update payload.' });
    return;
  }
  Object.assign(cls, parsed.data);
  persistDb();
  res.json({ class: cls });
});

app.delete('/api/classes/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const idx = db.classes.findIndex((c) => c.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  db.classes.splice(idx, 1);
  persistDb();
  res.json({ ok: true });
});

// ============================================================
// Smart QR Attendance Sessions
// ============================================================
app.get('/api/qr-sessions', requireAuth, async (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const student = role === 'student' ? getStudentByUserId(req.session!.userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(req.session!.userId) : null;

  const filtered = db.qrSessions.filter((q) => {
    const cls = db.classes.find((c) => c.id === q.classId);
    if (!cls) return false;
    if (role === 'admin') return true;
    if (role === 'teacher' && teacher) return q.teacherId === teacher.id || cls.teacherId === teacher.id;
    if (role === 'student' && student) return cls.studentIds.includes(student.id);
    return false;
  });

  const sorted = [...filtered].sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  const enriched = await Promise.all(
    sorted.map(async (s) => {
      const base = enrichQrSession(s);
      const qrPayload = JSON.stringify({
        type: 'CLASSPULSE_QR',
        sessionId: s.id,
        code: s.code,
        token: s.token,
      });
      const qrDataUrl =
        role === 'student'
          ? null
          : await QRCode.toDataURL(qrPayload, {
              width: 280,
              margin: 2,
              color: { dark: '#172554', light: '#FFFFFF' },
            });
      const alreadyMarked =
        student !== null
          ? db.attendance.some((a) => a.studentId === student.id && a.sessionId === s.id)
          : false;
      return { ...base, qrDataUrl, alreadyMarked };
    }),
  );

  res.json({ sessions: enriched });
});

app.post('/api/qr-sessions', requireAuth, requireRole('teacher', 'admin'), async (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    classId: z.string().min(1),
    topic: z.string().trim().min(2).max(120),
    durationMinutes: z.number().int().min(5).max(180).default(20),
    allowFaceVerification: z.boolean().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid QR session details.' });
    return;
  }
  const db = getDb();
  const cls = db.classes.find((c) => c.id === parsed.data.classId);
  if (!cls) {
    res.status(404).json({ error: 'Selected class not found.' });
    return;
  }
  const subject = db.subjects.find((s) => s.id === cls.subjectId);
  const teacher = getTeacherByUserId(req.session!.userId);

  const newSession = {
    id: `qrs-${crypto.randomUUID().slice(0, 8)}`,
    classId: cls.id,
    teacherId: teacher?.id ?? cls.teacherId,
    code: generateSessionCode(subject?.code ?? 'CLS'),
    token: `CP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
    topic: parsed.data.topic,
    createdAt: new Date().toISOString(),
    expiresAt: new Date(Date.now() + parsed.data.durationMinutes * 60_000).toISOString(),
    isActive: true,
    allowFaceVerification: parsed.data.allowFaceVerification,
    closedAt: null,
  };
  db.qrSessions.unshift(newSession);

  pushNotification({
    userId: null,
    targetRole: 'student',
    type: 'upcoming_class',
    title: `Attendance Open: ${subject?.code ?? cls.name}`,
    message: `Session "${newSession.topic}" is open for ${parsed.data.durationMinutes} min. Code: ${newSession.code}.`,
  });

  persistDb();
  const qrPayload = JSON.stringify({
    type: 'CLASSPULSE_QR',
    sessionId: newSession.id,
    code: newSession.code,
    token: newSession.token,
  });
  const qrDataUrl = await QRCode.toDataURL(qrPayload, {
    width: 280,
    margin: 2,
    color: { dark: '#172554', light: '#FFFFFF' },
  });

  res.status(201).json({ session: { ...enrichQrSession(newSession), qrDataUrl } });
});

app.post('/api/qr-sessions/:id/close', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const db = getDb();
  const session = db.qrSessions.find((q) => q.id === req.params.id);
  if (!session) {
    res.status(404).json({ error: 'QR session not found.' });
    return;
  }
  session.isActive = false;
  session.closedAt = new Date().toISOString();
  persistDb();
  res.json({ session: enrichQrSession(session) });
});

// Student scans QR code or enters session code
app.post('/api/attendance/scan', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    rawCode: z.string().trim().min(3).max(400),
    useFaceVerification: z.boolean().default(false),
    faceConfirmed: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please scan a valid QR code or enter the session code.' });
    return;
  }

  const db = getDb();
  const student = getStudentByUserId(req.session!.userId);
  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }

  let lookupToken: string | null = null;
  let lookupCode: string | null = null;
  let lookupSessionId: string | null = null;
  try {
    const obj = JSON.parse(parsed.data.rawCode) as { token?: string; code?: string; sessionId?: string };
    lookupToken = obj.token ?? null;
    lookupCode = obj.code ?? null;
    lookupSessionId = obj.sessionId ?? null;
  } catch {
    lookupCode = parsed.data.rawCode.toUpperCase();
    lookupToken = parsed.data.rawCode.toUpperCase();
  }

  const session = db.qrSessions.find(
    (s) =>
      (lookupSessionId && s.id === lookupSessionId) ||
      (lookupToken && s.token.toUpperCase() === lookupToken.toUpperCase()) ||
      (lookupCode && s.code.toUpperCase() === lookupCode.toUpperCase()),
  );

  if (!session) {
    res.status(404).json({ error: 'Invalid QR code or session code. Check with your instructor.' });
    return;
  }
  if (!session.isActive || Date.now() > new Date(session.expiresAt).getTime()) {
    res.status(400).json({ error: 'This attendance session has expired or been closed.' });
    return;
  }

  const cls = db.classes.find((c) => c.id === session.classId);
  if (!cls) {
    res.status(404).json({ error: 'Associated class not found.' });
    return;
  }
  if (!cls.studentIds.includes(student.id)) {
    res.status(403).json({ error: 'You are not enrolled in this class section.' });
    return;
  }

  const today = getTodayDateString();
  const duplicate = db.attendance.find(
    (a) => a.studentId === student.id && (a.sessionId === session.id || (a.classId === session.classId && a.date === today)),
  );
  if (duplicate) {
    res.status(409).json({ error: `Attendance already recorded for ${cls.name} (${duplicate.status.toUpperCase()}).` });
    return;
  }

  let method: AttendanceMethod = 'qr';
  let faceVerified = false;
  if (parsed.data.useFaceVerification) {
    if (!session.allowFaceVerification) {
      res.status(400).json({ error: 'Optional camera verification is disabled for this session. Use QR check-in.' });
      return;
    }
    if (!student.faceConsentGranted) {
      res.status(403).json({
        error: 'Camera verification requires your explicit consent first. Enable it in Privacy Preferences or check in with QR only.',
      });
      return;
    }
    if (parsed.data.faceConfirmed) {
      method = 'qr_face_verified';
      faceVerified = true;
    }
  }

  const elapsedMinutes = (Date.now() - new Date(session.createdAt).getTime()) / 60_000;
  const status: AttendanceStatus = elapsedMinutes > 25 ? 'late' : 'present';

  const record = {
    id: `att-${crypto.randomUUID().slice(0, 8)}`,
    sessionId: session.id,
    classId: session.classId,
    studentId: student.id,
    date: today,
    markedAt: new Date().toISOString(),
    status,
    method,
    faceVerified,
    notes: faceVerified
      ? 'QR scan with consented live presence check (no image stored)'
      : 'QR code check-in (non-biometric)',
  };
  db.attendance.unshift(record);

  db.engagementRecords.push({
    id: `eng-${crypto.randomUUID().slice(0, 8)}`,
    studentId: student.id,
    classId: session.classId,
    date: today,
    activityType: 'attendance',
    points: status === 'present' ? 10 : 7,
    maxPoints: 10,
    description: `${status === 'present' ? 'On-time' : 'Late'} check-in: ${session.topic}`,
  });

  const subject = db.subjects.find((s) => s.id === cls.subjectId);
  pushNotification({
    userId: req.session!.userId,
    targetRole: null,
    type: 'attendance_confirmation',
    title: `Attendance Confirmed: ${subject?.code ?? cls.name}`,
    message: `Marked ${status.toUpperCase()} for "${session.topic}" via ${faceVerified ? 'QR + consented check' : 'QR code'}.`,
  });

  persistDb();
  res.status(201).json({
    record,
    className: cls.name,
    subjectCode: subject?.code ?? '',
    topic: session.topic,
  });
});

// Teacher/Admin manual attendance entry
app.post('/api/attendance/manual', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const schema = z.object({
    classId: z.string().min(1),
    studentId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    status: z.enum(['present', 'late', 'absent']),
    notes: z.string().trim().max(200).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid attendance record.' });
    return;
  }
  const db = getDb();
  const existing = db.attendance.find(
    (a) =>
      a.classId === parsed.data.classId &&
      a.studentId === parsed.data.studentId &&
      a.date === parsed.data.date,
  );
  if (existing) {
    existing.status = parsed.data.status;
    existing.notes = parsed.data.notes ?? existing.notes;
    existing.markedAt = new Date().toISOString();
    existing.method = 'manual';
  } else {
    db.attendance.unshift({
      id: `att-${crypto.randomUUID().slice(0, 8)}`,
      sessionId: null,
      classId: parsed.data.classId,
      studentId: parsed.data.studentId,
      date: parsed.data.date,
      markedAt: new Date().toISOString(),
      status: parsed.data.status,
      method: 'manual',
      faceVerified: false,
      notes: parsed.data.notes ?? 'Marked by instructor',
    });
  }
  persistDb();
  res.json({ ok: true });
});

// ============================================================
// Attendance Reports & CSV Export
// ============================================================
function queryAttendanceReports(
  role: UserRole,
  userId: string,
  params: { period?: string; classId?: string; studentId?: string; status?: string; search?: string },
) {
  const db = getDb();
  const student = role === 'student' ? getStudentByUserId(userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(userId) : null;

  const allowedClassIds = new Set(
    role === 'admin'
      ? db.classes.map((c) => c.id)
      : role === 'teacher' && teacher
        ? db.classes.filter((c) => c.teacherId === teacher.id).map((c) => c.id)
        : student
          ? db.classes.filter((c) => c.studentIds.includes(student.id)).map((c) => c.id)
          : [],
  );

  const now = new Date();
  let cutoffDate: string | null = null;
  if (params.period === 'daily') {
    cutoffDate = getTodayDateString();
  } else if (params.period === 'weekly') {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    cutoffDate = d.toISOString().slice(0, 10);
  } else if (params.period === 'monthly') {
    const d = new Date(now);
    d.setDate(d.getDate() - 30);
    cutoffDate = d.toISOString().slice(0, 10);
  }

  const searchLower = (params.search ?? '').trim().toLowerCase();

  let records = db.attendance.filter((a) => {
    if (!allowedClassIds.has(a.classId)) return false;
    if (role === 'student' && student && a.studentId !== student.id) return false;
    if (params.classId && a.classId !== params.classId) return false;
    if (params.studentId && role !== 'student' && a.studentId !== params.studentId) return false;
    if (params.status && params.status !== 'all' && a.status !== params.status) return false;
    if (cutoffDate && a.date < cutoffDate) return false;
    return true;
  });

  // Fallback for "daily" if no records exist yet today
  const effectiveDailyFallback = params.period === 'daily' && records.length === 0 && !params.classId;
  if (effectiveDailyFallback) {
    const latest = db.attendance
      .filter((a) => allowedClassIds.has(a.classId) && (!student || a.studentId === student.id))
      .map((a) => a.date)
      .sort()
      .pop();
    if (latest) {
      records = db.attendance.filter(
        (a) => allowedClassIds.has(a.classId) && a.date === latest && (!student || a.studentId === student.id),
      );
    }
  }

  const enriched = records
    .map((a) => {
      const stu = db.students.find((s) => s.id === a.studentId);
      const stuUser = stu ? db.users.find((u) => u.id === stu.userId) : null;
      const cls = db.classes.find((c) => c.id === a.classId);
      const sub = cls ? db.subjects.find((sb) => sb.id === cls.subjectId) : null;
      return {
        ...a,
        studentName: stuUser?.name ?? 'Unknown',
        rollNumber: stu?.rollNumber ?? '',
        className: cls?.name ?? 'Class',
        subjectCode: sub?.code ?? '',
      };
    })
    .filter((r) => {
      if (!searchLower) return true;
      return (
        r.studentName.toLowerCase().includes(searchLower) ||
        r.rollNumber.toLowerCase().includes(searchLower) ||
        r.className.toLowerCase().includes(searchLower) ||
        r.subjectCode.toLowerCase().includes(searchLower)
      );
    })
    .sort((a, b) => new Date(b.markedAt).getTime() - new Date(a.markedAt).getTime());

  const present = enriched.filter((r) => r.status === 'present').length;
  const late = enriched.filter((r) => r.status === 'late').length;
  const absent = enriched.filter((r) => r.status === 'absent').length;
  const total = enriched.length;
  const percentage = total > 0 ? Math.round(((present + late * 0.8) / total) * 1000) / 10 : 0;

  // Per-student rollup
  const rollupMap = new Map<string, { studentId: string; studentName: string; rollNumber: string; present: number; late: number; absent: number }>();
  for (const r of enriched) {
    const cur = rollupMap.get(r.studentId) ?? {
      studentId: r.studentId,
      studentName: r.studentName,
      rollNumber: r.rollNumber,
      present: 0,
      late: 0,
      absent: 0,
    };
    cur[r.status] += 1;
    rollupMap.set(r.studentId, cur);
  }
  const studentSummary = Array.from(rollupMap.values())
    .map((s) => {
      const tot = s.present + s.late + s.absent;
      return {
        ...s,
        total: tot,
        percentage: tot > 0 ? Math.round(((s.present + s.late * 0.8) / tot) * 1000) / 10 : 0,
      };
    })
    .sort((a, b) => a.percentage - b.percentage);

  return {
    records: enriched,
    summary: { present, late, absent, total, percentage },
    studentSummary,
    effectiveDailyFallback,
  };
}

app.get('/api/attendance/reports', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = queryAttendanceReports(req.session!.role, req.session!.userId, {
    period: typeof req.query.period === 'string' ? req.query.period : 'monthly',
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    studentId: typeof req.query.studentId === 'string' ? req.query.studentId : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });
  res.json(result);
});

app.get('/api/attendance/export-csv', requireAuth, (req: AuthenticatedRequest, res) => {
  const result = queryAttendanceReports(req.session!.role, req.session!.userId, {
    period: typeof req.query.period === 'string' ? req.query.period : 'monthly',
    classId: typeof req.query.classId === 'string' ? req.query.classId : undefined,
    studentId: typeof req.query.studentId === 'string' ? req.query.studentId : undefined,
    status: typeof req.query.status === 'string' ? req.query.status : undefined,
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
  });

  const headers = ['Date', 'Time', 'Roll Number', 'Student Name', 'Subject Code', 'Class', 'Status', 'Method', 'Face Verified'];
  const lines = [
    headers.map(csvCell).join(','),
    ...result.records.map((r) =>
      [
        r.date,
        new Date(r.markedAt).toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
        r.rollNumber,
        r.studentName,
        r.subjectCode,
        r.className,
        r.status.toUpperCase(),
        r.method,
        r.faceVerified ? 'Yes (Consented)' : 'No',
      ]
        .map(csvCell)
        .join(','),
    ),
  ];

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="classpulse-attendance-report.csv"');
  res.send(lines.join('\r\n'));
});

// ============================================================
// Quizzes & Live Polls (Engagement Monitoring)
// ============================================================
app.get('/api/quizzes', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const student = role === 'student' ? getStudentByUserId(req.session!.userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(req.session!.userId) : null;

  const list = db.quizzes.filter((q) => {
    const cls = db.classes.find((c) => c.id === q.classId);
    if (!cls) return false;
    if (role === 'admin') return true;
    if (role === 'teacher' && teacher) return q.teacherId === teacher.id || cls.teacherId === teacher.id;
    if (role === 'student' && student) return cls.studentIds.includes(student.id);
    return false;
  });

  const enriched = list.map((q) => {
    const cls = db.classes.find((c) => c.id === q.classId);
    const sub = cls ? db.subjects.find((s) => s.id === cls.subjectId) : null;
    const responses = db.quizResponses.filter((r) => r.quizId === q.id);
    const myResponse = student ? responses.find((r) => r.studentId === student.id) ?? null : null;
    const avgScorePct =
      responses.length > 0
        ? Math.round(
            (responses.reduce((sum, r) => sum + (r.totalQuestions > 0 ? r.score / r.totalQuestions : 0), 0) /
              responses.length) *
              100,
          )
        : 0;

    return {
      id: q.id,
      classId: q.classId,
      className: cls?.name ?? 'Class',
      subjectCode: sub?.code ?? '',
      title: q.title,
      description: q.description,
      isOpen: q.isOpen,
      createdAt: q.createdAt,
      closesAt: q.closesAt,
      enrolledCount: cls?.studentIds.length ?? 0,
      responseCount: responses.length,
      avgScorePct,
      myResponse,
      questions: q.questions.map((qn) => ({
        id: qn.id,
        prompt: qn.prompt,
        options: qn.options,
        // Never leak correct answers to students who have not yet submitted
        correctIndex: role !== 'student' || myResponse ? qn.correctIndex : undefined,
      })),
    };
  });

  res.json({ quizzes: enriched });
});

app.post('/api/quizzes', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    classId: z.string().min(1),
    title: z.string().trim().min(3).max(120),
    description: z.string().trim().max(300).default(''),
    questions: z
      .array(
        z.object({
          prompt: z.string().trim().min(3).max(240),
          options: z.array(z.string().trim().min(1).max(160)).min(2).max(5),
          correctIndex: z.number().int().min(0),
        }),
      )
      .min(1)
      .max(15),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid quiz payload.' });
    return;
  }
  const db = getDb();
  const cls = db.classes.find((c) => c.id === parsed.data.classId);
  if (!cls) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  const teacher = getTeacherByUserId(req.session!.userId);
  const quiz = {
    id: `quiz-${crypto.randomUUID().slice(0, 8)}`,
    classId: cls.id,
    teacherId: teacher?.id ?? cls.teacherId,
    title: parsed.data.title,
    description: parsed.data.description,
    questions: parsed.data.questions.map((q) => ({
      id: `q-${crypto.randomUUID().slice(0, 6)}`,
      prompt: q.prompt,
      options: q.options,
      correctIndex: Math.min(q.correctIndex, q.options.length - 1),
    })),
    isOpen: true,
    createdAt: new Date().toISOString(),
    closesAt: new Date(Date.now() + 3 * 24 * 60 * 60_000).toISOString(),
  };
  db.quizzes.unshift(quiz);
  pushNotification({
    userId: null,
    targetRole: 'student',
    type: 'quiz',
    title: `New Quiz: ${quiz.title}`,
    message: `A voluntary participation quiz is now open for ${cls.name}.`,
  });
  persistDb();
  res.status(201).json({ quiz });
});

app.patch('/api/quizzes/:id/toggle', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const db = getDb();
  const quiz = db.quizzes.find((q) => q.id === req.params.id);
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found.' });
    return;
  }
  quiz.isOpen = !quiz.isOpen;
  persistDb();
  res.json({ quiz });
});

app.post('/api/quizzes/:id/submit', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({ answers: z.array(z.number().int().min(0)) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please answer all questions before submitting.' });
    return;
  }
  const db = getDb();
  const student = getStudentByUserId(req.session!.userId);
  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  const quiz = db.quizzes.find((q) => q.id === req.params.id);
  if (!quiz) {
    res.status(404).json({ error: 'Quiz not found.' });
    return;
  }
  if (!quiz.isOpen) {
    res.status(400).json({ error: 'This quiz is closed.' });
    return;
  }
  if (db.quizResponses.some((r) => r.quizId === quiz.id && r.studentId === student.id)) {
    res.status(409).json({ error: 'You have already submitted this quiz.' });
    return;
  }
  if (parsed.data.answers.length !== quiz.questions.length) {
    res.status(400).json({ error: 'Please select an answer for every question.' });
    return;
  }

  let score = 0;
  quiz.questions.forEach((qn, idx) => {
    if (parsed.data.answers[idx] === qn.correctIndex) score += 1;
  });

  const responseRecord = {
    id: `qr-${crypto.randomUUID().slice(0, 8)}`,
    quizId: quiz.id,
    studentId: student.id,
    answers: parsed.data.answers,
    score,
    totalQuestions: quiz.questions.length,
    submittedAt: new Date().toISOString(),
  };
  db.quizResponses.push(responseRecord);

  db.engagementRecords.push({
    id: `eng-${crypto.randomUUID().slice(0, 8)}`,
    studentId: student.id,
    classId: quiz.classId,
    date: getTodayDateString(),
    activityType: 'quiz',
    points: 10 + Math.round((score / Math.max(quiz.questions.length, 1)) * 10),
    maxPoints: 20,
    description: `Completed quiz: ${quiz.title}`,
  });

  persistDb();
  res.status(201).json({ response: responseRecord });
});

app.get('/api/polls', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const student = role === 'student' ? getStudentByUserId(req.session!.userId) : null;
  const teacher = role === 'teacher' ? getTeacherByUserId(req.session!.userId) : null;

  const list = db.polls.filter((p) => {
    const cls = db.classes.find((c) => c.id === p.classId);
    if (!cls) return false;
    if (role === 'admin') return true;
    if (role === 'teacher' && teacher) return p.teacherId === teacher.id || cls.teacherId === teacher.id;
    if (role === 'student' && student) return cls.studentIds.includes(student.id);
    return false;
  });

  const enriched = list.map((p) => {
    const cls = db.classes.find((c) => c.id === p.classId);
    const sub = cls ? db.subjects.find((s) => s.id === cls.subjectId) : null;
    const responses = db.pollResponses.filter((r) => r.pollId === p.id);
    const myVote = student ? responses.find((r) => r.studentId === student.id)?.optionId ?? null : null;
    return {
      ...p,
      className: cls?.name ?? 'Class',
      subjectCode: sub?.code ?? '',
      totalVotes: responses.length,
      enrolledCount: cls?.studentIds.length ?? 0,
      myVote,
      options: p.options.map((opt) => {
        const votes = responses.filter((r) => r.optionId === opt.id).length;
        return {
          ...opt,
          votes,
          pct: responses.length > 0 ? Math.round((votes / responses.length) * 100) : 0,
        };
      }),
    };
  });

  res.json({ polls: enriched });
});

app.post('/api/polls', requireAuth, requireRole('teacher', 'admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    classId: z.string().min(1),
    question: z.string().trim().min(5).max(200),
    options: z.array(z.string().trim().min(1).max(120)).min(2).max(5),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid poll payload.' });
    return;
  }
  const db = getDb();
  const cls = db.classes.find((c) => c.id === parsed.data.classId);
  if (!cls) {
    res.status(404).json({ error: 'Class not found.' });
    return;
  }
  const teacher = getTeacherByUserId(req.session!.userId);
  const poll = {
    id: `poll-${crypto.randomUUID().slice(0, 8)}`,
    classId: cls.id,
    teacherId: teacher?.id ?? cls.teacherId,
    question: parsed.data.question,
    options: parsed.data.options.map((text) => ({ id: `opt-${crypto.randomUUID().slice(0, 6)}`, text })),
    isOpen: true,
    createdAt: new Date().toISOString(),
  };
  db.polls.unshift(poll);
  pushNotification({
    userId: null,
    targetRole: 'student',
    type: 'announcement',
    title: `Live Poll Open: ${cls.name}`,
    message: poll.question,
  });
  persistDb();
  res.status(201).json({ poll });
});

app.patch('/api/polls/:id/toggle', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const db = getDb();
  const poll = db.polls.find((p) => p.id === req.params.id);
  if (!poll) {
    res.status(404).json({ error: 'Poll not found.' });
    return;
  }
  poll.isOpen = !poll.isOpen;
  persistDb();
  res.json({ poll });
});

app.post('/api/polls/:id/vote', requireAuth, requireRole('student'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({ optionId: z.string().min(1) });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Please select an option.' });
    return;
  }
  const db = getDb();
  const student = getStudentByUserId(req.session!.userId);
  if (!student) {
    res.status(404).json({ error: 'Student profile not found.' });
    return;
  }
  const poll = db.polls.find((p) => p.id === req.params.id);
  if (!poll) {
    res.status(404).json({ error: 'Poll not found.' });
    return;
  }
  if (!poll.isOpen) {
    res.status(400).json({ error: 'This poll is closed.' });
    return;
  }
  if (!poll.options.some((o) => o.id === parsed.data.optionId)) {
    res.status(400).json({ error: 'Selected poll option is invalid.' });
    return;
  }
  if (db.pollResponses.some((r) => r.pollId === poll.id && r.studentId === student.id)) {
    res.status(409).json({ error: 'You have already voted in this poll.' });
    return;
  }

  db.pollResponses.push({
    id: `pr-${crypto.randomUUID().slice(0, 8)}`,
    pollId: poll.id,
    studentId: student.id,
    optionId: parsed.data.optionId,
    submittedAt: new Date().toISOString(),
  });
  db.engagementRecords.push({
    id: `eng-${crypto.randomUUID().slice(0, 8)}`,
    studentId: student.id,
    classId: poll.classId,
    date: getTodayDateString(),
    activityType: 'poll',
    points: 8,
    maxPoints: 8,
    description: 'Participated in live class poll',
  });
  persistDb();
  res.status(201).json({ ok: true });
});

// ============================================================
// Engagement Monitoring & Discussion Points
// ============================================================
app.get('/api/engagement', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const role = req.session!.role;
  const student = role === 'student' ? getStudentByUserId(req.session!.userId) : null;
  const analytics = computeAnalyticsSummary(db, role === 'student' ? 'admin' : role);

  const personal = student ? analytics.studentRows.find((r) => r.studentId === student.id) ?? null : null;
  res.json({
    formula: analytics.formula,
    weeklyTrend: analytics.engagementTrend,
    classEngagement: analytics.classRows,
    studentLeaderboard: role === 'student' ? [] : analytics.studentRows.sort((a, b) => b.engagementScore - a.engagementScore),
    personalEngagement: personal,
    recentActivities: db.engagementRecords
      .filter((e) => (role === 'student' && student ? e.studentId === student.id : true))
      .slice(-12)
      .reverse()
      .map((e) => {
        const stu = db.students.find((s) => s.id === e.studentId);
        const u = stu ? db.users.find((usr) => usr.id === stu.userId) : null;
        const cls = db.classes.find((c) => c.id === e.classId);
        return { ...e, studentName: u?.name ?? 'Student', className: cls?.name ?? 'Class' };
      }),
  });
});

app.post('/api/engagement/discussion', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const schema = z.object({
    studentId: z.string().min(1),
    classId: z.string().min(1),
    description: z.string().trim().min(3).max(160),
    points: z.number().int().min(1).max(10).default(8),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid participation record.' });
    return;
  }
  const db = getDb();
  const rec = {
    id: `eng-${crypto.randomUUID().slice(0, 8)}`,
    studentId: parsed.data.studentId,
    classId: parsed.data.classId,
    date: getTodayDateString(),
    activityType: 'discussion' as const,
    points: parsed.data.points,
    maxPoints: 10,
    description: parsed.data.description,
  };
  db.engagementRecords.push(rec);
  persistDb();
  res.status(201).json({ record: rec });
});

// ============================================================
// AI Analytics
// ============================================================
app.get('/api/analytics', requireAuth, requireRole('admin', 'teacher'), (req: AuthenticatedRequest, res) => {
  res.json(computeAnalyticsSummary(getDb(), req.session!.role));
});

app.post('/api/analytics/ai-insights', requireAuth, requireRole('admin', 'teacher'), async (_req, res) => {
  try {
    const insight = await generateGeminiAnalyticsInsights(getDb());
    res.json({ insight });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to generate AI insights right now.';
    res.status(502).json({ error: message });
  }
});

// ============================================================
// Notifications
// ============================================================
app.get('/api/notifications', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const { userId, role } = req.session!;
  const items = db.notifications
    .filter((n) => n.userId === userId || (n.userId === null && (n.targetRole === null || n.targetRole === role)))
    .map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      createdAt: n.createdAt,
      isRead: n.readBy.includes(userId),
    }));
  res.json({ notifications: items, unreadCount: items.filter((i) => !i.isRead).length });
});

app.post('/api/notifications/:id/read', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const notif = db.notifications.find((n) => n.id === req.params.id);
  if (!notif) {
    res.status(404).json({ error: 'Notification not found.' });
    return;
  }
  if (!notif.readBy.includes(req.session!.userId)) {
    notif.readBy.push(req.session!.userId);
    persistDb();
  }
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', requireAuth, (req: AuthenticatedRequest, res) => {
  const db = getDb();
  const { userId, role } = req.session!;
  db.notifications.forEach((n) => {
    const visible = n.userId === userId || (n.userId === null && (n.targetRole === null || n.targetRole === role));
    if (visible && !n.readBy.includes(userId)) n.readBy.push(userId);
  });
  persistDb();
  res.json({ ok: true });
});

app.post('/api/notifications/announce', requireAuth, requireRole('teacher', 'admin'), (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(3).max(120),
    message: z.string().trim().min(5).max(400),
    targetRole: z.enum(['all', 'student', 'teacher']).default('student'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid announcement.' });
    return;
  }
  pushNotification({
    userId: null,
    targetRole: parsed.data.targetRole === 'all' ? null : parsed.data.targetRole,
    type: 'announcement',
    title: parsed.data.title,
    message: parsed.data.message,
  });
  persistDb();
  res.status(201).json({ ok: true });
});

// ============================================================
// Admin Management Routes
// ============================================================
app.get('/api/admin/overview', requireAuth, requireRole('admin'), (_req, res) => {
  const db = getDb();
  const studentAnalytics = computeStudentAnalytics(db);
  const students = db.students.map((s) => {
    const user = db.users.find((u) => u.id === s.userId);
    const stats = studentAnalytics.find((a) => a.studentId === s.id);
    return {
      ...s,
      name: user?.name ?? 'Unknown',
      email: user?.email ?? '',
      department: user?.department ?? '',
      isActive: user?.isActive ?? true,
      attendanceRate: stats?.attendanceRate ?? 0,
      engagementScore: stats?.engagementScore ?? 0,
    };
  });
  const teachers = db.teachers.map((t) => {
    const user = db.users.find((u) => u.id === t.userId);
    const classCount = db.classes.filter((c) => c.teacherId === t.id).length;
    return {
      ...t,
      name: user?.name ?? 'Unknown',
      email: user?.email ?? '',
      isActive: user?.isActive ?? true,
      classCount,
    };
  });
  res.json({
    users: db.users.map((u) => sanitizeUser(u, db)),
    students,
    teachers,
    subjects: db.subjects,
    classes: db.classes,
  });
});

app.post('/api/admin/students', requireAuth, requireRole('admin'), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
    password: z.string().min(6).max(100).default('ClassPulse@2026'),
    rollNumber: z.string().trim().min(2).max(30),
    program: z.string().trim().min(2).max(80),
    department: z.string().trim().min(2).max(80),
    section: z.string().trim().min(1).max(10).default('A'),
    semester: z.number().int().min(1).max(8).default(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid student details.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const stuId = `stu-${crypto.randomUUID().slice(0, 8)}`;
  db.users.push({
    id: userId,
    name: parsed.data.name,
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: 'student',
    avatarUrl: '',
    department: parsed.data.department,
    isActive: true,
    permissions: defaultPermissionsForRole('student'),
    createdAt: new Date().toISOString(),
  });
  const student = {
    id: stuId,
    userId,
    rollNumber: parsed.data.rollNumber,
    program: parsed.data.program,
    semester: parsed.data.semester,
    section: parsed.data.section,
    faceConsentGranted: false,
    faceConsentUpdatedAt: null,
    advisorId: db.teachers[0]?.id ?? null,
  };
  db.students.push(student);
  persistDb();
  res.status(201).json({ student });
});

app.patch('/api/admin/students/:id', requireAuth, requireRole('admin'), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80).optional(),
    rollNumber: z.string().trim().min(2).max(30).optional(),
    program: z.string().trim().min(2).max(80).optional(),
    section: z.string().trim().min(1).max(10).optional(),
    semester: z.number().int().min(1).max(8).optional(),
    isActive: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid student update payload.' });
    return;
  }
  const db = getDb();
  const stu = db.students.find((s) => s.id === req.params.id);
  if (!stu) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const user = db.users.find((u) => u.id === stu.userId);
  if (parsed.data.name && user) user.name = parsed.data.name;
  if (typeof parsed.data.isActive === 'boolean' && user) user.isActive = parsed.data.isActive;
  if (parsed.data.rollNumber) stu.rollNumber = parsed.data.rollNumber;
  if (parsed.data.program) stu.program = parsed.data.program;
  if (parsed.data.section) stu.section = parsed.data.section;
  if (typeof parsed.data.semester === 'number') stu.semester = parsed.data.semester;
  persistDb();
  res.json({ student: stu });
});

app.delete('/api/admin/students/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const idx = db.students.findIndex((s) => s.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Student not found.' });
    return;
  }
  const [removed] = db.students.splice(idx, 1);
  db.users = db.users.filter((u) => u.id !== removed.userId);
  db.classes.forEach((c) => {
    c.studentIds = c.studentIds.filter((sid) => sid !== removed.id);
  });
  db.attendance = db.attendance.filter((a) => a.studentId !== removed.id);
  persistDb();
  res.json({ ok: true });
});

app.post('/api/admin/teachers', requireAuth, requireRole('admin'), (req, res) => {
  const schema = z.object({
    name: z.string().trim().min(2).max(80),
    email: z.string().trim().email(),
    password: z.string().min(6).max(100).default('ClassPulse@2026'),
    employeeCode: z.string().trim().min(2).max(30),
    department: z.string().trim().min(2).max(80),
    designation: z.string().trim().min(2).max(80),
    officeRoom: z.string().trim().min(1).max(60).default('Faculty Wing'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid teacher details.' });
    return;
  }
  const db = getDb();
  const email = parsed.data.email.toLowerCase();
  if (db.users.some((u) => u.email.toLowerCase() === email)) {
    res.status(409).json({ error: 'An account with this email already exists.' });
    return;
  }
  const userId = `usr-${crypto.randomUUID().slice(0, 8)}`;
  const tchId = `tch-${crypto.randomUUID().slice(0, 8)}`;
  db.users.push({
    id: userId,
    name: parsed.data.name,
    email,
    passwordHash: hashPassword(parsed.data.password),
    role: 'teacher',
    avatarUrl: '',
    department: parsed.data.department,
    isActive: true,
    permissions: defaultPermissionsForRole('teacher'),
    createdAt: new Date().toISOString(),
  });
  const teacher = {
    id: tchId,
    userId,
    employeeCode: parsed.data.employeeCode,
    department: parsed.data.department,
    designation: parsed.data.designation,
    officeRoom: parsed.data.officeRoom,
  };
  db.teachers.push(teacher);
  persistDb();
  res.status(201).json({ teacher });
});

app.delete('/api/admin/teachers/:id', requireAuth, requireRole('admin'), (req, res) => {
  const db = getDb();
  const idx = db.teachers.findIndex((t) => t.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Teacher not found.' });
    return;
  }
  const [removed] = db.teachers.splice(idx, 1);
  db.users = db.users.filter((u) => u.id !== removed.userId);
  persistDb();
  res.json({ ok: true });
});

app.patch('/api/admin/users/:id/permissions', requireAuth, requireRole('admin'), (req: AuthenticatedRequest, res) => {
  const schema = z.object({
    isActive: z.boolean().optional(),
    permissions: z
      .object({
        canManageUsers: z.boolean(),
        canManageClasses: z.boolean(),
        canGenerateQr: z.boolean(),
        canCreateAssessments: z.boolean(),
        canExportReports: z.boolean(),
        canViewAiAnalytics: z.boolean(),
      })
      .optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Invalid permission payload.' });
    return;
  }
  const db = getDb();
  const target = db.users.find((u) => u.id === req.params.id);
  if (!target) {
    res.status(404).json({ error: 'User not found.' });
    return;
  }
  if (target.id === req.session!.userId && parsed.data.isActive === false) {
    res.status(400).json({ error: 'You cannot deactivate your own admin account.' });
    return;
  }
  if (typeof parsed.data.isActive === 'boolean') target.isActive = parsed.data.isActive;
  if (parsed.data.permissions) target.permissions = parsed.data.permissions;
  persistDb();
  res.json({ user: sanitizeUser(target, db) });
});

// Unknown API routes return JSON 404
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'API endpoint not found.' });
});

// Express Error Handler
app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('Unhandled server error:', err);
  res.status(500).json({ error: 'An unexpected server error occurred.' });
});

async function startServer() {
  // Ensure database file is seeded on first boot
  getDb();

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ClassPulse AI running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start ClassPulse AI server:', err);
  process.exit(1);
});
