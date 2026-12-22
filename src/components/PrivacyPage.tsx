import { CheckCircle2, EyeOff, Lock, QrCode, ShieldCheck } from 'lucide-react';
import { apiRequest } from '../lib/api';
import type { SafeUser } from '../types';

export function PrivacyPage({
  user,
  onUserUpdate,
  onNotify,
}: {
  user: SafeUser;
  onUserUpdate: (u: SafeUser) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const handleToggleConsent = async (granted: boolean) => {
    try {
      const res = await apiRequest<{ student: NonNullable<SafeUser['studentProfile']> }>('/api/students/consent', {
        method: 'PATCH',
        body: JSON.stringify({ faceConsentGranted: granted }),
      });
      onUserUpdate({ ...user, studentProfile: res.student });
      onNotify(
        'success',
        granted
          ? 'Optional verification consent saved. You may withdraw it anytime.'
          : 'Consent withdrawn. Non-biometric QR check-in remains active.',
      );
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update consent preference.');
    }
  };

  const safeguards = [
    {
      icon: QrCode,
      title: 'Non-Biometric QR Alternative Always Available',
      detail: 'Every attendance session generates a unique expiring QR code and alphanumeric code so no student is required to use camera verification.',
    },
    {
      icon: EyeOff,
      title: 'Zero Facial Emotion Recognition or Covert Tracking',
      detail: 'Engagement scores are calculated strictly from voluntary quizzes, live polls, class attendance, and faculty-recorded discussions.',
    },
    {
      icon: Lock,
      title: 'Zero Facial Image Retention',
      detail: 'Optional consented presence checks execute only inside your browser preview stream and stop immediately—no video or photo is uploaded or saved.',
    },
    {
      icon: ShieldCheck,
      title: 'Protected Student Records & Role Access',
      detail: 'Passwords are stored with salted scrypt hashes. Students can view only their own records; AI insights operate exclusively on anonymized aggregate data.',
    },
  ];

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Privacy &amp; Consent Center</h1>
        <p className="text-sm text-slate-500 mt-1">
          ClassPulse AI is designed from the ground up to preserve student dignity, autonomy, and data minimization.
        </p>
      </div>

      {user.role === 'student' && (
        <section className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#172554]">Optional Camera Verification Consent</h2>
            <p className="text-sm text-slate-600 max-w-xl">
              Allow optional live camera presence confirmation when checking in to sessions where faculty enable it. No facial photos are stored on any server.
            </p>
            {user.studentProfile?.faceConsentUpdatedAt && (
              <p className="text-xs text-slate-400 font-mono">
                Last updated: {new Date(user.studentProfile.faceConsentUpdatedAt).toLocaleString()}
              </p>
            )}
          </div>
          <label className="inline-flex items-center gap-3 shrink-0 cursor-pointer">
            <span className="text-xs font-semibold text-[#172554]">
              {user.studentProfile?.faceConsentGranted ? 'Consent Granted' : 'QR Only'}
            </span>
            <input
              type="checkbox"
              checked={Boolean(user.studentProfile?.faceConsentGranted)}
              onChange={(e) => handleToggleConsent(e.target.checked)}
              className="w-5 h-5 accent-[#172554] cursor-pointer"
            />
          </label>
        </section>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {safeguards.map((s) => {
          const Icon = s.icon;
          return (
            <div key={s.title} className="bg-white border border-slate-200 rounded-xl p-6 space-y-2.5">
              <div className="w-9 h-9 rounded-lg bg-[#F6F5FF] text-[#7164EC] flex items-center justify-center">
                <Icon className="w-4 h-4" />
              </div>
              <h3 className="text-sm font-semibold text-[#172554]">{s.title}</h3>
              <p className="text-xs text-slate-600 leading-relaxed">{s.detail}</p>
            </div>
          );
        })}
      </div>

      <section className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h2 className="text-base font-semibold text-[#172554]">Your Account Access Summary</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
          <div className="flex items-center gap-2 text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            <span>Role: <strong className="capitalize text-[#172554]">{user.role}</strong></span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            <span>Department: <strong className="text-[#172554]">{user.department}</strong></span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            <span>Can generate QR: <strong className="text-[#172554]">{user.permissions.canGenerateQr ? 'Yes' : 'No'}</strong></span>
          </div>
          <div className="flex items-center gap-2 text-slate-700">
            <CheckCircle2 className="w-4 h-4 text-[#22C55E]" />
            <span>Can view AI analytics: <strong className="text-[#172554]">{user.permissions.canViewAiAnalytics ? 'Yes' : 'No'}</strong></span>
          </div>
        </div>
      </section>
    </div>
  );
}
