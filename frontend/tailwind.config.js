/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#EFF6FF',
          100: '#DBEAFE',
          500: '#3B82F6',
          600: '#2563EB',
          700: '#1D4ED8',
          800: '#1E40AF',
          900: '#1E3A8A',
        },
        purple: {
          600: '#7C3AED',
          700: '#6D28D9',
        },
        cyan: {
          500: '#06B6D4',
        },
        slate: {
          850: '#151F32',
          900: '#0F172A',
        }
      },
      // One type scale for the whole app. Several Tailwind names deliberately share a size
      // so that every module renders the same text the same way. Change sizes here only.
      fontSize: {
        '2xs': ['0.75rem', { lineHeight: '1rem' }],      // 12px: labels, badges, timestamps
        xs: ['0.875rem', { lineHeight: '1.25rem' }],     // 14px: body text, inputs, buttons
        sm: ['0.875rem', { lineHeight: '1.25rem' }],     // 14px
        base: ['1rem', { lineHeight: '1.5rem' }],        // 16px: section and card titles
        lg: ['1rem', { lineHeight: '1.5rem' }],          // 16px
        xl: ['1.25rem', { lineHeight: '1.75rem' }],      // 20px: page titles
        '2xl': ['1.5rem', { lineHeight: '2rem' }],       // 24px: large figures
        '3xl': ['1.5rem', { lineHeight: '2rem' }],       // 24px
        '4xl': ['1.5rem', { lineHeight: '2rem' }],       // 24px
      },
      fontWeight: {
        extrabold: '700',
        black: '700',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        'soft': '0 2px 15px -3px rgba(0, 0, 0, 0.07), 0 4px 6px -2px rgba(0, 0, 0, 0.04)',
        'card': '0 1px 3px 0 rgba(0, 0, 0, 0.08), 0 1px 2px 0 rgba(0, 0, 0, 0.04)',
      }
    },
  },
  plugins: [],
}
