/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"M PLUS 1"', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        obsidian: {
          950: '#06070B',
          900: '#0B0D14',
          850: '#101320',
          800: '#15192B',
        },
        lavender: {
          50: '#F5F2FE',
          100: '#EDE8FD',
          200: '#DFD6FB',
          300: '#C8B8F8',
        },
        indigoGlow: {
          400: '#7280FF',
          500: '#5D6BFF',
          600: '#444CE7',
          700: '#2F2798',
          900: '#17144D',
        },
      },
      animation: {
        'pulse-slow': 'pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite',
        'spin-slow': 'spin 3s linear infinite',
        float: 'float 6s ease-in-out infinite',
      },
      keyframes: {
        float: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
    },
  },
  plugins: [],
}
