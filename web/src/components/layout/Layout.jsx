import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuthStore } from '../../contexts/AuthContext';
import { useBranding } from '../../contexts/BrandingContext';
import { useState, useEffect, useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { mastersAPI } from '../../services/api';
import AccessibilityToolbar from '../a11y/AccessibilityToolbar';
import { FaUniversalAccess } from 'react-icons/fa';
import {
  FiHome, FiAlertCircle, FiMap, FiUsers, FiSettings, FiMenu, FiX,
  FiLogOut, FiGrid, FiMapPin, FiBarChart2, FiBox, FiBell,
  FiChevronLeft, FiChevronRight, FiBriefcase, FiDatabase, FiSearch,
  FiChevronDown, FiUser, FiSun, FiMoon,
} from 'react-icons/fi';
import NotificationPanel from '../NotificationPanel';
import GoogleTranslator from '../GoogleTranslator';

/**
 * Growly-style shell: a pale sidebar with grouped pill navigation, a quiet
 * topbar and a warm off-white canvas. The signed-in user lives in the topbar
 * only — the sidebar bottom is reserved for the collapse control.
 */

const NAV_GROUPS = [
  {
    label: 'Overview',
    items: [
      { key: 'dashboard', path: '/dashboard', icon: FiHome, label: 'Dashboard' },
      { key: 'controlRoom', path: '/control-room', icon: FiGrid, label: 'Control Room' },
      { key: 'reports', path: '/reports', icon: FiBarChart2, label: 'Reports' },
    ],
  },
  {
    label: 'Field Operations',
    items: [
      { key: 'complaints', path: '/complaints', icon: FiAlertCircle, label: 'Complaints' },
      { key: 'assets', path: '/assets', icon: FiMapPin, label: 'Assets' },
      { key: 'assetsMap', path: '/assets/map', icon: FiMap, label: 'Asset Map' },
      { key: 'facilities', path: '/facilities', icon: FiMapPin, label: 'Facilities' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { key: 'users', path: '/users', icon: FiUsers, label: 'Users' },
      { key: 'departments', path: '/departments', icon: FiBriefcase, label: 'Departments' },
      { key: 'events', path: '/events', icon: FiSettings, label: 'Events' },
      { key: 'masters', path: '/masters', icon: FiDatabase, label: 'Master Data' },
      { key: 'qrCodes', path: '/qr-codes', icon: FiBox, label: 'QR Codes' },
    ],
  },
  {
    // Its own group so the compliance report is discoverable, not buried.
    label: 'Compliance',
    items: [
      { key: 'accessibility', path: '/accessibility', icon: FaUniversalAccess, label: 'Accessibility' },
    ],
  },
];

const ALL_ITEMS = NAV_GROUPS.flatMap((g) => g.items);

export default function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  // Pages that live outside the sidebar (Settings, detail screens) still need a
  // sensible title in the top bar instead of falling back to "Dashboard".
  const pageTitle = useMemo(() => {
    const seg = location.pathname.split('/').filter(Boolean);
    const last = seg[seg.length - 1] || 'dashboard';
    if (seg.length > 1 && /^[a-f0-9]{24}$/i.test(last)) return 'Details';
    return last.replace(/-/g, ' ').replace(/\b\w/g, (m) => m.toUpperCase());
  }, [location.pathname]);
  const { user, logout } = useAuthStore();
  const { branding, logoUrl } = useBranding();

  // Live unread count — same ['notifications'] cache the panel and the
  // realtime layer share, so the badge updates the instant one arrives.
  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => mastersAPI.listNotifications({ limit: 50, channel: 'IN_APP' }).then((res) => res.data),
    enabled: !!user?._id,
    refetchInterval: 60000,
  });
  const unreadCount = (notifData?.data || []).filter((n) => !n.read).length;

  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('sidebarCollapsed') === 'true');
  const [showNotifications, setShowNotifications] = useState(false);
  const [showUserMenu, setShowUserMenu] = useState(false);
  const [query, setQuery] = useState('');
  const [paletteOpen, setPaletteOpen] = useState(false);

  useEffect(() => { localStorage.setItem('sidebarCollapsed', collapsed); }, [collapsed]);

  // Close transient menus on navigation
  useEffect(() => { setMobileOpen(false); setShowUserMenu(false); setPaletteOpen(false); }, [location.pathname]);

  // ⌘K / Ctrl+K jumps to the page search
  useEffect(() => {
    const onKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setPaletteOpen(true);
      }
      if (e.key === 'Escape') { setPaletteOpen(false); setShowUserMenu(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const handleLogout = async () => { await logout(); navigate('/login'); };

  const activeItem = ALL_ITEMS
    .filter((i) => location.pathname === i.path || location.pathname.startsWith(i.path + '/'))
    .sort((a, b) => b.path.length - a.path.length)[0];

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return ALL_ITEMS;
    return ALL_ITEMS.filter((i) => i.label.toLowerCase().includes(q));
  }, [query]);

  const isActive = (item) =>
    location.pathname === item.path || location.pathname.startsWith(item.path + '/');

  const initials = (branding.projectName || 'MS')
    .split(' ').map((w) => w[0]).join('').slice(0, 2).toUpperCase();

  const sidebarWidth = collapsed ? 'w-[76px]' : 'w-[248px]';
  const mainMargin = collapsed ? 'lg:pl-[76px]' : 'lg:pl-[248px]';

  return (
    <div className="min-h-screen bg-canvas">
      {/* WCAG 2.4.1 Bypass Blocks — the first thing a keyboard user reaches. */}
      <a href="#main-content" className="skip-link">Skip to main content</a>

      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-ink-900/30 backdrop-blur-[2px] lg:hidden animate-fade-in"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* ── Sidebar ─────────────────────────────────────────────── */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 ${sidebarWidth} bg-white border-r border-slate-200/80
                    flex flex-col transition-[width,transform] duration-300 ease-smooth
                    ${mobileOpen ? 'translate-x-0' : '-translate-x-full'} lg:translate-x-0`}
      >
        {/* Brand */}
        <div className={`flex items-center h-16 flex-shrink-0 ${collapsed ? 'justify-center px-2' : 'px-4'}`}>
          <Link to="/dashboard" className="flex items-center gap-2.5 min-w-0 group">
            <span className="w-9 h-9 rounded-xl bg-brand-600 text-white grid place-items-center flex-shrink-0
                             shadow-sm transition-transform duration-300 group-hover:scale-105 overflow-hidden">
              {logoUrl ? (
                <img src={logoUrl} alt="" className="w-full h-full object-contain p-1" />
              ) : (
                <span className="text-[13px] font-bold tracking-tight">{initials}</span>
              )}
            </span>
            {!collapsed && (
              <span className="min-w-0">
                <span className="block text-[15px] font-bold text-ink-900 truncate leading-tight">
                  {branding.projectName || 'Mela Seva'}
                </span>
                <span className="block text-[10px] font-medium text-ink-400 uppercase tracking-wider">
                  Operations
                </span>
              </span>
            )}
          </Link>
          <button onClick={() => setMobileOpen(false)} aria-label="Close navigation menu" className="lg:hidden ml-auto text-ink-400 hover:text-ink-900">
            <FiX size={20} />
          </button>
        </div>

        {/* Nav */}
        <nav className="flex-1 overflow-y-auto overflow-x-hidden px-2.5 pb-4">
          {NAV_GROUPS.map((group, gi) => (
            <div key={group.label} className={gi > 0 ? 'mt-5' : 'mt-1'}>
              {!collapsed && (
                <p className="px-3 mb-1.5 text-[10px] font-bold uppercase tracking-[0.08em] text-slate-400">
                  {group.label}
                </p>
              )}
              {collapsed && gi > 0 && <div className="mx-2 mb-2 border-t border-slate-100" />}
              <div className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = isActive(item);
                  return (
                    <Link
                      key={item.key}
                      to={item.path}
                      title={collapsed ? item.label : undefined}
                      aria-current={active ? 'page' : undefined}
                      className={`nav-item ${active ? 'nav-item-active' : ''} ${
                        collapsed ? 'justify-center px-0 py-3' : ''
                      }`}
                    >
                      <Icon size={18} className="flex-shrink-0" />
                      {!collapsed && <span className="truncate">{item.label}</span>}
                      {active && !collapsed && (
                        <span className="ml-auto w-1.5 h-1.5 rounded-full bg-white/80" />
                      )}
                    </Link>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom: collapse control only — user info lives in the topbar */}
        <div className="flex-shrink-0 border-t border-slate-100 p-2.5">
          <button
            onClick={() => setCollapsed((p) => !p)}
            className="hidden lg:flex w-full items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-semibold
                       text-ink-400 hover:bg-slate-100 hover:text-ink-900 transition-colors"
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <FiChevronRight size={16} className="mx-auto" /> : (
              <>
                <FiChevronLeft size={16} />
                <span>Collapse</span>
              </>
            )}
          </button>
        </div>
      </aside>

      {/* ── Main ────────────────────────────────────────────────── */}
      <div className={`${mainMargin} transition-[padding] duration-300 ease-smooth`}>
        <header className="sticky top-0 z-30 bg-canvas/85 backdrop-blur-md border-b border-slate-200/60">
          <div className="flex items-center gap-3 h-16 px-4 lg:px-7">
            <button onClick={() => setMobileOpen(true)} aria-label="Open navigation menu" className="lg:hidden text-ink-500 hover:text-ink-900">
              <FiMenu size={22} />
            </button>

            <div className="min-w-0 flex-1">
              {/* The layout owns the page's single h1. It is visually matched
                  to the top bar but exposed to assistive tech as the heading,
                  so every route has exactly one, in a stable position. */}
              <h1 className="text-[15px] font-semibold text-ink-900 truncate">
                {activeItem?.label || pageTitle}
              </h1>
            </div>

            {/* Search / command palette */}
            <button
              onClick={() => setPaletteOpen(true)}
              className="hidden md:flex items-center gap-2 px-3 py-2 rounded-xl bg-white border border-slate-200
                         text-xs text-ink-400 hover:border-slate-300 hover:shadow-sm transition-all w-56"
            >
              <FiSearch size={14} />
              <span className="flex-1 text-left">Search pages…</span>
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-ink-400">⌘K</kbd>
            </button>

            <GoogleTranslator />

            <button
              onClick={() => setShowNotifications(true)}
              className="relative grid place-items-center w-9 h-9 rounded-xl bg-white border border-slate-200
                         text-ink-500 hover:text-brand-600 hover:border-brand-200 transition-all
                         hover:-translate-y-0.5 hover:shadow-sm"
              aria-label={
                unreadCount > 0
                  ? `Notifications, ${unreadCount > 9 ? '9+' : unreadCount} unread`
                  : 'Notifications'
              }
            >
              <FiBell size={17} />
              {unreadCount > 0 ? (
                <span
                  key={unreadCount}
                  className="absolute -top-1 -right-1 min-w-[18px] h-[18px] px-1 grid place-items-center
                             rounded-full bg-rose-600 text-[10px] font-bold text-white ring-2 ring-canvas
                             animate-scale-in"
                  aria-hidden="true"
                >
                  {unreadCount > 9 ? '9+' : unreadCount}
                </span>
              ) : (
                <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-rose-400/60 ring-2 ring-canvas" aria-hidden="true" />
              )}
            </button>

            {/* Signed-in user — topbar only */}
            <div className="relative">
              <button
                onClick={() => setShowUserMenu((v) => !v)}
                className="flex items-center gap-2.5 pl-1.5 pr-2.5 py-1.5 rounded-xl hover:bg-white
                           border border-transparent hover:border-slate-200 transition-all"
                aria-haspopup="menu"
                aria-expanded={showUserMenu}
              >
                <span className="w-8 h-8 rounded-full bg-brand-600 text-white grid place-items-center text-xs font-bold flex-shrink-0">
                  {user?.name?.charAt(0)?.toUpperCase() || 'U'}
                </span>
                <span className="hidden md:block text-left min-w-0">
                  <span className="block text-xs font-semibold text-ink-900 truncate max-w-[120px]">
                    {user?.name || 'User'}
                  </span>
                  <span className="block text-[10px] text-ink-400 truncate max-w-[120px]">
                    {user?.role?.replace(/_/g, ' ') || ''}
                  </span>
                </span>
                <FiChevronDown size={14} className={`hidden md:block text-ink-400 transition-transform ${showUserMenu ? 'rotate-180' : ''}`} />
              </button>

              {showUserMenu && (
                <>
                  <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
                  <div className="absolute right-0 mt-2 w-56 z-50 bg-white rounded-xl border border-slate-200 shadow-card-hover
                                  overflow-hidden animate-scale-in origin-top-right">
                    <div className="px-4 py-3 border-b border-slate-100">
                      <p className="text-sm font-semibold text-ink-900 truncate">{user?.name}</p>
                      <p className="text-[11px] text-ink-400 truncate">{user?.email || user?.mobile}</p>
                    </div>
                    <Link to="/settings" className="flex items-center gap-2.5 px-4 py-2.5 text-sm text-ink-700 hover:bg-slate-50">
                      <FiSettings size={15} /> Settings
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="w-full flex items-center gap-2.5 px-4 py-2.5 text-sm text-rose-600 hover:bg-rose-50 text-left"
                    >
                      <FiLogOut size={15} /> Sign out
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main id="main-content" tabIndex={-1} className="px-4 lg:px-7 py-5 lg:py-6 focus:outline-none">
          {/* Route change replays a soft entrance — feels alive without slowing navigation */}
          <div key={location.pathname} className="animate-fade-up">
            <Outlet />
          </div>
        </main>
      </div>

      {/* Available on every authenticated page */}
      <AccessibilityToolbar />

      {/* Command palette */}
      {paletteOpen && (
        <div className="fixed inset-0 z-[60] flex items-start justify-center pt-[12vh] px-4 animate-fade-in">
          <div className="absolute inset-0 bg-ink-900/30 backdrop-blur-[2px]" onClick={() => setPaletteOpen(false)} />
          <div className="relative w-full max-w-lg bg-white rounded-2xl shadow-card-hover border border-slate-200 overflow-hidden animate-scale-in">
            <div className="flex items-center gap-2.5 px-4 border-b border-slate-100">
              <FiSearch size={16} className="text-ink-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page…"
                className="flex-1 py-3.5 text-sm outline-none placeholder:text-slate-400"
              />
              <kbd className="px-1.5 py-0.5 rounded bg-slate-100 text-[10px] font-semibold text-ink-400">ESC</kbd>
            </div>
            <div className="max-h-80 overflow-y-auto p-1.5">
              {results.length === 0 && (
                <p className="px-3 py-8 text-center text-sm text-ink-400">No pages match “{query}”</p>
              )}
              {results.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.key}
                    onClick={() => { navigate(item.path); setPaletteOpen(false); setQuery(''); }}
                    className="w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm text-left
                               text-ink-700 hover:bg-brand-50 hover:text-brand-700 transition-colors"
                  >
                    <Icon size={16} className="text-ink-400" />
                    {item.label}
                    <FiChevronRight size={14} className="ml-auto text-slate-300" />
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <NotificationPanel isOpen={showNotifications} onClose={() => setShowNotifications(false)} />
    </div>
  );
}
