import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { defaultPermissionsForRole, hashPassword } from './auth.ts';
import type {
  AttendanceRecord,
  DatabaseSchema,
  EngagementRecord,
  SafeUser,
  UserRecord,
} from './types.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
const DB_FILE = path.join(DATA_DIR, 'classpulse.json');

function formatDateOffset(daysOffset: number): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function isoOffsetMinutes(minutesOffset: number): string {
  return new Date(Date.now() + minutesOffset * 60_000).toISOString();
}

function isoOffsetDays(daysOffset: number, hour = 10, minute = 15): string {
  const d = new Date();
  d.setDate(d.getDate() + daysOffset);
  d.setHours(hour, minute, 0, 0);
  return d.toISOString();
}

function buildSeedData(): DatabaseSchema {
  const demoPassword = process.env.DEMO_SEED_PASSWORD || 'ClassPulse@2026';
  const pwHash = () => hashPassword(demoPassword);

  const adminUser: UserRecord = {
    id: 'usr-admin-1',
    name: 'Dr. Eleanor Vance',
    email: 'admin@classpulse.edu',
    passwordHash: pwHash(),
    role: 'admin',
    avatarUrl: '/src/assets/images/avatar_admin_1797952460628.jpg',
    department: 'Academic Affairs',
    isActive: true,
    permissions: defaultPermissionsForRole('admin'),
    createdAt: isoOffsetDays(-120, 9, 0),
  };

  const teacherUsers: UserRecord[] = [
    {
      id: 'usr-teacher-1',
      name: 'Prof. Daniel Brooks',
      email: 'teacher@classpulse.edu',
      passwordHash: pwHash(),
      role: 'teacher',
      avatarUrl: '/src/assets/images/avatar_teacher_1797952462628.jpg',
      department: 'Computer Science',
      isActive: true,
      permissions: defaultPermissionsForRole('teacher'),
      createdAt: isoOffsetDays(-115, 9, 30),
    },
    {
      id: 'usr-teacher-2',
      name: 'Dr. Meera Subramanian',
      email: 'meera.s@classpulse.edu',
      passwordHash: pwHash(),
      role: 'teacher',
      avatarUrl: '',
      department: 'Data Science',
      isActive: true,
      permissions: defaultPermissionsForRole('teacher'),
      createdAt: isoOffsetDays(-110, 10, 0),
    },
    {
      id: 'usr-teacher-3',
      name: 'Prof. Kenji Takahashi',
      email: 'kenji.t@classpulse.edu',
      passwordHash: pwHash(),
      role: 'teacher',
      avatarUrl: '',
      department: 'Software Engineering',
      isActive: true,
      permissions: defaultPermissionsForRole('teacher'),
      createdAt: isoOffsetDays(-100, 11, 0),
    },
  ];

  const studentSeeds = [
    { name: 'Ananya Sharma', email: 'student@classpulse.edu', roll: 'CS24-001', program: 'B.Tech Computer Science', section: 'A', sem: 4, consent: true, avatar: '/src/assets/images/avatar_student_1797952463678.jpg', rate: 0.96 },
    { name: 'Rohan Patel', email: 'rohan.p@classpulse.edu', roll: 'CS24-002', program: 'B.Tech Computer Science', section: 'A', sem: 4, consent: true, avatar: '', rate: 0.91 },
    { name: 'Maya Lin', email: 'maya.l@classpulse.edu', roll: 'CS24-003', program: 'B.Tech Computer Science', section: 'A', sem: 4, consent: false, avatar: '', rate: 0.88 },
    { name: 'Lucas Fernandez', email: 'lucas.f@classpulse.edu', roll: 'CS24-004', program: 'B.Tech Computer Science', section: 'A', sem: 4, consent: false, avatar: '', rate: 0.64 },
    { name: 'Priya Nair', email: 'priya.n@classpulse.edu', roll: 'DS24-005', program: 'B.Sc Data Science', section: 'A', sem: 4, consent: true, avatar: '', rate: 0.95 },
    { name: 'Noah Bennett', email: 'noah.b@classpulse.edu', roll: 'DS24-006', program: 'B.Sc Data Science', section: 'A', sem: 4, consent: false, avatar: '', rate: 0.71 },
    { name: 'Zara Ahmed', email: 'zara.a@classpulse.edu', roll: 'CS24-007', program: 'B.Tech Computer Science', section: 'B', sem: 4, consent: true, avatar: '', rate: 0.90 },
    { name: 'Ethan Kim', email: 'ethan.k@classpulse.edu', roll: 'CS24-008', program: 'B.Tech Computer Science', section: 'B', sem: 4, consent: false, avatar: '', rate: 0.61 },
    { name: 'Sofia Rossi', email: 'sofia.r@classpulse.edu', roll: 'SE24-009', program: 'B.Tech Software Eng', section: 'A', sem: 4, consent: true, avatar: '', rate: 0.87 },
    { name: 'Arjun Reddy', email: 'arjun.r@classpulse.edu', roll: 'CS24-010', program: 'B.Tech Computer Science', section: 'B', sem: 4, consent: false, avatar: '', rate: 0.83 },
    { name: 'Hannah Osei', email: 'hannah.o@classpulse.edu', roll: 'DS24-011', program: 'B.Sc Data Science', section: 'A', sem: 4, consent: true, avatar: '', rate: 0.94 },
    { name: 'Vikram Joshi', email: 'vikram.j@classpulse.edu', roll: 'SE24-012', program: 'B.Tech Software Eng', section: 'A', sem: 4, consent: false, avatar: '', rate: 0.68 },
  ];

  const studentUsers: UserRecord[] = studentSeeds.map((s, idx) => ({
    id: `usr-student-${idx + 1}`,
    name: s.name,
    email: s.email,
    passwordHash: pwHash(),
    role: 'student',
    avatarUrl: s.avatar,
    department: s.program.includes('Data') ? 'Data Science' : s.program.includes('Software') ? 'Software Engineering' : 'Computer Science',
    isActive: true,
    permissions: defaultPermissionsForRole('student'),
    createdAt: isoOffsetDays(-90 + idx, 9, 0),
  }));

  const students = studentSeeds.map((s, idx) => ({
    id: `stu-${idx + 1}`,
    userId: `usr-student-${idx + 1}`,
    rollNumber: s.roll,
    program: s.program,
    semester: s.sem,
    section: s.section,
    faceConsentGranted: s.consent,
    faceConsentUpdatedAt: s.consent ? isoOffsetDays(-45, 11, 20) : null,
    advisorId: idx < 6 ? 'tch-1' : idx < 9 ? 'tch-2' : 'tch-3',
  }));

  const teachers = [
    { id: 'tch-1', userId: 'usr-teacher-1', employeeCode: 'FAC-104', department: 'Computer Science', designation: 'Associate Professor', officeRoom: 'North Hall 312' },
    { id: 'tch-2', userId: 'usr-teacher-2', employeeCode: 'FAC-118', department: 'Data Science', designation: 'Professor', officeRoom: 'Science Block 204' },
    { id: 'tch-3', userId: 'usr-teacher-3', employeeCode: 'FAC-129', department: 'Software Engineering', designation: 'Assistant Professor', officeRoom: 'Engg Wing 409' },
  ];

  const subjects = [
    { id: 'sub-1', code: 'CS301', name: 'Data Structures & Algorithms', department: 'Computer Science', credits: 4, semester: 4 },
    { id: 'sub-2', code: 'CS304', name: 'Operating Systems', department: 'Computer Science', credits: 4, semester: 4 },
    { id: 'sub-3', code: 'DS302', name: 'Applied Machine Learning', department: 'Data Science', credits: 4, semester: 4 },
    { id: 'sub-4', code: 'DS308', name: 'Statistical Inference', department: 'Data Science', credits: 3, semester: 4 },
    { id: 'sub-5', code: 'SE305', name: 'Software Architecture', department: 'Software Engineering', credits: 3, semester: 4 },
    { id: 'sub-6', code: 'CS312', name: 'Privacy & Data Ethics', department: 'Computer Science', credits: 3, semester: 4 },
  ];

  const allStudentIds = students.map((s) => s.id);
  const classes = [
    {
      id: 'cls-1',
      subjectId: 'sub-1',
      teacherId: 'tch-1',
      name: 'Data Structures & Algorithms — Sec A',
      section: 'A',
      room: 'Lecture Hall 201',
      scheduleDay: 'Mon / Wed / Fri',
      scheduleTime: '09:30 AM – 10:30 AM',
      semester: 4,
      studentIds: allStudentIds.slice(0, 8),
    },
    {
      id: 'cls-2',
      subjectId: 'sub-2',
      teacherId: 'tch-1',
      name: 'Operating Systems — Sec A',
      section: 'A',
      room: 'Systems Lab 104',
      scheduleDay: 'Tue / Thu',
      scheduleTime: '11:00 AM – 12:30 PM',
      semester: 4,
      studentIds: allStudentIds,
    },
    {
      id: 'cls-3',
      subjectId: 'sub-3',
      teacherId: 'tch-2',
      name: 'Applied Machine Learning',
      section: 'A',
      room: 'Innovation Hub 302',
      scheduleDay: 'Mon / Wed',
      scheduleTime: '02:00 PM – 03:30 PM',
      semester: 4,
      studentIds: ['stu-1', 'stu-2', 'stu-4', 'stu-5', 'stu-6', 'stu-8', 'stu-11'],
    },
    {
      id: 'cls-4',
      subjectId: 'sub-4',
      teacherId: 'tch-2',
      name: 'Statistical Inference',
      section: 'A',
      room: 'Science Block 110',
      scheduleDay: 'Tue / Thu',
      scheduleTime: '09:00 AM – 10:15 AM',
      semester: 4,
      studentIds: ['stu-1', 'stu-3', 'stu-5', 'stu-6', 'stu-7', 'stu-10', 'stu-11'],
    },
    {
      id: 'cls-5',
      subjectId: 'sub-5',
      teacherId: 'tch-3',
      name: 'Software Architecture',
      section: 'A',
      room: 'Engg Wing 208',
      scheduleDay: 'Wed / Fri',
      scheduleTime: '11:30 AM – 01:00 PM',
      semester: 4,
      studentIds: ['stu-2', 'stu-3', 'stu-4', 'stu-7', 'stu-9', 'stu-10', 'stu-12'],
    },
    {
      id: 'cls-6',
      subjectId: 'sub-6',
      teacherId: 'tch-1',
      name: 'Privacy & Data Ethics',
      section: 'A',
      room: 'Seminar Room 12',
      scheduleDay: 'Friday',
      scheduleTime: '02:30 PM – 04:00 PM',
      semester: 4,
      studentIds: allStudentIds,
    },
  ];

  // Deterministic pseudo-random helper so seeded history looks realistic and consistent
  let seed = 4219;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const qrSessions = [
    {
      id: 'qrs-active-1',
      classId: 'cls-1',
      teacherId: 'tch-1',
      code: 'DSA-4829',
      token: `CP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      topic: 'Balanced Trees & AVL Rotations',
      createdAt: isoOffsetMinutes(-5),
      expiresAt: isoOffsetMinutes(40),
      isActive: true,
      allowFaceVerification: true,
      closedAt: null,
    },
    {
      id: 'qrs-active-2',
      classId: 'cls-3',
      teacherId: 'tch-2',
      code: 'AML-7315',
      token: `CP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      topic: 'Cross-Validation & Regularization',
      createdAt: isoOffsetMinutes(-10),
      expiresAt: isoOffsetMinutes(35),
      isActive: true,
      allowFaceVerification: true,
      closedAt: null,
    },
    {
      id: 'qrs-past-1',
      classId: 'cls-2',
      teacherId: 'tch-1',
      code: 'OPS-2041',
      token: `CP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      topic: 'CPU Scheduling Algorithms',
      createdAt: isoOffsetDays(-1, 11, 0),
      expiresAt: isoOffsetDays(-1, 11, 20),
      isActive: false,
      allowFaceVerification: true,
      closedAt: isoOffsetDays(-1, 11, 20),
    },
    {
      id: 'qrs-past-2',
      classId: 'cls-5',
      teacherId: 'tch-3',
      code: 'SAR-6194',
      token: `CP-${crypto.randomBytes(8).toString('hex').toUpperCase()}`,
      topic: 'Event-Driven Microservices',
      createdAt: isoOffsetDays(-2, 11, 30),
      expiresAt: isoOffsetDays(-2, 11, 50),
      isActive: false,
      allowFaceVerification: false,
      closedAt: isoOffsetDays(-2, 11, 50),
    },
  ];

  const attendance: AttendanceRecord[] = [];
  const engagementRecords: EngagementRecord[] = [];

  // Generate 16 weekday class dates going back ~24 days (excluding today so active QR sessions can still be scanned by demo student!)
  const pastDates: string[] = [];
  let cursor = -1;
  while (pastDates.length < 16) {
    const dt = new Date();
    dt.setDate(dt.getDate() + cursor);
    const day = dt.getDay();
    if (day !== 0 && day !== 6) {
      pastDates.push(formatDateOffset(cursor));
    }
    cursor -= 1;
  }
  pastDates.reverse();

  let attCounter = 1;
  let engCounter = 1;

  for (const cls of classes) {
    // Each class meets on a subset of pastDates
    const offset = classes.indexOf(cls) % 2;
    const classDates = pastDates.filter((_, i) => i % 2 === offset || i >= pastDates.length - 4);
    for (const dateStr of classDates) {
      for (const stuId of cls.studentIds) {
        const stuIdx = parseInt(stuId.replace('stu-', ''), 10) - 1;
        const seedInfo = studentSeeds[stuIdx];
        const roll = rand();
        let status: 'present' | 'late' | 'absent' = 'present';
        if (roll > seedInfo.rate) {
          status = 'absent';
        } else if (roll > seedInfo.rate - 0.08) {
          status = 'late';
        }

        const usedFace = status !== 'absent' && seedInfo.consent && rand() > 0.55;
        attendance.push({
          id: `att-${attCounter++}`,
          sessionId: cls.id === 'cls-2' && dateStr === pastDates[pastDates.length - 1] ? 'qrs-past-1' : null,
          classId: cls.id,
          studentId: stuId,
          date: dateStr,
          markedAt: `${dateStr}T09:${String(28 + Math.floor(rand() * 20)).padStart(2, '0')}:00.000Z`,
          status,
          method: status === 'absent' ? 'manual' : usedFace ? 'qr_face_verified' : 'qr',
          faceVerified: usedFace,
          notes: status === 'late' ? 'Arrived within grace window' : status === 'absent' ? 'Recorded absent' : '',
        });

        if (status !== 'absent') {
          engagementRecords.push({
            id: `eng-${engCounter++}`,
            studentId: stuId,
            classId: cls.id,
            date: dateStr,
            activityType: 'attendance',
            points: status === 'present' ? 10 : 7,
            maxPoints: 10,
            description: status === 'present' ? 'Checked in on time' : 'Late check-in',
          });
        }
      }
    }
  }

  // Add a few check-ins for today's active session (leaving stu-1 Ananya NOT checked in so she can scan live!)
  const todayStr = formatDateOffset(0);
  for (const stuId of ['stu-2', 'stu-3', 'stu-5']) {
    attendance.push({
      id: `att-${attCounter++}`,
      sessionId: 'qrs-active-1',
      classId: 'cls-1',
      studentId: stuId,
      date: todayStr,
      markedAt: isoOffsetMinutes(-3),
      status: 'present',
      method: stuId === 'stu-2' ? 'qr_face_verified' : 'qr',
      faceVerified: stuId === 'stu-2',
      notes: 'QR check-in verified',
    });
    engagementRecords.push({
      id: `eng-${engCounter++}`,
      studentId: stuId,
      classId: 'cls-1',
      date: todayStr,
      activityType: 'attendance',
      points: 10,
      maxPoints: 10,
      description: 'QR session check-in',
    });
  }

  const quizzes = [
    {
      id: 'quiz-1',
      classId: 'cls-1',
      teacherId: 'tch-1',
      title: 'Tree Traversal & AVL Complexity',
      description: 'Short voluntary concept check on binary search trees and balancing rotations.',
      questions: [
        {
          id: 'q1-1',
          prompt: 'What is the worst-case time complexity of searching in a balanced AVL tree with n nodes?',
          options: ['O(1)', 'O(log n)', 'O(n)', 'O(n log n)'],
          correctIndex: 1,
        },
        {
          id: 'q1-2',
          prompt: 'Which traversal of a Binary Search Tree yields keys in sorted ascending order?',
          options: ['Pre-order', 'Post-order', 'In-order', 'Level-order'],
          correctIndex: 2,
        },
        {
          id: 'q1-3',
          prompt: 'What is the maximum allowed height difference (balance factor) at any AVL node?',
          options: ['0', '1', '2', 'log n'],
          correctIndex: 1,
        },
      ],
      isOpen: true,
      createdAt: isoOffsetDays(-1, 10, 0),
      closesAt: isoOffsetDays(3, 23, 59),
    },
    {
      id: 'quiz-2',
      classId: 'cls-3',
      teacherId: 'tch-2',
      title: 'Bias-Variance & Regularization Check',
      description: 'Review of L1/L2 penalties and k-fold validation practices.',
      questions: [
        {
          id: 'q2-1',
          prompt: 'Which regularization technique tends to drive less important feature weights exactly to zero?',
          options: ['L1 (Lasso)', 'L2 (Ridge)', 'Batch Normalization', 'Early Stopping'],
          correctIndex: 0,
        },
        {
          id: 'q2-2',
          prompt: 'Why is stratified k-fold preferred for imbalanced classification datasets?',
          options: ['It runs faster', 'It preserves class proportions in each fold', 'It removes outliers', 'It skips validation'],
          correctIndex: 1,
        },
      ],
      isOpen: true,
      createdAt: isoOffsetDays(-2, 14, 0),
      closesAt: isoOffsetDays(4, 23, 59),
    },
    {
      id: 'quiz-3',
      classId: 'cls-2',
      teacherId: 'tch-1',
      title: 'Process Scheduling Fundamentals',
      description: 'Completed formative quiz covering Round Robin and Shortest Job Next.',
      questions: [
        {
          id: 'q3-1',
          prompt: 'Which scheduling algorithm is most susceptible to the convoy effect?',
          options: ['Round Robin', 'First-Come, First-Served', 'Priority Preemptive', 'Multilevel Feedback'],
          correctIndex: 1,
        },
        {
          id: 'q3-2',
          prompt: 'What parameter primarily controls responsiveness in Round Robin scheduling?',
          options: ['Page size', 'Time quantum', 'Heap limit', 'Thread count'],
          correctIndex: 1,
        },
      ],
      isOpen: false,
      createdAt: isoOffsetDays(-6, 11, 0),
      closesAt: isoOffsetDays(-4, 23, 59),
    },
  ];

  const quizResponses = [
    { id: 'qr-1', quizId: 'quiz-1', studentId: 'stu-2', answers: [1, 2, 1], score: 3, totalQuestions: 3, submittedAt: isoOffsetDays(-1, 10, 45) },
    { id: 'qr-2', quizId: 'quiz-1', studentId: 'stu-3', answers: [1, 2, 0], score: 2, totalQuestions: 3, submittedAt: isoOffsetDays(-1, 11, 10) },
    { id: 'qr-3', quizId: 'quiz-1', studentId: 'stu-5', answers: [1, 2, 1], score: 3, totalQuestions: 3, submittedAt: isoOffsetDays(-1, 12, 0) },
    { id: 'qr-4', quizId: 'quiz-2', studentId: 'stu-5', answers: [0, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-1, 15, 10) },
    { id: 'qr-5', quizId: 'quiz-2', studentId: 'stu-11', answers: [0, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-1, 16, 0) },
    { id: 'qr-6', quizId: 'quiz-3', studentId: 'stu-1', answers: [1, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 10, 20) },
    { id: 'qr-7', quizId: 'quiz-3', studentId: 'stu-2', answers: [1, 0], score: 1, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 11, 0) },
    { id: 'qr-8', quizId: 'quiz-3', studentId: 'stu-3', answers: [1, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 11, 30) },
    { id: 'qr-9', quizId: 'quiz-3', studentId: 'stu-5', answers: [1, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 12, 15) },
    { id: 'qr-10', quizId: 'quiz-3', studentId: 'stu-7', answers: [1, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 13, 0) },
    { id: 'qr-11', quizId: 'quiz-3', studentId: 'stu-9', answers: [0, 1], score: 1, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 14, 0) },
    { id: 'qr-12', quizId: 'quiz-3', studentId: 'stu-11', answers: [1, 1], score: 2, totalQuestions: 2, submittedAt: isoOffsetDays(-5, 14, 30) },
  ];

  // Mirror quiz responses into engagement records
  for (const qr of quizResponses) {
    const qz = quizzes.find((q) => q.id === qr.quizId);
    if (!qz) continue;
    engagementRecords.push({
      id: `eng-${engCounter++}`,
      studentId: qr.studentId,
      classId: qz.classId,
      date: qr.submittedAt.slice(0, 10),
      activityType: 'quiz',
      points: 10 + Math.round((qr.score / Math.max(qr.totalQuestions, 1)) * 10),
      maxPoints: 20,
      description: `Completed quiz: ${qz.title}`,
    });
  }

  const polls = [
    {
      id: 'poll-1',
      classId: 'cls-1',
      teacherId: 'tch-1',
      question: 'Which topic should we spend extra review time on before Friday lab?',
      options: [
        { id: 'p1-a', text: 'Double rotations in AVL trees' },
        { id: 'p1-b', text: 'Red-Black tree insertion rules' },
        { id: 'p1-c', text: 'Amortized complexity proofs' },
      ],
      isOpen: true,
      createdAt: isoOffsetMinutes(-30),
    },
    {
      id: 'poll-2',
      classId: 'cls-6',
      teacherId: 'tch-1',
      question: 'Do you prefer QR-only check-in or optional consented verification for exams?',
      options: [
        { id: 'p2-a', text: 'QR code only (fastest, zero biometrics)' },
        { id: 'p2-b', text: 'Optional consented verification for exams' },
        { id: 'p2-c', text: 'Rotate both methods depending on room size' },
      ],
      isOpen: true,
      createdAt: isoOffsetDays(-1, 14, 0),
    },
  ];

  const pollResponses = [
    { id: 'pr-1', pollId: 'poll-1', studentId: 'stu-2', optionId: 'p1-a', submittedAt: isoOffsetMinutes(-20) },
    { id: 'pr-2', pollId: 'poll-1', studentId: 'stu-3', optionId: 'p1-a', submittedAt: isoOffsetMinutes(-18) },
    { id: 'pr-3', pollId: 'poll-1', studentId: 'stu-5', optionId: 'p1-b', submittedAt: isoOffsetMinutes(-15) },
    { id: 'pr-4', pollId: 'poll-1', studentId: 'stu-7', optionId: 'p1-c', submittedAt: isoOffsetMinutes(-12) },
    { id: 'pr-5', pollId: 'poll-2', studentId: 'stu-2', optionId: 'p2-a', submittedAt: isoOffsetDays(-1, 14, 20) },
    { id: 'pr-6', pollId: 'poll-2', studentId: 'stu-3', optionId: 'p2-a', submittedAt: isoOffsetDays(-1, 14, 22) },
    { id: 'pr-7', pollId: 'poll-2', studentId: 'stu-5', optionId: 'p2-b', submittedAt: isoOffsetDays(-1, 14, 30) },
    { id: 'pr-8', pollId: 'poll-2', studentId: 'stu-11', optionId: 'p2-b', submittedAt: isoOffsetDays(-1, 14, 40) },
    { id: 'pr-9', pollId: 'poll-2', studentId: 'stu-9', optionId: 'p2-c', submittedAt: isoOffsetDays(-1, 14, 55) },
  ];

  for (const pr of pollResponses) {
    const pl = polls.find((p) => p.id === pr.pollId);
    if (!pl) continue;
    engagementRecords.push({
      id: `eng-${engCounter++}`,
      studentId: pr.studentId,
      classId: pl.classId,
      date: pr.submittedAt.slice(0, 10),
      activityType: 'poll',
      points: 8,
      maxPoints: 8,
      description: `Voted in live poll`,
    });
  }

  // Voluntary discussion participation records
  const discussionParticipants = ['stu-1', 'stu-2', 'stu-3', 'stu-5', 'stu-7', 'stu-9', 'stu-11', 'stu-10'];
  discussionParticipants.forEach((stuId, idx) => {
    engagementRecords.push({
      id: `eng-${engCounter++}`,
      studentId: stuId,
      classId: classes[idx % classes.length].id,
      date: pastDates[pastDates.length - 1 - (idx % 4)],
      activityType: 'discussion',
      points: 9 + (idx % 2),
      maxPoints: 10,
      description: 'Shared problem-solving walkthrough during class review',
    });
  });

  const notifications = [
    {
      id: 'ntf-1',
      userId: null,
      targetRole: 'student' as const,
      type: 'quiz' as const,
      title: 'New Quiz: Tree Traversal & AVL Complexity',
      message: 'Prof. Daniel Brooks opened a voluntary concept check for CS301. Closes in 3 days.',
      readBy: [],
      createdAt: isoOffsetDays(-1, 10, 5),
    },
    {
      id: 'ntf-2',
      userId: null,
      targetRole: null,
      type: 'upcoming_class' as const,
      title: 'Upcoming Session: Data Structures & Algorithms',
      message: 'QR attendance window is open in Lecture Hall 201 (Code: DSA-4829).',
      readBy: [],
      createdAt: isoOffsetMinutes(-5),
    },
    {
      id: 'ntf-3',
      userId: 'usr-student-4',
      targetRole: 'student' as const,
      type: 'attendance_warning' as const,
      title: 'Attendance Below 75% Threshold',
      message: 'Your current overall attendance is below the college minimum of 75%. Please check in with your advisor.',
      readBy: [],
      createdAt: isoOffsetDays(-1, 16, 30),
    },
    {
      id: 'ntf-4',
      userId: 'usr-student-8',
      targetRole: 'student' as const,
      type: 'attendance_warning' as const,
      title: 'Attendance Support Notice',
      message: 'Your recorded attendance has dropped under 75%. Optional office hours are available this week.',
      readBy: [],
      createdAt: isoOffsetDays(-1, 16, 35),
    },
    {
      id: 'ntf-5',
      userId: 'usr-student-1',
      targetRole: 'student' as const,
      type: 'attendance_confirmation' as const,
      title: 'Previous Attendance Confirmed',
      message: 'Your check-in for Operating Systems (CS304) was recorded via QR code.',
      readBy: ['usr-student-1'],
      createdAt: isoOffsetDays(-2, 11, 2),
    },
    {
      id: 'ntf-6',
      userId: null,
      targetRole: 'teacher' as const,
      type: 'announcement' as const,
      title: 'Mid-Semester Attendance Report Ready',
      message: 'Department reports can now be exported in CSV and PDF formats from the Reports tab.',
      readBy: [],
      createdAt: isoOffsetDays(-1, 8, 45),
    },
    {
      id: 'ntf-7',
      userId: null,
      targetRole: 'admin' as const,
      type: 'attendance_warning' as const,
      title: '4 Students Below 75% Attendance',
      message: 'Academic analytics flagged 4 enrolled students who may benefit from advisor outreach.',
      readBy: [],
      createdAt: isoOffsetDays(0, 7, 30),
    },
  ];

  return {
    users: [adminUser, ...teacherUsers, ...studentUsers],
    students,
    teachers,
    subjects,
    classes,
    qrSessions,
    attendance,
    quizzes,
    quizResponses,
    polls,
    pollResponses,
    engagementRecords,
    notifications,
    passwordResets: [],
  };
}

let cachedDb: DatabaseSchema | null = null;

function ensureLoaded(): DatabaseSchema {
  if (cachedDb) return cachedDb;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  if (fs.existsSync(DB_FILE)) {
    try {
      const raw = fs.readFileSync(DB_FILE, 'utf8');
      const parsed = JSON.parse(raw) as DatabaseSchema;
      if (parsed && Array.isArray(parsed.users) && Array.isArray(parsed.classes)) {
        cachedDb = parsed;
        return cachedDb;
      }
    } catch (err) {
      console.error('Failed to parse persisted DB file, regenerating seed database:', err);
    }
  }
  cachedDb = buildSeedData();
  persistDb();
  return cachedDb;
}

export function getDb(): DatabaseSchema {
  return ensureLoaded();
}

export function persistDb(): void {
  if (!cachedDb) return;
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const tmpFile = `${DB_FILE}.${process.pid}.tmp`;
  fs.writeFileSync(tmpFile, JSON.stringify(cachedDb, null, 2), 'utf8');
  fs.renameSync(tmpFile, DB_FILE);
}

export function sanitizeUser(user: UserRecord, db: DatabaseSchema = getDb()): SafeUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl,
    department: user.department,
    isActive: user.isActive,
    permissions: user.permissions,
    createdAt: user.createdAt,
    studentProfile: user.role === 'student' ? db.students.find((s) => s.userId === user.id) ?? null : null,
    teacherProfile: user.role === 'teacher' ? db.teachers.find((t) => t.userId === user.id) ?? null : null,
  };
}

export function getTodayDateString(): string {
  return formatDateOffset(0);
}
