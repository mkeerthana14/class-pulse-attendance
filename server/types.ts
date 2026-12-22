export type UserRole = 'admin' | 'teacher' | 'student';

export type AttendanceStatus = 'present' | 'late' | 'absent';
export type AttendanceMethod = 'qr' | 'qr_face_verified' | 'manual';

export interface UserPermissions {
  canManageUsers: boolean;
  canManageClasses: boolean;
  canGenerateQr: boolean;
  canCreateAssessments: boolean;
  canExportReports: boolean;
  canViewAiAnalytics: boolean;
}

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: UserRole;
  avatarUrl: string;
  department: string;
  isActive: boolean;
  permissions: UserPermissions;
  createdAt: string;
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
  studentProfile?: StudentRecord | null;
  teacherProfile?: TeacherRecord | null;
}

export interface StudentRecord {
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

export interface TeacherRecord {
  id: string;
  userId: string;
  employeeCode: string;
  department: string;
  designation: string;
  officeRoom: string;
}

export interface SubjectRecord {
  id: string;
  code: string;
  name: string;
  department: string;
  credits: number;
  semester: number;
}

export interface ClassRecord {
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
}

export interface QrSessionRecord {
  id: string;
  classId: string;
  teacherId: string;
  code: string;
  token: string;
  topic: string;
  createdAt: string;
  expiresAt: string;
  isActive: boolean;
  allowFaceVerification: boolean;
  closedAt: string | null;
}

export interface AttendanceRecord {
  id: string;
  sessionId: string | null;
  classId: string;
  studentId: string;
  date: string; // YYYY-MM-DD
  markedAt: string;
  status: AttendanceStatus;
  method: AttendanceMethod;
  faceVerified: boolean;
  notes: string;
}

export interface QuizQuestion {
  id: string;
  prompt: string;
  options: string[];
  correctIndex: number;
}

export interface QuizRecord {
  id: string;
  classId: string;
  teacherId: string;
  title: string;
  description: string;
  questions: QuizQuestion[];
  isOpen: boolean;
  createdAt: string;
  closesAt: string | null;
}

export interface QuizResponseRecord {
  id: string;
  quizId: string;
  studentId: string;
  answers: number[];
  score: number;
  totalQuestions: number;
  submittedAt: string;
}

export interface PollOption {
  id: string;
  text: string;
}

export interface PollRecord {
  id: string;
  classId: string;
  teacherId: string;
  question: string;
  options: PollOption[];
  isOpen: boolean;
  createdAt: string;
}

export interface PollResponseRecord {
  id: string;
  pollId: string;
  studentId: string;
  optionId: string;
  submittedAt: string;
}

export interface EngagementRecord {
  id: string;
  studentId: string;
  classId: string;
  date: string;
  activityType: 'attendance' | 'quiz' | 'poll' | 'discussion';
  points: number;
  maxPoints: number;
  description: string;
}

export type NotificationType =
  | 'attendance_warning'
  | 'quiz'
  | 'upcoming_class'
  | 'attendance_confirmation'
  | 'announcement';

export interface NotificationRecord {
  id: string;
  userId: string | null;
  targetRole: UserRole | null;
  type: NotificationType;
  title: string;
  message: string;
  readBy: string[];
  createdAt: string;
}

export interface PasswordResetRecord {
  id: string;
  email: string;
  codeHash: string;
  expiresAt: string;
  used: boolean;
}

export interface DatabaseSchema {
  users: UserRecord[];
  students: StudentRecord[];
  teachers: TeacherRecord[];
  subjects: SubjectRecord[];
  classes: ClassRecord[];
  qrSessions: QrSessionRecord[];
  attendance: AttendanceRecord[];
  quizzes: QuizRecord[];
  quizResponses: QuizResponseRecord[];
  polls: PollRecord[];
  pollResponses: PollResponseRecord[];
  engagementRecords: EngagementRecord[];
  notifications: NotificationRecord[];
  passwordResets: PasswordResetRecord[];
}
