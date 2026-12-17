import localFont from "next/font/local";

/**
 * The interface face for every oa-designed surface. Numbers, tickers and
 * labels use it too, with tabular figures (`.oa-mono`).
 *
 * Geist, cut to the Latin glyphs, arrows and money signs the site prints
 * (app/styles/fonts, 34 KB against 69 KB for the full file). The weight range
 * stops at 620 on purpose: the design has no heavy type, so `font-bold` renders
 * as a firm semibold instead of a true 700.
 *
 * The CSS variable keeps its original name (`--font-inter-tight`) because
 * dozens of surfaces already read it; only the font behind it changed.
 */
export const uiFont = localFont({
  src: "../../app/styles/fonts/geist-latin.woff2",
  variable: "--font-inter-tight",
  display: "swap",
  weight: "100 620",
  fallback: ["ui-sans-serif", "system-ui", "sans-serif"],
});

/** @deprecated name kept so existing imports keep working; use `uiFont`. */
export const interTight = uiFont;

/**
 * Geist Mono, for code and anything marked `.oa-code`. The same file the
 * `geist` package ships, declared here so it is not preloaded: only a few
 * glyphs on a few pages use it, and a preload made every page download it.
 */
export const monoFont = localFont({
  src: "../../node_modules/geist/dist/fonts/geist-mono/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  adjustFontFallback: false,
  preload: false,
  fallback: ["ui-monospace", "SFMono-Regular", "Roboto Mono", "Menlo", "Monaco", "Liberation Mono", "DejaVu Sans Mono", "Courier New", "monospace"],
  weight: "100 900",
});
