import React, { useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  AlertOctagon,
  Bell,
  Clock,
  Eye,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Moon,
  Radio,
  Settings,
  Shield,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useSafetyData } from '../contexts/SafetyDataContext';
import { useTheme } from '../contexts/ThemeContext';
import { Avatar } from './Avatar';

interface NavItem {
  to: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
  highlight?: 'sos';
}

const ROUTE_TITLES: Record<string, string> = {
  '/dashboard': 'My Safety Dashboard',
  '/family-dashboard': 'Family Monitor Dashboard',
  '/map': 'Live Location Map',
  '/sos': 'Emergency SOS',
  '/members': 'Family Members & Consent',
  '/history': 'Location History',
  '/notifications': 'Notifications',
  '/settings': 'Profile & Settings',
};

export const AppShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { profile, updateMyProfile, logout } = useAuth();
  const {
    isTrackingActive,
    activeAlerts,
    unreadNotificationCount,
    pendingIncomingInvitationsCount,
    disableLocationSharing,
    toasts,
    dismissToast,
  } = useSafetyData();
  const { theme, toggleTheme } = useTheme();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const accessibilityMode = Boolean(profile?.accessibilityMode);
  const pageTitle = ROUTE_TITLES[location.pathname] || 'Family Safety';

  const navItems: NavItem[] = [
    { to: '/dashboard', label: 'My Dashboard', icon: LayoutDashboard },
    { to: '/family-dashboard', label: 'Family Dashboard', icon: Shield },
    { to: '/map', label: 'Live Map', icon: MapPin },
    {
      to: '/sos',
      label: 'Emergency SOS',
      icon: AlertOctagon,
      badge: activeAlerts.length > 0 ? activeAlerts.length : undefined,
      highlight: 'sos',
    },
    {
      to: '/members',
      label: 'Family Members',
      icon: Users,
      badge: pendingIncomingInvitationsCount > 0 ? pendingIncomingInvitationsCount : undefined,
    },
    { to: '/history', label: 'Location History', icon: Clock },
    {
      to: '/notifications',
      label: 'Notifications',
      icon: Bell,
      badge: unreadNotificationCount > 0 ? unreadNotificationCount : undefined,
    },
    { to: '/settings', label: 'Profile & Settings', icon: Settings },
  ];

  const handleSignOut = async () => {
    if (isTrackingActive) {
      await disableLocationSharing();
    }
    await logout();
    navigate('/');
  };

  const toggleAccessibility = async () => {
    if (!profile) return;
    await updateMyProfile({ accessibilityMode: !profile.accessibilityMode });
  };

  return (
    <div
      className={`min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex ${
        accessibilityMode ? 'text-[18px] leading-relaxed' : ''
      }`}
    >
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-64 lg:fixed lg:inset-y-0 bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 z-30">
        <div className="h-16 px-6 flex items-center border-b border-slate-200 dark:border-slate-800">
          <Link
            to="/dashboard"
            className="text-lg font-bold tracking-tight text-[#0F2140] dark:text-white whitespace-nowrap shrink-0"
          >
            Family Safety
          </Link>
        </div>

        {/* Clear Consent Sharing Indicator */}
        <div className="px-4 py-3 border-b border-slate-200 dark:border-slate-800">
          <div
            className={`px-3 py-2.5 rounded-lg text-xs font-medium flex items-center justify-between gap-2 ${
              isTrackingActive
                ? 'bg-teal-50 dark:bg-teal-950/50 text-teal-800 dark:text-teal-200 border border-teal-200 dark:border-teal-800'
                : 'bg-slate-100 dark:bg-slate-800/70 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
            }`}
          >
            <span className="flex items-center gap-2 min-w-0">
              <Radio className={`w-3.5 h-3.5 shrink-0 ${isTrackingActive ? 'text-teal-600 dark:text-teal-400' : 'text-slate-400'}`} />
              <span className="truncate">
                {isTrackingActive ? 'Live Sharing ON' : 'Location Sharing OFF'}
              </span>
            </span>
            {isTrackingActive && (
              <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse shrink-0" aria-hidden="true" />
            )}
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Primary">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center justify-between gap-3 px-3 py-2.5 rounded-lg font-medium transition-colors whitespace-nowrap ${
                    accessibilityMode ? 'text-base py-3' : 'text-sm'
                  } ${
                    item.highlight === 'sos'
                      ? isActive
                        ? 'bg-red-600 text-white'
                        : 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                      : isActive
                        ? 'bg-[#0F2140] text-white dark:bg-teal-600 dark:text-white'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span
                    className={`text-xs font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded ${
                      item.highlight === 'sos'
                        ? 'bg-red-700 text-white'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100'
                    }`}
                  >
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
          {profile && (
            <div className="flex items-center gap-3">
              <Avatar name={profile.fullName} photoUrl={profile.photoUrl} size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {profile.fullName}
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                  {profile.role === 'admin' ? 'Family Administrator' : 'Family Member'}
                </p>
              </div>
            </div>
          )}
          <button
            type="button"
            onClick={handleSignOut}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <LogOut className="w-3.5 h-3.5" />
            Sign Out
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-950/60"
            onClick={() => setMobileMenuOpen(false)}
          />
          <div className="relative w-72 max-w-[85vw] bg-white dark:bg-slate-900 h-full flex flex-col border-r border-slate-200 dark:border-slate-800 z-10">
            <div className="h-16 px-5 flex items-center justify-between border-b border-slate-200 dark:border-slate-800">
              <span className="text-lg font-bold text-[#0F2140] dark:text-white">Family Safety</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="Close navigation menu"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => setMobileMenuOpen(false)}
                    className={({ isActive }) =>
                      `flex items-center justify-between gap-3 px-3 py-3 rounded-lg font-medium transition-colors ${
                        item.highlight === 'sos'
                          ? isActive
                            ? 'bg-red-600 text-white'
                            : 'text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40'
                          : isActive
                            ? 'bg-[#0F2140] text-white dark:bg-teal-600'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                      }`
                    }
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-5 h-5 shrink-0" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && (
                      <span className="text-xs font-mono tabular-nums font-semibold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-900 dark:text-slate-100">
                        {item.badge}
                      </span>
                    )}
                  </NavLink>
                );
              })}
            </nav>
            <div className="p-4 border-t border-slate-200 dark:border-slate-800">
              <button
                type="button"
                onClick={handleSignOut}
                className="w-full flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300"
              >
                <LogOut className="w-4 h-4" />
                Sign Out
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Main Column */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0">
        {/* Clean Workspace Top Header */}
        <header className="h-16 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 sticky top-0 z-20 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 -ml-2 rounded-lg text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Open navigation menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm text-slate-500 dark:text-slate-400 truncate">
              <span className="hidden sm:inline">Family Safety</span>
              <span className="hidden sm:inline" aria-hidden="true">/</span>
              <h1 className="font-semibold text-slate-900 dark:text-white truncate">{pageTitle}</h1>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            <button
              type="button"
              onClick={toggleAccessibility}
              title="Toggle Easy-Read / High-Contrast Mode"
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
                accessibilityMode
                  ? 'bg-[#0F2140] text-white border-[#0F2140] dark:bg-teal-600 dark:border-teal-600'
                  : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              <Eye className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">
                {accessibilityMode ? 'Easy-Read ON' : 'Easy-Read'}
              </span>
            </button>

            <button
              type="button"
              onClick={toggleTheme}
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors shrink-0"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            <Link
              to="/sos"
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-bold rounded-lg bg-red-600 text-white hover:bg-red-700 transition-colors whitespace-nowrap shrink-0"
            >
              <AlertOctagon className="w-3.5 h-3.5" />
              SOS
            </Link>
          </div>
        </header>

        {/* Active Emergency SOS Banner */}
        {activeAlerts.length > 0 && location.pathname !== '/sos' && (
          <div className="bg-red-600 text-white px-4 sm:px-6 lg:px-8 py-3 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-sm font-semibold">
              <AlertOctagon className="w-5 h-5 shrink-0" />
              <span>
                {activeAlerts.length} active emergency SOS alert
                {activeAlerts.length === 1 ? '' : 's'} — Latest from {activeAlerts[0].senderName}:{' '}
                "{activeAlerts[0].messageText}"
              </span>
            </div>
            <Link
              to="/sos"
              className="px-3.5 py-1.5 text-xs font-bold rounded-lg bg-white text-red-700 hover:bg-red-50 transition-colors whitespace-nowrap shrink-0"
            >
              Open Emergency Console
            </Link>
          </div>
        )}

        {/* Real-time Toast Notifications */}
        {toasts.length > 0 && (
          <div
            aria-live="polite"
            className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
          >
            {toasts.map((t) => (
              <div
                key={t.id}
                className={`rounded-xl p-4 shadow-lg border flex items-start justify-between gap-3 ${
                  t.tone === 'emergency'
                    ? 'bg-red-600 text-white border-red-700'
                    : t.tone === 'success'
                      ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-teal-300 dark:border-teal-800'
                      : t.tone === 'warning'
                        ? 'bg-amber-50 dark:bg-amber-950/90 text-amber-950 dark:text-amber-100 border-amber-300 dark:border-amber-800'
                        : 'bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100 border-slate-200 dark:border-slate-700'
                }`}
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t.title}</p>
                  <p className={`text-xs mt-0.5 leading-relaxed ${t.tone === 'emergency' ? 'text-red-50' : 'opacity-80'}`}>
                    {t.body}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => dismissToast(t.id)}
                  className="p-1 rounded hover:bg-black/10 shrink-0"
                  aria-label="Dismiss notification"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 lg:py-8 max-w-[1400px] w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
};
