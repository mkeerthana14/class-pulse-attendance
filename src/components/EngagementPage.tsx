import { BarChart2, CheckCircle2, Plus, Send } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { apiRequest } from '../lib/api';
import type {
  ClassAnalyticsRow,
  EnrichedClass,
  PollItem,
  QuizItem,
  SafeUser,
  StudentAnalyticsRow,
} from '../types';
import { StatusText } from './UiPrimitives';

interface EngagementPayload {
  formula: {
    attendanceWeight: number;
    quizWeight: number;
    pollAndDiscussionWeight: number;
    description: string;
  };
  weeklyTrend: { label: string; attendance: number; quiz: number; poll: number; discussion: number; total: number }[];
  classEngagement: ClassAnalyticsRow[];
  studentLeaderboard: StudentAnalyticsRow[];
  personalEngagement: StudentAnalyticsRow | null;
}

export function EngagementPage({
  user,
  onNotify,
}: {
  user: SafeUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const isStudent = user.role === 'student';
  const [subTab, setSubTab] = useState<'overview' | 'quizzes' | 'polls'>('quizzes');
  const [classes, setClasses] = useState<EnrichedClass[]>([]);
  const [quizzes, setQuizzes] = useState<QuizItem[]>([]);
  const [polls, setPolls] = useState<PollItem[]>([]);
  const [engagement, setEngagement] = useState<EngagementPayload | null>(null);
  const [loading, setLoading] = useState(true);

  // Student quiz answer drafts keyed by quizId
  const [quizDrafts, setQuizDrafts] = useState<Record<string, number[]>>({});

  // Create Quiz form
  const [showQuizForm, setShowQuizForm] = useState(false);
  const [quizClassId, setQuizClassId] = useState('');
  const [quizTitle, setQuizTitle] = useState('');
  const [quizDesc, setQuizDesc] = useState('');
  const [qPrompt, setQPrompt] = useState('');
  const [qOptA, setQOptA] = useState('');
  const [qOptB, setQOptB] = useState('');
  const [qOptC, setQOptC] = useState('');
  const [qCorrect, setQCorrect] = useState(0);

  // Create Poll form
  const [showPollForm, setShowPollForm] = useState(false);
  const [pollClassId, setPollClassId] = useState('');
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOpt1, setPollOpt1] = useState('');
  const [pollOpt2, setPollOpt2] = useState('');
  const [pollOpt3, setPollOpt3] = useState('');

  // Discussion award form
  const [discClassId, setDiscClassId] = useState('');
  const [discStudentId, setDiscStudentId] = useState('');
  const [discDesc, setDiscDesc] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [clsRes, quizRes, pollRes, engRes] = await Promise.all([
        apiRequest<{ classes: EnrichedClass[] }>('/api/classes'),
        apiRequest<{ quizzes: QuizItem[] }>('/api/quizzes'),
        apiRequest<{ polls: PollItem[] }>('/api/polls'),
        apiRequest<EngagementPayload>('/api/engagement'),
      ]);
      setClasses(clsRes.classes);
      setQuizzes(quizRes.quizzes);
      setPolls(pollRes.polls);
      setEngagement(engRes);
      if (clsRes.classes.length > 0 && !quizClassId) {
        setQuizClassId(clsRes.classes[0].id);
        setPollClassId(clsRes.classes[0].id);
        setDiscClassId(clsRes.classes[0].id);
        setDiscStudentId(clsRes.classes[0].students[0]?.id ?? '');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load engagement data.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, quizClassId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleSelectAnswer = (quizId: string, qIdx: number, optIdx: number, totalQ: number) => {
    setQuizDrafts((prev) => {
      const next = prev[quizId] ? [...prev[quizId]] : Array(totalQ).fill(-1);
      next[qIdx] = optIdx;
      return { ...prev, [quizId]: next };
    });
  };

  const handleSubmitQuiz = async (quiz: QuizItem) => {
    const answers = quizDrafts[quiz.id] ?? [];
    if (answers.length !== quiz.questions.length || answers.some((a) => a < 0)) {
      onNotify('error', 'Please select an answer for every question.');
      return;
    }
    try {
      const res = await apiRequest<{ response: { score: number; totalQuestions: number } }>(
        `/api/quizzes/${quiz.id}/submit`,
        { method: 'POST', body: JSON.stringify({ answers }) },
      );
      onNotify('success', `Quiz submitted! Score: ${res.response.score}/${res.response.totalQuestions}`);
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to submit quiz.');
    }
  };

  const handleCreateQuiz = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [qOptA, qOptB, qOptC].map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      onNotify('error', 'Provide at least two answer options.');
      return;
    }
    try {
      await apiRequest('/api/quizzes', {
        method: 'POST',
        body: JSON.stringify({
          classId: quizClassId,
          title: quizTitle,
          description: quizDesc,
          questions: [{ prompt: qPrompt, options, correctIndex: qCorrect }],
        }),
      });
      setShowQuizForm(false);
      setQuizTitle('');
      setQuizDesc('');
      setQPrompt('');
      setQOptA('');
      setQOptB('');
      setQOptC('');
      onNotify('success', 'Quiz published and students notified.');
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to create quiz.');
    }
  };

  const handleToggleQuiz = async (id: string) => {
    try {
      await apiRequest(`/api/quizzes/${id}/toggle`, { method: 'PATCH' });
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update quiz.');
    }
  };

  const handleVotePoll = async (pollId: string, optionId: string) => {
    try {
      await apiRequest(`/api/polls/${pollId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ optionId }),
      });
      onNotify('success', 'Vote recorded! Engagement score updated.');
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to vote in poll.');
    }
  };

  const handleCreatePoll = async (e: React.FormEvent) => {
    e.preventDefault();
    const options = [pollOpt1, pollOpt2, pollOpt3].map((s) => s.trim()).filter(Boolean);
    if (options.length < 2) {
      onNotify('error', 'Provide at least two poll options.');
      return;
    }
    try {
      await apiRequest('/api/polls', {
        method: 'POST',
        body: JSON.stringify({ classId: pollClassId, question: pollQuestion, options }),
      });
      setShowPollForm(false);
      setPollQuestion('');
      setPollOpt1('');
      setPollOpt2('');
      setPollOpt3('');
      onNotify('success', 'Live poll launched.');
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to launch poll.');
    }
  };

  const handleTogglePoll = async (id: string) => {
    try {
      await apiRequest(`/api/polls/${id}/toggle`, { method: 'PATCH' });
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to update poll.');
    }
  };

  const handleAwardDiscussion = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/engagement/discussion', {
        method: 'POST',
        body: JSON.stringify({
          classId: discClassId,
          studentId: discStudentId,
          description: discDesc,
          points: 8,
        }),
      });
      setDiscDesc('');
      onNotify('success', 'Voluntary participation points recorded.');
      void loadData();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to record participation.');
    }
  };

  const discClass = classes.find((c) => c.id === discClassId);

  if (loading || !engagement) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Classroom Engagement</h1>
          <p className="text-sm text-slate-500 mt-1">
            Voluntary participation measured transparently from attendance (40%), quizzes (35%), and polls/discussion (25%).
          </p>
        </div>

        <div className="inline-flex p-1 bg-slate-200/70 rounded-lg self-start">
          {([
            { id: 'quizzes', label: 'Quizzes' },
            { id: 'polls', label: 'Live Polls' },
            { id: 'overview', label: 'Trends & Scores' },
          ] as const).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`px-3.5 py-1.5 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                subTab === tab.id ? 'bg-[#172554] text-white' : 'text-slate-600 hover:text-[#172554]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* QUIZZES */}
      {subTab === 'quizzes' && (
        <div className="space-y-5">
          {!isStudent && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowQuizForm((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {showQuizForm ? 'Hide Builder' : 'Create Classroom Quiz'}
              </button>
            </div>
          )}

          {showQuizForm && !isStudent && (
            <form onSubmit={handleCreateQuiz} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#172554]">New Classroom Quiz</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={quizClassId}
                    onChange={(e) => setQuizClassId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.subjectCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Quiz Title</label>
                  <input
                    required
                    value={quizTitle}
                    onChange={(e) => setQuizTitle(e.target.value)}
                    placeholder="e.g. Recursion & Base Cases Check"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Short Description</label>
                <input
                  value={quizDesc}
                  onChange={(e) => setQuizDesc(e.target.value)}
                  placeholder="Optional instructions for students"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Question Prompt</label>
                <input
                  required
                  value={qPrompt}
                  onChange={(e) => setQPrompt(e.target.value)}
                  placeholder="Enter your multiple-choice question"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={qOptA}
                  onChange={(e) => setQOptA(e.target.value)}
                  placeholder="Option A"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  required
                  value={qOptB}
                  onChange={(e) => setQOptB(e.target.value)}
                  placeholder="Option B"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  value={qOptC}
                  onChange={(e) => setQOptC(e.target.value)}
                  placeholder="Option C (optional)"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <label className="text-xs font-medium text-slate-700 flex items-center gap-2">
                  Correct Answer:
                  <select
                    value={qCorrect}
                    onChange={(e) => setQCorrect(Number(e.target.value))}
                    className="px-2.5 py-1.5 rounded-md border border-slate-300 bg-white text-xs"
                  >
                    <option value={0}>Option A</option>
                    <option value={1}>Option B</option>
                    <option value={2}>Option C</option>
                  </select>
                </label>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg bg-[#8B80F9] hover:bg-[#7164EC] text-white text-xs font-semibold cursor-pointer"
                >
                  Publish Quiz
                </button>
              </div>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {quizzes.map((quiz) => (
              <div key={quiz.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {quiz.subjectCode} · {quiz.className}
                    </p>
                    <h3 className="text-base font-semibold text-[#172554] mt-0.5">{quiz.title}</h3>
                    {quiz.description && <p className="text-xs text-slate-500 mt-1">{quiz.description}</p>}
                  </div>
                  <StatusText status={quiz.isOpen ? 'open' : 'closed'} />
                </div>

                {!isStudent ? (
                  <div className="pt-2 border-t border-slate-100 space-y-3">
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Participation</span>
                      <span className="font-mono font-semibold text-[#172554] tabular-nums">
                        {quiz.responseCount} / {quiz.enrolledCount} students
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-xs text-slate-600">
                      <span>Average Accuracy</span>
                      <span className="font-mono font-semibold text-[#7164EC] tabular-nums">{quiz.avgScorePct}%</span>
                    </div>
                    <div className="w-full h-2 bg-slate-100 rounded-full overflow-hidden">
                      <div
                        className="h-full bg-[#8B80F9] rounded-full"
                        style={{
                          width: `${Math.min(100, quiz.enrolledCount > 0 ? Math.round((quiz.responseCount / quiz.enrolledCount) * 100) : 0)}%`,
                        }}
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleToggleQuiz(quiz.id)}
                      className="text-xs font-semibold text-[#172554] hover:text-[#7164EC] cursor-pointer"
                    >
                      {quiz.isOpen ? 'Close quiz' : 'Reopen quiz'}
                    </button>
                  </div>
                ) : quiz.myResponse ? (
                  <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-sm font-medium text-[#15803D]">
                      <CheckCircle2 className="w-4 h-4" />
                      Completed
                    </div>
                    <span className="font-mono text-sm font-bold text-[#172554] tabular-nums">
                      Score: {quiz.myResponse.score}/{quiz.myResponse.totalQuestions}
                    </span>
                  </div>
                ) : !quiz.isOpen ? (
                  <p className="text-xs text-slate-500">This quiz is no longer accepting submissions.</p>
                ) : (
                  <div className="space-y-4 pt-2 border-t border-slate-100">
                    {quiz.questions.map((qn, qIdx) => (
                      <div key={qn.id} className="space-y-2">
                        <p className="text-sm font-medium text-slate-800">
                          {qIdx + 1}. {qn.prompt}
                        </p>
                        <div className="space-y-1.5">
                          {qn.options.map((opt, optIdx) => {
                            const selected = (quizDrafts[quiz.id]?.[qIdx] ?? -1) === optIdx;
                            return (
                              <label
                                key={optIdx}
                                className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs cursor-pointer transition-colors ${
                                  selected
                                    ? 'border-[#8B80F9] bg-[#F6F5FF] text-[#172554] font-medium'
                                    : 'border-slate-200 hover:bg-slate-50 text-slate-700'
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`quiz-${quiz.id}-q-${qIdx}`}
                                  checked={selected}
                                  onChange={() => handleSelectAnswer(quiz.id, qIdx, optIdx, quiz.questions.length)}
                                  className="accent-[#172554]"
                                />
                                {opt}
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    ))}
                    <button
                      type="button"
                      onClick={() => handleSubmitQuiz(quiz)}
                      className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer"
                    >
                      <Send className="w-3.5 h-3.5" /> Submit Answers
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* LIVE POLLS */}
      {subTab === 'polls' && (
        <div className="space-y-5">
          {!isStudent && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowPollForm((v) => !v)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                {showPollForm ? 'Hide Builder' : 'Launch Live Poll'}
              </button>
            </div>
          )}

          {showPollForm && !isStudent && (
            <form onSubmit={handleCreatePoll} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <h2 className="text-base font-semibold text-[#172554]">Launch Live Classroom Poll</h2>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                  <select
                    value={pollClassId}
                    onChange={(e) => setPollClassId(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    {classes.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.subjectCode} — {c.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Poll Question</label>
                  <input
                    required
                    value={pollQuestion}
                    onChange={(e) => setPollQuestion(e.target.value)}
                    placeholder="Ask students a quick concept or feedback question"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <input
                  required
                  value={pollOpt1}
                  onChange={(e) => setPollOpt1(e.target.value)}
                  placeholder="Choice 1"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  required
                  value={pollOpt2}
                  onChange={(e) => setPollOpt2(e.target.value)}
                  placeholder="Choice 2"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <input
                  value={pollOpt3}
                  onChange={(e) => setPollOpt3(e.target.value)}
                  placeholder="Choice 3 (optional)"
                  className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
                />
              </div>
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[#8B80F9] hover:bg-[#7164EC] text-white text-xs font-semibold cursor-pointer"
              >
                Publish Live Poll
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {polls.map((poll) => (
              <div key={poll.id} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs font-mono text-slate-500">
                      {poll.subjectCode} · {poll.className}
                    </p>
                    <h3 className="text-base font-semibold text-[#172554] mt-0.5">{poll.question}</h3>
                  </div>
                  <StatusText status={poll.isOpen ? 'open' : 'closed'} />
                </div>

                <div className="space-y-2.5">
                  {poll.options.map((opt) => {
                    const isMine = poll.myVote === opt.id;
                    const showResults = !isStudent || Boolean(poll.myVote) || !poll.isOpen;
                    return (
                      <div key={opt.id} className="space-y-1">
                        {isStudent && poll.isOpen && !poll.myVote ? (
                          <button
                            type="button"
                            onClick={() => handleVotePoll(poll.id, opt.id)}
                            className="w-full text-left px-3.5 py-2.5 rounded-lg border border-slate-200 hover:border-[#8B80F9] hover:bg-[#F6F5FF] text-sm text-slate-800 transition-colors cursor-pointer"
                          >
                            {opt.text}
                          </button>
                        ) : (
                          <div>
                            <div className="flex items-center justify-between text-xs mb-1">
                              <span className={`${isMine ? 'font-semibold text-[#172554]' : 'text-slate-700'}`}>
                                {opt.text} {isMine ? '(Your vote)' : ''}
                              </span>
                              {showResults && (
                                <span className="font-mono tabular-nums text-slate-600">
                                  {opt.votes} ({opt.pct}%)
                                </span>
                              )}
                            </div>
                            <div className="h-2.5 rounded-full bg-slate-100 overflow-hidden">
                              <div
                                className={`h-full rounded-full transition-all ${isMine ? 'bg-[#172554]' : 'bg-[#8B80F9]'}`}
                                style={{ width: `${opt.pct}%` }}
                              />
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs text-slate-500">
                  <span className="inline-flex items-center gap-1.5 font-mono tabular-nums">
                    <BarChart2 className="w-3.5 h-3.5" />
                    {poll.totalVotes} / {poll.enrolledCount} responses
                  </span>
                  {!isStudent && (
                    <button
                      type="button"
                      onClick={() => handleTogglePoll(poll.id)}
                      className="font-semibold text-[#172554] hover:text-[#7164EC] cursor-pointer"
                    >
                      {poll.isOpen ? 'Close poll' : 'Reopen poll'}
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TRENDS & SCORES */}
      {subTab === 'overview' && (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-5 text-sm text-slate-700">
            <p className="font-semibold text-[#172554] mb-1">Transparent Scoring Formula</p>
            <p className="text-xs text-slate-600 leading-relaxed">{engagement.formula.description}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white border border-slate-200 rounded-xl p-6">
              <h2 className="text-base font-semibold text-[#172554] mb-4">Weekly Participation Points</h2>
              <div className="h-[260px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={engagement.weeklyTrend} margin={{ top: 5, right: 8, left: -18, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" vertical={false} />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                    <Tooltip contentStyle={{ borderRadius: 10, border: '1px solid #E2E8F0', fontSize: 12 }} />
                    <Bar dataKey="attendance" stackId="e" fill="#172554" name="Attendance" />
                    <Bar dataKey="quiz" stackId="e" fill="#8B80F9" name="Quizzes" />
                    <Bar dataKey="poll" stackId="e" fill="#22C55E" name="Polls" />
                    <Bar dataKey="discussion" stackId="e" fill="#F59E0B" name="Discussion" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {isStudent && engagement.personalEngagement ? (
              <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <h2 className="text-base font-semibold text-[#172554]">Your Engagement Progress</h2>
                <p className="text-4xl font-bold font-mono tabular-nums text-[#7164EC]">
                  {engagement.personalEngagement.engagementScore}
                  <span className="text-base font-normal text-slate-400"> / 100</span>
                </p>
                <div className="space-y-3 pt-2">
                  {[
                    { label: 'Attendance Rate (40% weight)', val: engagement.personalEngagement.attendanceRate },
                    { label: 'Quiz Participation (35% weight)', val: engagement.personalEngagement.quizParticipationRate },
                    { label: 'Quiz Accuracy', val: engagement.personalEngagement.quizAverageAccuracy },
                  ].map((item) => (
                    <div key={item.label}>
                      <div className="flex justify-between text-xs mb-1">
                        <span className="text-slate-600">{item.label}</span>
                        <span className="font-mono font-semibold text-[#172554] tabular-nums">{item.val}%</span>
                      </div>
                      <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                        <div className="h-full bg-[#172554] rounded-full" style={{ width: `${Math.min(100, item.val)}%` }} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <form onSubmit={handleAwardDiscussion} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-[#172554]">Log Voluntary Class Participation</h2>
                  <p className="text-xs text-slate-500 mt-0.5">Recognize Q&amp;A, board walkthroughs, or group presentations</p>
                </div>
                <select
                  value={discClassId}
                  onChange={(e) => {
                    setDiscClassId(e.target.value);
                    const c = classes.find((cl) => cl.id === e.target.value);
                    setDiscStudentId(c?.students[0]?.id ?? '');
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.subjectCode} — {c.name}
                    </option>
                  ))}
                </select>
                <select
                  value={discStudentId}
                  onChange={(e) => setDiscStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {(discClass?.students ?? []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rollNumber} — {st.name}
                    </option>
                  ))}
                </select>
                <input
                  required
                  value={discDesc}
                  onChange={(e) => setDiscDesc(e.target.value)}
                  placeholder="e.g. Presented AVL rotation proof during lecture"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
                />
                <button
                  type="submit"
                  className="w-full py-2.5 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer"
                >
                  Add Participation Points (+8)
                </button>
              </form>
            )}
          </div>

          {!isStudent && (
            <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
              <div className="px-6 py-4 border-b border-slate-200">
                <h2 className="text-base font-semibold text-[#172554]">Student Engagement Overview</h2>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-100 text-xs font-medium text-slate-500">
                      <th className="py-3 px-6">Student</th>
                      <th className="py-3 px-4 text-right">Attendance</th>
                      <th className="py-3 px-4 text-right">Quizzes</th>
                      <th className="py-3 px-4 text-right">Polls</th>
                      <th className="py-3 px-4 text-right">Score</th>
                      <th className="py-3 px-6 text-right">Support Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 text-sm">
                    {engagement.studentLeaderboard.map((row) => (
                      <tr key={row.studentId} className="hover:bg-slate-50/80">
                        <td className="py-3 px-6">
                          <p className="font-medium text-slate-900">{row.name}</p>
                          <p className="text-xs text-slate-500 font-mono">{row.rollNumber}</p>
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{row.attendanceRate}%</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {row.quizzesCompleted}/{row.quizzesTotal}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">
                          {row.pollsCompleted}/{row.pollsTotal}
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold text-[#7164EC] tabular-nums">
                          {row.engagementScore}
                        </td>
                        <td className="py-3 px-6 text-right">
                          <StatusText status={row.supportLevel} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
