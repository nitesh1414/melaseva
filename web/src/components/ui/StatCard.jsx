import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { FiArrowUpRight, FiArrowDownRight } from 'react-icons/fi';

/**
 * KPI card in the Growly style: a soft tinted icon chip, the figure, a caption
 * and an optional delta. Figures animate up from zero the first time they
 * appear, which makes the dashboard feel alive without being distracting.
 */
export default function StatCard({
  label,
  value,
  icon: Icon,
  tint = 'brand',
  hint,
  delta,
  to,
  delay = 0,
}) {
  const display = useAnimatedNumber(value);
  const Wrapper = to ? Link : 'div';

  const tints = {
    brand: 'bg-brand-50 text-brand-600 ring-brand-500/15',
    emerald: 'bg-emerald-50 text-emerald-600 ring-emerald-500/15',
    amber: 'bg-amber-50 text-amber-600 ring-amber-500/15',
    rose: 'bg-rose-50 text-rose-600 ring-rose-500/15',
    violet: 'bg-violet-50 text-violet-600 ring-violet-500/15',
    sky: 'bg-sky-50 text-sky-600 ring-sky-500/15',
  };

  return (
    <Wrapper
      {...(to ? { to } : {})}
      className={`card card-pad card-hover animate-fade-up ${to ? 'cursor-pointer' : ''}`}
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="panel-sub font-medium truncate">{label}</p>
          <p className="mt-2 text-[26px] leading-none font-bold tracking-tight text-ink-900 tabular-nums">
            {display.toLocaleString()}
          </p>
          {hint && <p className="mt-1.5 text-[11px] text-ink-400">{hint}</p>}
        </div>
        {Icon && (
          <span className={`grid place-items-center w-10 h-10 rounded-xl ring-1 ring-inset flex-shrink-0 ${tints[tint] || tints.brand}`}>
            <Icon size={18} />
          </span>
        )}
      </div>

      {delta != null && (
        <div className="mt-3 flex items-center gap-1 text-[11px] font-semibold">
          {delta >= 0 ? (
            <span className="flex items-center gap-0.5 text-emerald-600">
              <FiArrowUpRight size={13} /> {Math.abs(delta)}%
            </span>
          ) : (
            <span className="flex items-center gap-0.5 text-rose-600">
              <FiArrowDownRight size={13} /> {Math.abs(delta)}%
            </span>
          )}
          <span className="text-ink-400 font-normal">vs previous period</span>
        </div>
      )}
    </Wrapper>
  );
}

/** Count up to `target` once, honouring reduced-motion. */
function useAnimatedNumber(target) {
  const numeric = typeof target === 'number' && Number.isFinite(target);
  const [value, setValue] = useState(numeric ? 0 : target);
  const started = useRef(false);

  useEffect(() => {
    if (!numeric) { setValue(target); return; }
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce || started.current) { setValue(target); return; }
    started.current = true;

    const duration = 700;
    const start = performance.now();
    let frame;
    const tick = (now) => {
      const t = Math.min((now - start) / duration, 1);
      // easeOutCubic
      const eased = 1 - Math.pow(1 - t, 3);
      setValue(Math.round(target * eased));
      if (t < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [target, numeric]);

  return numeric ? value : (value ?? 0);
}
