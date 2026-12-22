import { ArrowRight, Eye, EyeOff, KeyRound, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import { apiRequest, setAuthToken } from '../lib/api';
import type { SafeUser, UserRole } from '../types';
import { BrandLogo } from './UiPrimitives';

type AuthMode = 'login' | 'register' | 'forgot';

const DEMO_ACCOUNTS: Record<UserRole, { email: string; label: string; hint: string }> = {
  admin: {
    email: 'admin@classpulse.edu',
    label: 'Dr. Eleanor Vance',
    hint: 'College-wide controls, user management & AI analytics',
  },
  teacher: {
    email: 'teacher@classpulse.edu',
    label: 'Prof. Daniel Brooks',
    hint: 'QR sessions, live quizzes, polls & class reports',
  },
  student: {
    email: 'student@classpulse.edu',
    label: 'Ananya Sharma',
    hint: 'Scan QR attendance, quizzes, polls & consent settings',
  },
};

export function AuthPage({
  onAuthenticated,
  onNotify,
}: {
  onAuthenticated: (user: SafeUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [mode, setMode] = useState<AuthMode>('login');
  const [role, setRole] = useState<UserRole>('admin');
  const [email, setEmail] = useState(DEMO_ACCOUNTS.admin.email);
  const [password, setPassword] = useState('ClassPulse@2026');
  const [showPassword, setShowPassword] = useState(false);

  // Registration state
  const [regName, setRegName] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regPassword, setRegPassword] = useState('');
  const [regRole, setRegRole] = useState<'student' | 'teacher'>('student');
  const [regDepartment, setRegDepartment] = useState('Computer Science');
  const [regRoll, setRegRoll] = useState('');
  const [regSection, setRegSection] = useState('A');

  // Forgot password state
  const [resetEmail, setResetEmail] = useState('');
  const [resetCode, setResetCode] = useState('');
  const [resetNewPassword, setResetNewPassword] = useState('');
  const [previewResetCode, setPreviewResetCode] = useState<string | null>(null);
  const [resetStep, setResetStep] = useState<'request' | 'confirm'>('request');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleRoleTab = (nextRole: UserRole) => {
    setRole(nextRole);
    setEmail(DEMO_ACCOUNTS[nextRole].email);
    setPassword('ClassPulse@2026');
    setError(null);
  };

  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password, expectedRole: role }),
      });
      setAuthToken(res.token);
      onNotify('success', `Signed in as ${res.user.name}.`);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleQuickDemo = async (targetRole: UserRole) => {
    setRole(targetRole);
    setEmail(DEMO_ACCOUNTS[targetRole].email);
    setPassword('ClassPulse@2026');
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({
          email: DEMO_ACCOUNTS[targetRole].email,
          password: 'ClassPulse@2026',
          expectedRole: targetRole,
        }),
      });
      setAuthToken(res.token);
      onNotify('success', `Welcome, ${res.user.name}.`);
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to sign in to demo account.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ token: string; user: SafeUser }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          name: regName,
          email: regEmail,
          password: regPassword,
          role: regRole,
          department: regDepartment,
          rollNumber: regRole === 'student' ? regRoll : undefined,
          section: regRole === 'student' ? regSection : undefined,
        }),
      });
      setAuthToken(res.token);
      onNotify('success', 'Account created and signed in.');
      onAuthenticated(res.user);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleRequestReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string; previewResetCode: string | null }>(
        '/api/auth/forgot-password',
        { method: 'POST', body: JSON.stringify({ email: resetEmail }) },
      );
      setPreviewResetCode(res.previewResetCode);
      setResetStep('confirm');
      onNotify('info', res.message);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not request reset code.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleConfirmReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const res = await apiRequest<{ message: string }>('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({
          email: resetEmail,
          code: resetCode,
          newPassword: resetNewPassword,
        }),
      });
      onNotify('success', res.message);
      setMode('login');
      setEmail(resetEmail);
      setPassword(resetNewPassword);
      setResetStep('request');
      setPreviewResetCode(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not reset password.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex flex-col lg:flex-row">
      {/* Left architectural column */}
      <div className="relative lg:w-[46%] xl:w-[48%] bg-[#172554] text-white overflow-hidden flex flex-col justify-between p-8 sm:p-12 lg:p-14 min-h-[260px] lg:min-h-screen">
        <img
          src="/src/assets/images/campus_login_hero_1797952460480.jpg"
          alt="Modern university lecture hall atrium"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover opacity-30"
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(165deg, rgba(23,37,84,0.88) 0%, rgba(23,37,84,0.78) 55%, rgba(23,37,84,0.95) 100%)',
          }}
        />

        <div className="relative z-10">
          <BrandLogo dark />
        </div>

        <div className="relative z-10 my-10 lg:my-0 max-w-lg">
          <p className="text-sm font-medium text-[#C4BEFD] mb-3">
            Higher Education Attendance &amp; Participation
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold leading-tight tracking-tight text-white">
            Smart attendance built around student trust and transparency
          </h1>
          <p className="text-[15px] text-slate-200/90 mt-4 leading-relaxed">
            Run expiring QR check-ins, voluntary quizzes, and live classroom polls with explainable AI support analytics—never covert monitoring or facial emotion tracking.
          </p>

          <div className="grid grid-cols-3 gap-6 mt-8 pt-6 border-t border-white/15">
            <div>
              <p className="text-2xl font-bold text-white tabular-nums font-mono">QR + Opt</p>
              <p className="text-xs text-slate-300 mt-1">Consent-first check-in</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white tabular-nums font-mono">3 Roles</p>
              <p className="text-xs text-slate-300 mt-1">Admin, Teacher, Student</p>
            </div>
            <div>
              <p className="text-2xl font-bold text-white tabular-nums font-mono">0 Stored</p>
              <p className="text-xs text-slate-300 mt-1">Facial images retained</p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center gap-2 text-xs text-slate-300/90">
          <ShieldCheck className="w-4 h-4 text-[#8B80F9] shrink-0" />
          <span>Role-based access · Scrypt password hashing · Non-biometric QR default</span>
        </div>
      </div>

      {/* Right form column */}
      <div className="flex-1 flex items-center justify-center p-6 sm:p-10 lg:p-14">
        <div className="w-full max-w-[440px]">
          {/* Mode header */}
          <div className="mb-7">
            <h2 className="text-2xl font-bold text-[#172554] tracking-tight">
              {mode === 'login'
                ? 'Sign in to ClassPulse AI'
                : mode === 'register'
                  ? 'Create an account'
                  : 'Reset your password'}
            </h2>
            <p className="text-sm text-slate-500 mt-1.5">
              {mode === 'login'
                ? 'Select your portal role to continue.'
                : mode === 'register'
                  ? 'Register as a student or faculty member.'
                  : 'Generate a one-time 6-digit verification code.'}
            </p>
          </div>

          {error && (
            <div className="mb-5 px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700" role="alert">
              {error}
            </div>
          )}

          {mode === 'login' && (
            <>
              {/* Role segmented selector */}
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg mb-5" role="tablist" aria-label="Login role">
                {(['admin', 'teacher', 'student'] as UserRole[]).map((r) => (
                  <button
                    key={r}
                    type="button"
                    role="tab"
                    aria-selected={role === r}
                    onClick={() => handleRoleTab(r)}
                    className={`py-2 px-3 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer whitespace-nowrap ${
                      role === r
                        ? 'bg-[#172554] text-white shadow-xs'
                        : 'text-slate-600 hover:text-[#172554]'
                    }`}
                  >
                    {r}
                  </button>
                ))}
              </div>

              <form onSubmit={handleLogin} className="space-y-4">
                <div>
                  <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    College Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@classpulse.edu"
                    className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#8B80F9] focus:ring-2 focus:ring-[#8B80F9]/20 transition-all"
                  />
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700">
                      Password
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setMode('forgot');
                        setResetEmail(email);
                        setError(null);
                      }}
                      className="text-xs font-medium text-[#7164EC] hover:text-[#172554] cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full px-3.5 py-2.5 pr-10 rounded-lg border border-slate-300 bg-white text-sm text-slate-900 focus:border-[#8B80F9] focus:ring-2 focus:ring-[#8B80F9]/20 transition-all"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((s) => !s)}
                      className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 cursor-pointer"
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  {submitting ? 'Signing in...' : `Sign in as ${role[0].toUpperCase()}${role.slice(1)}`}
                  <ArrowRight className="w-4 h-4" />
                </button>
              </form>

              <p className="text-sm text-slate-600 mt-5 text-center">
                New to ClassPulse AI?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className="font-semibold text-[#172554] hover:text-[#7164EC] underline underline-offset-2 cursor-pointer"
                >
                  Create an account
                </button>
              </p>

              {/* Quick Demo Access */}
              <div className="mt-8 pt-6 border-t border-slate-200">
                <p className="text-xs font-semibold text-slate-500 mb-3">
                  Quick demonstration sign-in (password pre-seeded: <span className="font-mono">ClassPulse@2026</span>)
                </p>
                <div className="space-y-2">
                  {(['admin', 'teacher', 'student'] as UserRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      disabled={submitting}
                      onClick={() => handleQuickDemo(r)}
                      className="w-full text-left px-3.5 py-2.5 rounded-lg bg-white border border-slate-200 hover:border-[#8B80F9] hover:bg-[#F6F5FF] transition-colors flex items-center justify-between gap-3 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-[#172554] capitalize">
                          {r} · {DEMO_ACCOUNTS[r].label}
                        </p>
                        <p className="text-xs text-slate-500 truncate mt-0.5">{DEMO_ACCOUNTS[r].hint}</p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                {(['student', 'teacher'] as const).map((r) => (
                  <button
                    key={r}
                    type="button"
                    onClick={() => setRegRole(r)}
                    className={`py-2 rounded-md text-xs font-semibold capitalize transition-colors cursor-pointer ${
                      regRole === r ? 'bg-[#172554] text-white' : 'text-slate-600 hover:text-[#172554]'
                    }`}
                  >
                    {r} Account
                  </button>
                ))}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="e.g. Aisha Verma"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">College Email</label>
                <input
                  type="email"
                  required
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="aisha.v@classpulse.edu"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Password</label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={regPassword}
                  onChange={(e) => setRegPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Department</label>
                  <select
                    value={regDepartment}
                    onChange={(e) => setRegDepartment(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option>Computer Science</option>
                    <option>Data Science</option>
                    <option>Software Engineering</option>
                    <option>Electronics</option>
                  </select>
                </div>
                {regRole === 'student' ? (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Section</label>
                    <select
                      value={regSection}
                      onChange={(e) => setRegSection(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    >
                      <option value="A">Section A</option>
                      <option value="B">Section B</option>
                    </select>
                  </div>
                ) : (
                  <div />
                )}
              </div>

              {regRole === 'student' && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Roll Number (optional)</label>
                  <input
                    type="text"
                    value={regRoll}
                    onChange={(e) => setRegRoll(e.target.value)}
                    placeholder="CS24-099"
                    className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  />
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submitting ? 'Creating account...' : 'Register & Continue'}
              </button>

              <p className="text-sm text-slate-600 text-center pt-2">
                Already registered?{' '}
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className="font-semibold text-[#172554] underline underline-offset-2 cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            </form>
          )}

          {mode === 'forgot' && (
            <div className="space-y-4">
              {resetStep === 'request' ? (
                <form onSubmit={handleRequestReset} className="space-y-4">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">Registered Email</label>
                    <input
                      type="email"
                      required
                      value={resetEmail}
                      onChange={(e) => setResetEmail(e.target.value)}
                      placeholder="name@classpulse.edu"
                      className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-sm font-semibold cursor-pointer"
                  >
                    <KeyRound className="w-4 h-4" />
                    {submitting ? 'Generating code...' : 'Generate Reset Code'}
                  </button>
                </form>
              ) : (
                <form onSubmit={handleConfirmReset} className="space-y-4">
                  {previewResetCode && (
                    <div className="px-3.5 py-3 rounded-lg bg-[#F6F5FF] border border-[#8B80F9]/40 text-xs text-[#172554]">
                      Demo verification code (no SMTP server connected):{' '}
                      <span className="font-mono font-semibold text-sm ml-1">{previewResetCode}</span>
                    </div>
                  )}
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">6-Digit Verification Code</label>
                    <input
                      type="text"
                      required
                      maxLength={6}
                      value={resetCode}
                      onChange={(e) => setResetCode(e.target.value)}
                      placeholder="123456"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono tracking-widest"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={resetNewPassword}
                      onChange={(e) => setResetNewPassword(e.target.value)}
                      placeholder="Minimum 6 characters"
                      className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-sm font-semibold cursor-pointer"
                  >
                    {submitting ? 'Updating...' : 'Reset Password'}
                  </button>
                </form>
              )}

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setResetStep('request');
                  setError(null);
                }}
                className="w-full text-sm text-slate-600 hover:text-[#172554] font-medium cursor-pointer"
              >
                Back to sign in
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
