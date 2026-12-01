/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "Geist", "system-ui", "-apple-system", "sans-serif"],
      },
      colors: {
        primary: {
          DEFAULT: "#2563EB",
          hover: "#1D4ED8",
        },
        canvas: "#F8FAFC",
        surface: "#FFFFFF",
        border: "#E2E8F0",
        ink: "#0F172A",
        secondary: "#64748B",
        muted: "#94A3B8",
        success: {
          DEFAULT: "#16A34A",
          bg: "#DCFCE7",
        },
        warning: {
          DEFAULT: "#D97706",
          bg: "#FEF3C7",
        },
        danger: {
          DEFAULT: "#DC2626",
          bg: "#FEE2E2",
        },
        info: {
          DEFAULT: "#0284C7",
          bg: "#E0F2FE",
        },
      },
      borderRadius: {
        card: "12px",
      },
      boxShadow: {
        card: "0 1px 2px rgba(15,23,42,.05)",
        pop: "0 8px 24px -8px rgba(15,23,42,.18)",
      },
    },
  },
  plugins: [],
};
