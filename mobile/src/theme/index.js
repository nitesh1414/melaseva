import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import api from '../services/api';

/**
 * Brand theme for the mobile app.
 *
 * Mirrors the web panel: the same four presets, the same project name and
 * logo, so a staff member sees one product. Everything is served by
 * /masters/public/branding — no login needed, and the last values are cached so
 * a cold start on a weak network still looks right.
 */

export const THEMES = {
  growly: {
    id: 'growly', name: 'Growly',
    primary: '#003799', primaryDark: '#002d7a', primaryLight: '#eff6ff',
    accent: '#3d73b6', canvas: '#f7f8f7', ink: '#06070b', muted: '#5b6472',
  },
  saffron: {
    id: 'saffron', name: 'Mela Saffron',
    primary: '#c2410c', primaryDark: '#9a3412', primaryLight: '#fff7ed',
    accent: '#f59e0b', canvas: '#fdfaf7', ink: '#1c1917', muted: '#78716c',
  },
  teal: {
    id: 'teal', name: 'Civic Teal',
    primary: '#0f766e', primaryDark: '#115e59', primaryLight: '#f0fdfa',
    accent: '#0ea5e9', canvas: '#f7fbfb', ink: '#0f172a', muted: '#5b6472',
  },
  plum: {
    id: 'plum', name: 'Festival Plum',
    primary: '#7c3aed', primaryDark: '#6d28d9', primaryLight: '#f5f3ff',
    accent: '#ec4899', canvas: '#faf8ff', ink: '#1e1b4b', muted: '#6b7280',
  },
};

// WCAG AA (4.5:1 with white): the mobile and web palettes must agree, and
// every `primary` is used as a button surface with white text.
// `soft` is the tinted surface used behind icons, chips and hint cards.
// Exposed as an alias so screens read naturally without memorising `primaryLight`.
Object.values(THEMES).forEach((t) => {
  t.soft = t.primaryLight;
  t.border = '#e6e9ee';
  t.card = '#ffffff';
});

const DEFAULTS = {
  projectName: 'Mela Seva',
  logoUrl: null,
  theme: 'growly',
};

const CACHE_KEY = 'branding.v1';

const ThemeContext = createContext({
  theme: THEMES.growly,
  projectName: DEFAULTS.projectName,
  logoUrl: null,
  reload: async () => {},
});

export function ThemeProvider({ children }) {
  const [branding, setBranding] = useState(DEFAULTS);

  useEffect(() => {
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw) setBranding((prev) => ({ ...prev, ...JSON.parse(raw) }));
      } catch { /* fresh install */ }

      try {
        const res = await api.get('/masters/public/branding');
        if (res.data?.success) {
          const next = { ...DEFAULTS, ...res.data.data };
          setBranding(next);
          AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next)).catch(() => {});
        }
      } catch { /* offline — keep the cache */ }
    })();
  }, []);

  const reload = useCallback(async () => {
    try {
      const res = await api.get('/masters/public/branding');
      if (res.data?.success) {
        const next = { ...DEFAULTS, ...res.data.data };
        setBranding(next);
        AsyncStorage.setItem(CACHE_KEY, JSON.stringify(next)).catch(() => {});
      }
    } catch { /* ignore */ }
  }, []);

  const activeTheme = THEMES[branding.theme] || THEMES.growly;

  return (
    <ThemeContext.Provider
      value={{
        theme: activeTheme,
        projectName: branding.projectName || DEFAULTS.projectName,
        logoUrl: branding.logoUrl ? absoluteUrl(branding.logoUrl) : null,
        reload,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export const useTheme = () => useContext(ThemeContext);

function absoluteUrl(url) {
  if (!url) return null;
  if (/^https?:\/\//i.test(url)) return url;
  const base = (api.defaults.baseURL || '').replace(/\/api$/, '');
  return `${base}${url.startsWith('/') ? '' : '/'}${url}`;
}

/** Ready-made shadow presets so cards feel light rather than heavy. */
export const shadows = {
  card: {
    shadowColor: '#101828',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  raised: {
    shadowColor: '#101828',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 16,
    elevation: 6,
  },
};
