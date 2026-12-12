import { useState, useEffect, useRef } from 'react';
import useStripChartFocus from '../../hooks/useStripChartFocus';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import { complaintAPI } from '../../services/api';
import { useAuthStore } from '../../contexts/AuthContext';
import toast from 'react-hot-toast';
import { io } from 'socket.io-client';
import {
  FiAlertCircle, FiCheckCircle, FiClock,
  FiUsers, FiActivity, FiBarChart2, FiArrowRight,
} from 'react-icons/fi';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
} from 'recharts';
import PageHeader from '../../components/ui/PageHeader';
import StatCard from '../../components/ui/StatCard';
import { statusBadge, statusLabel, categoryMeta, timeAgo } from '../../utils/complaintMeta';

const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || import.meta.env.VITE_API_URL || '';

export default function Dashboard() {
  const user = useAuthStore((state) => state.user);
  const eventId = user?.event?._id || user?.event;
  const queryClient = useQueryClient();
  // "This week" by default: a mela dashboard that opens on an empty day looks
  // broken, and today is often just the quiet morning before gates open.
  const [dateRange, setDateRange] = useState('week');

  const getDateParams = (range) => {
    const now = new Date();
    const params = {};
    if (range === 'today') {
      params.startDate = now.toISOString().slice(0, 10);
      params.endDate = now.toISOString().slice(0, 10);
    } else if (range === 'yesterday') {
      const y = new Date(now - 86400000);
      params.startDate = y.toISOString().slice(0, 10);
      params.endDate = y.toISOString().slice(0, 10);
    } else if (range === 'week') {
      const weekAgo = new Date(now - 7 * 86400000);
      params.startDate = weekAgo.toISOString().slice(0, 10);
      params.endDate = now.toISOString().slice(0, 10);
    } else if (range === 'month') {
      const monthAgo = new Date(now - 30 * 86400000);
      params.startDate = monthAgo.toISOString().slice(0, 10);
      params.endDate = now.toISOString().slice(0, 10);
    }
    return params;
  };

  const { data: statsData, isLoading } = useQuery({
    queryKey: ['dashboard', eventId, dateRange],
    queryFn: () => complaintAPI.dashboard(eventId, getDateParams(dateRange)).then(res => res.data.data),
    enabled: !!eventId,
  });

  // Per-day arrivals. The dashboard aggregation only returns hourly buckets and
  // not every deployment supports $group/$hour, so the trend is built here from
  // the complaint list — one source of truth, works everywhere.
  const { data: recentComplaints = [] } = useQuery({
    queryKey: ['dashboard-trend', eventId, dateRange],
    queryFn: () => complaintAPI.list({ limit: 500, sort: '-createdAt', ...getDateParams(dateRange) })
      .then((res) => res.data.data || []),
    enabled: !!eventId,
  });

  // Newest five for the activity card. The list query already asks the API to
  // sort by -createdAt, so the head of the array is the latest activity.
  const latestFive = recentComplaints.slice(0, 5);

  // Socket for real-time updates
  useEffect(() => {
    const socket = io(SOCKET_URL || '/', { transports: ['websocket', 'polling'] });
    socket.on('connect', () => {
      if (eventId) socket.emit('join_event', eventId);
    });
    socket.on('notification', (data) => {
      // Show toast notification for new complaints
      if (data.type === 'NEW_COMPLAINT') {
        toast.success(`New Complaint: ${data.complaintNumber || 'Received'}`, {
          duration: 5000,
          icon: '🆕',
        });
      }
      // Invalidate dashboard and complaint queries to refresh data
      queryClient.invalidateQueries({ queryKey: ['dashboard', eventId] });
      queryClient.invalidateQueries({ queryKey: ['complaints', eventId] });
    });
    return () => socket.disconnect();
  }, [eventId, queryClient]);

  const stats = statsData?.summary || {};
  const deptStats = statsData?.departmentStats || [];
  const resolutionTime = statsData?.resolutionTime || {};
  const resolutionPercentage = statsData?.resolutionPercentage || 0;

  // Six headline figures — the rest of the numbers live in the charts.
  const kpiCards = [
    { label: 'Total complaints', value: stats.total || 0, icon: FiAlertCircle, tint: 'brand', to: '/complaints' },
    { label: 'In progress', value: stats.inProgress || 0, icon: FiActivity, tint: 'amber', to: '/complaints?status=IN_PROGRESS' },
    { label: 'Resolved', value: stats.resolved || 0, icon: FiCheckCircle, tint: 'emerald', to: '/complaints?status=RESOLVED' },
    { label: 'Overdue', value: stats.overdue || 0, icon: FiClock, tint: 'rose', to: '/complaints?overdue=true' },
    { label: 'Unassigned', value: stats.unassigned || 0, icon: FiUsers, tint: 'violet', to: '/complaints?unassigned=true' },
    { label: 'Closed', value: stats.closed || 0, icon: FiCheckCircle, tint: 'sky', to: '/complaints?status=CLOSED' },
  ];

  const pieData = [
    { name: 'New', value: stats.new || 0, color: '#38bdf8' },
    { name: 'Assigned', value: stats.assigned || 0, color: '#f59e0b' },
    { name: 'In Progress', value: stats.inProgress || 0, color: '#f97316' },
    { name: 'Resolved', value: stats.resolved || 0, color: '#10b981' },
    { name: 'Closed', value: stats.closed || 0, color: '#94a3b8' },
  ].filter((d) => d.value > 0);

  const pieRef = useRef(null);
  useStripChartFocus(pieRef);

  // Bucket keys come back as numbers from MongoDB. Some lightweight backends
  // echo the aggregation expression itself, and rendering that would put
  // "[object Object]" on the axis, so anything non-numeric is grouped under a
  // single "Today" label instead of lying about the hour.
  const hourlyData = (statsData?.hourlyTrend || []).map((h) => {
    const raw = h?._id;
    const hour = typeof raw === 'number' || /^\d{1,2}$/.test(String(raw))
      ? `${String(raw).padStart(2, '0')}:00`
      : 'All day';
    return { hour, complaints: Number(h?.count) || 0 };
  });

  // Daily series within the selected window (oldest → newest).
  const dailyData = (() => {
    const days = dateRange === 'today' || dateRange === 'yesterday' ? 1
      : dateRange === 'week' ? 7
      : dateRange === 'month' ? 30
      : 14; // "All" — show the recent fortnight
    const buckets = new Map();
    const start = new Date();
    start.setHours(0, 0, 0, 0);
    for (let i = days - 1; i >= 0; i -= 1) {
      const d = new Date(start.getTime() - i * 86400000);
      buckets.set(d.toISOString().slice(0, 10), 0);
    }
    recentComplaints.forEach((c) => {
      const key = String(c.createdAt || '').slice(0, 10);
      if (buckets.has(key)) buckets.set(key, buckets.get(key) + 1);
    });
    return [...buckets.entries()].map(([day, complaints]) => ({
      day: new Date(day).toLocaleDateString(undefined, { day: '2-digit', month: 'short' }),
      complaints,
    }));
  })();

  const useHourly = hourlyData.length > 1;
  const series = useHourly ? hourlyData : dailyData;
  const seriesKey = useHourly ? 'hour' : 'day';
  const peak = series.reduce((m, h) => (h.complaints > m ? h.complaints : m), 0);
  const total = stats.total || 0;

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="card card-pad">
              <div className="skeleton h-3 w-20" />
              <div className="skeleton h-7 w-14 mt-3" />
            </div>
          ))}
        </div>
        <div className="grid lg:grid-cols-3 gap-5 items-start">
          <div className="lg:col-span-2 card card-pad h-80 skeleton" />
          <div className="card card-pad h-80 skeleton" />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* ── Heading ─────────────────────────────────────────────── */}
      <PageHeader
        title={`Good ${greeting()}, ${user?.name?.split(' ')[0] || 'there'}`}
        subtitle="Here is how the mela is running right now."
        actions={
          <>
            <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1">
              {[['today', 'Today'], ['week', 'This week'], ['month', 'This month'], ['all', 'All']].map(([key, label]) => (
                <button
                  key={key}
                  onClick={() => setDateRange(key)}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-all duration-200 ${
                    dateRange === key ? 'bg-brand-600 text-white shadow-sm' : 'text-ink-400 hover:text-ink-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <Link to="/control-room" className="btn-primary">
              <FiActivity size={15} /> Open control room
            </Link>
          </>
        }
      />

      {/* ── KPI row ─────────────────────────────────────────────── */}
      <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4 stagger">
        {kpiCards.map((card) => (
          <StatCard
            key={card.label}
            label={card.label}
            value={card.value}
            icon={card.icon}
            tint={card.tint}
            to={card.to}
          />
        ))}
      </div>

      {/* ── Main grid: chart + right rail ───────────────────────── */}
      <div className="grid lg:grid-cols-3 gap-5 items-start">
        {/* Trend */}
        <div className="lg:col-span-2 space-y-5 min-w-0">
        {/* Left column: trend + activity */}
        <section className="card card-pad animate-fade-up" style={{ animationDelay: '80ms' }}>
          <div className="flex items-start justify-between mb-5">
            <div>
              <h2 className="panel-title">Complaint trend</h2>
              <p className="panel-sub mt-0.5">{useHourly ? 'Arrivals by hour' : 'Arrivals per day'}</p>
            </div>
            <div className="text-right">
              <p className="text-xl font-bold text-ink-900 tabular-nums">{total}</p>
              <p className="panel-sub">total</p>
            </div>
          </div>

          {series.some((d) => d.complaints > 0) ? (
            <ResponsiveContainer width="100%" height={260}>
              <AreaChart data={series} margin={{ top: 4, right: 8, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="rgb(var(--brand-500))" stopOpacity={0.28} />
                    <stop offset="100%" stopColor="rgb(var(--brand-500))" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 6" vertical={false} stroke="#eef1f4" />
                <XAxis dataKey={seriesKey} axisLine={false} tickLine={false} interval="preserveStartEnd" />
                <YAxis axisLine={false} tickLine={false} allowDecimals={false} />
                <Tooltip
                  contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }}
                  labelStyle={{ fontWeight: 600 }}
                />
                <Area
                  type="monotone"
                  dataKey="complaints"
                  name="Complaints"
                  stroke="rgb(var(--brand-600))"
                  strokeWidth={2.5}
                  fill="url(#trendFill)"
                  dot={false}
                  activeDot={{ r: 4, strokeWidth: 2, stroke: '#fff' }}
                />
              </AreaChart>
            </ResponsiveContainer>
          ) : (
            <EmptyChart label="No complaints in this period yet" />
          )}

          <div className="flex items-center gap-5 mt-3 pt-3 border-t border-slate-100 text-[11px] text-ink-400">
            <span>Peak {useHourly ? 'hour' : 'day'} <strong className="text-ink-700">{peak}</strong></span>
            <span>Arrivals <strong className="text-ink-700">{total}</strong></span>
            <span className="ml-auto flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-brand-600" /> Live
            </span>
          </div>

          {/* Compact status strip — fills the panel and answers "where is
              everything right now" without a second trip to the donut. */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mt-3">
            {[
              ['New', stats.new || 0, '#38bdf8'],
              ['Assigned', stats.assigned || 0, '#f59e0b'],
              ['In progress', stats.inProgress || 0, '#f97316'],
              ['Resolved', stats.resolved || 0, '#10b981'],
            ].map(([label, value, color]) => (
              <div key={label} className="rounded-xl bg-slate-50/80 px-3 py-2.5">
                <div className="flex items-center gap-1.5">
                  <span className="w-1.5 h-1.5 rounded-full flex-shrink-0" style={{ background: color }} />
                  <span className="text-[10px] font-medium text-ink-400 uppercase tracking-wide truncate">{label}</span>
                </div>
                <p className="text-lg font-bold text-ink-900 tabular-nums mt-0.5">{value}</p>
              </div>
            ))}
          </div>
        </section>

        {/* Latest activity — keeps the left column the same height as the rail
            and gives the dashboard a live-working feel. */}
        <section className="card animate-fade-up overflow-hidden" style={{ animationDelay: '120ms' }}>
          <div className="flex items-center justify-between gap-3 px-5 pt-5 pb-3">
            <div>
              <h2 className="panel-title">Latest activity</h2>
              <p className="panel-sub">Newest complaints coming in</p>
            </div>
            <Link
              to="/complaints"
              className="text-xs font-semibold text-brand-600 hover:text-brand-700 flex items-center gap-1 transition-colors"
            >
              View all <FiArrowRight size={13} />
            </Link>
          </div>
          <div className="divide-y divide-slate-100">
            {latestFive.length === 0 && (
              <p className="px-5 py-8 text-center text-xs text-ink-400">Nothing has come in yet.</p>
            )}
            {latestFive.map((c) => {
              const meta = categoryMeta(c.category);
              return (
                <Link
                  key={c._id}
                  to={`/complaints/${c._id}`}
                  className="flex items-center gap-3 px-5 py-3 hover:bg-brand-50/40 transition-colors group"
                >
                  <span
                    className="w-9 h-9 rounded-xl grid place-items-center flex-shrink-0"
                    style={{ background: `${meta.color}14`, color: meta.color }}
                  >
                    <meta.icon size={16} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold text-ink-900 truncate group-hover:text-brand-700 transition-colors">
                      {c.complaintNumber || meta.label}
                    </p>
                    <p className="text-[11px] text-ink-400 truncate">
                      {meta.label} · {c.department?.name || 'Unassigned'} · {c.location?.address || 'No address'}
                    </p>
                  </div>
                  <span className={`badge ${statusBadge(c.status)} flex-shrink-0`}>{statusLabel(c.status)}</span>
                  <span className="text-[11px] text-ink-400 flex-shrink-0 hidden sm:block tabular-nums">
                    {timeAgo(c.createdAt)}
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
        </div>

        {/* Right rail */}
        <div className="space-y-5">
          {/* Donut */}
          <section className="card card-pad animate-fade-up" style={{ animationDelay: '140ms' }}>
            <h2 className="panel-title">Status mix</h2>
            <p className="panel-sub mt-0.5 mb-3">Where complaints sit today</p>
            {pieData.length > 0 ? (
              <div className="relative" ref={pieRef} aria-hidden="true">
                <ResponsiveContainer width="100%" height={190}>
                  <PieChart tabIndex={-1}>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={78}
                      paddingAngle={3}
                      dataKey="value"
                      stroke="none"
                      rootTabIndex={-1}
                      isAnimationActive={false}
                    >
                      {pieData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={{ borderRadius: 12, border: '1px solid #e2e8f0', fontSize: 12 }} />
                  </PieChart>
                </ResponsiveContainer>
                <div className="absolute inset-0 grid place-items-center pointer-events-none">
                  <div className="text-center -mt-1">
                    <p className="text-2xl font-bold text-ink-900 tabular-nums">{total}</p>
                    <p className="text-[10px] text-ink-400 uppercase tracking-wide">total</p>
                  </div>
                </div>
              </div>
            ) : (
              <EmptyChart label="Nothing recorded yet" height={190} />
            )}
            <p className="sr-only">{total} complaints in total.</p>
            <ul className="mt-2 space-y-1.5">
              {pieData.map((d) => (
                <li key={d.name} className="flex items-center gap-2 text-xs">
                  <span className="w-2 h-2 rounded-full flex-shrink-0" style={{ background: d.color }} />
                  <span className="text-ink-500 flex-1 truncate">{d.name}</span>
                  <span className="font-semibold text-ink-900 tabular-nums">{d.value}</span>
                </li>
              ))}
            </ul>
          </section>

          {/* Resolution */}
          <section className="card card-pad animate-fade-up" style={{ animationDelay: '200ms' }}>
            <h2 className="panel-title">Resolution</h2>
            <p className="panel-sub mt-0.5 mb-3">How quickly work closes</p>

            <div className="flex items-end justify-between">
              <p className="text-3xl font-bold text-ink-900 tabular-nums">{resolutionPercentage}%</p>
              <p className="text-[11px] text-ink-400 mb-1">resolved</p>
            </div>
            <div className="h-2 rounded-full bg-slate-100 overflow-hidden mt-2">
              <div
                className="h-full rounded-full bg-gradient-to-r from-emerald-400 to-emerald-600 transition-[width] duration-700 ease-smooth"
                style={{ width: `${Math.min(resolutionPercentage, 100)}%` }}
              />
            </div>

            <dl className="grid grid-cols-3 gap-2 mt-4">
              {[
                ['Avg', resolutionTime.avgHours],
                ['Fastest', resolutionTime.minHours],
                ['Slowest', resolutionTime.maxHours],
              ].map(([label, v]) => (
                <div key={label} className="rounded-xl bg-slate-50 px-2.5 py-2">
                  <dt className="text-[10px] text-ink-400 uppercase tracking-wide">{label}</dt>
                  <dd className="text-sm font-bold text-ink-900 tabular-nums mt-0.5">
                    {(v ?? 0).toFixed(1)}<span className="text-[10px] font-medium text-ink-400 ml-0.5">h</span>
                  </dd>
                </div>
              ))}
            </dl>
          </section>

          {/* Needs attention */}
          <section className="card card-pad animate-fade-up" style={{ animationDelay: '260ms' }}>
            <h2 className="panel-title">Needs attention</h2>
            <p className="panel-sub mt-0.5 mb-3">Where to look first</p>
            <ul className="space-y-1.5">
              {[
                { label: 'Overdue past SLA', value: stats.overdue || 0, to: '/complaints?overdue=true', tone: 'rose' },
                { label: 'Not assigned yet', value: stats.unassigned || 0, to: '/complaints?unassigned=true', tone: 'amber' },
                { label: 'Escalated', value: stats.escalated || 0, to: '/complaints?status=ESCALATED', tone: 'violet' },
              ].map((row) => (
                <li key={row.label}>
                  <Link
                    to={row.to}
                    className="flex items-center gap-2 rounded-lg px-2.5 py-2 -mx-1 hover:bg-slate-50 transition-colors"
                  >
                    <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${row.tone === 'rose' ? 'bg-rose-500' : row.tone === 'amber' ? 'bg-amber-500' : 'bg-violet-500'}`} />
                    <span className="text-xs text-ink-500 flex-1">{row.label}</span>
                    <span className="text-xs font-bold text-ink-900 tabular-nums">{row.value}</span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
        </div>
      </div>


      {/* ── Departments ─────────────────────────────────────────── */}
      <section className="card card-pad animate-fade-up" style={{ animationDelay: '240ms' }}>
        <div className="flex items-start justify-between mb-4">
          <div>
            <h2 className="panel-title">Departments</h2>
            <p className="panel-sub mt-0.5">Load and performance by department</p>
          </div>
          <Link to="/reports" className="btn-ghost btn-sm">View reports →</Link>
        </div>

        {deptStats.length > 0 ? (
          <div className="grid lg:grid-cols-2 gap-x-8 gap-y-4">
            {deptStats.map((d) => {
              const name = d.department?.name || 'Unknown';
              const resolvedPct = d.total ? Math.round((d.resolved / d.total) * 100) : 0;
              return (
                <div key={name} className="group">
                  <div className="flex items-center justify-between text-xs mb-1.5">
                    <span className="font-semibold text-ink-700 truncate">{name}</span>
                    <span className="text-ink-400 tabular-nums flex-shrink-0 ml-2">
                      {d.resolved}/{d.total} resolved
                      {d.overdue > 0 && <span className="text-rose-600 font-semibold ml-1.5">{d.overdue} overdue</span>}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-brand-600 transition-all duration-700 ease-smooth group-hover:bg-brand-500"
                      style={{ width: `${resolvedPct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyChart label="No department activity yet" height={120} />
        )}
      </section>
    </div>
  );
}

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'morning';
  if (h < 17) return 'afternoon';
  return 'evening';
};

function EmptyChart({ label, height = 260 }) {
  return (
    <div className="grid place-items-center text-center" style={{ height }}>
      <div>
        <div className="mx-auto w-11 h-11 rounded-xl bg-slate-50 grid place-items-center mb-2">
          <FiBarChart2 size={18} className="text-slate-300" />
        </div>
        <p className="text-xs text-ink-400">{label}</p>
      </div>
    </div>
  );
}
