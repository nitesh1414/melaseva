import { useState } from 'react';
import { FiUser, FiLogOut, FiDownload, FiShield, FiMapPin, FiBell, FiCheck } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { InstallHelp } from '../components/InstallPrompt';

/**
 * Account + device: who is signed in, the install surface (the "save PWA on
 * my phone" help), device push opt-in, and sign out.
 */
export default function ProfileScreen() {
  const { user, logout } = useAuth();
  const [pushOn, setPushOn] = useState(
    typeof Notification !== 'undefined' && Notification.permission === 'granted'
  );

  const initials = (user?.name || '?')
    .split(' ')
    .map((w) => w[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const enablePush = async () => {
    if (pushOn) return;
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.error('Notifications are blocked — allow them in your browser settings first.');
        return;
      }
      const reg = await navigator.serviceWorker?.ready;
      const keyRes = await api.get('/notifications/public-key');
      const publicKey = keyRes.data?.data?.publicKey;
      if (!reg || !publicKey) {
        toast('Push is not configured on the server yet (VAPID keys missing).', { icon: 'ℹ️' });
        return;
      }
      const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
      const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
      const raw = atob(base64);
      const output = new Uint8Array(raw.length);
      for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: output,
      });
      await api.post('/notifications/subscribe', {
        subscription: sub.toJSON(),
        origin: window.location.origin,
      });
      setPushOn(true);
      toast.success('Device notifications enabled 🔔');
    } catch (err) {
      console.error(err);
      toast.error('Could not enable notifications');
    }
  };

  const rows = [
    { icon: FiUser, label: 'Name', value: user?.name },
    { icon: FiShield, label: 'Role', value: user?.role?.replace(/_/g, ' ') },
    { icon: FiMapPin, label: 'Login ID', value: user?.loginId || '—' },
    { icon: FiBell, label: 'Mobile', value: user?.mobile || '—' },
  ];

  return (
    <div className="space-y-4">
      <div className="card flex items-center gap-4 p-5 animate-fade-up">
        <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-navy-600 to-navy-700 text-lg font-black text-white shadow-lg shadow-navy-600/25">
          {initials}
        </span>
        <div className="min-w-0">
          <p className="truncate text-base font-extrabold text-navy-900">{user?.name}</p>
          <p className="text-xs font-semibold uppercase tracking-wide text-saffron-600">
            {user?.role?.replace(/_/g, ' ')}
          </p>
        </div>
      </div>

      <section className="card divide-y divide-slate-50 animate-fade-up" style={{ animationDelay: '50ms' }} aria-label="Account details">
        {rows.map(({ icon: Icon, label, value }) => (
          <div key={label} className="flex items-center gap-3 px-5 py-3.5">
            <Icon size={16} className="text-navy-500" aria-hidden="true" />
            <span className="text-sm font-medium text-slate-500">{label}</span>
            <span className="ml-auto truncate text-sm font-bold text-slate-800">{value}</span>
          </div>
        ))}
      </section>

      <section className="card p-5 animate-fade-up" style={{ animationDelay: '100ms' }}>
        <p className="mb-1 flex items-center gap-2 text-sm font-extrabold text-navy-900">
          <FiDownload size={16} aria-hidden="true" /> Save app on this device
        </p>
        <p className="mb-3 text-xs text-slate-500">
          Install for full-screen use, a home-screen icon and offline access.
        </p>
        <InstallHelp />
      </section>

      <section className="card animate-fade-up p-5" style={{ animationDelay: '120ms' }}>
        <p className="mb-1 flex items-center gap-2 text-sm font-extrabold text-navy-900">
          <FiBell size={16} aria-hidden="true" /> Device notifications
        </p>
        <p className="mb-3 text-xs text-slate-500">
          Get a push the moment a complaint is raised — even with the app closed.
        </p>
        {pushOn ? (
          <p className="flex items-center gap-2 text-sm font-bold text-green-700">
            <FiCheck size={16} aria-hidden="true" /> Enabled on this device
          </p>
        ) : (
          <button onClick={enablePush} className="btn-primary w-full">
            <FiBell size={16} aria-hidden="true" /> Turn on device notifications
          </button>
        )}
      </section>

      <button
        onClick={logout}
        className="flex w-full items-center justify-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3.5 text-sm font-bold text-red-600 transition hover:bg-red-100 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-500 animate-fade-up"
        style={{ animationDelay: '150ms' }}
      >
        <FiLogOut size={17} aria-hidden="true" /> Sign out
      </button>

      <p className="pb-2 text-center text-[11px] text-slate-400">Mela Seva Staff · PWA v1.0</p>
    </div>
  );
}
