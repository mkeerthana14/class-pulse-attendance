import { Html5Qrcode } from 'html5-qrcode';
import {
  Camera,
  CameraOff,
  CheckCircle2,
  Clock,
  QrCode,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { EnrichedClass, QrSession, SafeUser } from '../types';
import { EmptyState, StatusText } from './UiPrimitives';

export function AttendancePage({
  user,
  onNotify,
  onUserUpdate,
}: {
  user: SafeUser;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
  onUserUpdate: (u: SafeUser) => void;
}) {
  const isStudent = user.role === 'student';
  const [classes, setClasses] = useState<EnrichedClass[]>([]);
  const [sessions, setSessions] = useState<QrSession[]>([]);
  const [loading, setLoading] = useState(true);

  // Teacher QR creation state
  const [selectedClassId, setSelectedClassId] = useState('');
  const [topic, setTopic] = useState('');
  const [durationMinutes, setDurationMinutes] = useState(25);
  const [allowFaceVerification, setAllowFaceVerification] = useState(true);
  const [creating, setCreating] = useState(false);

  // Manual attendance marking state (teacher/admin)
  const [manualClassId, setManualClassId] = useState('');
  const [manualStudentId, setManualStudentId] = useState('');
  const [manualDate, setManualDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [manualStatus, setManualStatus] = useState<'present' | 'late' | 'absent'>('present');

  // Student QR scanning & optional consented face verification
  const [codeInput, setCodeInput] = useState('');
  const [scannerActive, setScannerActive] = useState(false);
  const [scannerError, setScannerError] = useState<string | null>(null);
  const scannerRef = useRef<Html5Qrcode | null>(null);

  const [useFaceCheck, setUseFaceCheck] = useState(false);
  const [facePreviewActive, setFacePreviewActive] = useState(false);
  const [faceConfirmed, setFaceConfirmed] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [submittingScan, setSubmittingScan] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [clsRes, qrRes] = await Promise.all([
        apiRequest<{ classes: EnrichedClass[] }>('/api/classes'),
        apiRequest<{ sessions: QrSession[] }>('/api/qr-sessions'),
      ]);
      setClasses(clsRes.classes);
      setSessions(qrRes.sessions);
      if (clsRes.classes.length > 0 && !selectedClassId) {
        setSelectedClassId(clsRes.classes[0].id);
        setManualClassId(clsRes.classes[0].id);
        if (clsRes.classes[0].students.length > 0) {
          setManualStudentId(clsRes.classes[0].students[0].id);
        }
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to load attendance sessions.');
    } finally {
      setLoading(false);
    }
  }, [onNotify, selectedClassId]);

  useEffect(() => {
    void loadAll();
  }, [loadAll]);

  // Cleanup camera resources on unmount
  useEffect(() => {
    return () => {
      if (scannerRef.current) {
        scannerRef.current.stop().catch(() => undefined);
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
      }
    };
  }, []);

  const stopQrScanner = async () => {
    if (scannerRef.current) {
      try {
        await scannerRef.current.stop();
        scannerRef.current.clear();
      } catch {
        // ignore stop errors
      }
      scannerRef.current = null;
    }
    setScannerActive(false);
  };

  const startQrScanner = async () => {
    setScannerError(null);
    setScannerActive(true);
    // Wait a tick for the DOM mount container
    setTimeout(async () => {
      try {
        const html5 = new Html5Qrcode('qr-reader-mount');
        scannerRef.current = html5;
        await html5.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            setCodeInput(decodedText);
            await stopQrScanner();
            onNotify('info', 'QR code captured. Confirm check-in below.');
          },
          () => {
            // frame scan misses are normal
          },
        );
      } catch (err) {
        setScannerActive(false);
        setScannerError(
          err instanceof Error
            ? `Camera unavailable: ${err.message}. You can enter the session code manually below.`
            : 'Camera access was blocked. Enter the session code manually below.',
        );
      }
    }, 60);
  };

  const stopFacePreview = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setFacePreviewActive(false);
  };

  const startFacePreview = async () => {
    if (!user.studentProfile?.faceConsentGranted) {
      onNotify('error', 'Enable optional face verification consent before using the camera.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
      streamRef.current = stream;
      setFacePreviewActive(true);
      setTimeout(() => {
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          void videoRef.current.play();
        }
      }, 40);
    } catch {
      onNotify('error', 'Could not open camera. You can still check in using QR code only.');
    }
  };

  const confirmPresenceCheck = () => {
    setFaceConfirmed(true);
    stopFacePreview();
    onNotify('success', 'Presence verified locally. No facial image was saved.');
  };

  const handleToggleConsent = async (granted: boolean) => {
    try {
      const res = await apiRequest<{ student: NonNullable<SafeUser['studentProfile']> }>('/api/students/consent', {
        method: 'PATCH',
        body: JSON.stringify({ faceConsentGranted: granted }),
      });
      onUserUpdate({ ...user, studentProfile: res.student });
      if (!granted) {
        setUseFaceCheck(false);
        setFaceConfirmed(false);
        stopFacePreview();
      }
      onNotify('success', granted ? 'Optional verification consent enabled.' : 'Consent withdrawn. Using QR-only check-in.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update consent.');
    }
  };

  const handleCreateSession = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClassId || !topic.trim()) return;
    setCreating(true);
    try {
      const res = await apiRequest<{ session: QrSession }>('/api/qr-sessions', {
        method: 'POST',
        body: JSON.stringify({
          classId: selectedClassId,
          topic: topic.trim(),
          durationMinutes,
          allowFaceVerification,
        }),
      });
      setSessions((prev) => [res.session, ...prev]);
      setTopic('');
      onNotify('success', `QR session started (Code: ${res.session.code}).`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to start QR session.');
    } finally {
      setCreating(false);
    }
  };

  const handleCloseSession = async (sessionId: string) => {
    try {
      await apiRequest(`/api/qr-sessions/${sessionId}/close`, { method: 'POST' });
      onNotify('info', 'Attendance session closed.');
      void loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to close session.');
    }
  };

  const handleScanSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!codeInput.trim()) return;
    setSubmittingScan(true);
    try {
      const res = await apiRequest<{ record: { status: string }; className: string; topic: string }>(
        '/api/attendance/scan',
        {
          method: 'POST',
          body: JSON.stringify({
            rawCode: codeInput.trim(),
            useFaceVerification: useFaceCheck,
            faceConfirmed: useFaceCheck && faceConfirmed,
          }),
        },
      );
      onNotify('success', `Marked ${res.record.status.toUpperCase()} for ${res.className}.`);
      setCodeInput('');
      setFaceConfirmed(false);
      stopFacePreview();
      void loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Check-in failed.');
    } finally {
      setSubmittingScan(false);
    }
  };

  const handleManualSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualClassId || !manualStudentId) return;
    try {
      await apiRequest('/api/attendance/manual', {
        method: 'POST',
        body: JSON.stringify({
          classId: manualClassId,
          studentId: manualStudentId,
          date: manualDate,
          status: manualStatus,
        }),
      });
      onNotify('success', `Manual attendance saved as ${manualStatus.toUpperCase()}.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to save attendance.');
    }
  };

  const selectedManualClass = classes.find((c) => c.id === manualClassId);

  if (loading) {
    return <div className="h-72 bg-white border border-slate-200 rounded-xl animate-pulse" />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Smart QR Attendance</h1>
        <p className="text-sm text-slate-500 mt-1">
          {isStudent
            ? 'Scan your classroom QR code or enter the session code. Optional camera verification requires your explicit consent and never stores images.'
            : 'Start expiring QR sessions for live lectures, monitor check-ins, or update attendance manually.'}
        </p>
      </div>

      {/* Student Check-In View */}
      {isStudent ? (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-[#172554]">Check In to Class</h2>
                <p className="text-xs text-slate-500 mt-0.5">Non-biometric QR check-in is always available</p>
              </div>
              {!scannerActive ? (
                <button
                  type="button"
                  onClick={startQrScanner}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-[#F6F5FF] text-[#172554] border border-[#8B80F9]/40 hover:bg-[#EEECFE] text-xs font-semibold cursor-pointer"
                >
                  <Camera className="w-4 h-4 text-[#7164EC]" />
                  Open Camera Scanner
                </button>
              ) : (
                <button
                  type="button"
                  onClick={stopQrScanner}
                  className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-100 text-slate-700 text-xs font-semibold cursor-pointer"
                >
                  <CameraOff className="w-4 h-4" />
                  Stop Scanner
                </button>
              )}
            </div>

            {scannerActive && (
              <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-900 p-2">
                <div id="qr-reader-mount" className="w-full max-w-sm mx-auto" />
              </div>
            )}

            {scannerError && (
              <div className="px-4 py-3 rounded-lg bg-amber-50 border border-amber-200 text-xs text-amber-900">
                {scannerError}
              </div>
            )}

            <form onSubmit={handleScanSubmit} className="space-y-4">
              <div>
                <label htmlFor="session-code-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  QR Code Payload or Session Code
                </label>
                <input
                  id="session-code-input"
                  type="text"
                  required
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value)}
                  placeholder="e.g. DSA-4829"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-slate-300 bg-white text-sm font-mono uppercase tracking-wider focus:border-[#8B80F9] focus:ring-2 focus:ring-[#8B80F9]/20"
                />
              </div>

              {/* Optional Consented Face Verification */}
              <div className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5">
                    <ShieldCheck className="w-4 h-4 text-[#7164EC] mt-0.5 shrink-0" />
                    <div>
                      <p className="text-xs font-semibold text-[#172554]">Optional Live Presence Verification</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        {user.studentProfile?.faceConsentGranted
                          ? 'Consent granted. You may optionally verify locally via camera; zero photos are stored or uploaded.'
                          : 'Off by default. QR check-in works fully without camera verification.'}
                      </p>
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 shrink-0 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={Boolean(user.studentProfile?.faceConsentGranted)}
                      onChange={(e) => handleToggleConsent(e.target.checked)}
                      className="rounded border-slate-300 accent-[#172554]"
                    />
                    Consent
                  </label>
                </div>

                {user.studentProfile?.faceConsentGranted && (
                  <div className="pt-2 border-t border-slate-200 space-y-3">
                    <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={useFaceCheck}
                        onChange={(e) => {
                          setUseFaceCheck(e.target.checked);
                          if (!e.target.checked) {
                            setFaceConfirmed(false);
                            stopFacePreview();
                          }
                        }}
                        className="rounded border-slate-300 accent-[#8B80F9]"
                      />
                      Include optional camera check with this attendance entry
                    </label>

                    {useFaceCheck && !faceConfirmed && (
                      <div className="space-y-2.5">
                        {!facePreviewActive ? (
                          <button
                            type="button"
                            onClick={startFacePreview}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-xs font-semibold text-[#172554] hover:border-[#8B80F9] cursor-pointer"
                          >
                            <Camera className="w-3.5 h-3.5" /> Start Local Camera Check
                          </button>
                        ) : (
                          <div className="space-y-2">
                            <video
                              ref={videoRef}
                              muted
                              playsInline
                              className="w-48 h-36 rounded-lg object-cover border border-slate-300 bg-slate-900"
                            />
                            <div className="flex items-center gap-2">
                              <button
                                type="button"
                                onClick={confirmPresenceCheck}
                                className="px-3 py-1.5 rounded-lg bg-[#22C55E] text-white text-xs font-semibold cursor-pointer"
                              >
                                Confirm Presence
                              </button>
                              <button
                                type="button"
                                onClick={stopFacePreview}
                                className="px-3 py-1.5 rounded-lg bg-white border border-slate-300 text-slate-700 text-xs font-medium cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    {faceConfirmed && (
                      <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#15803D]">
                        <CheckCircle2 className="w-4 h-4" /> Local presence confirmed (no image stored)
                      </p>
                    )}
                  </div>
                )}
              </div>

              <button
                type="submit"
                disabled={submittingScan}
                className="w-full py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                {submittingScan ? 'Recording attendance...' : 'Mark My Attendance'}
              </button>
            </form>
          </div>

          {/* Active Sessions Sidebar */}
          <div className="lg:col-span-2 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
            <h2 className="text-base font-semibold text-[#172554]">Open Sessions in Your Classes</h2>
            {sessions.filter((s) => s.effectiveActive).length === 0 ? (
              <p className="text-sm text-slate-500">No active QR sessions right now. Check back when class starts.</p>
            ) : (
              <div className="space-y-3">
                {sessions
                  .filter((s) => s.effectiveActive)
                  .map((s) => (
                    <div key={s.id} className="p-4 rounded-xl bg-[#F8FAFC] border border-slate-200 space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-mono text-slate-500">
                            {s.subjectCode} · {s.room}
                          </p>
                          <p className="text-sm font-semibold text-[#172554] mt-0.5">{s.topic}</p>
                        </div>
                        <StatusText status={s.alreadyMarked ? 'present' : 'open'} />
                      </div>
                      <p className="text-xs text-slate-500 flex items-center gap-1.5">
                        <Clock className="w-3.5 h-3.5" />
                        Expires {new Date(s.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </p>
                      <div className="pt-1 flex items-center justify-between gap-2">
                        <span className="font-mono text-xs font-semibold text-[#172554]">Code: {s.code}</span>
                        {s.alreadyMarked ? (
                          <span className="text-xs font-medium text-[#15803D]">Checked in</span>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setCodeInput(s.code)}
                            className="text-xs font-semibold text-[#7164EC] hover:text-[#172554] cursor-pointer"
                          >
                            Use code
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        /* Teacher / Admin View */
        <div className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Start New QR Session */}
            <form onSubmit={handleCreateSession} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#172554]">Start New QR Attendance Session</h2>
                <p className="text-xs text-slate-500 mt-0.5">Generates a unique expiring QR code and session token</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class Section</label>
                <select
                  value={selectedClassId}
                  onChange={(e) => setSelectedClassId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {classes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.subjectCode} — {c.name} ({c.enrolledCount} students)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Lecture Topic</label>
                <input
                  type="text"
                  required
                  value={topic}
                  onChange={(e) => setTopic(e.target.value)}
                  placeholder="e.g. Dynamic Programming Foundations"
                  className="w-full px-3.5 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Session Expiry</label>
                  <select
                    value={durationMinutes}
                    onChange={(e) => setDurationMinutes(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value={10}>10 minutes</option>
                    <option value={20}>20 minutes</option>
                    <option value={30}>30 minutes</option>
                    <option value={60}>60 minutes</option>
                  </select>
                </div>
                <div className="flex items-end pb-2">
                  <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={allowFaceVerification}
                      onChange={(e) => setAllowFaceVerification(e.target.checked)}
                      className="rounded border-slate-300 accent-[#172554]"
                    />
                    Allow consented camera check
                  </label>
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#172554] hover:bg-[#1E326D] disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
              >
                <QrCode className="w-4 h-4" />
                {creating ? 'Generating QR Code...' : 'Start Attendance Session'}
              </button>
            </form>

            {/* Manual Attendance Entry */}
            <form onSubmit={handleManualSave} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
              <div>
                <h2 className="text-base font-semibold text-[#172554]">Manual Attendance Override</h2>
                <p className="text-xs text-slate-500 mt-0.5">Record Present, Late, or Absent when a student checks in without a device</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Class</label>
                <select
                  value={manualClassId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setManualClassId(nextId);
                    const nextCls = classes.find((c) => c.id === nextId);
                    setManualStudentId(nextCls?.students[0]?.id ?? '');
                  }}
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">Student</label>
                <select
                  value={manualStudentId}
                  onChange={(e) => setManualStudentId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                >
                  {(selectedManualClass?.students ?? []).map((st) => (
                    <option key={st.id} value={st.id}>
                      {st.rollNumber} — {st.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Date</label>
                  <input
                    type="date"
                    value={manualDate}
                    onChange={(e) => setManualDate(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Status</label>
                  <select
                    value={manualStatus}
                    onChange={(e) => setManualStatus(e.target.value as 'present' | 'late' | 'absent')}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                  >
                    <option value="present">Present</option>
                    <option value="late">Late</option>
                    <option value="absent">Absent</option>
                  </select>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 px-4 rounded-lg bg-white border border-[#172554] text-[#172554] hover:bg-[#F6F5FF] text-sm font-semibold transition-colors cursor-pointer"
              >
                Save Attendance Record
              </button>
            </form>
          </div>

          {/* Active & Recent QR Session Cards */}
          {sessions.length === 0 ? (
            <EmptyState
              title="No QR sessions generated yet"
              description="Use the form above to generate an expiring classroom QR code for attendance."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
              {sessions.map((s) => (
                <div key={s.id} className="bg-white border border-slate-200 rounded-xl p-5 flex flex-col justify-between gap-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-xs font-mono text-slate-500">
                        {s.subjectCode} · {s.room}
                      </p>
                      <h3 className="text-sm font-semibold text-[#172554] mt-0.5">{s.topic}</h3>
                      <p className="text-xs text-slate-500 mt-1 truncate">{s.className}</p>
                    </div>
                    <StatusText status={s.effectiveActive ? 'open' : 'closed'} />
                  </div>

                  {s.qrDataUrl && (
                    <div className="flex flex-col items-center py-3 px-4 rounded-xl bg-[#F8FAFC] border border-slate-200">
                      <img
                        src={s.qrDataUrl}
                        alt={`QR code for ${s.topic}`}
                        className={`w-44 h-44 object-contain rounded-md ${s.effectiveActive ? '' : 'opacity-40 grayscale'}`}
                      />
                      <p className="text-sm font-mono font-bold tracking-widest text-[#172554] mt-2">{s.code}</p>
                    </div>
                  )}

                  <div className="space-y-2.5 text-xs text-slate-600">
                    <div className="flex items-center justify-between">
                      <span>Check-ins</span>
                      <span className="font-mono font-semibold text-[#172554] tabular-nums">
                        {s.presentCount} / {s.enrolledCount}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Expires</span>
                      <span className="font-mono tabular-nums">
                        {new Date(s.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span>Verification</span>
                      <span>{s.allowFaceVerification ? 'QR + Optional Check' : 'QR Only'}</span>
                    </div>
                    {s.effectiveActive && (
                      <button
                        type="button"
                        onClick={() => handleCloseSession(s.id)}
                        className="w-full mt-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" /> Close Session
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
