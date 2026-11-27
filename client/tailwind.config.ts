import type { Config } from 'tailwindcss';

export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        primary: { DEFAULT: 'var(--primary)', hover: 'var(--primary-hover)', fg: 'var(--primary-fg)' },
        accent: { DEFAULT: 'var(--accent)', soft: 'var(--accent-soft)', ink: 'var(--accent-ink)' },
        navy: { 700: 'var(--navy-700)', 800: 'var(--navy-800)', 900: 'var(--navy-900)', 950: 'var(--navy-950)' },
        sidebar: { DEFAULT: 'var(--sidebar-bg)', ink: 'var(--sidebar-ink)' },
        surface: 'var(--surface)',
        canvas: 'var(--canvas)',
        border: 'var(--border)',
        ink: { DEFAULT: 'var(--ink)', muted: 'var(--ink-muted)' },
      },
      boxShadow: { card: 'var(--shadow-card)' },
      fontFamily: { sans: ['"Inter Variable"', 'Inter', 'system-ui', 'sans-serif'] },
    },
  },
  plugins: [],
} satisfies Config;
