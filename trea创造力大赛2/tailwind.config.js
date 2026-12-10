/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: 'var(--paper)',
        surface: 'var(--surface)',
        quiet: 'var(--quiet)',
        ink: 'var(--ink)',
        'ink-soft': 'var(--ink-soft)',
        muted: 'var(--muted)',
        line: 'var(--line)',
        accent: 'var(--accent)',
        late: 'var(--late)',
        soon: 'var(--soon)',
        done: 'var(--done)',
      },
      borderRadius: {
        sm: '6px',
        md: '10px',
        lg: '14px',
      },
      fontFamily: {
        sans: [
          'PingFang SC',
          'HarmonyOS Sans',
          'Noto Sans SC',
          'system-ui',
          'sans-serif',
        ],
      },
    },
  },
  plugins: [],
}
