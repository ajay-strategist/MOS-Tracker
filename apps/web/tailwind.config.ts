import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        mos: {
          navy: '#183153',
          blue: '#2878C8',
          teal: '#16A6A0',
          bg: '#F2F5F9',
          surface: '#FFFFFF'
        }
      }
    }
  },
  plugins: []
};

export default config;
