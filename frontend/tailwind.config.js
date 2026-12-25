/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
      },
      colors: {
        navy: {
          950: '#071021',
          900: '#0B162C',
          800: '#112240',
          700: '#1D3557',
        },
      },
    },
  },
  plugins: [],
};
