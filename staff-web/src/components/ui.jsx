import { useEffect } from 'react';
import { FiX } from 'react-icons/fi';

export const STATUS_STYLES = {
  NEW: 'bg-blue-50 text-blue-700 ring-blue-200',
  RECEIVED: 'bg-violet-50 text-violet-700 ring-violet-200',
  VERIFICATION: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  ASSIGNED: 'bg-amber-50 text-amber-700 ring-amber-200',
  IN_PROGRESS: 'bg-orange-50 text-orange-700 ring-orange-200',
  REOPENED: 'bg-violet-50 text-violet-700 ring-violet-200',
  ESCALATED: 'bg-red-50 text-red-700 ring-red-200',
  RESOLVED: 'bg-green-50 text-green-700 ring-green-200',
  CLOSED: 'bg-slate-100 text-slate-600 ring-slate-200',
  REJECTED: 'bg-red-50 text-red-700 ring-red-200',
  DUPLICATE: 'bg-slate-100 text-slate-600 ring-slate-200',
  INVALID: 'bg-slate-100 text-slate-600 ring-slate-200',
  REASSIGNED: 'bg-violet-50 text-violet-700 ring-violet-200',
};

export function StatusBadge({ status, className = '' }) {
  const style = STATUS_STYLES[status] || STATUS_STYLES.NEW;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold ring-1 ring-inset ${style} ${className}`}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current opacity-70" aria-hidden="true" />
      {String(status || 'NEW').replace(/_/g, ' ')}
    </span>
  );
}

export function PriorityPill({ priority }) {
  const p = String(priority || 'MEDIUM').toUpperCase();
  const tone =
    p === 'CRITICAL' || p === 'HIGH'
      ? 'text-red-700 bg-red-50'
      : p === 'LOW'
        ? 'text-slate-600 bg-slate-100'
        : 'text-amber-700 bg-amber-50';
  return (
    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide ${tone}`}>
      {p}
    </span>
  );
}

/** Bottom sheet / dialog with an entrance animation and Escape handling. */
export function Modal({ open, onClose, title, children, footer }) {
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-navy-900/50 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div className="relative w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-3xl sm:rounded-3xl bg-white shadow-2xl animate-slide-up sm:animate-scale-in">
        <div className="sticky top-0 z-10 flex items-center justify-between border-b border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">
          <h2 className="text-base font-bold text-navy-900">{title}</h2>
          <button
            onClick={onClose}
            aria-label="Close"
            className="rounded-lg p-2 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
          >
            <FiX size={18} />
          </button>
        </div>
        <div className="px-5 py-4">{children}</div>
        {footer && <div className="sticky bottom-0 border-t border-slate-100 bg-white/95 px-5 py-4 backdrop-blur">{footer}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, hint, action }) {
  return (
    <div className="card flex flex-col items-center justify-center px-6 py-12 text-center animate-fade-up">
      {Icon && (
        <span className="mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-navy-50 text-navy-600">
          <Icon size={26} aria-hidden="true" />
        </span>
      )}
      <p className="font-bold text-navy-900">{title}</p>
      {hint && <p className="mt-1 max-w-xs text-sm text-slate-500">{hint}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function CardSkeleton({ rows = 3 }) {
  return (
    <div className="card space-y-3 p-4" aria-hidden="true">
      <div className="skeleton h-4 w-1/3" />
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton h-3" style={{ width: `${90 - i * 15}%` }} />
      ))}
    </div>
  );
}
