import { useEffect, useRef, useState } from 'react';
import { FiX, FiCheck, FiRotateCcw, FiShield } from 'react-icons/fi';
// The universal access symbol — the recognised glyph for accessibility.
import { FaUniversalAccess } from 'react-icons/fa';
import { useAccessibility } from '../../contexts/AccessibilityContext';

const TEXT_STEPS = [
  { value: 100, label: 'Default', short: 'A' },
  { value: 112, label: 'Large', short: 'A+' },
  { value: 125, label: 'Larger', short: 'A++' },
  { value: 150, label: 'Largest', short: 'A+++' },
];

function Toggle({ id, label, description, checked, onChange }) {
  return (
    <div className="flex items-start justify-between gap-3 py-2.5">
      <div className="min-w-0">
        <label htmlFor={id} className="block text-sm font-medium text-ink-900 cursor-pointer">
          {label}
        </label>
        <p className="text-[11px] text-ink-500 mt-0.5 leading-snug">{description}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative flex-shrink-0 w-11 h-6 rounded-full transition-colors mt-0.5 ${checked ? 'bg-brand-600' : 'bg-slate-300'}`}
      >
        <span className="sr-only">{label}</span>
        <span
          aria-hidden="true"
          className={`absolute top-0.5 left-0.5 w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : 'translate-x-0'}`}
        />
      </button>
    </div>
  );
}

export default function AccessibilityToolbar() {
  const { preferences, setPreference, resetPreferences, isDefault } = useAccessibility();
  const [open, setOpen] = useState(false);
  const triggerRef = useRef(null);
  const panelRef = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    document.addEventListener('keydown', onKey);
    panelRef.current?.querySelector('button, [href], input')?.focus();
    return () => document.removeEventListener('keydown', onKey);
  }, [open]);

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls="a11y-panel"
        className="fixed bottom-5 right-5 z-40 flex items-center gap-2 rounded-full bg-brand-600 text-white pl-3.5 pr-4 py-3 shadow-lg hover:bg-brand-700 transition-all hover:scale-105 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-brand-500/40"
      >
        <FaUniversalAccess size={22} aria-hidden="true" />
        <span className="text-sm font-semibold hidden sm:inline">Accessibility</span>
        <span className="sr-only sm:hidden">Accessibility options</span>
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-40 bg-ink-900/20" onClick={() => setOpen(false)} aria-hidden="true" />
          <div
            id="a11y-panel"
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="a11y-panel-title"
            className="fixed bottom-24 right-5 z-50 w-[min(22rem,calc(100vw-2.5rem))] bg-white rounded-2xl shadow-2xl border border-slate-200 max-h-[75vh] overflow-y-auto animate-scale-in origin-bottom-right"
          >
            <div className="flex items-start justify-between gap-3 px-5 pt-5 pb-3 border-b border-slate-100">
              <div>
                <h2 id="a11y-panel-title" className="text-base font-bold text-ink-900">Accessibility</h2>
                <p className="text-[11px] text-ink-500 mt-0.5">Adjust how the panel looks and moves.</p>
              </div>
              <button
                type="button"
                onClick={() => { setOpen(false); triggerRef.current?.focus(); }}
                className="p-1.5 rounded-lg text-ink-500 hover:bg-slate-100"
              >
                <FiX size={18} aria-hidden="true" />
                <span className="sr-only">Close accessibility options</span>
              </button>
            </div>

            <div className="px-5 py-3">
              <fieldset className="py-2">
                <legend className="text-sm font-medium text-ink-900 mb-2">Text size</legend>
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Text size">
                  {TEXT_STEPS.map((step) => {
                    const active = preferences.textScale === step.value;
                    return (
                      <button
                        key={step.value}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => setPreference('textScale', step.value)}
                        className={`rounded-xl border px-2 py-2 text-center transition-all ${active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-slate-200 text-ink-700 hover:border-slate-300'}`}
                      >
                        <span className="block text-sm font-bold leading-none">{step.short}</span>
                        <span className="block text-[10px] mt-1">{step.value}%</span>
                        <span className="sr-only">{step.label}</span>
                      </button>
                    );
                  })}
                </div>
              </fieldset>

              <div className="divide-y divide-slate-100">
                <Toggle id="a11y-contrast" label="High contrast" description="Darker text and stronger borders (WCAG 1.4.6)" checked={preferences.highContrast} onChange={(v) => setPreference('highContrast', v)} />
                <Toggle id="a11y-motion" label="Reduce motion" description="Turn off animations and transitions (2.3.3)" checked={preferences.reduceMotion} onChange={(v) => setPreference('reduceMotion', v)} />
                <Toggle id="a11y-links" label="Underline links" description="A cue that does not rely on colour (1.4.1)" checked={preferences.underlineLinks} onChange={(v) => setPreference('underlineLinks', v)} />
                <Toggle id="a11y-readable" label="Readable spacing" description="Wider letter and line spacing for easier reading" checked={preferences.readableFont} onChange={(v) => setPreference('readableFont', v)} />
              </div>
            </div>

            <div className="px-5 pb-5 pt-1">
              <button
                type="button"
                onClick={resetPreferences}
                disabled={isDefault}
                className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-200 px-3 py-2.5 text-sm font-medium text-ink-700 hover:bg-slate-50 disabled:opacity-40 disabled:pointer-events-none"
              >
                <FiRotateCcw size={14} aria-hidden="true" />
                Reset to defaults
              </button>

              {isDefault && (
                <p className="flex items-start gap-1.5 mt-3 text-[11px] text-emerald-700">
                  <FiCheck size={13} className="mt-0.5 flex-shrink-0" aria-hidden="true" />
                  <span>Running the WCAG 2.1 AA baseline. Nothing needs adjusting to use this panel.</span>
                </p>
              )}

              <a
                href="/accessibility"
                className="mt-3 flex items-center justify-center gap-1.5 text-[11px] font-semibold text-brand-700 hover:underline"
              >
                <FiShield size={12} aria-hidden="true" />
                Accessibility statement &amp; conformance report
              </a>
            </div>
          </div>
        </>
      )}
    </>
  );
}
