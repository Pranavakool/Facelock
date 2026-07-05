/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  darkMode: 'class', // support class-based dark mode
  theme: {
    extend: {
      colors: {
        // High-end deep tech aesthetic palette
        slate: {
          950: '#0B0F19',
          900: '#111827',
          800: '#1F2937',
          700: '#374151',
          400: '#9CA3AF',
          100: '#F3F4F6'
        },
        navy: {
          50: '#F4F7FC',
          100: '#E8EFFB',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E3A8A',
        }
      },
      fontFamily: {
        sans: ['Outfit', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        glass: '0 8px 32px 0 rgba(0, 0, 0, 0.37)',
        'glass-hover': '0 8px 32px 0 rgba(59, 130, 246, 0.15)',
      }
    },
  },
  plugins: [],
}
