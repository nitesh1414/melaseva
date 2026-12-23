/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        // Same navy/saffron family as the main app so both feel like one product.
        navy: {
          50: '#eef4fb',
          100: '#d9e6f6',
          500: '#1e3a5f',
          600: '#16304f',
          700: '#0f2440',
          900: '#0b1b31',
        },
        saffron: {
          400: '#f97316',
          500: '#ea6a0c',
          600: '#c2410c',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(10px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'scale-in': {
          '0%': { opacity: '0', transform: 'scale(0.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
        'slide-up': {
          '0%': { transform: 'translateY(100%)' },
          '100%': { transform: 'translateY(0)' },
        },
        'pulse-ring': {
          '0%': { transform: 'scale(0.9)', opacity: '0.9' },
          '70%': { transform: 'scale(1.6)', opacity: '0' },
          '100%': { opacity: '0' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-400px 0' },
          '100%': { backgroundPosition: '400px 0' },
        },
      },
      animation: {
        'fade-up': 'fade-up 0.32s cubic-bezier(0.21, 1.02, 0.73, 1) both',
        'fade-in': 'fade-in 0.25s ease both',
        'scale-in': 'scale-in 0.2s cubic-bezier(0.21, 1.02, 0.73, 1) both',
        'slide-up': 'slide-up 0.3s cubic-bezier(0.21, 1.02, 0.73, 1) both',
        'pulse-ring': 'pulse-ring 1.4s ease-out infinite',
        shimmer: 'shimmer 1.4s linear infinite',
      },
    },
  },
  plugins: [],
};
