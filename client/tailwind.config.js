// Gold/green/blue accents were tuned for the old dark theme and vanish on cream.
// Text in those colors is forced dark ink; their backgrounds/borders become neutral:
// 50-400 and 900-950 = light cream tints, 500-800 = dark ink (these carry white/cream text).
const ink = '#1a1208';
const inkText = Object.fromEntries([50, 100, 200, 300, 350, 400, 405, 500, 600, 700, 800, 900, 950].map(s => [s, ink]));
const neutralAccent = {
  50: '#fbf6ec', 100: '#f5ede0', 200: '#ebe1d1', 300: '#e3d5bf', 400: '#d5c3a5',
  500: '#2b1b0e', 600: '#1a1208', 700: '#1a1208', 800: '#1a1208',
  900: '#f5ede0', 950: '#fbf6ec',
};
const dangerInk = '#881337';
const dangerText = Object.fromEntries([50, 100, 200, 300, 350, 400, 405, 500, 600, 700, 800, 900, 950].map(s => [s, dangerInk]));
const dangerAccent = {
  50: '#fdf2f4', 100: '#fce7ea', 200: '#f5cdd4', 300: '#e8a6b2', 400: '#881337',
  500: '#9f1239', 600: '#881337', 700: '#70102d', 800: '#5c0c24',
  900: '#fce7ea', 950: '#fdf2f4',
};
const accents = ['amber', 'yellow', 'emerald', 'green', 'teal', 'lime', 'sky', 'blue', 'cyan', 'indigo', 'violet', 'purple'];
const dangers = ['rose', 'red'];

/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        heading: ['"Roboto Slab"', 'Georgia', 'serif'],
      },
      textColor: {
        ...Object.fromEntries([...accents, 'primary'].map(c => [c, inkText])),
        ...Object.fromEntries(dangers.map(c => [c, dangerText])),
      },
      colors: {
        ...Object.fromEntries(accents.map(c => [c, neutralAccent])),
        ...Object.fromEntries(dangers.map(c => [c, dangerAccent])),
        primary: {
          50: '#faf5eb',
          100: '#f3e4cb',
          200: '#e3c59a',
          300: '#cda16d',
          400: '#b37e45',
          500: '#9c642b',
          600: '#875522',
          700: '#724619',
          800: '#5d3811',
          900: '#4b2b09',
        },
        slate: {
          50: '#0f0902',
          100: '#1a1208',
          200: '#33281b',
          300: '#524434',
          400: '#6e5e4d',
          500: '#8c7b68',
          600: '#bfae9a',
          700: '#dfd5c6',
          800: '#eaddcd',
          850: '#f5f0e6',
          900: '#fffdfa',
          950: '#fbf9f4',
          955: '#f2ede3',
        }
      }
    },
  },
  plugins: [],
}
