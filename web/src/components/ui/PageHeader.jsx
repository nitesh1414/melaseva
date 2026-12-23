import { Link } from 'react-router-dom';
import { FiChevronRight } from 'react-icons/fi';

/**
 * Consistent page heading: optional breadcrumb, title, subtitle and an actions
 * slot on the right. Every admin page uses this so the rhythm never drifts.
 *
 * <PageHeader title="Complaints" subtitle="…" actions={<button/>} />
 */
export default function PageHeader({
  title,
  subtitle,
  actions,
  breadcrumb = [],
  children,
  // Inside the panel the Layout owns the page's single h1, so the visible
  // title is an h2. Standalone pages (public statement) pass level={1}.
  level = 2,
}) {
  const Heading = level === 1 ? 'h1' : 'h2';
  return (
    <div className="mb-6 animate-fade-up">
      {breadcrumb.length > 0 && (
        <nav className="flex items-center gap-1.5 text-xs text-ink-400 mb-2" aria-label="Breadcrumb">
          {breadcrumb.map((crumb, i) => (
            <span key={`${crumb.label}-${i}`} className="flex items-center gap-1.5">
              {i > 0 && <FiChevronRight size={12} className="text-slate-300" />}
              {crumb.to ? (
                <Link to={crumb.to} className="hover:text-brand-600 transition-colors">{crumb.label}</Link>
              ) : (
                <span className="text-ink-500 font-medium">{crumb.label}</span>
              )}
            </span>
          ))}
        </nav>
      )}

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <Heading className="text-[22px] font-bold tracking-tight text-ink-900 leading-tight">{title}</Heading>
          {subtitle && <p className="text-sm text-ink-400 mt-1">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 flex-shrink-0">{actions}</div>}
      </div>

      {children}
    </div>
  );
}
