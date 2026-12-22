export type UserRole = 'admin' | 'teacher' | 'student';

export type NavTab =
  | 'dashboard'
  | 'attendance'
  | 'engagement'
  | 'analytics'
  | 'reports'
  | 'classes'
  | 'admin'
  | 'notifications'
  | 'privacy';

export interface UserPermissions {
  canManageUsers: boolean;
  canManageClasses: boolean;
  canGenerateQr: boolean;
  canCreateAssessments: boolean;
  canExportReports: boolean;
  canViewAiAnalytics: boolean;
}

export interface StudentProfile {
  id: string;
  userId: string;
  rollNumber: string;
  program: string;
  semester: number;
  section: string;
  faceConsentGranted: boolean;
  faceConsentUpdatedAt: string | null;
  advisorId: string | null;
}

export interface TeacherProfile {
  id: string;
  userId: string;
  employeeCode: string;
  department: string;
  designation: string;
  officeRoom: string;
}

export interface SafeUser {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  avatarUrl: string;
  department: string;
  isActive: boolean;
  permissions: UserPermissions;
  createdAt: string;
  studentProfile?: StudentProfile | null;
  teacherProfile?: TeacherProfile | null;
}

export interface ToastMessage {
  id: string;
  type: 'success' | 'error' | 'info';
  message: string;
}

export interface EnrichedClass {
  id: string;
  subjectId: string;
  teacherId: string;
  name: string;
  section: string;
  room: string;
  scheduleDay: string;
  scheduleTime: string;
  semester: number;
  studentIds: string[];
  subjectCode: string;
  subjectName: string;
  department: string;
  teacherName: string;
  enrolledCount: number;
  attendanceRate: number;
  students: { id: string; name: string; rollNumber: string; section: string }[];
}

export interface QrSession {
  id: string;
  classId: string;
  teacherId: string;
  code: string;
  token: string;
  topic: string;
  createdAt: string;
  expiresAt: string;
  isActive: boolean;
  isExpired: boolean;
  effectiveActive: boolean;
  allowFaceVerification: boolean;
  closedAt: string | null;
  className: string;
  subjectCode: string;
  room: string;
  enrolledCount: number;
  presentCount: number;
  teacherName: string;
  qrDataUrl: string | null;
  alreadyMarked: boolean;
}

export interface AttendanceReportRow {
  id: string;
  sessionId: string | null;
  classId: string;
  studentId: string;
  studentName: string;
  rollNumber: string;
  className: string;
  subjectCode: string;
  date: string;
  markedAt: string;
  status: 'present' | 'late' | 'absent';
  method: 'qr' | 'qr_face_verified' | 'manual';
  faceVerified: boolean;
  notes: string;
}

export interface QuizItem {
  id: string;
  classId: string;
  className: string;
  subjectCode: string;
  title: string;
  description: string;
  isOpen: boolean;
  createdAt: string;
  closesAt: string | null;
  enrolledCount: number;
  responseCount: number;
  avgScorePct: number;
  myResponse: {
    id: string;
    answers: number[];
    score: number;
    totalQuestions: number;
    submittedAt: string;
  } | null;
  questions: {
    id: string;
    prompt: string;
    options: string[];
    correctIndex?: number;
  }[];
}

export interface PollItem {
  id: string;
  classId: string;
  className: string;
  subjectCode: string;
  question: string;
  isOpen: boolean;
  createdAt: string;
  totalVotes: number;
  enrolledCount: number;
  myVote: string | null;
  options: { id: string; text: string; votes: number; pct: number }[];
}

export interface NotificationItem {
  id: string;
  type: 'attendance_warning' | 'quiz' | 'upcoming_class' | 'attendance_confirmation' | 'announcement';
  title: string;
  message: string;
  createdAt: string;
  isRead: boolean;
}

export interface StudentAnalyticsRow {
  studentId: string;
  userId: string;
  name: string;
  rollNumber: string;
  program: string;
  section: string;
  attendanceRate: number;
  presentCount: number;
  lateCount: number;
  absentCount: number;
  totalSessions: number;
  quizParticipationRate: number;
  quizAverageAccuracy: number;
  quizzesCompleted: number;
  quizzesTotal: number;
  pollsCompleted: number;
  pollsTotal: number;
  discussionPoints: number;
  engagementScore: number;
  supportLevel: 'on_track' | 'monitor' | 'needs_support';
  reasons: string[];
}

export interface ClassAnalyticsRow {
  classId: string;
  className: string;
  subjectCode: string;
  subjectName: string;
  enrolledCount: number;
  attendanceRate: number;
  engagementScore: number;
  quizResponseRate: number;
  pollResponseRate: number;
}

export interface AiNarrativeInsight {
  summary: string;
  keyFindings: { title: string; detail: string; metric: string }[];
  recommendations: { audience: string; action: string; rationale: string }[];
  privacyNote: string;
  generatedBy: 'gemini';
  generatedAt: string;
}
