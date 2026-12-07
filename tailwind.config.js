/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#eefaf7',
          100: '#d5f3ea',
          200: '#aee7d7',
          300: '#7ad4be',
          400: '#42b89e',
          500: '#1f9d84',
          600: '#147e6b',
          700: '#136557',
          800: '#135147',
          900: '#12433b',
        },
      },
    },
  },
  plugins: [],
};
