import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { FiBell, FiCheck, FiClock, FiAlertCircle, FiCheckCircle, FiZap } from 'react-icons/fi';
import toast from 'react-hot-toast';
import api from '../services/api';
import { CardSkeleton, EmptyState } from '../components/ui';

/**
 * Full notification history with live refresh, mark-read, and the device
 * push opt-in (permission requested only after this tap).
 */
export default function AlertsScreen() {
  const queryClient = useQueryClient();

  const { data, isLoading, isError } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => api.get('/masters/notifications', { params: { limit: 50, channel: 'IN_APP' } }).then((r) => r.data),
    refetchInterval: 30_000,
  });

  const markRead = useMutation({
    mutationFn: (id) => api.put(`/masters/notifications/${id}/read`),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['notifications'] }),
    onError: () => toast.error('Could not mark as read'),
  });

  const list = data?.data || [];
  const unread = list.filter((n) => !n.read).length;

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

  const enablePush = async () => {
    try {
      const permission = await Notification.requestPermission();
      if (permission !== 'granted') {
        toast.error('Notifications blocked — allow them in your browser settings.');
        return;
      }
      const reg = await navigator.serviceWorker?.ready;
      const keyRes = await api.get('/notifications/public-key');
      const publicKey = keyRes.data?.data?.publicKey;
      if (!reg || !publicKey) {
        toast('Push is not configured on the server yet.', { icon: 'ℹ️' });
        return;
      }
      const sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: (() => {
          const padding = '='.repeat((4 - (publicKey.length % 4)) % 4);
          const base64 = (publicKey + padding).replace(/-/g, '+').replace(/_/g, '/');
          const raw = atob(base64);
          const out = new Uint8Array(raw.length);
          for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
          return out;
        })(),
      });
      await api.post('/notifications/subscribe', {
        subscription: sub.toJSON(),
        origin: window.location.origin,
      });
      toast.success('Device notifications enabled 🔔');
    } catch (err) {
      console.error(err);
      toast.error('Could not enable notifications');
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between animate-fade-up">
        <div>
          <h1 className="text-lg font-extrabold text-navy-900">Alerts</h1>
          <p className="text-xs text-slate-500">
            {unread > 0 ? `${unread} unread` : 'All caught up'}
          </p>
        </div>
        <button onClick={enablePush} className="btn-ghost px-3.5 py-2.5 text-xs">
          <FiZap size={15} aria-hidden="true" /> Enable device push
        </button>
      </div>

      {isLoading ? (
        <div className="space-y-3">
          <CardSkeleton rows={2} />
          <CardSkeleton rows={2} />
        </div>
      ) : isError ? (
        <EmptyState icon={FiBell} title="Couldn't load alerts" hint="Pull the page closed and reopen." />
      ) : list.length === 0 ? (
        <EmptyState
          icon={FiBell}
          title="No alerts yet"
          hint="New complaints and assignments appear here in real time."
        />
      ) : (
        <ul className="stagger space-y-2.5">
          {list.map((n) => {
            const inner = (
              <div
                className={`card flex gap-3 p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md ${
                  !n.read ? 'border-navy-200 bg-navy-50/50' : ''
                }`}
              >
                <span className="mt-0.5 shrink-0">{iconFor(n.type)}</span>
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-bold text-slate-800">{n.title}</p>
                  <p className="mt-0.5 text-sm text-slate-500">{n.message}</p>
                  <p className="mt-1.5 text-[10px] font-medium uppercase tracking-wide text-slate-400">
                    {new Date(n.createdAt).toLocaleString()}
                  </p>
                </div>
                {!n.read && (
                  <button
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      markRead.mutate(n._id);
                    }}
                    aria-label="Mark as read"
                    className="h-fit shrink-0 rounded-lg bg-navy-600 px-2.5 py-1.5 text-[10px] font-bold text-white transition hover:bg-navy-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
                  >
                    Mark read
                  </button>
                )}
              </div>
            );
            return (
              <li key={n._id}>
                {n.relatedComplaint ? (
                  <Link to={`/complaint/${n.relatedComplaint}`} className="block">
                    {inner}
                  </Link>
                ) : (
                  inner
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
