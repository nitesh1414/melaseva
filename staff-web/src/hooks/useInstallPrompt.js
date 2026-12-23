import { useState, useEffect, useCallback } from 'react';

/**
 * PWA install UX.
 *
 * Chrome/Edge/Android fire `beforeinstallprompt` — we capture it so the app
 * can offer a real Install button (that's the one-tap path on Android). iOS
 * Safari never fires it: there we show Share → Add to Home Screen steps.
 * Once installed (standalone display mode) everything stays hidden.
 */
export function useInstallPrompt() {
  const [deferred, setDeferred] = useState(null);
  const [installed, setInstalled] = useState(false);

  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const isIOS =
    /iPad|iPhone|iPod/.test(ua) ||
    (typeof navigator !== 'undefined' && navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isStandalone =
    (typeof window !== 'undefined' &&
      (window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true)) ||
    false;

  useEffect(() => {
    setInstalled(isStandalone);
    const onPrompt = (e) => {
      e.preventDefault();
      setDeferred(e);
    };
    const onInstalled = () => {
      setInstalled(true);
      setDeferred(null);
    };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, [isStandalone]);

  const canPrompt = !!deferred && !installed;
  const isIOSInstall = isIOS && !installed;

  const promptInstall = useCallback(async () => {
    if (!deferred) return false;
    deferred.prompt();
    try {
      const choice = await deferred.userChoice;
      if (choice?.outcome === 'accepted') setInstalled(true);
    } catch { /* dismissed */ }
    setDeferred(null);
    return true;
  }, [deferred]);

  return { canPrompt, isIOSInstall, isStandalone: installed, promptInstall };
}
