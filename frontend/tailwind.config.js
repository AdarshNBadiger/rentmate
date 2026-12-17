/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          primary: '#FF8709',
          primaryDark: '#E67600',
          primaryLight: '#FFB340',
          primaryPale: '#FFF3E0',
          secondary: '#1a1a1a',
          secondaryDark: '#0d0d0d',
          secondaryLight: '#333333',
          bg: '#FAFAFA',
          surface: '#FFFFFF',
          surfaceHover: '#F5F5F5',
          textPrimary: '#1a1a1a',
          textSecondary: '#6b6b6b',
          textMuted: '#9e9e9e',
          textOnPrimary: '#FFFFFF',
          border: '#E0E0E0',
          borderLight: '#F0F0F0',
          borderDark: '#CCCCCC',
          accent: '#009688',
          accentDark: '#00796B',
          accentLight: '#4DB6AC',
          accentPale: '#E0F2F1',
          success: '#2E7D32',
          successLight: '#E8F5E9',
          warning: '#F57F17',
          warningLight: '#FFF8E1',
          error: '#C62828',
          errorLight: '#FBE9E7',
          blue: '#2874F0',
          bluePale: '#F0F5FF',
        },
        // Legacy aliases kept for compatibility
        'brand-orange': '#FF8709',
        'brand-orangeHover': '#E67600',
        bg: '#FAFAFA',
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
      boxShadow: {
        card: '0 2px 8px rgba(26, 26, 26, 0.06)',
        cardHover: '0 10px 25px rgba(255, 135, 9, 0.15)',
        nav: '0 2px 10px rgba(26, 26, 26, 0.12)',
      },
    },
  },
  plugins: [],
};
