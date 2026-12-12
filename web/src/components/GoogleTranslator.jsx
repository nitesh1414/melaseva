import { useState, useEffect, useRef } from 'react';
import { FiGlobe, FiCheck, FiSearch } from 'react-icons/fi';
import { useGoogleTranslate } from '../hooks/useGoogleTranslate';

/**
 * Language picker backed by the Google Website Translator widget.
 *
 * There is no "switch to Hindi / English" toggle any more — one menu, any
 * supported language, persisted across reloads. The widget translates the page
 * in place and keeps text nodes intact, so React re-renders stay translated.
 */

const LANGUAGES = [
  { code: 'en', nativeName: 'English', name: 'English' },
  { code: 'hi', nativeName: 'हिन्दी', name: 'Hindi' },
  { code: 'mr', nativeName: 'मराठी', name: 'Marathi' },
  { code: 'gu', nativeName: 'ગુજરાતી', name: 'Gujarati' },
  { code: 'bn', nativeName: 'বাংলা', name: 'Bengali' },
  { code: 'ta', nativeName: 'தமிழ்', name: 'Tamil' },
  { code: 'te', nativeName: 'తెలుగు', name: 'Telugu' },
  { code: 'kn', nativeName: 'ಕನ್ನಡ', name: 'Kannada' },
  { code: 'ml', nativeName: 'മലയാളം', name: 'Malayalam' },
  { code: 'pa', nativeName: 'ਪੰਜਾਬੀ', name: 'Punjabi' },
  { code: 'or', nativeName: 'ଓଡ଼ିଆ', name: 'Odia' },
  { code: 'as', nativeName: 'অসমীয়া', name: 'Assamese' },
  { code: 'ur', nativeName: 'اردو', name: 'Urdu' },
  { code: 'ne', nativeName: 'नेपाली', name: 'Nepali' },
  { code: 'sa', nativeName: 'संस्कृतम्', name: 'Sanskrit' },
  { code: 'sd', nativeName: 'سنڌي', name: 'Sindhi' },
];

export default function GoogleTranslator() {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const { currentLanguage, changeLanguage, isLoading } = useGoogleTranslate();
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const current = LANGUAGES.find((l) => l.code === currentLanguage) || LANGUAGES[0];
  const q = query.trim().toLowerCase();
  const filtered = q
    ? LANGUAGES.filter((l) => l.name.toLowerCase().includes(q) || l.nativeName.includes(query.trim()))
    : LANGUAGES;

  const pick = (code) => {
    changeLanguage(code);
    setOpen(false);
    setQuery('');
  };

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 px-2.5 h-9 rounded-xl bg-white border border-slate-200
                   text-ink-500 hover:text-brand-600 hover:border-brand-200 transition-colors"
        aria-haspopup="listbox"
        aria-expanded={open}
        title="Translate this page"
      >
        <FiGlobe size={16} className={isLoading ? 'animate-spin' : ''} />
        <span className="hidden sm:inline text-xs font-semibold">{current.nativeName}</span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute right-0 mt-2 w-72 bg-white rounded-xl border border-slate-200
                     shadow-card-hover z-50 overflow-hidden animate-scale-in origin-top-right"
        >
          <div className="px-3 pt-3 pb-2">
            <div className="flex items-center gap-2 px-2.5 rounded-lg bg-slate-50 border border-slate-200">
              <FiSearch size={13} className="text-ink-400" />
              <input
                autoFocus
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search a language…"
                className="flex-1 py-1.5 bg-transparent text-xs outline-none placeholder:text-slate-400"
              />
            </div>
          </div>

          <div className="max-h-72 overflow-y-auto pb-1">
            {filtered.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-ink-400">No language matches</p>
            )}
            {filtered.map((lang) => {
              const active = currentLanguage === lang.code;
              return (
                <button
                  key={lang.code}
                  role="option"
                  aria-selected={active}
                  onClick={() => pick(lang.code)}
                  disabled={isLoading}
                  className={`w-full flex items-center gap-2.5 px-3.5 py-2 text-left text-sm transition-colors
                    ${active ? 'bg-brand-50 text-brand-700 font-semibold' : 'text-ink-700 hover:bg-slate-50'}
                    ${isLoading ? 'opacity-50 pointer-events-none' : ''}`}
                >
                  <span className="min-w-0 flex-1 truncate">
                    {lang.nativeName}
                    <span className="ml-1.5 text-[11px] font-normal text-ink-400">{lang.name}</span>
                  </span>
                  {active && <FiCheck size={14} className="text-brand-600 flex-shrink-0" />}
                </button>
              );
            })}
          </div>

          <p className="px-3.5 py-2 border-t border-slate-100 text-[10px] text-ink-400 bg-slate-50/60">
            Translated in place by Google Translate · your choice is remembered
          </p>
        </div>
      )}
    </div>
  );
}
