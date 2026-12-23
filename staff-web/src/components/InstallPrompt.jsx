import { useState } from 'react';
import { FiDownload, FiShare, FiPlusSquare, FiX, FiCheckCircle } from 'react-icons/fi';
import { useInstallPrompt } from '../hooks/useInstallPrompt';

/**
 * "Save this app on your phone" — the install surface the brief asked for.
 *
 * Three cases, one component:
 *  - Android/Chrome: a real Install button driven by beforeinstallprompt
 *  - iOS Safari: step-by-step (Share → Add to Home Screen)
 *  - everywhere: a dismissible card that explains both, plus the permanent
 *    copy under Profile → Install app
 */
export function InstallCard({ compact = false }) {
  const { canPrompt, isIOSInstall, isStandalone, promptInstall } = useInstallPrompt();
  const [dismissed, setDismissed] = useState(() => localStorage.getItem('installCardDismissed') === '1');
  const [done, setDone] = useState(false);

  if (isStandalone || dismissed || done) return null;
  if (!canPrompt && !isIOSInstall) return null;

  const dismiss = () => {
    localStorage.setItem('installCardDismissed', '1');
    setDismissed(true);
  };

  return (
    <div className="card animate-fade-up p-4 border-navy-100 bg-gradient-to-r from-navy-50 to-white">
      <div className="flex items-start gap-3">
        <span className="relative mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-600 text-white">
          <FiDownload size={18} aria-hidden="true" />
          {canPrompt && <span className="absolute inset-0 rounded-xl bg-navy-600 animate-pulse-ring" aria-hidden="true" />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-navy-900">Install the Staff app</p>
          {canPrompt ? (
            <p className="mt-0.5 text-xs text-slate-500">
              One tap adds Mela Seva to your home screen — opens full screen, works offline.
            </p>
          ) : (
            <ol className="mt-1 space-y-1 text-xs text-slate-600">
              <li className="flex items-center gap-1.5">
                Tap <FiShare className="text-navy-600" size={13} aria-hidden="true" />{' '}
                <strong>Share</strong> in Safari
              </li>
              <li className="flex items-center gap-1.5">
                Then <FiPlusSquare className="text-navy-600" size={13} aria-hidden="true" />{' '}
                <strong>Add to Home Screen</strong>
              </li>
            </ol>
          )}
        </div>
        <button
          onClick={dismiss}
          aria-label="Dismiss install suggestion"
          className="rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-600 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-navy-500"
        >
          <FiX size={16} />
        </button>
      </div>
      {canPrompt && (
        <button onClick={async () => { await promptInstall(); setDone(true); }} className="btn-primary mt-3 w-full">
          <FiDownload size={16} aria-hidden="true" /> Install app
        </button>
      )}
      {!compact && isIOSInstall && !canPrompt && (
        <p className="mt-2 text-[11px] text-slate-400">
          After adding, drag the Mela Seva icon anywhere on your home screen.
        </p>
      )}
    </div>
  );
}

/** Long-form install help used on the Profile screen. */
export function InstallHelp() {
  const { canPrompt, isIOSInstall, isStandalone, promptInstall } = useInstallPrompt();
  const [done, setDone] = useState(false);

  if (isStandalone) {
    return (
      <p className="flex items-center gap-2 text-sm font-medium text-green-700">
        <FiCheckCircle aria-hidden="true" /> App is installed on this device
      </p>
    );
  }

  return (
    <div className="space-y-3">
      {canPrompt && (
        <button onClick={async () => { await promptInstall(); setDone(true); }} className="btn-primary w-full">
          <FiDownload size={16} aria-hidden="true" /> Install app now
        </button>
      )}
      {isIOSInstall && (
        <ol className="space-y-2 text-sm text-slate-600">
          <li className="flex gap-2">
            <span className="font-bold text-navy-700">1.</span>
            Tap the <FiShare className="text-navy-600" size={15} aria-hidden="true" /> Share button in Safari.
          </li>
          <li className="flex gap-2">
            <span className="font-bold text-navy-700">2.</span>
            Choose <strong>Add to Home Screen</strong>.
          </li>
          <li className="flex gap-2">
            <span className="font-bold text-navy-700">3.</span>
            Tap <strong>Add</strong> — the Staff app icon appears on your home screen.
          </li>
        </ol>
      )}
      {!canPrompt && !isIOSInstall && (
        <p className="text-sm text-slate-600">
          Open your browser menu and choose <strong>Install app</strong> / <strong>Add to Home screen</strong>.
        </p>
      )}
      {done && <p className="text-xs font-medium text-green-600">If nothing happened, use your browser menu → Install app.</p>}
    </div>
  );
}
