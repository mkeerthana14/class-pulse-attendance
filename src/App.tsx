import { useCallback, useState } from 'react';
import { AdminPage } from './components/AdminPage';
import { AnalyticsPage } from './components/AnalyticsPage';
import { AppShell } from './components/AppShell';
import { AttendancePage } from './components/AttendancePage';
import { AuthPage } from './components/AuthPage';
import { ClassesPage } from './components/ClassesPage';
import { DashboardPage } from './components/DashboardPage';
import { EngagementPage } from './components/EngagementPage';
import { NotificationsPage } from './components/NotificationsPage';
import { PrivacyPage } from './components/PrivacyPage';
import { ReportsPage } from './components/ReportsPage';
import { ToastStack } from './components/UiPrimitives';
import { apiRequest, setAuthToken } from './lib/api';
import type { NavTab, SafeUser, ToastMessage } from './types';

export default function App() {
  const [user, setUser] = useState<SafeUser | null>(null);
  const [activeTab, setActiveTab] = useState<NavTab>('dashboard');
  const [unreadCount, setUnreadCount] = useState(0);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback((type: ToastMessage['type'], message: string) => {
    const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev.slice(-3), { id, type, message }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4500);
  }, []);

  const handleAuthenticated = useCallback((nextUser: SafeUser) => {
    setUser(nextUser);
    setActiveTab('dashboard');
  }, []);

  const handleLogout = useCallback(async () => {
    try {
      await apiRequest('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore network error on logout
    }
    setAuthToken(null);
    setUser(null);
    setUnreadCount(0);
    setActiveTab('dashboard');
    notify('info', 'Signed out securely.');
  }, [notify]);

  const handleSelectTab = useCallback(
    (tab: NavTab) => {
      if (user?.role === 'student' && (tab === 'analytics' || tab === 'admin')) {
        return;
      }
      if (user?.role === 'teacher' && tab === 'admin') {
        return;
      }
      setActiveTab(tab);
    },
    [user],
  );

  return (
    <>
      {!user ? (
        <AuthPage onAuthenticated={handleAuthenticated} onNotify={notify} />
      ) : (
        <AppShell
          user={user}
          activeTab={activeTab}
          onSelectTab={handleSelectTab}
          unreadCount={unreadCount}
          onLogout={handleLogout}
        >
          {activeTab === 'dashboard' && (
            <DashboardPage
              user={user}
              onNavigate={handleSelectTab}
              onUnreadUpdate={setUnreadCount}
            />
          )}
          {activeTab === 'attendance' && (
            <AttendancePage
              user={user}
              onNotify={notify}
              onUserUpdate={setUser}
            />
          )}
          {activeTab === 'engagement' && (
            <EngagementPage user={user} onNotify={notify} />
          )}
          {activeTab === 'analytics' && user.role !== 'student' && (
            <AnalyticsPage onNotify={notify} />
          )}
          {activeTab === 'reports' && (
            <ReportsPage user={user} onNotify={notify} />
          )}
          {activeTab === 'classes' && <ClassesPage user={user} />}
          {activeTab === 'admin' && user.role === 'admin' && (
            <AdminPage onNotify={notify} />
          )}
          {activeTab === 'notifications' && (
            <NotificationsPage
              user={user}
              onUnreadUpdate={setUnreadCount}
              onNotify={notify}
            />
          )}
          {activeTab === 'privacy' && (
            <PrivacyPage
              user={user}
              onUserUpdate={setUser}
              onNotify={notify}
            />
          )}
        </AppShell>
      )}
      <ToastStack toasts={toasts} onDismiss={dismissToast} />
    </>
  );
}
