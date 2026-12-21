/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#101114',
        charcoal: '#191B20',
        graphite: '#24272E',
        'graphite-light': '#2E323B',
        silver: '#A6AAB3',
        'soft-white': '#F2F3F5',
        amber: {
          electric: '#D6A84B',
          gold: '#B9924B',
          muted: 'rgba(214, 168, 75, 0.14)',
        },
        border: {
          subtle: '#2A2D35',
          strong: '#383C46',
        },
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'Consolas', 'monospace'],
      },
      boxShadow: {
        matte: '0 4px 20px -2px rgba(0, 0, 0, 0.45)',
        'matte-sm': '0 2px 10px -1px rgba(0, 0, 0, 0.35)',
      },
    },
  },
  plugins: [],
};
