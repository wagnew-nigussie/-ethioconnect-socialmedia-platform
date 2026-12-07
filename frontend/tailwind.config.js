/** @type {import('tailwindcss').Config} */
export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#E7F6EF",
          100: "#C5EBD8",
          500: "#0B7A4B",
          600: "#09663F",
          700: "#065232",
        },
        gold: {
          400: "#FFC94A",
          500: "#F2A900",
        },
      },
      fontFamily: {
        sans: ['"Inter"', '"Noto Sans Ethiopic"', "system-ui", "-apple-system", "sans-serif"],
      },
    },
  },
  plugins: [],
};
