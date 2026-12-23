import { Routes, Route, Navigate } from 'react-router-dom';
import { Toaster } from 'react-hot-toast';
import { useAuthStore } from './contexts/AuthContext';
import { RealtimeProvider } from './contexts/RealtimeContext';
import Layout from './components/layout/Layout';
import Login from './pages/auth/Login';
import Dashboard from './pages/admin/Dashboard';
import ControlRoom from './pages/control-room/ControlRoom';
import ComplaintList from './pages/admin/ComplaintList';
import ComplaintDetail from './pages/admin/ComplaintDetail';
import AssetList from './pages/admin/AssetList';
import AssetMap from './pages/admin/AssetMap';
import FacilityList from './pages/admin/FacilityList';
import UserList from './pages/admin/UserList';
import EventManagement from './pages/admin/EventManagement';
import QRCodeManagement from './pages/admin/QRCodeManagement';
import Reports from './pages/admin/Reports';
import Settings from './pages/admin/Settings';
import DepartmentCategory from './pages/admin/DepartmentCategory';
import MasterData from './pages/admin/MasterData';
import PublicComplaint from './pages/public/PublicComplaint';
import PublicMap from './pages/public/PublicMap';
import TrackComplaint from './pages/public/TrackComplaint';
import AssetView from './pages/public/AssetView';
import GisAssetMap from './pages/public/GisAssetMap';
import Feedback from './pages/public/Feedback';
import AccessibilityStatement from './pages/public/AccessibilityStatement';
import AccessibilityToolbar from './components/a11y/AccessibilityToolbar';

// Public shell: the conformance statement has to be readable without a login,
// but it should still look like the product rather than a bare page.
function PublicStatementShell() {
  return (
    <div className="min-h-screen bg-canvas">
      <a href="#main-content" className="skip-link">Skip to main content</a>
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-5 lg:px-7 py-3.5 flex items-center justify-between gap-4">
          <span className="text-sm font-bold text-ink-900">Mela Seva</span>
          <a href="/login" className="btn-secondary">Staff sign in</a>
        </div>
      </header>
      <main id="main-content" className="max-w-7xl mx-auto px-5 lg:px-7 py-6">
        <AccessibilityStatement level={1} />
      </main>
      <AccessibilityToolbar />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

function App() {
  return (
    <RealtimeProvider>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: '#363636',
            color: '#fff',
          },
        }}
      />
      <Routes>
        {/* Public Routes */}
        <Route path="/login" element={<Login />} />
        <Route path="/complaint/register" element={<PublicComplaint />} />
        <Route path="/complaint/track" element={<TrackComplaint />} />
        <Route path="/map" element={<PublicMap />} />
        <Route path="/asset/:code" element={<AssetView />} />
        <Route path="/gis-map" element={<GisAssetMap />} />
        <Route path="/feedback" element={<Feedback />} />
        <Route path="/accessibility" element={<PublicStatementShell />} />
        
        {/* Protected Routes */}
        <Route path="/" element={<ProtectedRoute><Layout /></ProtectedRoute>}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<Dashboard />} />
          <Route path="control-room" element={<ControlRoom />} />
          
          {/* Complaint Management */}
          <Route path="complaints" element={<ComplaintList />} />
          <Route path="complaints/:id" element={<ComplaintDetail />} />
          
          {/* Asset Management */}
          <Route path="assets" element={<AssetList />} />
          <Route path="assets/map" element={<AssetMap />} />
          
          {/* Facility Management */}
          <Route path="facilities" element={<FacilityList />} />
          
          {/* User Management */}
          <Route path="users" element={<UserList />} />
          
          {/* Event Management */}
          <Route path="events" element={<EventManagement />} />
          
          {/* Department & Category Management */}
          <Route path="departments" element={<DepartmentCategory />} />

          {/* Master Data (all select options) */}
          <Route path="masters" element={<MasterData />} />
          
          {/* QR Code Management */}
          <Route path="qr-codes" element={<QRCodeManagement />} />
          
          {/* Reports */}
          <Route path="reports" element={<Reports />} />

          {/* Branding & preferences */}
          <Route path="settings" element={<Settings />} />
        </Route>
        
        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </RealtimeProvider>
  );
}

export default App;
