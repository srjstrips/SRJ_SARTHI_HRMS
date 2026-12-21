import type { Config } from "tailwindcss";

// Tokens are hex CSS vars, which Tailwind can't add alpha to; color-mix makes `bg-success/10` etc. work.
const withAlpha = (cssVar: string) => `color-mix(in srgb, var(${cssVar}) calc(<alpha-value> * 100%), transparent)`;

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        background: "var(--background)",
        sidebar: "var(--sidebar-bg)",
        card: "var(--card-bg)",
        kpi: "var(--kpi-bg)",
        brand: {
          DEFAULT: withAlpha("--brand"),
          hover: "var(--brand-hover)",
          light: "var(--brand-light)",
          50: "var(--brand-50)",
          100: "var(--brand-100)",
          400: "var(--brand-400)",
          500: "var(--brand-500)",
          600: "var(--brand-600)",
        },
        ink: {
          DEFAULT: "var(--text)",
          secondary: "var(--text-secondary)",
          muted: "var(--text-muted)",
          900: "var(--ink-900)",
          800: "var(--ink-800)",
        },
        surface: "var(--surface)",
        line: "var(--border)",
        divider: "var(--divider)",
        success: withAlpha("--success"),
        danger: withAlpha("--danger"),
        warning: withAlpha("--warning"),
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-jakarta)", "var(--font-inter)", "system-ui", "sans-serif"],
        heading: ["var(--font-manrope)", "var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      fontSize: {
        kpi: ["28px", { lineHeight: "1.1", fontWeight: "600" }],
        h1: ["28px", { lineHeight: "1.2", fontWeight: "600" }],
        h2: ["18px", { lineHeight: "1.3", fontWeight: "500" }],
      },
      borderRadius: {
        DEFAULT: "8px",
        card: "10px",
      },
    },
  },
  plugins: [],
} satisfies Config;

