/**
 * Brand theme system.
 *
 * The dashboard look is a warm off-white canvas with white cards and a single
 * saturated accent — the accent is the only thing that changes between presets,
 * so every screen keeps the same rhythm while the brand colour is yours.
 *
 * Colours are written as CSS custom properties on <html>, which Tailwind reads
 * through `rgb(var(--brand-600) / <alpha-value>)`. That means `bg-brand-600`
 * etc. work normally AND re-skin instantly when the preset changes, with no
 * class-name juggling or re-render of every component.
 */

export const THEME_PRESETS = [
  {
    id: 'growly',
    name: 'Growly',
    description: 'Deep navy-blue with an off-white canvas',
    swatch: '#003799',
    brand: {
      50: '239 246 255', 100: '219 234 254', 200: '191 219 254',
      300: '147 197 253', 400: '96 165 250', 500: '37 99 235',
      600: '0 55 153', 700: '0 45 122', 800: '0 35 96', 900: '0 26 71',
    },
    accent: { 500: '61 115 182', 600: '45 92 155' },
  },
  {
    id: 'saffron',
    name: 'Mela Saffron',
    description: 'Warm saffron — the original festival palette',
    swatch: '#c2410c',
    brand: {
      // 600 carries white text, so it must clear 4.5:1 — the original
      // #ea580c was only 3.56:1.
      50: '255 247 237', 100: '255 237 213', 200: '254 215 170',
      300: '253 186 116', 400: '251 146 60', 500: '234 88 12',
      600: '194 65 12', 700: '154 52 18', 800: '141 45 14', 900: '124 45 18',
    },
    accent: { 500: '245 158 11', 600: '217 119 6' },
  },
  {
    id: 'teal',
    name: 'Civic Teal',
    description: 'Calm teal with a cool grey canvas',
    swatch: '#0f766e',
    brand: {
      // 600 carries white text — #0d9488 was 3.74:1, #0f766e is 5.47:1.
      50: '240 253 250', 100: '204 251 241', 200: '153 246 228',
      300: '94 234 212', 400: '45 212 191', 500: '13 148 136',
      600: '15 118 110', 700: '17 94 89', 800: '19 78 74', 900: '12 60 57',
    },
    accent: { 500: '14 165 233', 600: '2 132 199' },
  },
  {
    id: 'plum',
    name: 'Festival Plum',
    description: 'Rich plum, high contrast',
    swatch: '#7c3aed',
    brand: {
      50: '245 243 255', 100: '237 233 254', 200: '221 214 254',
      300: '196 181 253', 400: '167 139 250', 500: '139 92 246',
      600: '124 58 237', 700: '109 40 217', 800: '91 33 182', 900: '76 29 149',
    },
    accent: { 500: '236 72 153', 600: '219 39 119' },
  },
];

export const DEFAULT_THEME = 'growly';

export const getPreset = (id) => THEME_PRESETS.find((p) => p.id === id) || THEME_PRESETS[0];

/** Write a preset's palette onto :root as CSS variables. */
export function applyTheme(themeId) {
  const preset = getPreset(themeId);
  const root = document.documentElement;
  Object.entries(preset.brand).forEach(([shade, value]) => {
    root.style.setProperty(`--brand-${shade}`, value);
  });
  Object.entries(preset.accent).forEach(([shade, value]) => {
    root.style.setProperty(`--accent-${shade}`, value);
  });
  root.dataset.theme = preset.id;
  // Keep the browser chrome in step with the brand colour
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', `rgb(${preset.brand[600]})`);
}
