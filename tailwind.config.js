/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['SF Mono', 'Fira Code', 'Roboto Mono', 'monospace'],
      },
      colors: {
        // Brand palette: Black · Blue · White
        brand: {
          black:  '#0a0f1e',
          navy:   '#0f172a',
          dark:   '#111827',
          blue:   '#1d4ed8',
          mid:    '#3b82f6',
          light:  '#60a5fa',
          pale:   '#dbeafe',
          white:  '#ffffff',
          offwhite: '#f0f4f8',
        },
        primary: {
          DEFAULT: '#1d4ed8',
          dark:    '#1e40af',
          light:   '#3b82f6',
          pale:    '#dbeafe',
        },
      },
      letterSpacing: {
        tighter: '-0.05em',
        tight:   '-0.03em',
        normal:  '0em',
        wide:    '0.025em',
      },
      boxShadow: {
        'blue-glow': '0 0 20px rgba(29,78,216,0.3)',
        'card': '0 1px 3px rgba(0,0,0,0.08), 0 4px 16px rgba(0,0,0,0.06)',
        'card-hover': '0 4px 12px rgba(0,0,0,0.12), 0 8px 24px rgba(0,0,0,0.08)',
      },
      borderRadius: {
        '2xl': '1rem',
        '3xl': '1.5rem',
      },
    },
  },
  plugins: [],
}
