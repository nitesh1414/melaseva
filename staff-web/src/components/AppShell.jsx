import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { FiHome, FiMap, FiBell, FiUser } from 'react-icons/fi';
import NotificationBell from './NotificationBell';
import { useRealtime } from '../services/realtime';
import { useAuth } from '../context/AuthContext';

const TABS = [
  { to: '/', label: 'Home', icon: FiHome, end: true },
  { to: '/assets', label: 'Assets', icon: FiMap },
  { to: '/alerts', label: 'Alerts', icon: FiBell },
  { to: '/profile', label: 'Profile', icon: FiUser },
];

/**
 * The shell every signed-in screen sits in: navy top bar (brand + bell with
 * live unread badge), the page itself, and a thumb-reachable bottom tab bar —
 * the layout phone users expect from an installed app.
 */
export default function AppShell() {
  useRealtime();
  const { user } = useAuth();
  const location = useLocation();

  const initials = (user?.name || '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 bg-gradient-to-r from-navy-700 to-navy-600 shadow-lg shadow-navy-900/20">
        <div className="mx-auto flex h-14 max-w-3xl items-center justify-between px-4">
          <div className="flex items-center gap-2.5">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-saffron-500 text-sm font-black text-white shadow-sm">
              MS
            </span>
            <div className="leading-tight">
              <p className="text-[13px] font-bold text-white">Mela Seva Staff</p>
              <p className="text-[10px] font-medium text-white/60">{user?.role?.replace(/_/g, ' ') || ''}</p>
            </div>
          </div>
          <NotificationBell />
        </div>
      </header>

      <main className="mx-auto w-full max-w-3xl flex-1 px-4 pb-24 pt-4">
        {/* Page transitions: remount on route change so entrance animations replay */}
        <div key={location.pathname} className="animate-fade-up">
          <Outlet />
        </div>
      </main>

      <nav
        aria-label="Primary"
        className="fixed inset-x-0 bottom-0 z-30 border-t border-slate-200 bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur"
      >
        <ul className="mx-auto flex max-w-3xl">
          {TABS.map(({ to, label, icon: Icon, end }) => (
            <li key={to} className="flex-1">
              <NavLink
                to={to}
                end={end}
                className={({ isActive }) =>
                  `relative flex flex-col items-center gap-0.5 py-2.5 text-[10px] font-semibold transition-colors ${
                    isActive ? 'text-navy-700' : 'text-slate-400 hover:text-slate-600'
                  }`
                }
              >
                {({ isActive }) => (
                  <>
                    <span className="relative">
                      <Icon size={20} aria-hidden="true" />
                      {isActive && (
                        <span className="absolute -top-1.5 left-1/2 h-1 w-1 -translate-x-1/2 rounded-full bg-saffron-500" aria-hidden="true" />
                      )}
                    </span>
                    {label}
                  </>
                )}
              </NavLink>
            </li>
          ))}
        </ul>
      </nav>
    </div>
  );
}
