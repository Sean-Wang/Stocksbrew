import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{ts,tsx}",
    "./components/**/*.{ts,tsx}",
    "./lib/**/*.{ts,tsx}",
  ],
  darkMode: "class",
  theme: {
    extend: {
      colors: {
        /* Brand / primary */
        primary: {
          DEFAULT: "var(--primary)",
          container: "var(--primary-container)",
          fixed: "var(--primary-fixed)",
          "fixed-dim": "var(--primary-fixed-dim)",
        },
        "on-primary": {
          DEFAULT: "var(--on-primary)",
          container: "var(--on-primary-container)",
          fixed: "var(--on-primary-fixed)",
          "fixed-variant": "var(--on-primary-fixed-variant)",
        },
        "inverse-primary": "var(--inverse-primary)",

        /* Secondary */
        secondary: {
          DEFAULT: "var(--secondary)",
          container: "var(--secondary-container)",
          fixed: "var(--secondary-fixed)",
          "fixed-dim": "var(--secondary-fixed-dim)",
        },
        "on-secondary": {
          DEFAULT: "var(--on-secondary)",
          container: "var(--on-secondary-container)",
          fixed: "var(--on-secondary-fixed)",
          "fixed-variant": "var(--on-secondary-fixed-variant)",
        },

        /* Tertiary */
        tertiary: {
          DEFAULT: "var(--tertiary)",
          container: "var(--tertiary-container)",
          fixed: "var(--tertiary-fixed)",
          "fixed-dim": "var(--tertiary-fixed-dim)",
        },
        "on-tertiary": {
          DEFAULT: "var(--on-tertiary)",
          container: "var(--on-tertiary-container)",
          fixed: "var(--on-tertiary-fixed)",
          "fixed-variant": "var(--on-tertiary-fixed-variant)",
        },

        /* Error */
        error: {
          DEFAULT: "var(--error)",
          container: "var(--error-container)",
        },
        "on-error": {
          DEFAULT: "var(--on-error)",
          container: "var(--on-error-container)",
        },

        /* Background / surfaces */
        background: "var(--background)",
        "on-background": "var(--on-background)",
        surface: {
          DEFAULT: "var(--surface)",
          bright: "var(--surface-bright)",
          dim: "var(--surface-dim)",
          tint: "var(--surface-tint)",
          variant: "var(--surface-variant)",
          "container-lowest": "var(--surface-container-lowest)",
          "container-low": "var(--surface-container-low)",
          container: "var(--surface-container)",
          "container-high": "var(--surface-container-high)",
          "container-highest": "var(--surface-container-highest)",
        },
        "on-surface": {
          DEFAULT: "var(--on-surface)",
          variant: "var(--on-surface-variant)",
        },
        "inverse-surface": "var(--inverse-surface)",
        "inverse-on-surface": "var(--inverse-on-surface)",

        /* Outlines */
        outline: {
          DEFAULT: "var(--outline)",
          variant: "var(--outline-variant)",
        },

        /* Signal colors for charts/badges */
        signal: {
          bullish: "var(--signal-bullish)",
          bearish: "var(--signal-bearish)",
          neutral: "var(--signal-neutral)",
        },
        "accent-terminal": "var(--accent-terminal)",
        "landing-brand": "var(--landing-brand)",
        "landing-mint": "var(--landing-mint)",
        "landing-reddit": "var(--landing-reddit)",

        /* oa-design palette: Studio and Night (see globals.css) */
        /* <alpha-value> lets opacity modifiers work on the CSS variables (bg-oa-fg/30); without it Tailwind skips them silently. */
        oa: {
          page: "color-mix(in srgb, var(--oa-page) calc(<alpha-value> * 100%), transparent)",
          bg: "color-mix(in srgb, var(--oa-bg) calc(<alpha-value> * 100%), transparent)",
          card: "color-mix(in srgb, var(--oa-card) calc(<alpha-value> * 100%), transparent)",
          label: "color-mix(in srgb, var(--oa-label) calc(<alpha-value> * 100%), transparent)",
          fg: "color-mix(in srgb, var(--oa-fg) calc(<alpha-value> * 100%), transparent)",
          border: "color-mix(in srgb, var(--oa-border) calc(<alpha-value> * 100%), transparent)",
          accent: "color-mix(in srgb, var(--oa-accent) calc(<alpha-value> * 100%), transparent)",
          "muted-fg": "color-mix(in srgb, var(--oa-muted-fg) calc(<alpha-value> * 100%), transparent)",
          primary: "color-mix(in srgb, var(--oa-primary) calc(<alpha-value> * 100%), transparent)",
          "primary-fg": "color-mix(in srgb, var(--oa-primary-fg) calc(<alpha-value> * 100%), transparent)",
          ring: "color-mix(in srgb, var(--oa-ring) calc(<alpha-value> * 100%), transparent)",
          secondary: "color-mix(in srgb, var(--oa-secondary) calc(<alpha-value> * 100%), transparent)",
          "secondary-fg": "color-mix(in srgb, var(--oa-secondary-fg) calc(<alpha-value> * 100%), transparent)",
          /* Studio / Night: the sidebar gray, a lit item, ink buttons, and the tints behind green and red text */
          side: "color-mix(in srgb, var(--oa-side) calc(<alpha-value> * 100%), transparent)",
          raised: "color-mix(in srgb, var(--oa-raised) calc(<alpha-value> * 100%), transparent)",
          "border-strong": "color-mix(in srgb, var(--oa-border-strong) calc(<alpha-value> * 100%), transparent)",
          action: "color-mix(in srgb, var(--oa-action) calc(<alpha-value> * 100%), transparent)",
          "action-fg": "color-mix(in srgb, var(--oa-action-fg) calc(<alpha-value> * 100%), transparent)",
          "up-tint": "color-mix(in srgb, var(--oa-up-tint) calc(<alpha-value> * 100%), transparent)",
          "down-tint": "color-mix(in srgb, var(--oa-down-tint) calc(<alpha-value> * 100%), transparent)",
          "line-up": "color-mix(in srgb, var(--oa-line-up) calc(<alpha-value> * 100%), transparent)",
          "line-down": "color-mix(in srgb, var(--oa-line-down) calc(<alpha-value> * 100%), transparent)",
        },
      },
      fontFamily: {
        // One interface face everywhere: Geist (components/oa/font.ts, set on <html> in
        // app/layout.tsx). Satoshi and Plus Jakarta Sans were dropped: no page drew text in them
        // any more, and their stylesheets blocked the first paint of every page.
        headline: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
        body: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
        label: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
        display: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
        // Numbers use the interface face too (tabular figures come from .oa-mono), not a second font.
        mono: ["var(--font-inter-tight)", "ui-sans-serif", "system-ui", "sans-serif"],
      },
      borderRadius: {
        sm: "0.375rem",   /* 6px */
        DEFAULT: "0.5rem", /* 8px */
        md: "0.625rem",    /* 10px */
        lg: "0.75rem",     /* 12px */
        xl: "1rem",        /* 16px */
        "2xl": "1.25rem",  /* 20px */
        "3xl": "1.5rem",   /* 24px */
        full: "9999px",
      },
      boxShadow: {
        card: "var(--shadow-card)",
        "card-hover": "var(--shadow-card-hover)",
        dropdown: "var(--shadow-dropdown)",
        modal: "var(--shadow-modal)",
        glow: "0 0 24px rgba(20,25,30,0.08)",
        inner: "inset 0 2px 4px rgba(0,0,0,0.03)",
      },
      letterSpacing: {
        editorial: "0.12em",
        wide: "0.08em",
        tighter: "-0.04em",
        tight: "-0.02em",
      },
      transitionTimingFunction: {
        "apple-ease": "cubic-bezier(0.25, 0.1, 0.25, 1)",
        "spring": "cubic-bezier(0.34, 1.56, 0.64, 1)",
      },
      keyframes: {
        "stock-ai-marquee": {
          "0%": { transform: "translateX(0)" },
          "100%": { transform: "translateX(-50%)" },
        },
      },
      animation: {
        "stock-ai-marquee": "stock-ai-marquee 42s linear infinite",
      },
    },
  },
  plugins: [require("@tailwindcss/typography")],
};

export default config;
