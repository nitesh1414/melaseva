import { useState, useRef, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiBell, FiCheck, FiClock, FiAlertCircle, FiCheckCircle, FiWifiOff, FiZap } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

/**
 * Bell + live unread badge + push opt-in.
 * The count refreshes whenever the realtime layer invalidates ['notifications'],
 * and a device-notification toggle lives here (permission is only requested
 * after this explicit gesture — browsers require that anyway).
 */
export default function NotificationBell() {
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  const panelRef = useRef(null);
  const queryClient = useQueryClient();
  const [pushState, setPushState] = useState(
    typeof Notification !== 'undefined' ? Notification.permission : 'unsupported'
  );

  const { data } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get('/masters/notifications', { params: { limit: 15, channel: 'IN_APP' } }).then((r) => r.data),
    enabled: !!user,
    refetchInterval: open ? 15_000 : false,
  });

  const list = data?.data || [];
  const unread = list.filter((n) => !n.read).length;

  const markRead = useMutation({
    mutationFn: (id) => api.put(`/masters/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
  });

  useEffect(() => {
    if (!open) return undefined;
    const onDoc = (e) => {
      if (panelRef.current && !panelRef.current.contains(e.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    return () => document.removeEventListener('mousedown', onDoc);
  }, [open]);

  const enablePush = async () => {
    try {
      const permission = await Notification.requestPermission();
      setPushState(permission);
      if (permission !== 'granted') {
        toast.error('Notifications blocked — allow them in your browser settings.');
        return;
      }
      const reg = await navigator.serviceWorker?.ready;
      if (!reg) return;
      const keyRes = await api.get('/notifications/public-key');
      const publicKey = keyRes.data?.data?.publicKey;
      if (!publicKey) {
        toast('Push is not configured on the server yet.', { icon: 'ℹ️' });
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(publicKey),
      });
      await api.post('/notifications/subscribe', {
        subscription: sub.toJSON(),
        origin: window.location.origin,
      });
      toast.success('Device notifications enabled');
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    } catch (err) {
      console.error(err);
      toast.error('Could not enable notifications');
    }
  };

  const iconFor = (type) => {
    switch (type) {
      case 'COMPLAINT_REGISTERED':
        return <FiAlertCircle className="text-blue-500" size={18} />;
      case 'COMPLAINT_RESOLVED':
      case 'COMPLAINT_CLOSED':
        return <FiCheckCircle className="text-green-500" size={18} />;
      case 'COMPLAINT_ASSIGNED':
        return <FiCheck className="text-emerald-500" size={18} />;
      case 'SLA_WARNING':
      case 'SLA_BREACH':
        return <FiClock className="text-orange-500" size={18} />;
      default:
        return <FiBell className="text-slate-500" size={18} />;
    }
  };

  return (
    <div className="relative" ref={panelRef}>
      <button
        onClick={() => setOpen((v) => !v)}
        aria-label={unread ? `Notifications, ${unread} unread` : 'Notifications'}
        aria-expanded={open}
        className="relative rounded-xl p-2.5 text-white/90 transition hover:bg-white/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      >
        <FiBell size={20} />
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-saffron-500 px-1 text-[10px] font-bold text-white ring-2 ring-navy-600">
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-40 mt-2 w-[min(360px,calc(100vw-24px))] animate-scale-in overflow-hidden rounded-2xl border border-slate-100 bg-white shadow-2xl">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
            <span className="text-sm font-bold text-navy-900">Notifications</span>
            {unread > 0 && (
              <button
                onClick={() => list.filter((n) => !n.read).forEach((n) => markRead.mutate(n._id))}
                className="text-xs font-semibold text-navy-600 hover:underline"
              >
                Mark all read
              </button>
            )}
          </div>

          <div className="max-h-[55vh] overflow-y-auto">
            {list.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-slate-400">You're all caught up 🎉</p>
            )}
            {list.map((n, i) => (
              <Link
                key={n._id}
                to={n.relatedComplaint ? `/complaint/${n.relatedComplaint}` : '#'}
                onClick={() => {
                  if (!n.read) markRead.mutate(n._id);
                  setOpen(false);
                }}
                className={`flex gap-3 px-4 py-3 transition hover:bg-slate-50 ${!n.read ? 'bg-navy-50/60' : ''} ${i > 0 ? 'border-t border-slate-50' : ''}`}
              >
                <span className="mt-0.5 shrink-0">{iconFor(n.type)}</span>
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold text-slate-800">{n.title}</span>
                  <span className="block text-xs text-slate-500">{n.message}</span>
                  <span className="mt-0.5 block text-[10px] uppercase tracking-wide text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </span>
                </span>
              </Link>
            ))}
          </div>

          {pushState !== 'granted' && pushState !== 'unsupported' && (
            <button
              onClick={enablePush}
              className="flex w-full items-center justify-center gap-2 border-t border-slate-100 bg-navy-50 px-4 py-3 text-xs font-bold text-navy-700 transition hover:bg-navy-100"
            >
              <FiZap size={14} aria-hidden="true" />
              {pushState === 'denied' ? 'Notifications blocked in browser' : 'Turn on device notifications'}
            </button>
          )}
          {pushState === 'unsupported' && (
            <p className="flex items-center justify-center gap-1.5 border-t border-slate-100 bg-slate-50 px-4 py-2.5 text-[11px] text-slate-400">
              <FiWifiOff size={12} aria-hidden="true" /> Device notifications unavailable here
            </p>
          )}
        </div>
      )}
    </div>
  );
}

/** VAPID public key → Uint8Array for pushManager.subscribe. */
export function urlBase64ToUint8Array(base64String) {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const raw = atob(base64);
  const output = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) output[i] = raw.charCodeAt(i);
  return output;
}
