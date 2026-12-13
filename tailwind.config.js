/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        cockpit: {
          950: '#070a0f',
          900: '#0b0f16',
          850: '#0f141d',
          800: '#131a25',
          700: '#1b2432',
          600: '#243041',
          500: '#34445a',
        },
        accent: {
          DEFAULT: '#22d3ee',
          soft: '#67e8f9',
          dim: '#0e7490',
        },
        power: {
          z1: '#64748b',
          z2: '#38bdf8',
          z3: '#22c55e',
          z4: '#eab308',
          z5: '#f97316',
          z6: '#ef4444',
          z7: '#a855f7',
        },
      },
      // Stack real del sistema: no se cargan fuentes externas (privacidad y
      // offline), así que no prometemos familias que no existen.
      fontFamily: {
        mono: ['ui-monospace', '"Cascadia Mono"', '"SF Mono"', 'Consolas', 'monospace'],
        sans: ['system-ui', '-apple-system', '"Segoe UI"', 'Roboto', '"Helvetica Neue"', 'Arial', 'sans-serif'],
      },
      boxShadow: {
        // Sombra con offset y desenfoque contenido: el halo de 60px en cada panel
        // se leía como decoración repetida.
        cockpit: '0 0 0 1px rgba(148, 163, 184, 0.06), 0 12px 36px -20px rgba(0, 0, 0, 0.8)',
        glow: '0 0 20px -8px rgba(34, 211, 238, 0.35)',
      },
      animation: {
        'pulse-fast': 'pulse 1.2s cubic-bezier(0.4, 0, 0.6, 1) infinite',
      },
    },
  },
  plugins: [],
};
