/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        nx: {
          bg: "#1A1B26",
          fg: "#FFFFE8",
          accent: "#3D59A1",
          surface: "#1E2030",
          border: "#2A2D3E",
          muted: "#565F89",
          dim: "#3D4166"
        }
      }
    }
  },
  plugins: []
};
