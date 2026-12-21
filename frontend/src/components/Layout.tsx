import React, { useState, useEffect } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Database,
  Sparkles,
  MessageSquareText,
  History,
  Search,
  Bell,
  User,
  Globe,
  Menu,
  X,
  ChevronDown,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Info,
  LogOut,
  Shield,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { LANGUAGES } from '../i18n/translations';
import { api } from '../lib/api';

export const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const {
    user,
    datasets,
    activeDatasetId,
    setActiveDatasetId,
    language,
    setLanguage,
    globalSearch,
    setGlobalSearch,
    notifications,
    markNotificationsRead,
    t,
    setAuthSession,
    logout,
    pushNotification,
  } = useApp();

  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [authTab, setAuthTab] = useState<'profile' | 'login' | 'register'>('profile');
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authName, setAuthName] = useState('');
  const [authOrg, setAuthOrg] = useState('');
  const [authError, setAuthError] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 30000);
    return () => clearInterval(timer);
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const navItems = [
    { to: '/', label: t('nav_overview'), icon: LayoutDashboard, end: true },
    { to: '/workspace', label: t('nav_workspace'), icon: Database },
    { to: '/generate', label: t('nav_generate'), icon: Sparkles },
    { to: '/assistant', label: t('nav_assistant'), icon: MessageSquareText },
    { to: '/history', label: t('nav_history'), icon: History },
  ];

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');
    setAuthLoading(true);
    try {
      if (authTab === 'login') {
        const res = await api.login(authEmail, authPassword);
        setAuthSession(res.token, res.user);
        pushNotification('Signed In', `Welcome back, ${res.user.name}.`, 'success');
      } else {
        const res = await api.register({
          name: authName,
          email: authEmail,
          password: authPassword,
          organization: authOrg || 'MAYA Enterprise',
        });
        setAuthSession(res.token, res.user);
        pushNotification('Account Created', `Signed in as ${res.user.name}.`, 'success');
      }
      setAuthTab('profile');
      setAuthPassword('');
      setProfileOpen(false);
    } catch (err: unknown) {
      const msg = (err as { response?: { data?: { error?: string } } })?.response?.data?.error || 'Authentication failed.';
      setAuthError(msg);
    } finally {
      setAuthLoading(false);
    }
  };

  const formattedDateTime = now.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  return (
    <div className="min-h-screen bg-[#101114] text-[#F2F3F5] flex">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 bg-black/65 z-40 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Compact Matte Dark Sidebar — Exactly 5 Primary Sections */}
      <aside
        className={`fixed lg:sticky top-0 left-0 z-50 h-screen w-60 bg-[#14161A] border-r border-[#24272E] flex flex-col transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b border-[#24272E]">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="flex items-center gap-3 text-left group"
          >
            <div className="w-8 h-8 rounded-md bg-[#24272E] border border-[#D6A84B]/50 flex items-center justify-center text-[#D6A84B] font-semibold text-sm tracking-wider">
              M
            </div>
            <div>
              <div className="text-sm font-semibold tracking-wide text-[#F2F3F5] leading-tight">
                MAYA
              </div>
              <div className="text-[11px] text-[#A6AAB3] tracking-wider uppercase">
                {t('brand_subtitle')}
              </div>
            </div>
          </button>
          <button
            type="button"
            className="lg:hidden text-[#A6AAB3] hover:text-[#F2F3F5]"
            onClick={() => setSidebarOpen(false)}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <nav className="flex-1 px-3 py-5 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  `flex items-center gap-3 px-3 py-2.5 rounded-md text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-[#24272E] text-[#F2F3F5] border-l-2 border-[#D6A84B]'
                      : 'text-[#A6AAB3] hover:text-[#F2F3F5] hover:bg-[#191B20]'
                  }`
                }
              >
                <Icon className="w-4 h-4 shrink-0 text-[#D6A84B]" />
                <span className="truncate">{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="p-4 border-t border-[#24272E]">
          <div className="px-3 py-2.5 rounded-md bg-[#191B20] border border-[#2A2D35]">
            <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-[#A6AAB3]">
              <span>Workspace</span>
              <span className="inline-flex items-center gap-1 text-[#D6A84B]">
                <span className="w-1.5 h-1.5 rounded-full bg-[#D6A84B]" />
                Active
              </span>
            </div>
            <div className="mt-1 text-xs font-medium text-[#F2F3F5] truncate">
              {user?.organization || 'MAYA Enterprise'}
            </div>
            <div className="mt-0.5 text-[11px] text-[#7A7F8A] truncate">
              {datasets.length} dataset{datasets.length === 1 ? '' : 's'} persisted
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Clean Enterprise Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-[#14161A]/95 backdrop-blur border-b border-[#24272E] px-4 lg:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-md text-[#A6AAB3] hover:text-[#F2F3F5] hover:bg-[#24272E]"
              aria-label="Open menu"
            >
              <Menu className="w-5 h-5" />
            </button>

            {/* Active Dataset Selector */}
            <div className="relative min-w-[180px] max-w-[270px] flex-shrink-0">
              <Database className="w-3.5 h-3.5 text-[#D6A84B] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label={t('select_dataset')}
                value={activeDatasetId || ''}
                onChange={(e) => setActiveDatasetId(e.target.value || null)}
                className="w-full appearance-none bg-[#191B20] border border-[#2E323B] hover:border-[#3E4350] rounded-md pl-8 pr-8 py-1.5 text-xs sm:text-sm text-[#F2F3F5] focus:outline-none focus:border-[#D6A84B] truncate"
              >
                {datasets.length === 0 ? (
                  <option value="">{t('no_dataset_selected')}</option>
                ) : (
                  datasets.map((ds) => (
                    <option key={ds._id} value={ds._id}>
                      {ds.name} ({ds.totalRecords} rows)
                    </option>
                  ))
                )}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#A6AAB3] absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Global Search */}
            <div className="relative hidden md:block flex-1 max-w-sm">
              <Search className="w-4 h-4 text-[#7A7F8A] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t('search_placeholder')}
                className="w-full bg-[#101114] border border-[#2A2D35] rounded-md pl-9 pr-3 py-1.5 text-sm text-[#F2F3F5] placeholder-[#6F7480] focus:outline-none focus:border-[#D6A84B]"
              />
            </div>
          </div>

          {/* Right Controls: Language, Date/Time, Notifications, Profile */}
          <div className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Language Selector */}
            <div className="relative">
              <Globe className="w-3.5 h-3.5 text-[#A6AAB3] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <select
                aria-label="Select Language"
                value={language}
                onChange={(e) => setLanguage(e.target.value)}
                className="appearance-none bg-[#191B20] border border-[#2E323B] rounded-md pl-8 pr-7 py-1.5 text-xs text-[#F2F3F5] focus:outline-none focus:border-[#D6A84B]"
              >
                {LANGUAGES.map((l) => (
                  <option key={l.code} value={l.code}>
                    {l.name} ({l.nativeName})
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3 h-3 text-[#A6AAB3] absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>

            {/* Live Date & Time */}
            <div className="hidden xl:flex items-center gap-1.5 text-xs text-[#A6AAB3] px-2.5 py-1.5 bg-[#191B20] border border-[#2A2D35] rounded-md">
              <Clock className="w-3.5 h-3.5 text-[#D6A84B]" />
              <span>{formattedDateTime}</span>
            </div>

            {/* Notifications */}
            <div className="relative">
              <button
                type="button"
                onClick={() => {
                  setNotifOpen((o) => !o);
                  markNotificationsRead();
                }}
                className="relative p-2 rounded-md bg-[#191B20] border border-[#2A2D35] text-[#A6AAB3] hover:text-[#F2F3F5] hover:border-[#3E4350] transition-colors"
                aria-label={t('notifications')}
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-[#D6A84B] text-[#101114] text-[10px] font-bold flex items-center justify-center">
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-[#191B20] border border-[#323640] rounded-lg shadow-matte z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#2A2D35] flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wider text-[#F2F3F5]">
                      {t('notifications')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setNotifOpen(false)}
                      className="text-[#A6AAB3] hover:text-[#F2F3F5]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#24272E]">
                    {notifications.length === 0 ? (
                      <div className="p-6 text-center text-xs text-[#7A7F8A]">
                        No recent activity alerts.
                      </div>
                    ) : (
                      notifications.map((n) => (
                        <div key={n.id} className="p-3.5 hover:bg-[#24272E]/50">
                          <div className="flex items-start gap-2.5">
                            {n.type === 'success' ? (
                              <CheckCircle2 className="w-4 h-4 text-[#5E9E8B] shrink-0 mt-0.5" />
                            ) : n.type === 'warning' || n.type === 'error' ? (
                              <AlertTriangle className="w-4 h-4 text-[#D6A84B] shrink-0 mt-0.5" />
                            ) : (
                              <Info className="w-4 h-4 text-[#A6AAB3] shrink-0 mt-0.5" />
                            )}
                            <div className="min-w-0 flex-1">
                              <div className="text-xs font-medium text-[#F2F3F5]">{n.title}</div>
                              <div className="text-xs text-[#A6AAB3] mt-0.5">{n.message}</div>
                              <div className="text-[10px] text-[#7A7F8A] mt-1">
                                {new Date(n.timestamp).toLocaleTimeString()}
                              </div>
                            </div>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* Profile / Settings Button */}
            <button
              type="button"
              onClick={() => setProfileOpen(true)}
              className="flex items-center gap-2 px-2.5 py-1.5 rounded-md bg-[#191B20] border border-[#2A2D35] hover:border-[#3E4350] transition-colors"
              aria-label={t('profile_settings')}
            >
              <div className="w-6 h-6 rounded-full bg-[#24272E] border border-[#D6A84B]/50 flex items-center justify-center text-[#D6A84B] text-xs font-semibold">
                {(user?.name || 'E').charAt(0).toUpperCase()}
              </div>
              <span className="hidden sm:inline text-xs font-medium text-[#F2F3F5] max-w-[110px] truncate">
                {user?.name || 'Analyst'}
              </span>
            </button>
          </div>
        </header>

        {/* Page Body */}
        <main className="flex-1 p-4 lg:p-6 overflow-x-hidden">{children}</main>
      </div>

      {/* Profile & Account Modal */}
      {profileOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-[#191B20] border border-[#323640] rounded-lg shadow-matte overflow-hidden">
            <div className="px-5 py-4 border-b border-[#2A2D35] flex items-center justify-between">
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-[#D6A84B]" />
                <h3 className="text-sm font-semibold text-[#F2F3F5]">{t('profile_settings')}</h3>
              </div>
              <button type="button" onClick={() => setProfileOpen(false)} className="text-[#A6AAB3] hover:text-[#F2F3F5]">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="px-5 pt-4 flex gap-2 border-b border-[#2A2D35]">
              {(['profile', 'login', 'register'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setAuthTab(tab);
                    setAuthError('');
                  }}
                  className={`pb-2.5 px-2 text-xs font-medium border-b-2 transition-colors capitalize ${
                    authTab === tab
                      ? 'border-[#D6A84B] text-[#F2F3F5]'
                      : 'border-transparent text-[#A6AAB3] hover:text-[#F2F3F5]'
                  }`}
                >
                  {tab === 'profile' ? 'Workspace Profile' : tab === 'login' ? 'Sign In' : 'Create Account'}
                </button>
              ))}
            </div>

            <div className="p-5">
              {authTab === 'profile' ? (
                <div className="space-y-4">
                  <div className="p-4 rounded-md bg-[#101114] border border-[#2A2D35] space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A6AAB3]">Name</span>
                      <span className="text-xs font-medium text-[#F2F3F5]">{user?.name}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A6AAB3]">Email</span>
                      <span className="text-xs font-medium text-[#F2F3F5]">{user?.email}</span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A6AAB3]">Role</span>
                      <span className="inline-flex items-center gap-1 text-xs text-[#D6A84B] uppercase">
                        <Shield className="w-3 h-3" /> {user?.role}
                      </span>
                    </div>
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-[#A6AAB3]">Organization</span>
                      <span className="text-xs font-medium text-[#F2F3F5]">{user?.organization}</span>
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs text-[#A6AAB3] mb-1.5">Interface & AI Language</label>
                    <select
                      value={language}
                      onChange={(e) => setLanguage(e.target.value)}
                      className="matte-select w-full"
                    >
                      {LANGUAGES.map((l) => (
                        <option key={l.code} value={l.code}>
                          {l.name} — {l.nativeName}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        logout();
                        setProfileOpen(false);
                      }}
                      className="btn-secondary text-xs"
                    >
                      <LogOut className="w-3.5 h-3.5" /> Reset Session
                    </button>
                    <button type="button" onClick={() => setProfileOpen(false)} className="btn-primary text-xs">
                      Done
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleAuthSubmit} className="space-y-3.5">
                  {authError && (
                    <div className="p-2.5 rounded bg-[#3B1E22] border border-[#5C2B31] text-xs text-[#F5A3A9]">
                      {authError}
                    </div>
                  )}
                  {authTab === 'register' && (
                    <>
                      <div>
                        <label className="block text-xs text-[#A6AAB3] mb-1">Full Name</label>
                        <input
                          required
                          value={authName}
                          onChange={(e) => setAuthName(e.target.value)}
                          className="matte-input w-full"
                          placeholder="Jane Doe"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-[#A6AAB3] mb-1">Organization</label>
                        <input
                          value={authOrg}
                          onChange={(e) => setAuthOrg(e.target.value)}
                          className="matte-input w-full"
                          placeholder="Enterprise Analytics"
                        />
                      </div>
                    </>
                  )}
                  <div>
                    <label className="block text-xs text-[#A6AAB3] mb-1">Email Address</label>
                    <input
                      type="email"
                      required
                      value={authEmail}
                      onChange={(e) => setAuthEmail(e.target.value)}
                      className="matte-input w-full"
                      placeholder="analyst@company.com"
                    />
                  </div>
                  <div>
                    <label className="block text-xs text-[#A6AAB3] mb-1">Password</label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={authPassword}
                      onChange={(e) => setAuthPassword(e.target.value)}
                      className="matte-input w-full"
                      placeholder="••••••••"
                    />
                  </div>
                  <button type="submit" disabled={authLoading} className="btn-primary w-full mt-2">
                    {authLoading ? 'Authenticating...' : authTab === 'login' ? 'Sign In' : 'Create Account'}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
