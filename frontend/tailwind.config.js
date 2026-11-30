/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        display: ['"Fraunces"', 'ui-serif', 'Georgia', 'serif'],
      },
      colors: {
        cream: {
          DEFAULT: '#FAF7F2',
          card: '#FFFDF9',
          muted: '#F2ECE1',
        },
        'border-warm': '#E6DDD0',
        forest: {
          DEFAULT: '#1B4332',
          deep: '#143325',
        },
        fresh: {
          DEFAULT: '#2D6A4F',
          soft: '#E6F4EA',
        },
        coral: {
          DEFAULT: '#E76F51',
          soft: '#FCEBE5',
        },
        'amber-warm': '#D97706',
      },
    },
  },
  plugins: [],
};
