import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';

/**
 * Accessibility preferences.
 *
 * WCAG 2.1 AA is the baseline and needs no setting — nothing here has to be
 * turned on for the app to be perceivable and operable. These are the
 * *enhancements* that go beyond AA, which WCAG 1.4.4 / 1.4.12 and 2.3.3
 * explicitly encourage sites to offer:
 *
 *   - larger text        (1.4.4 Resize text — past 200% without losing content)
 *   - high contrast      (1.4.6 Contrast enhanced)
 *   - reduced motion     (2.3.3 Animation from interactions)
 *   - underlined links   (1.4.1 Use of colour — a second cue beyond colour)
 *   - readable font      (dyslexia-friendly letter spacing)
 *
 * Preferences live in localStorage and are applied as classes/data attributes
 * on <html>, so every screen inherits them without prop drilling.
 */

const STORAGE_KEY = 'a11y.preferences.v1';

export const DEFAULT_PREFERENCES = {
  textScale: 100,      // 100 | 112 | 125 | 150
  highContrast: false,
  reduceMotion: false,
  underlineLinks: false,
  readableFont: false,
};

const AccessibilityContext = createContext({
  preferences: DEFAULT_PREFERENCES,
  setPreference: () => {},
  resetPreferences: () => {},
  isDefault: true,
});

function readStored() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    return { ...DEFAULT_PREFERENCES, ...JSON.parse(raw) };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function AccessibilityProvider({ children }) {
  const [preferences, setPreferences] = useState(readStored);

  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty('--a11y-text-scale', String(preferences.textScale / 100));
    root.classList.toggle('a11y-high-contrast', preferences.highContrast);
    root.classList.toggle('a11y-reduce-motion', preferences.reduceMotion);
    root.classList.toggle('a11y-underline-links', preferences.underlineLinks);
    root.classList.toggle('a11y-readable-font', preferences.readableFont);
    root.dataset.a11yTextScale = String(preferences.textScale);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(preferences));
    } catch {
      /* storage disabled — preferences still apply for this session */
    }
  }, [preferences]);

  const setPreference = useCallback((key, value) => {
    setPreferences((prev) => ({ ...prev, [key]: value }));
  }, []);

  const resetPreferences = useCallback(() => setPreferences(DEFAULT_PREFERENCES), []);

  const isDefault = useMemo(
    () => JSON.stringify(preferences) === JSON.stringify(DEFAULT_PREFERENCES),
    [preferences],
  );

  const value = useMemo(
    () => ({ preferences, setPreference, resetPreferences, isDefault }),
    [preferences, setPreference, resetPreferences, isDefault],
  );

  return (
    <AccessibilityContext.Provider value={value}>
      {children}
    </AccessibilityContext.Provider>
  );
}

export const useAccessibility = () => useContext(AccessibilityContext);
