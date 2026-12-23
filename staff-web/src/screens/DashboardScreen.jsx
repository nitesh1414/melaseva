import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FiRefreshCw, FiBriefcase, FiCheckCircle, FiInbox, FiAlertTriangle } from 'react-icons/fi';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { StatusBadge, PriorityPill, CardSkeleton, EmptyState } from '../components/ui';
import { InstallCard } from '../components/InstallPrompt';

/**
 * The officer's home: two queues exactly like the native app —
 * "My work" (ASSIGNED / IN_PROGRESS / REOPENED / ESCALATED so starting work
 * never makes a card vanish) and "Done" (RESOLVED / CLOSED / REJECTED /
 * REASSIGNED). Cards stagger in; the realtime layer refreshes the list the
 * moment a notification lands.
 */
export default function DashboardScreen() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState('work');
  const [refreshing, setRefreshing] = useState(false);

  const query = filter === 'done'
    ? 'status=RESOLVED,CLOSED,REJECTED,REASSIGNED&limit=50'
    : 'status=ASSIGNED,IN_PROGRESS,REOPENED,ESCALATED&limit=50';

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['complaints', 'staff', filter],
    queryFn: () => api.get(`/complaints?${query}`).then((r) => r.data),
  });

  const complaints = data?.data || [];

  const stats = useQuery({
    queryKey: ['complaints', 'staff', 'stats'],
    queryFn: async () => {
      const [mine, done] = await Promise.all([
        api.get('/complaints?status=ASSIGNED,IN_PROGRESS,REOPENED,ESCALATED&limit=1').then((r) => r.data),
        api.get('/complaints?status=RESOLVED,CLOSED&limit=1').then((r) => r.data),
      ]);
      return { open: mine?.pagination?.totalItems ?? null, done: done?.pagination?.totalItems ?? null };
    },
  });

  const refresh = async () => {
    setRefreshing(true);
    await Promise.all([refetch(), queryClient.invalidateQueries({ queryKey: ['complaints', 'staff', 'stats'] })]);
    setRefreshing(false);
  };

  const firstName = user?.name?.split(' ')[0] || 'there';

  return (
    <div className="space-y-4">
      {/* Greeting + live stats */}
      <div className="card overflow-hidden border-0 bg-gradient-to-br from-navy-700 to-navy-600 p-5 text-white animate-fade-up">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm font-medium text-white/70">Good to see you,</p>
            <h1 className="text-xl font-extrabold tracking-tight">{firstName} 👋</h1>
          </div>
          <button
            onClick={refresh}
            aria-label="Refresh work queue"
            className="rounded-xl bg-white/10 p-2.5 transition hover:bg-white/20 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white/60"
          >
            <FiRefreshCw size={17} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
          </button>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-3">
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/60">Open with me</p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums">{stats.data?.open ?? '—'}</p>
          </div>
          <div className="rounded-xl bg-white/10 p-3 backdrop-blur">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-white/60">Completed</p>
            <p className="mt-0.5 text-2xl font-extrabold tabular-nums">{stats.data?.done ?? '—'}</p>
          </div>
        </div>
      </div>

      <InstallCard compact />

      {/* Queue switch */}
      <div className="flex gap-2 animate-fade-up" style={{ animationDelay: '60ms' }} role="tablist" aria-label="Work queues">
        {[
          { id: 'work', label: 'My work', icon: FiBriefcase },
          { id: 'done', label: 'Done', icon: FiCheckCircle },
        ].map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            role="tab"
            aria-selected={filter === id}
            onClick={() => setFilter(id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-bold transition-all duration-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 ${
              filter === id
                ? 'bg-navy-600 text-white shadow-md shadow-navy-600/25 -translate-y-0.5'
                : 'bg-white text-slate-500 border border-slate-200 hover:bg-slate-50'
            }`}
          >
            <Icon size={16} aria-hidden="true" /> {label}
          </button>
        ))}
      </div>

      {/* Queue */}
      {isLoading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : isError ? (
        <EmptyState
          icon={FiAlertTriangle}
          title="Couldn't load your queue"
          hint="Check your connection and pull to refresh."
          action={
            <button onClick={refresh} className="btn-ghost">
              <FiRefreshCw size={15} aria-hidden="true" /> Try again
            </button>
          }
        />
      ) : complaints.length === 0 ? (
        <EmptyState
          icon={FiInbox}
          title={filter === 'work' ? 'No open work — enjoy the calm 🌤' : 'Nothing completed yet'}
          hint={filter === 'work' ? 'New assignments appear here the moment they arrive.' : 'Complaints you finish will be listed here.'}
        />
      ) : (
        <ul className="stagger space-y-3">
          {complaints.map((c) => (
            <li key={c._id}>
              <Link
                to={`/complaint/${c._id}`}
                className="card block p-4 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-md hover:border-navy-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-xs font-bold text-navy-600">
                    #{c.complaintId || c.complaintNumber}
                  </span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="mt-2 line-clamp-1 text-sm font-bold text-slate-800">{c.category || 'Complaint'}</p>
                <p className="mt-0.5 line-clamp-2 text-sm text-slate-500">{c.description}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-slate-400">
                  <span>{new Date(c.createdAt).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</span>
                  <PriorityPill priority={c.priority} />
                  {c.workLog?.length > 0 && (
                    <span className="font-medium">{c.workLog.length} log{c.workLog.length > 1 ? 's' : ''}</span>
                  )}
                  {c.location?.address?.text && (
                    <span className="line-clamp-1 max-w-[45%] truncate">{c.location.address.text}</span>
                  )}
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
