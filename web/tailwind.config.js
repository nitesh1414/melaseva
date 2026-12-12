/** @type {import('tailwindcss').Config} */
const withVar = (v) => `rgb(var(${v}) / <alpha-value>)`;

export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Brand palette is driven by CSS variables written by applyTheme().
        // Changing the preset in Settings re-skins the whole app live.
        brand: {
          50: withVar('--brand-50'),
          100: withVar('--brand-100'),
          200: withVar('--brand-200'),
          300: withVar('--brand-300'),
          400: withVar('--brand-400'),
          500: withVar('--brand-500'),
          600: withVar('--brand-600'),
          700: withVar('--brand-700'),
          800: withVar('--brand-800'),
          900: withVar('--brand-900'),
        },
        accent: {
          500: withVar('--accent-500'),
          600: withVar('--accent-600'),
        },
        // Keep `primary-*` as an alias so existing screens keep working.
        primary: {
          50: withVar('--brand-50'),
          100: withVar('--brand-100'),
          200: withVar('--brand-200'),
          300: withVar('--brand-300'),
          400: withVar('--brand-400'),
          500: withVar('--brand-500'),
          600: withVar('--brand-600'),
          700: withVar('--brand-700'),
          800: withVar('--brand-800'),
          900: withVar('--brand-900'),
        },
        saffron: {
          50: '#fff8f0',
          100: '#ffedd5',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
        },
        // The Growly-style canvas: warm off-white, not flat grey.
        canvas: '#f7f8f7',
        ink: {
          900: '#06070b',
          700: '#2c313a',
          500: '#5b6472',
          // WCAG AA: 4.54:1 on canvas, 4.71:1 on slate-100, 4.97:1 on white.
          // The old #8b94a3 was 2.87:1 — fine-looking, unreadable for many.
          400: '#667085',
        },
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      borderRadius: {
        xl: '0.875rem',
        '2xl': '1.125rem',
        '3xl': '1.5rem',
      },
      boxShadow: {
        card: '0 1px 2px rgba(16,24,40,0.04), 0 4px 16px -6px rgba(16,24,40,0.10)',
        'card-hover': '0 2px 4px rgba(16,24,40,0.05), 0 12px 28px -8px rgba(16,24,40,0.18)',
        sidebar: '4px 0 24px -12px rgba(16,24,40,0.12)',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(8px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.96)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'slide-in-left': {
          from: { opacity: '0', transform: 'translateX(-12px)' },
          to: { opacity: '1', transform: 'translateX(0)' },
        },
        'shimmer': {
          '100%': { transform: 'translateX(100%)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.6)', opacity: '0.7' },
          '80%, 100%': { transform: 'scale(1.6)', opacity: '0' },
        },
        'count-up': {
          from: { opacity: '0', transform: 'translateY(6px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 0.25s ease-out both',
        'fade-up': 'fade-up 0.35s cubic-bezier(0.22,1,0.36,1) both',
        'scale-in': 'scale-in 0.2s cubic-bezier(0.22,1,0.36,1) both',
        'slide-in-left': 'slide-in-left 0.3s cubic-bezier(0.22,1,0.36,1) both',
        shimmer: 'shimmer 1.6s infinite',
        'pulse-ring': 'pulse-ring 2s cubic-bezier(0.4,0,0.6,1) infinite',
      },
      transitionTimingFunction: {
        smooth: 'cubic-bezier(0.22, 1, 0.36, 1)',
      },
    },
  },
  plugins: [],
};
