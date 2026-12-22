import { Bell, CheckCheck, Megaphone } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { apiRequest } from '../lib/api';
import type { NotificationItem, SafeUser } from '../types';

export function NotificationsPage({
  user,
  onUnreadUpdate,
  onNotify,
}: {
  user: SafeUser;
  onUnreadUpdate: (count: number) => void;
  onNotify: (type: 'success' | 'error' | 'info', message: string) => void;
}) {
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [title, setTitle] = useState('');
  const [message, setMessage] = useState('');
  const [targetRole, setTargetRole] = useState<'student' | 'teacher' | 'all'>('student');

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ notifications: NotificationItem[]; unreadCount: number }>('/api/notifications');
      setItems(res.notifications);
      onUnreadUpdate(res.unreadCount);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [onUnreadUpdate, onNotify]);

  useEffect(() => {
    void loadNotifications();
  }, [loadNotifications]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'POST' });
      void loadNotifications();
    } catch {
      // silent
    }
  };

  const handleReadAll = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'POST' });
      onNotify('success', 'All notifications marked as read.');
      void loadNotifications();
    } catch {
      // silent
    }
  };

  const handleAnnounce = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiRequest('/api/notifications/announce', {
        method: 'POST',
        body: JSON.stringify({ title, message, targetRole }),
      });
      setTitle('');
      setMessage('');
      onNotify('success', 'Announcement broadcast successfully.');
      void loadNotifications();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Failed to post announcement.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#172554] tracking-tight">Notifications &amp; Announcements</h1>
          <p className="text-sm text-slate-500 mt-1">
            Attendance confirmations, low attendance alerts, quiz notices, and faculty updates.
          </p>
        </div>
        <button
          type="button"
          onClick={handleReadAll}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-white border border-slate-300 hover:border-[#8B80F9] text-xs font-semibold text-[#172554] cursor-pointer self-start"
        >
          <CheckCheck className="w-4 h-4" /> Mark all as read
        </button>
      </div>

      {user.role !== 'student' && (
        <form onSubmit={handleAnnounce} className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Megaphone className="w-4 h-4 text-[#7164EC]" />
            <h2 className="text-base font-semibold text-[#172554]">Post Announcement</h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Announcement title"
              className="md:col-span-2 px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
            />
            <select
              value={targetRole}
              onChange={(e) => setTargetRole(e.target.value as 'student' | 'teacher' | 'all')}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              <option value="student">Audience: Students</option>
              <option value="teacher">Audience: Faculty</option>
              <option value="all">Audience: Everyone</option>
            </select>
          </div>
          <textarea
            required
            rows={2}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write a clear message for the selected audience..."
            className="w-full px-3.5 py-2 rounded-lg border border-slate-300 text-sm"
          />
          <button
            type="submit"
            className="px-4 py-2 rounded-lg bg-[#172554] hover:bg-[#1E326D] text-white text-xs font-semibold cursor-pointer"
          >
            Send Announcement
          </button>
        </form>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-500">Loading notifications...</div>
        ) : items.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500">No notifications yet.</div>
        ) : (
          items.map((n) => (
            <div
              key={n.id}
              className={`p-5 flex items-start justify-between gap-4 transition-colors ${
                n.isRead ? 'bg-white' : 'bg-[#F6F5FF]/70'
              }`}
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 p-2 rounded-lg bg-slate-100 text-[#172554] shrink-0">
                  <Bell className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-[#172554]">{n.title}</p>
                  <p className="text-sm text-slate-600 mt-0.5 leading-relaxed">{n.message}</p>
                  <p className="text-xs text-slate-400 mt-1.5 font-mono">
                    {n.type.replace(/_/g, ' ')} · {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
              </div>
              {!n.isRead && (
                <button
                  type="button"
                  onClick={() => handleMarkRead(n.id)}
                  className="text-xs font-semibold text-[#7164EC] hover:text-[#172554] whitespace-nowrap cursor-pointer shrink-0"
                >
                  Mark read
                </button>
              )}
            </div>
          ))
        )}
      </div>
    </div>
  );
}
