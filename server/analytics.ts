import { GoogleGenAI } from '@google/genai';
import type { DatabaseSchema, UserRole } from './types.ts';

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

function round1(val: number): number {
  return Math.round(val * 10) / 10;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function computeStudentAnalytics(db: DatabaseSchema, classIdFilter?: string): StudentAnalyticsRow[] {
  return db.students.map((stu) => {
    const user = db.users.find((u) => u.id === stu.userId);
    const enrolledClasses = db.classes.filter((c) => c.studentIds.includes(stu.id) && (!classIdFilter || c.id === classIdFilter));
    const enrolledClassIds = new Set(enrolledClasses.map((c) => c.id));

    const attRows = db.attendance.filter(
      (a) => a.studentId === stu.id && (!classIdFilter || a.classId === classIdFilter),
    );
    const presentCount = attRows.filter((a) => a.status === 'present').length;
    const lateCount = attRows.filter((a) => a.status === 'late').length;
    const absentCount = attRows.filter((a) => a.status === 'absent').length;
    const totalSessions = attRows.length;
    const attendanceRate = totalSessions > 0 ? round1(((presentCount + lateCount * 0.8) / totalSessions) * 100) : 0;

    const relevantQuizzes = db.quizzes.filter((q) => enrolledClassIds.has(q.classId));
    const relevantQuizIds = new Set(relevantQuizzes.map((q) => q.id));
    const stuQuizResponses = db.quizResponses.filter((qr) => qr.studentId === stu.id && relevantQuizIds.has(qr.quizId));
    const quizzesCompleted = stuQuizResponses.length;
    const quizzesTotal = relevantQuizzes.length;
    const quizParticipationRate = quizzesTotal > 0 ? round1((quizzesCompleted / quizzesTotal) * 100) : 0;
    const quizAverageAccuracy =
      quizzesCompleted > 0
        ? round1(
            (stuQuizResponses.reduce((acc, r) => acc + (r.totalQuestions > 0 ? r.score / r.totalQuestions : 0), 0) /
              quizzesCompleted) *
              100,
          )
        : 0;

    const relevantPolls = db.polls.filter((p) => enrolledClassIds.has(p.classId));
    const relevantPollIds = new Set(relevantPolls.map((p) => p.id));
    const pollsCompleted = db.pollResponses.filter((pr) => pr.studentId === stu.id && relevantPollIds.has(pr.pollId)).length;
    const pollsTotal = relevantPolls.length;
    const pollParticipationRate = pollsTotal > 0 ? round1((pollsCompleted / pollsTotal) * 100) : 0;

    const discussionPoints = db.engagementRecords
      .filter((e) => e.studentId === stu.id && e.activityType === 'discussion' && (!classIdFilter || e.classId === classIdFilter))
      .reduce((sum, e) => sum + e.points, 0);

    // Transparent, explainable engagement score formula:
    // 40% Attendance Rate + 35% Quiz Participation & Accuracy + 25% Polls & Voluntary Discussion
    const quizComponent = quizzesTotal > 0 ? quizParticipationRate * 0.65 + quizAverageAccuracy * 0.35 : attendanceRate;
    const pollAndDiscComponent =
      pollsTotal > 0
        ? clamp(pollParticipationRate * 0.7 + Math.min(discussionPoints, 20) * 1.5, 0, 100)
        : clamp(Math.min(discussionPoints, 20) * 5, 0, 100);

    const engagementScore = round1(clamp(attendanceRate * 0.4 + quizComponent * 0.35 + pollAndDiscComponent * 0.25, 0, 100));

    const reasons: string[] = [];
    if (totalSessions > 0 && attendanceRate < 75) {
      reasons.push(`Attendance at ${attendanceRate}% (below 75% college threshold)`);
    } else if (totalSessions > 0 && attendanceRate < 82) {
      reasons.push(`Attendance at ${attendanceRate}% (approaching 75% threshold)`);
    }
    if (quizzesTotal > 0 && quizParticipationRate < 50) {
      reasons.push(`Completed ${quizzesCompleted} of ${quizzesTotal} voluntary class quizzes`);
    }
    if (pollsTotal > 0 && pollsCompleted === 0) {
      reasons.push('No live poll responses recorded in enrolled courses');
    }
    if (reasons.length === 0) {
      reasons.push('Consistent attendance and voluntary class participation');
    }

    let supportLevel: 'on_track' | 'monitor' | 'needs_support' = 'on_track';
    if (attendanceRate < 75 || (engagementScore < 55 && totalSessions > 0)) {
      supportLevel = 'needs_support';
    } else if (attendanceRate < 82 || engagementScore < 70) {
      supportLevel = 'monitor';
    }

    return {
      studentId: stu.id,
      userId: stu.userId,
      name: user?.name ?? 'Unknown Student',
      rollNumber: stu.rollNumber,
      program: stu.program,
      section: stu.section,
      attendanceRate,
      presentCount,
      lateCount,
      absentCount,
      totalSessions,
      quizParticipationRate,
      quizAverageAccuracy,
      quizzesCompleted,
      quizzesTotal,
      pollsCompleted,
      pollsTotal,
      discussionPoints,
      engagementScore,
      supportLevel,
      reasons,
    };
  });
}

export function computeClassAnalytics(db: DatabaseSchema): ClassAnalyticsRow[] {
  return db.classes.map((cls) => {
    const subject = db.subjects.find((s) => s.id === cls.subjectId);
    const attRows = db.attendance.filter((a) => a.classId === cls.id);
    const presentLike = attRows.filter((a) => a.status === 'present').length + attRows.filter((a) => a.status === 'late').length * 0.8;
    const attendanceRate = attRows.length > 0 ? round1((presentLike / attRows.length) * 100) : 0;

    const classQuizzes = db.quizzes.filter((q) => q.classId === cls.id);
    const possibleQuizResponses = classQuizzes.length * cls.studentIds.length;
    const actualQuizResponses = db.quizResponses.filter((qr) => classQuizzes.some((q) => q.id === qr.quizId)).length;
    const quizResponseRate = possibleQuizResponses > 0 ? round1((actualQuizResponses / possibleQuizResponses) * 100) : 0;

    const classPolls = db.polls.filter((p) => p.classId === cls.id);
    const possiblePollResponses = classPolls.length * cls.studentIds.length;
    const actualPollResponses = db.pollResponses.filter((pr) => classPolls.some((p) => p.id === pr.pollId)).length;
    const pollResponseRate = possiblePollResponses > 0 ? round1((actualPollResponses / possiblePollResponses) * 100) : 0;

    const studentRows = computeStudentAnalytics(db, cls.id).filter((s) => cls.studentIds.includes(s.studentId));
    const engagementScore =
      studentRows.length > 0 ? round1(studentRows.reduce((sum, s) => sum + s.engagementScore, 0) / studentRows.length) : 0;

    return {
      classId: cls.id,
      className: cls.name,
      subjectCode: subject?.code ?? 'N/A',
      subjectName: subject?.name ?? cls.name,
      enrolledCount: cls.studentIds.length,
      attendanceRate,
      engagementScore,
      quizResponseRate,
      pollResponseRate,
    };
  });
}

export function computeAttendanceTrend(db: DatabaseSchema, days = 14) {
  const dateMap = new Map<string, { present: number; late: number; absent: number }>();
  for (const row of db.attendance) {
    const entry = dateMap.get(row.date) ?? { present: 0, late: 0, absent: 0 };
    entry[row.status] += 1;
    dateMap.set(row.date, entry);
  }
  return Array.from(dateMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-days)
    .map(([date, counts]) => {
      const total = counts.present + counts.late + counts.absent;
      const rate = total > 0 ? round1(((counts.present + counts.late) / total) * 100) : 0;
      return {
        date,
        label: date.slice(5), // MM-DD
        present: counts.present,
        late: counts.late,
        absent: counts.absent,
        total,
        rate,
      };
    });
}

export function computeWeeklyEngagementTrend(db: DatabaseSchema) {
  const buckets = new Map<string, { date: string; attendance: number; quiz: number; poll: number; discussion: number }>();
  for (const rec of db.engagementRecords) {
    const existing = buckets.get(rec.date) ?? { date: rec.date, attendance: 0, quiz: 0, poll: 0, discussion: 0 };
    existing[rec.activityType] += rec.points;
    buckets.set(rec.date, existing);
  }
  const sorted = Array.from(buckets.values()).sort((a, b) => a.date.localeCompare(b.date)).slice(-10);
  return sorted.map((b) => ({
    label: b.date.slice(5),
    attendance: b.attendance,
    quiz: b.quiz,
    poll: b.poll,
    discussion: b.discussion,
    total: b.attendance + b.quiz + b.poll + b.discussion,
  }));
}

export function computeCorrelation(xs: number[], ys: number[]): number {
  if (xs.length !== ys.length || xs.length < 3) return 0;
  const meanX = xs.reduce((a, b) => a + b, 0) / xs.length;
  const meanY = ys.reduce((a, b) => a + b, 0) / ys.length;
  let num = 0;
  let denX = 0;
  let denY = 0;
  for (let i = 0; i < xs.length; i += 1) {
    const dx = xs[i] - meanX;
    const dy = ys[i] - meanY;
    num += dx * dy;
    denX += dx * dx;
    denY += dy * dy;
  }
  const denom = Math.sqrt(denX * denY);
  return denom === 0 ? 0 : round1(num / denom);
}

export function computeAnalyticsSummary(db: DatabaseSchema, role: UserRole) {
  const studentRows = computeStudentAnalytics(db);
  const classRows = computeClassAnalytics(db);
  const attendanceTrend = computeAttendanceTrend(db, 14);
  const engagementTrend = computeWeeklyEngagementTrend(db);

  const avgAttendance =
    studentRows.length > 0 ? round1(studentRows.reduce((s, r) => s + r.attendanceRate, 0) / studentRows.length) : 0;
  const avgEngagement =
    studentRows.length > 0 ? round1(studentRows.reduce((s, r) => s + r.engagementScore, 0) / studentRows.length) : 0;
  const avgQuizAccuracy =
    studentRows.filter((r) => r.quizzesCompleted > 0).length > 0
      ? round1(
          studentRows.filter((r) => r.quizzesCompleted > 0).reduce((s, r) => s + r.quizAverageAccuracy, 0) /
            studentRows.filter((r) => r.quizzesCompleted > 0).length,
        )
      : 0;

  const attendanceVsEngagementCorr = computeCorrelation(
    studentRows.map((s) => s.attendanceRate),
    studentRows.map((s) => s.engagementScore),
  );

  // Recent 5 days vs previous 5 days slope
  const recent = attendanceTrend.slice(-5);
  const prior = attendanceTrend.slice(-10, -5);
  const recentAvg = recent.length > 0 ? recent.reduce((s, d) => s + d.rate, 0) / recent.length : avgAttendance;
  const priorAvg = prior.length > 0 ? prior.reduce((s, d) => s + d.rate, 0) / prior.length : avgAttendance;
  const attendanceDelta = round1(recentAvg - priorAvg);

  const supportNeeded = studentRows.filter((s) => s.supportLevel === 'needs_support');
  const monitorList = studentRows.filter((s) => s.supportLevel === 'monitor');

  return {
    metrics: {
      avgAttendance,
      avgEngagement,
      avgQuizAccuracy,
      attendanceDelta,
      attendanceVsEngagementCorr,
      studentsNeedingSupport: supportNeeded.length,
      studentsToMonitor: monitorList.length,
      totalStudents: studentRows.length,
      totalClasses: classRows.length,
      totalRecordsAnalyzed: db.attendance.length + db.quizResponses.length + db.pollResponses.length,
    },
    formula: {
      attendanceWeight: 40,
      quizWeight: 35,
      pollAndDiscussionWeight: 25,
      description:
        'Engagement score is calculated solely from transparent, voluntary records: 40% attendance rate, 35% quiz participation and accuracy, and 25% live poll and discussion completion. No camera surveillance or facial emotion recognition is used.',
    },
    studentRows: role === 'student' ? [] : studentRows,
    supportQueue: role === 'student' ? [] : [...supportNeeded, ...monitorList].sort((a, b) => a.attendanceRate - b.attendanceRate),
    classRows,
    attendanceTrend,
    engagementTrend,
  };
}

export async function generateGeminiAnalyticsInsights(db: DatabaseSchema): Promise<AiNarrativeInsight> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error('GEMINI_API_KEY is not configured in Settings > Secrets. Add a Gemini API key to generate AI narrative insights.');
  }

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });

  const summary = computeAnalyticsSummary(db, 'admin');

  // Anonymized aggregate payload to preserve student privacy
  const promptData = {
    overallAttendancePct: summary.metrics.avgAttendance,
    attendanceTrendDeltaPct: summary.metrics.attendanceDelta,
    overallEngagementScore: summary.metrics.avgEngagement,
    averageQuizAccuracyPct: summary.metrics.avgQuizAccuracy,
    attendanceVsEngagementCorrelation: summary.metrics.attendanceVsEngagementCorr,
    studentsBelowThresholdCount: summary.metrics.studentsNeedingSupport,
    studentsToMonitorCount: summary.metrics.studentsToMonitor,
    totalStudents: summary.metrics.totalStudents,
    totalRecordsAnalyzed: summary.metrics.totalRecordsAnalyzed,
    courses: summary.classRows.map((c) => ({
      code: c.subjectCode,
      name: c.subjectName,
      attendancePct: c.attendanceRate,
      engagementScore: c.engagementScore,
      quizResponsePct: c.quizResponseRate,
      pollResponsePct: c.pollResponseRate,
    })),
    anonymizedSupportPatterns: summary.supportQueue.slice(0, 6).map((s, idx) => ({
      cohortRef: `Student-${idx + 1}`,
      attendancePct: s.attendanceRate,
      quizCompleted: `${s.quizzesCompleted}/${s.quizzesTotal}`,
      pollsCompleted: `${s.pollsCompleted}/${s.pollsTotal}`,
      flags: s.reasons,
    })),
  };

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    system_instruction:
      'You are an ethical college academic analytics advisor for ClassPulse AI. Analyze ONLY the provided aggregated, anonymized attendance, quiz, and poll participation data. Never mention facial emotion detection, gaze tracking, or covert monitoring. Provide clear, supportive, explainable insights and actionable steps that faculty and advisors can take. Keep prose concise and professional.',
    input: `Analyze this anonymized classroom dataset and return structured JSON insights:\n${JSON.stringify(promptData, null, 2)}`,
    store: false,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: {
        type: 'object',
        properties: {
          summary: { type: 'string' },
          keyFindings: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                title: { type: 'string' },
                detail: { type: 'string' },
                metric: { type: 'string' },
              },
              required: ['title', 'detail', 'metric'],
            },
          },
          recommendations: {
            type: 'array',
            items: {
              type: 'object',
              properties: {
                audience: { type: 'string' },
                action: { type: 'string' },
                rationale: { type: 'string' },
              },
              required: ['audience', 'action', 'rationale'],
            },
          },
          privacyNote: { type: 'string' },
        },
        required: ['summary', 'keyFindings', 'recommendations', 'privacyNote'],
      },
    },
  });

  const text = interaction.output_text?.trim();
  if (!text) {
    throw new Error('The AI model returned an empty response. Please try again.');
  }

  const parsed = JSON.parse(text) as Omit<AiNarrativeInsight, 'generatedBy' | 'generatedAt'>;
  return {
    ...parsed,
    generatedBy: 'gemini',
    generatedAt: new Date().toISOString(),
  };
}
