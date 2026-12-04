import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '../../contexts/AuthContext';
import { useTranslation as useGoogleTranslation } from '../../contexts/TranslationContext';
import { useState, useEffect } from 'react';
import {
  FiHome, FiAlertCircle, FiMap, FiUsers, FiSettings, FiMenu, FiX,
  FiLogOut, FiGrid, FiMapPin, FiBarChart2, FiBox, FiBell,
  FiChevronLeft, FiChevronRight, FiBriefcase, FiDatabase
} from 'react-icons/fi';
import NotificationPanel from '../NotificationPanel';
import GoogleTranslator from '../GoogleTranslator';

const navigation = [
  { name: 'dashboard', path: '/dashboard', icon: FiHome },
  { name: 'controlRoom', path: '/control-room', icon: FiGrid },
  { name: 'complaints', path: '/complaints', icon: FiAlertCircle },
  { name: 'assets', path: '/assets', icon: FiMapPin },
  { name: 'assetsMap', path: '/assets/map', icon: FiMap },
  { name: 'facilities', path: '/facilities', icon: FiMapPin },
  { name: 'users', path: '/users', icon: FiUsers },
  { name: 'departments', path: '/departments', icon: FiBriefcase },
  { name: 'events', path: '/events', icon: FiSettings },
  { name: 'masters', path: '/masters', icon: FiDatabase },
  { name: 'qrCodes', path: '/qr-codes', icon: FiBox },
  { name: 'reports', path: '/reports', icon: FiBarChart2 },
];

const navLabels = {
  dashboard: 'Dashboard',
  controlRoom: 'Control Room',
  complaints: 'Complaints',
  assets: 'Assets',
  assetsMap: 'Asset Map',
  facilities: 'Facilities',
  users: 'Users',
  departments: 'Departments',
  events: 'Events',
  masters: 'Master Data',
  qrCodes: 'QR Codes',
  reports: 'Reports',
};

export default function Layout() {
  const { t: i18nT, i18n } = useTranslation();
  const { t, currentLanguage } = useGoogleTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    return localStorage.getItem('sidebarCollapsed') === 'true';
  });
  const [showNotifications, setShowNotifications] = useState(false);

  // Use translated labels if available, otherwise fallback to English
  const getNavLabel = (key) => {
    const translated = t(key);
    return translated !== key ? translated : navLabels[key];
  };

  useEffect(() => {
    localStorage.setItem('sidebarCollapsed', collapsed);
  }, [collapsed]);

  const handleLogout = async () => {
    await logout();
    navigate('/login');
  };

  const toggleLanguage = () => {
    const newLang = i18n.language === 'en' ? 'hi' : 'en';
    i18n.changeLanguage(newLang);
    localStorage.setItem('language', newLang);
  };

  const toggleCollapse = () => setCollapsed(prev => !prev);

  const sidebarWidth = collapsed ? 'w-16' : 'w-64';
  const mainMargin = collapsed ? 'lg:pl-16' : 'lg:pl-64';

  return (
    <div className="min-h-screen bg-gray-100">
      {/* Mobile sidebar backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-gray-600 bg-opacity-75 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-50 ${sidebarWidth} bg-primary-800 transform transition-all duration-300 ease-in-out lg:translate-x-0 ${mobileOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {/* Header */}
        <div className={`flex items-center h-16 px-3 bg-primary-900 ${collapsed ? 'justify-center' : 'justify-between'}`}>
          {!collapsed && (
            <Link to="/dashboard" className="flex items-center overflow-hidden">
              <div className="w-8 h-8 bg-saffron-500 rounded-lg flex items-center justify-center flex-shrink-0">
                <span className="text-white font-bold text-sm">MS</span>
              </div>
              <span className="ml-2 text-white font-semibold text-lg whitespace-nowrap">Mela Seva</span>
            </Link>
          )}
          {collapsed && (
            <Link to="/dashboard" className="flex items-center justify-center">
              <div className="w-8 h-8 bg-saffron-500 rounded-lg flex items-center justify-center">
                <span className="text-white font-bold text-sm">MS</span>
              </div>
            </Link>
          )}
          {/* Mobile close */}
          <button
            onClick={() => setMobileOpen(false)}
            className="lg:hidden text-white"
          >
            <FiX size={24} />
          </button>
        </div>

        {/* Collapse toggle — desktop only */}
        <button
          onClick={toggleCollapse}
          className="hidden lg:flex absolute -right-3 top-20 w-6 h-6 bg-primary-700 hover:bg-primary-600 text-white rounded-full items-center justify-center shadow-md z-50 transition-colors"
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          {collapsed ? <FiChevronRight size={14} /> : <FiChevronLeft size={14} />}
        </button>

        {/* Nav items */}
        <nav className="mt-5 px-2 space-y-1">
          {navigation.map((item) => {
            const Icon = item.icon;
            const isActive = location.pathname === item.path || location.pathname.startsWith(item.path + '/');
            return (
              <Link
                key={item.name}
                to={item.path}
                onClick={() => setMobileOpen(false)}
                title={collapsed ? getNavLabel(item.name) : undefined}
                className={`flex items-center rounded-lg text-sm font-medium transition-colors ${
                  collapsed ? 'justify-center px-2 py-3' : 'px-3 py-2'
                } ${
                  isActive
                    ? 'bg-primary-700 text-white'
                    : 'text-primary-100 hover:bg-primary-700 hover:text-white'
                }`}
              >
                <Icon className={`${collapsed ? 'h-6 w-6' : 'h-5 w-5 mr-3'} flex-shrink-0`} />
                {!collapsed && <span className="whitespace-nowrap">{getNavLabel(item.name)}</span>}
              </Link>
            );
          })}
        </nav>

        {/* Bottom user section */}
        <div className={`absolute bottom-0 left-0 right-0 ${collapsed ? 'p-2' : 'p-4'}`}>
          {collapsed ? (
            <div className="flex justify-center">
              <div className="w-9 h-9 bg-primary-600 rounded-full flex items-center justify-center" title={user?.name}>
                <span className="text-white font-medium text-sm">
                  {user?.name?.charAt(0) || 'U'}
                </span>
              </div>
            </div>
          ) : (
            <div className="flex items-center">
              <div className="w-10 h-10 bg-primary-600 rounded-full flex items-center justify-center">
                <span className="text-white font-medium">
                  {user?.name?.charAt(0) || 'U'}
                </span>
              </div>
              <div className="ml-3 overflow-hidden">
                <p className="text-sm font-medium text-white truncate">{user?.name}</p>
                <p className="text-xs text-primary-200">{user?.role?.replace(/_/g, ' ')}</p>
              </div>
            </div>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <div className={`${mainMargin} transition-all duration-300`}>
        {/* Top bar */}
        <header className="sticky top-0 z-30 bg-white shadow-sm">
          <div className="flex items-center justify-between h-16 px-4">
            <div className="flex items-center">
              {/* Mobile hamburger */}
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden text-gray-500 hover:text-gray-700"
              >
                <FiMenu size={24} />
              </button>

              {/* Desktop collapse toggle (in top bar too) */}
              <button
                onClick={toggleCollapse}
                className="hidden lg:flex items-center text-gray-500 hover:text-gray-700 mr-3"
                title={collapsed ? 'Show sidebar' : 'Hide sidebar'}
              >
                <FiMenu size={20} />
              </button>

              <div className="ml-2 lg:ml-0">
                <h1 className="text-lg font-semibold text-gray-800">
                  {getNavLabel(navigation.find(n => location.pathname.startsWith(n.path))?.name) || 'Mela Seva'}
                </h1>
              </div>
            </div>

            <div className="flex items-center space-x-4">
              {/* Language button */}
              <button
                onClick={toggleLanguage}
                className="px-3 py-1.5 text-sm text-gray-600 hover:text-gray-800 bg-gray-100 hover:bg-gray-200 rounded-lg transition-colors"
                title={i18n.language === 'en' ? 'Switch to Hindi' : 'Switch to English'}
              >
                {i18n.language === 'en' ? 'हिन्दी' : 'English'}
              </button>

              {/* Google Translator */}
              <GoogleTranslator />

              {/* Notification bell */}
              <button 
                onClick={() => setShowNotifications(!showNotifications)}
                className="relative text-gray-500 hover:text-gray-700"
              >
                <FiBell size={20} />
                <span className="absolute -top-1 -right-1 w-4 h-4 bg-red-500 rounded-full text-white text-xs flex items-center justify-center">
                  3
                </span>
              </button>

              {/* User details */}
              <div className="flex items-center space-x-3">
                <div className="w-9 h-9 bg-primary-600 rounded-full flex items-center justify-center">
                  <span className="text-white font-medium text-sm">
                    {user?.name?.charAt(0) || 'U'}
                  </span>
                </div>
                <div className="hidden md:block">
                  <p className="text-sm font-medium text-gray-800">{user?.name}</p>
                  <p className="text-xs text-gray-500">{user?.role?.replace(/_/g, ' ')}</p>
                </div>
              </div>

              {/* Logout button */}
              <button
                onClick={handleLogout}
                className="p-2 text-gray-500 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                title="Logout"
              >
                <FiLogOut size={20} />
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="p-4 lg:p-6">
          <Outlet />
        </main>
      </div>

      <NotificationPanel 
        isOpen={showNotifications} 
        onClose={() => setShowNotifications(false)} 
      />
    </div>
  );
}
