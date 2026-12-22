import {
  Activity,
  Bell,
  BookOpen,
  BrainCircuit,
  FileSpreadsheet,
  LayoutDashboard,
  LogOut,
  Menu,
  QrCode,
  Shield,
  Users,
  X,
} from 'lucide-react';
import { useState } from 'react';
import type { NavTab, SafeUser } from '../types';
import { BrandLogo, UserAvatar } from './UiPrimitives';

interface NavItemDef {
  id: NavTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  roles: ('admin' | 'teacher' | 'student')[];
}

const NAV_ITEMS: NavItemDef[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin', 'teacher', 'student'] },
  { id: 'attendance', label: 'Smart Attendance', icon: QrCode, roles: ['admin', 'teacher', 'student'] },
  { id: 'engagement', label: 'Engagement', icon: Activity, roles: ['admin', 'teacher', 'student'] },
  { id: 'analytics', label: 'AI Analytics', icon: BrainCircuit, roles: ['admin', 'teacher'] },
  { id: 'reports', label: 'Reports', icon: FileSpreadsheet, roles: ['admin', 'teacher', 'student'] },
  { id: 'classes', label: 'Classes', icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
  { id: 'admin', label: 'Administration', icon: Users, roles: ['admin'] },
  { id: 'notifications', label: 'Notifications', icon: Bell, roles: ['admin', 'teacher', 'student'] },
  { id: 'privacy', label: 'Privacy & Consent', icon: Shield, roles: ['admin', 'teacher', 'student'] },
];

const TAB_TITLES: Record<NavTab, string> = {
  dashboard: 'Overview Dashboard',
  attendance: 'Smart QR Attendance',
  engagement: 'Classroom Engagement',
  analytics: 'AI Analytics & Support',
  reports: 'Attendance Reports',
  classes: 'Classes & Schedules',
  admin: 'College Administration',
  notifications: 'Notifications & Alerts',
  privacy: 'Privacy & Consent',
};

export function AppShell({
  user,
  activeTab,
  onSelectTab,
  unreadCount,
  onLogout,
  children,
}: {
  user: SafeUser;
  activeTab: NavTab;
  onSelectTab: (tab: NavTab) => void;
  unreadCount: number;
  onLogout: () => void;
  children: React.ReactNode;
}) {
  const [drawerOpen, setDrawerOpen] = useState(false);

  const visibleNav = NAV_ITEMS.filter((item) => item.roles.includes(user.role));

  const handleSelect = (tab: NavTab) => {
    onSelectTab(tab);
    setDrawerOpen(false);
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[#172554] text-slate-200">
      <div className="h-16 px-5 flex items-center justify-between border-b border-white/10 shrink-0">
        <BrandLogo dark />
        <button
          type="button"
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden text-slate-300 hover:text-white p-1 cursor-pointer"
          aria-label="Close menu"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 overflow-y-auto px-3 py-5 space-y-1" aria-label="Primary navigation">
        {visibleNav.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-[#8B80F9] text-white'
                  : 'text-slate-300 hover:bg-white/8 hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="flex-1 text-left">{item.label}</span>
              {item.id === 'notifications' && unreadCount > 0 && (
                <span
                  className={`font-mono tabular-nums text-[11px] font-semibold px-1.5 py-0.5 rounded ${
                    active ? 'bg-white/25 text-white' : 'bg-[#8B80F9]/30 text-white'
                  }`}
                >
                  {unreadCount}
                </span>
              )}
            </button>
          );
        })}
      </nav>

      <div className="p-4 border-t border-white/10 shrink-0">
        <div className="flex items-center gap-3 mb-3">
          <UserAvatar name={user.name} src={user.avatarUrl} size="sm" />
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-white truncate">{user.name}</p>
            <p className="text-xs text-slate-300 capitalize truncate">
              {user.role} · {user.department}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onLogout}
          className="w-full flex items-center justify-center gap-2 py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-white text-xs font-medium transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          Sign Out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-[248px] lg:flex-col lg:fixed lg:inset-y-0 lg:left-0 z-30">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-[#172554]/45 backdrop-blur-[1px]"
            onClick={() => setDrawerOpen(false)}
          />
          <aside className="relative w-[264px] max-w-[82vw] h-full z-50 shadow-xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-[248px] min-w-0 flex flex-col">
        <header className="sticky top-0 z-20 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:bg-slate-100 cursor-pointer"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <span className="hidden sm:inline capitalize">{user.role} Portal</span>
                <span className="hidden sm:inline" aria-hidden="true">/</span>
                <span className="text-sm font-semibold text-[#172554] truncate">
                  {TAB_TITLES[activeTab]}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => onSelectTab('notifications')}
              className="relative p-2 rounded-lg text-slate-600 hover:bg-slate-100 transition-colors cursor-pointer"
              aria-label="View notifications"
            >
              <Bell className="w-5 h-5" />
              {unreadCount > 0 && (
                <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-[#8B80F9]" />
              )}
            </button>
            <div className="hidden sm:flex items-center gap-2.5 pl-3 border-l border-slate-200">
              <UserAvatar name={user.name} src={user.avatarUrl} size="sm" />
              <div className="leading-tight">
                <p className="text-xs font-semibold text-[#172554] whitespace-nowrap">{user.name}</p>
                <p className="text-[11px] text-slate-500 capitalize whitespace-nowrap">{user.role}</p>
              </div>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
