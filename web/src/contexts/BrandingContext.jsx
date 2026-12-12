import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react';
import api from '../services/api';
import { applyTheme, DEFAULT_THEME, getPreset, THEME_PRESETS } from '../theme/presets';

/**
 * Branding: project name, logo and colour theme.
 *
 * Loaded once at start-up and applied immediately (cached in localStorage so
 * the first paint already uses the right colours instead of flashing the
 * default). Admins change it from Settings; `save()` persists to the server
 * and re-skins every open tab.
 */

const CACHE_KEY = 'melaseva.branding';

const BrandingContext = createContext({
  branding: { projectName: 'Mela Seva', logoUrl: null, theme: DEFAULT_THEME },
  loading: true,
  save: async () => {},
  reload: async () => {},
  presets: THEME_PRESETS,
});

const DEFAULTS = { projectName: 'Mela Seva', logoUrl: null, theme: DEFAULT_THEME };

function readCache() {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    return raw ? { ...DEFAULTS, ...JSON.parse(raw) } : DEFAULTS;
  } catch {
    return DEFAULTS;
  }
}

/** Absolute URL for an uploaded logo stored as /uploads/... */
export function resolveAssetUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url) || url.startsWith('data:')) return url;
  const base = (api.defaults.baseURL || '').replace(/\/api$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

export function BrandingProvider({ children }) {
  const [branding, setBranding] = useState(readCache);
  const [loading, setLoading] = useState(true);

  // Paint the cached theme before the network round-trip finishes.
  useEffect(() => {
    applyTheme(branding.theme);
  }, [branding.theme]);

  const apply = useCallback((next) => {
    const merged = { ...DEFAULTS, ...next };
    setBranding(merged);
    applyTheme(merged.theme);
    try { localStorage.setItem(CACHE_KEY, JSON.stringify(merged)); } catch { /* private mode */ }
    return merged;
  }, []);

  const reload = useCallback(async () => {
    try {
      // Public endpoint — the login screen needs the branding too.
      const res = await api.get('/settings/public/branding');
      if (res.data?.success) apply(res.data.data);
    } catch {
      // Keep whatever we have cached; branding must never block the app.
    } finally {
      setLoading(false);
    }
  }, [apply]);

  useEffect(() => { reload(); }, [reload]);

  const save = useCallback(async (patch) => {
    const next = { ...branding, ...patch };
    // Optimistic — the UI reacts instantly, the request confirms it.
    apply(next);
    await api.put('/settings/public/branding', patch);
    return apply(next);
  }, [branding, apply]);

  const value = useMemo(() => ({
    branding,
    loading,
    save,
    reload,
    presets: THEME_PRESETS,
    preset: getPreset(branding.theme),
    logoUrl: resolveAssetUrl(branding.logoUrl),
  }), [branding, loading, save, reload]);

  return <BrandingContext.Provider value={value}>{children}</BrandingContext.Provider>;
}

export const useBranding = () => useContext(BrandingContext);
