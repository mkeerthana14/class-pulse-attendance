import { CheckCircle2, AlertCircle, Info, X } from 'lucide-react';
import { useState } from 'react';
import type { ToastMessage } from '../types';

export function BrandLogo({ dark = false }: { dark?: boolean }) {
  return (
    <div className="flex items-center gap-2.5 select-none">
      <svg
        width="32"
        height="32"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <rect width="32" height="32" rx="8" fill={dark ? '#8B80F9' : '#172554'} />
        <path
          d="M7.5 17H11.5L14 10.5L18 21.5L20.5 15L22.5 17H24.5"
          stroke={dark ? '#172554' : '#FFFFFF'}
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span
        className={`text-[17px] font-bold tracking-tight whitespace-nowrap ${
          dark ? 'text-white' : 'text-[#172554]'
        }`}
        style={{ fontFamily: 'var(--font-display)' }}
      >
        ClassPulse AI
      </span>
    </div>
  );
}

export function UserAvatar({
  name,
  src,
  size = 'md',
}: {
  name: string;
  src?: string;
  size?: 'sm' | 'md' | 'lg';
}) {
  const [errored, setErrored] = useState(false);
  const dims = size === 'sm' ? 'w-8 h-8 text-xs' : size === 'lg' ? 'w-14 h-14 text-base' : 'w-9 h-9 text-xs';
  const initials = name
    .split(' ')
    .filter((part) => !part.endsWith('.'))
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? '')
    .join('') || name.slice(0, 2).toUpperCase();

  if (src && !errored) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setErrored(true)}
        className={`${dims} rounded-full object-cover object-top border border-slate-200 shrink-0`}
      />
    );
  }

  return (
    <div
      className={`${dims} rounded-full bg-[#EEECFE] text-[#172554] font-semibold flex items-center justify-center border border-[#8B80F9]/25 shrink-0`}
      aria-label={name}
    >
      {initials}
    </div>
  );
}

export function ToastStack({
  toasts,
  onDismiss,
}: {
  toasts: ToastMessage[];
  onDismiss: (id: string) => void;
}) {
  if (toasts.length === 0) return null;
  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0">
      {toasts.map((t) => {
        const icon =
          t.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 text-[#16A34A] shrink-0" />
          ) : t.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-[#DC2626] shrink-0" />
          ) : (
            <Info className="w-4 h-4 text-[#8B80F9] shrink-0" />
          );
        const border =
          t.type === 'success'
            ? 'border-emerald-200'
            : t.type === 'error'
              ? 'border-red-200'
              : 'border-[#8B80F9]/40';
        return (
          <div
            key={t.id}
            className={`pointer-events-auto flex items-start gap-2.5 bg-white ${border} border rounded-xl px-4 py-3 shadow-md text-sm text-slate-800`}
            role="status"
          >
            <div className="mt-0.5">{icon}</div>
            <p className="flex-1 leading-snug">{t.message}</p>
            <button
              type="button"
              onClick={() => onDismiss(t.id)}
              className="text-slate-400 hover:text-slate-700 transition-colors p-0.5 cursor-pointer"
              aria-label="Dismiss notification"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        );
      })}
    </div>
  );
}

export function StatusText({ status }: { status: 'present' | 'late' | 'absent' | 'on_track' | 'monitor' | 'needs_support' | 'open' | 'closed' }) {
  const map: Record<string, { label: string; color: string }> = {
    present: { label: 'Present', color: 'text-[#15803D]' },
    late: { label: 'Late', color: 'text-[#B45309]' },
    absent: { label: 'Absent', color: 'text-[#B91C1C]' },
    on_track: { label: 'On Track', color: 'text-[#15803D]' },
    monitor: { label: 'Monitor', color: 'text-[#B45309]' },
    needs_support: { label: 'Needs Support', color: 'text-[#B91C1C]' },
    open: { label: 'Open', color: 'text-[#15803D]' },
    closed: { label: 'Closed', color: 'text-slate-500' },
  };
  const info = map[status] ?? { label: status, color: 'text-slate-600' };
  return <span className={`font-medium text-xs ${info.color}`}>{info.label}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="bg-white border border-slate-200 rounded-xl p-10 text-center flex flex-col items-center justify-center">
      <p className="text-base font-semibold text-[#172554]">{title}</p>
      <p className="text-sm text-slate-500 mt-1.5 max-w-md">{description}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
