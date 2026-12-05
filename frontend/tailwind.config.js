/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#f0f9f4",
          500: "#0f9d58",
          600: "#0b8043",
          700: "#0a6b38",
        },
      },
    },
  },
  plugins: [],
};