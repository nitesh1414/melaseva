import { useState } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  FiArrowLeft, FiMapPin, FiUser, FiPhone, FiCamera, FiPlay, FiCheck,
  FiRepeat, FiXCircle, FiClock, FiAlertTriangle, FiImage,
} from 'react-icons/fi';
import api from '../services/api';
import { StatusBadge, PriorityPill, CardSkeleton, EmptyState } from '../components/ui';
import StageModal from '../components/StageModal';

/** Which of the four stage buttons the current status allows (mirrors server transitions). */
const ALLOWED = {
  START_WORK: ['ASSIGNED', 'REASSIGNED', 'REOPENED', 'ESCALATED'],
  COMPLETE: ['IN_PROGRESS'],
  REASSIGN: ['ASSIGNED', 'REASSIGNED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'],
  REJECT: ['ASSIGNED', 'REASSIGNED', 'IN_PROGRESS', 'REOPENED', 'ESCALATED'],
};

const ACTION_BUTTONS = [
  { action: 'START_WORK', label: 'Start work', icon: FiPlay, cls: 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/25' },
  { action: 'COMPLETE', label: 'Complete', icon: FiCheck, cls: 'bg-green-600 hover:bg-green-700 shadow-green-600/25' },
  { action: 'REASSIGN', label: 'Reassign', icon: FiRepeat, cls: 'bg-indigo-500 hover:bg-indigo-600 shadow-indigo-500/25' },
  { action: 'REJECT', label: 'Reject', icon: FiXCircle, cls: 'bg-red-500 hover:bg-red-600 shadow-red-500/25' },
];

export default function ComplaintDetailScreen() {
  const { id } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [stage, setStage] = useState(null);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['complaints', id],
    queryFn: () => api.get(`/complaints/${id}`).then((r) => r.data),
  });
  const c = data?.data;

  const done = () => queryClient.invalidateQueries({ queryKey: ['complaints'] });

  if (isLoading) {
    return (
      <div className="space-y-3">
        <CardSkeleton rows={4} />
        <CardSkeleton rows={2} />
      </div>
    );
  }
  if (isError || !c) {
    return (
      <EmptyState
        icon={FiAlertTriangle}
        title="Complaint not found"
        hint="It may have been removed, or the link is stale."
        action={<button onClick={() => navigate('/')} className="btn-ghost">Back to my work</button>}
      />
    );
  }

  const available = ACTION_BUTTONS.filter((b) => ALLOWED[b.action].includes(c.status));
  const history = [...(c.statusHistory || [])].sort(
    (a, b) => new Date(b.changedAt || b.createdAt || 0) - new Date(a.changedAt || a.createdAt || 0)
  );
  const workLog = [...(c.workLog || [])].sort(
    (a, b) => new Date(b.actedAt || 0) - new Date(a.actedAt || 0)
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex items-center gap-3 animate-fade-up">
        <button
          onClick={() => navigate(-1)}
          aria-label="Back"
          className="rounded-xl bg-white p-2.5 text-navy-700 shadow-sm ring-1 ring-slate-200 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
        >
          <FiArrowLeft size={18} />
        </button>
        <div className="min-w-0">
          <p className="font-mono text-sm font-bold text-navy-600">#{c.complaintId || c.complaintNumber}</p>
          <p className="line-clamp-1 text-xs text-slate-500">{c.category}</p>
        </div>
        <div className="ml-auto flex items-center gap-2">
          <PriorityPill priority={c.priority} />
          <StatusBadge status={c.status} />
        </div>
      </div>

      {/* Description */}
      <section className="card p-5 animate-fade-up" style={{ animationDelay: '40ms' }}>
        <p className="whitespace-pre-line text-sm leading-relaxed text-slate-700">{c.description}</p>
        <div className="mt-4 grid gap-2.5 border-t border-slate-100 pt-4 text-sm">
          {c.location?.address?.text && (
            <p className="flex items-start gap-2 text-slate-600">
              <FiMapPin className="mt-0.5 shrink-0 text-navy-500" size={15} aria-hidden="true" />
              {c.location.address.text}
            </p>
          )}
          {c.complainant?.name && (
            <p className="flex items-center gap-2 text-slate-600">
              <FiUser className="shrink-0 text-navy-500" size={15} aria-hidden="true" />
              {c.complainant.name}
            </p>
          )}
          {c.complainant?.mobile && (
            <a
              href={`tel:${c.complainant.mobile}`}
              className="flex items-center gap-2 font-medium text-navy-600 hover:underline"
            >
              <FiPhone className="shrink-0" size={15} aria-hidden="true" />
              {c.complainant.mobile}
            </a>
          )}
          {c.assignedTo?.name && (
            <p className="flex items-center gap-2 text-slate-600">
              <FiUser className="shrink-0 text-navy-500" size={15} aria-hidden="true" />
              Assigned to <strong>{c.assignedTo.name}</strong>
            </p>
          )}
        </div>
      </section>

      {/* Stage actions — only what the current status allows */}
      {available.length > 0 && (
        <section className="card p-4 animate-fade-up" style={{ animationDelay: '80ms' }} aria-label="Work actions">
          <p className="mb-3 text-xs font-bold uppercase tracking-wide text-slate-400">Record a stage</p>
          <div className="grid grid-cols-2 gap-3">
            {available.map(({ action, label, icon: Icon, cls }) => (
              <button
                key={action}
                onClick={() => setStage(action)}
                className={`flex items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-sm font-bold text-white shadow-md transition-all duration-200 hover:-translate-y-0.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500 focus-visible:ring-offset-2 ${cls}`}
              >
                <Icon size={17} aria-hidden="true" /> {label}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Resolution (if finished) */}
      {c.resolution?.resolvedAt && (
        <section className="card animate-fade-up border-green-200 bg-green-50/60 p-5" style={{ animationDelay: '100ms' }}>
          <p className="flex items-center gap-2 text-sm font-bold text-green-800">
            <FiCheck size={16} aria-hidden="true" /> Resolved{' '}
            <span className="font-medium text-green-700/80">
              {new Date(c.resolution.resolvedAt).toLocaleString()}
            </span>
          </p>
          {c.resolution.actionTaken && (
            <p className="mt-2 rounded-xl bg-white p-3 text-sm text-slate-700 ring-1 ring-green-200">
              {c.resolution.actionTaken}
            </p>
          )}
          {c.resolution.remarks && (
            <p className="mt-2 rounded-xl bg-white p-3 text-sm text-slate-700 ring-1 ring-green-200">
              {c.resolution.remarks}
            </p>
          )}
          {c.resolution.photograph && (
            <img
              src={c.resolution.photograph}
              alt="Resolution proof"
              className="mt-3 max-h-56 w-full rounded-xl object-cover ring-1 ring-green-200"
            />
          )}
        </section>
      )}

      {/* Evidence gallery */}
      {(c.attachments || []).length > 0 && (
        <section className="card p-4 animate-fade-up" style={{ animationDelay: '120ms' }}>
          <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
            <FiImage size={13} aria-hidden="true" /> Evidence ({c.attachments.length})
          </p>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {c.attachments.map((a, i) => (
              <a
                key={i}
                href={a.url}
                target="_blank"
                rel="noreferrer"
                className="h-24 w-24 shrink-0 overflow-hidden rounded-xl ring-1 ring-slate-200 transition hover:ring-navy-400"
              >
                <img src={a.url} alt={`Evidence ${i + 1}`} className="h-full w-full object-cover" loading="lazy" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Work log (stages with reasons + photos) */}
      {workLog.length > 0 && (
        <section className="card p-4 animate-fade-up" style={{ animationDelay: '140ms' }}>
          <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
            <FiCamera size={13} aria-hidden="true" /> Work log
          </p>
          <ul className="space-y-3">
            {workLog.map((entry, i) => (
              <li key={i} className="rounded-xl bg-slate-50 p-3.5 ring-1 ring-slate-100">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wide text-navy-700">
                    {String(entry.action || '').replace(/_/g, ' ')}
                  </span>
                  <span className="text-[11px] text-slate-400">
                    {entry.actedAt ? new Date(entry.actedAt).toLocaleString() : ''}
                  </span>
                </div>
                <p className="mt-1 text-sm text-slate-600">{entry.reason}</p>
                {entry.photos?.length > 0 && (
                  <div className="mt-2 flex gap-2">
                    {entry.photos.map((p, j) => (
                      <img
                        key={j}
                        src={p.url}
                        alt={`Stage evidence ${j + 1}`}
                        className="h-16 w-16 rounded-lg object-cover ring-1 ring-slate-200"
                        loading="lazy"
                      />
                    ))}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Status timeline */}
      <section className="card p-4 animate-fade-up" style={{ animationDelay: '160ms' }}>
        <p className="mb-3 flex items-center gap-1.5 text-xs font-bold uppercase tracking-wide text-slate-400">
          <FiClock size={13} aria-hidden="true" /> Timeline
        </p>
        <ol className="relative ml-2 space-y-4 border-l-2 border-slate-100 pl-4">
          {history.map((h, i) => (
            <li key={i} className="relative">
              <span
                className={`absolute -left-[23px] top-1 h-3 w-3 rounded-full ring-4 ring-white ${
                  i === 0 ? 'bg-saffron-500' : 'bg-navy-500'
                }`}
                aria-hidden="true"
              />
              <p className="text-sm font-bold text-slate-800">
                {String(h.status || '').replace(/_/g, ' ')}
                {h.fromStatus && (
                  <span className="font-normal text-slate-400"> · from {String(h.fromStatus).replace(/_/g, ' ')}</span>
                )}
              </p>
              {h.remarks && <p className="mt-0.5 text-sm text-slate-500">{h.remarks}</p>}
              <p className="mt-0.5 text-[11px] text-slate-400">
                {h.changedBy?.name ? `${h.changedBy.name} · ` : ''}
                {new Date(h.changedAt || h.createdAt || 0).toLocaleString()}
              </p>
            </li>
          ))}
        </ol>
      </section>

      <p className="pb-2 text-center text-[11px] text-slate-400">
        Registered {new Date(c.createdAt).toLocaleString()} ·{' '}
        <Link to="/" className="font-semibold text-navy-500 hover:underline">my work</Link>
      </p>

      <StageModal open={!!stage} action={stage} complaint={c} onClose={() => setStage(null)} onDone={done} />
    </div>
  );
}
