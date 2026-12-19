/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Vazirmatn', 'Tahoma', 'Arial', 'sans-serif'],
      },
      colors: {
        ivory: {
          50: '#FDFBF7',
          100: '#F8F4EC',
          200: '#EFE7D8',
          300: '#E2D4BC',
        },
        emerald: {
          850: '#094335',
          950: '#042A22',
        },
        gold: {
          400: '#D8B36A',
          500: '#C49A45',
          600: '#A67C2E',
          700: '#825F1F',
        },
      },
    },
  },
  plugins: [],
};
