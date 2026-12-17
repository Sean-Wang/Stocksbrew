/**
 * What every share image is built from: the Night canvas, the Studio plate
 * that carries the real data, and the relief, our mark cut as a stack of
 * coloured bands. Used by the page cards (lib/og/cards.tsx) and the portfolio
 * share cards (lib/share/og.tsx).
 *
 * X prints the page title over the bottom of the picture, so everything worth
 * reading sits above `SAFE_BOTTOM`; only the address and the relief go below.
 */

import type * as React from "react";

import { fit, headlineSize } from "@/lib/og/format";
import { C, LogoTile, MoverChip, SANS, type Tone } from "@/lib/og/pieces";
import { textWidth } from "@/lib/og/text-width";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og/url";

/** Night: the canvas and the words on it. `C` (lib/og/pieces.tsx) is Studio, for anything on a white plate. */
export const N = {
  page: "#121619",
  line: "#39434b",
  ink: "#eff2f5",
  muted: "#a9b2ba",
  copper: "#f7b277",
  up: "#64dbaf",
  down: "#ff9196",
} as const;

export function nightTone(tone: Tone | undefined | null): string {
  return tone === "up" ? N.up : tone === "down" ? N.down : N.ink;
}

export const PAD_X = 64;
export const BODY_W = OG_WIDTH - PAD_X * 2;
/** X's title sits over the last 90px. */
export const SAFE_BOTTOM = OG_HEIGHT - 90;
const BODY_TOP = 112;
export const BODY_H = SAFE_BOTTOM - BODY_TOP;

/** "S&P 500" never breaks across lines. */
export function keep(text: string): string {
  return text.replace(/S&P 500/g, "S&P 500");
}

/* ── measuring: Satori neither clamps nor reports a wrap ────────────────── */

/**
 * The height Satori gives one line. It scales `lineHeight` by the face's own ascent and descent over 1.2 (1.3 em for
 * Geist), so a line is 8% taller than CSS would make it; a plate with a fixed height has to count that.
 */
export function lineH(size: number, lineHeight: number): number {
  return size * lineHeight * (1.3 / 1.2);
}

type Setting = { tracking?: number; bold?: boolean };

/** The width of `text` on one line, a little over rather than under: kerning is not counted, and 600 is about 5% wider than 400. */
export function runWidth(text: string, size: number, { tracking = 0, bold = true }: Setting = {}): number {
  return textWidth(text.replace(/\u00a0/g, " "), size) * (bold ? 1.05 : 1) + tracking * size * text.length;
}

/** The height of `text` wrapped at `width`. */
export function blockH(text: string, size: number, { width, lineHeight, ...setting }: Setting & { width: number; lineHeight: number }): number {
  let lines = 1;
  let used = 0;
  for (const word of text.split(" ")) {
    const w = runWidth(word, size, setting);
    const space = used > 0 ? runWidth(" ", size, setting) : 0;
    if (used > 0 && used + space + w > width) {
      lines += 1;
      used = w;
    } else used += space + w;
  }
  return lines * lineH(size, lineHeight);
}

/** The largest size from `largest` down at which wrapped `text` stays within `room`, so a long title never runs into the header or the plate. */
export function sizeToFit(text: string, largest: number, smallest: number, spec: Setting & { width: number; lineHeight: number; room: number }): number {
  let size = largest;
  while (size > smallest && blockH(text, size, spec) > spec.room) size -= 1;
  return size;
}

/** The largest size from `largest` down at which `text` fits on one line of `width`. */
export function oneLineSize(text: string, width: number, largest: number, smallest: number, setting?: Setting): number {
  let size = largest;
  while (size > smallest && runWidth(text, size, setting) > width) size -= 1;
  return size;
}

/** `text` cut to one line of `width`. */
export function clipTo(text: string, size: number, width: number, setting?: Setting): string {
  let max = text.length;
  let out = text;
  while (max > 4 && runWidth(out, size, setting) > width) out = fit(text, --max);
  return out;
}

/** Whether `text` already gives `day` ("Dec 16"; "Dec 1" is not in "Dec 16"). */
export function saysDay(text: string | null | undefined, day: string): boolean {
  return Boolean(text) && new RegExp(`(^|[^\\w])${day}(?!\\d)`).test(text!);
}

/** The eyebrow without its date when the line under it gives the same one: a date is said once. */
function eyebrowOnce(eyebrow: string, footnote: string | null): string {
  const match = /^(.+) · ([A-Z][a-z]{2} \d{1,2}(?:, \d{4})?)$/.exec(eyebrow);
  return match && saysDay(footnote, match[2]!) ? match[1]! : eyebrow;
}

/* ── the relief ─────────────────────────────────────────────────────────── */

const UPPER = "M38 10C26.5 10 17.4 14.8 15.6 23.3C14.1 30.1 16.8 35.8 22.2 38.2";
const LOWER = "M27.3 22.4C31.2 18.2 36.9 20.8 39 26.2C42.8 36.1 35.5 45.2 24.3 46C21 46.2 18 46 14.8 45.5";

/** Band widths in the mark's own 56-unit box, outermost first (7.5 is the mark's stroke). */
const BANDS = [7.5, 6.35, 5.2, 4.05, 2.9, 1.75, 0.5];
const COPPER = ["#6e3118", "#8a3f1f", "#a54a23", "#bd5f33", "#d37a4b", "#e79a6c", "#fbd0aa"];
const SAGE = ["#22322d", "#2e443c", "#3d594e", "#507163", "#698b7b", "#89a897", "#c6d9cb"];
const INK = ["#151a1d", "#171d20", "#192024", "#1b2327", "#1d262b", "#20292f", "#252f36"];

/**
 * The mark as stepped contours, like cut paper or the rings in a cup: copper above, sage below, or ink on ink behind
 * the data cards. `x` and `y` place the corner of the mark's 56-unit box; it may run off the canvas.
 */
export function Relief({ x, y, scale, tone }: { x: number; y: number; scale: number; tone: "colour" | "ink" }) {
  const bands = (d: string, colours: readonly string[]) =>
    BANDS.map((width, index) => <path key={`${d.slice(0, 5)}${width}`} d={d} stroke={colours[index]} strokeWidth={width} strokeLinecap="round" fill="none" />);
  return (
    <svg
      width={OG_WIDTH}
      height={OG_HEIGHT}
      viewBox={`0 0 ${OG_WIDTH} ${OG_HEIGHT}`}
      style={{ display: "flex", position: "absolute", left: 0, top: 0 }}
    >
      <g transform={`translate(${x} ${y}) scale(${scale})`}>
        {bands(UPPER, tone === "ink" ? INK : COPPER)}
        {bands(LOWER, tone === "ink" ? INK : SAGE)}
      </g>
    </svg>
  );
}

/** The brand: copper mark, white wordmark. `size` is the wordmark's. */
export function Lockup({ size }: { size: number }) {
  const mark = Math.round(size * 1.16);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.16) }}>
      <svg width={mark} height={mark} viewBox="0 0 56 56" fill="none" style={{ display: "flex", flexShrink: 0 }}>
        <path d={UPPER} stroke={N.copper} strokeWidth={7.5} strokeLinecap="round" />
        <path d={LOWER} stroke={N.copper} strokeWidth={7.5} strokeLinecap="round" />
      </svg>
      <span style={{ fontSize: size, fontWeight: 600, letterSpacing: "-0.05em", lineHeight: 1, color: N.ink }}>stocksbrew</span>
    </div>
  );
}

/* ── the canvas ─────────────────────────────────────────────────────────── */

export function Canvas({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ width: OG_WIDTH, height: OG_HEIGHT, display: "flex", position: "relative", background: N.page, color: N.ink, fontFamily: SANS }}>
      {children}
    </div>
  );
}

/** The page's address, under the safe line. */
export function Address({ path }: { path: string }) {
  return (
    <span style={{ position: "absolute", left: PAD_X, top: 570, fontSize: 22, color: N.muted }}>{fit(`stocksbrew.online${path === "/" ? "" : path}`, 88)}</span>
  );
}

/**
 * The frame the inner cards share: brand, what this is and its date at the top, the body between the header and the
 * safe line, the address below. `art` shows the relief in colour on the right, for cards that are only words.
 */
export function Frame({
  eyebrow,
  path,
  footnote,
  art = false,
  children,
}: {
  eyebrow: string | null;
  path: string;
  footnote: string | null;
  art?: boolean;
  children: React.ReactNode;
}) {
  const source = footnote ? fit(footnote, 78) : null;
  const label = eyebrow ? fit(eyebrowOnce(eyebrow, source), 48) : null;
  // What the lockup leaves of the header; one line each, so neither reaches the body.
  const headerW = BODY_W - 290;
  return (
    <Canvas>
      {art ? <Relief x={563} y={26} scale={14} tone="colour" /> : <Relief x={478} y={-134} scale={17} tone="ink" />}
      <div style={{ display: "flex", position: "absolute", left: PAD_X, top: 36, width: BODY_W, height: 60, alignItems: "center", justifyContent: "space-between" }}>
        <Lockup size={40} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 5 }}>
          {label ? <span style={{ fontSize: oneLineSize(label, headerW, 25, 19), fontWeight: 500, lineHeight: 1.15, whiteSpace: "nowrap", color: N.ink }}>{label}</span> : null}
          {source ? <span style={{ fontSize: oneLineSize(source, headerW, 19, 15, { bold: false }), lineHeight: 1.15, whiteSpace: "nowrap", color: N.muted }}>{source}</span> : null}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", position: "absolute", left: PAD_X, top: BODY_TOP, width: BODY_W, height: BODY_H }}>
        {children}
      </div>
      <Address path={path} />
    </Canvas>
  );
}

/** How far a plate's lower edge shows under its face. */
export const EDGE = 7;

/**
 * A Studio plate: a white sheet with a visible lower edge, lit against the ink. `height` is the whole plate, edge
 * included; left out, the plate is as tall as what is on it. `shadow` is for a plate lying on the coloured relief.
 */
export function Plate({
  width,
  height,
  padding = "24px 28px",
  gap = 0,
  radius = 26,
  shadow = false,
  fill = C.card,
  children,
}: {
  width: number;
  height?: number;
  padding?: string | number;
  gap?: number;
  radius?: number;
  shadow?: boolean;
  fill?: string;
  children: React.ReactNode;
}) {
  return (
    <div style={{ display: "flex", position: "relative", width, flexShrink: 0, paddingBottom: EDGE, ...(height ? { height } : {}) }}>
      <div
        style={{
          display: "flex",
          position: "absolute",
          left: 0,
          top: EDGE,
          right: 0,
          bottom: 0,
          background: "#aeb8bb",
          borderRadius: radius,
          ...(shadow ? { boxShadow: "0 26px 56px rgba(5, 8, 10, 0.62)" } : {}),
        }}
      />
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          position: "relative",
          width,
          ...(height ? { height: height - EDGE } : {}),
          background: fill,
          color: C.ink,
          borderRadius: radius,
          padding,
          gap,
        }}
      >
        {children}
      </div>
    </div>
  );
}

/* ── the specimen: one stock, our call, its quote and its real closes ───── */

/**
 * The closes as a line, with the window's first close dashed across and the last one marked. `quiet` draws it in grey,
 * for a plate where our call has the colour.
 */
export function PriceLine({ values, width, height, tone, stroke = 5, quiet = false }: { values: number[]; width: number; height: number; tone: Tone; stroke?: number; quiet?: boolean }) {
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = hi - lo || 1;
  const pad = stroke + 5;
  const x = (index: number) => stroke / 2 + (index / Math.max(1, values.length - 1)) * (width - stroke / 2 - pad);
  const y = (value: number) => pad + (1 - (value - lo) / span) * (height - pad * 2);
  const line = values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(1)},${y(value).toFixed(1)}`).join(" ");
  const color = quiet ? C.muted : tone === "up" ? C.up : tone === "down" ? C.down : C.ink;
  const start = y(values[0]!).toFixed(1);
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "flex", flexShrink: 0 }}>
      <line x1={0} x2={width} y1={start} y2={start} stroke={C.faint} strokeWidth={2} strokeDasharray="2 8" strokeLinecap="round" />
      <path d={line} stroke={color} strokeWidth={stroke} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <circle cx={x(values.length - 1).toFixed(1)} cy={y(values[values.length - 1]!).toFixed(1)} r={stroke + 3} fill={color} />
    </svg>
  );
}

/* ── chips ──────────────────────────────────────────────────────────────── */

export type Chip = { ticker: string | null; label: string; display: string; tone: Tone; logo: string | null | undefined };

/** A chip's width at a type size, from the same measures MoverChip draws with; names and figures are set in 500, a little wider than 400. */
function chipWidth(chip: Chip, size: number): number {
  return size * (chip.ticker ? 3.9 : 1.95) + textWidth(chip.label + chip.display, size) * 1.05;
}

const CHIP_GAP = 12;
export const CHIP_ROW_H = 56;

/** Stocks with their moves in one row, at the largest size where all of them fit. */
export function ChipRow({ chips }: { chips: Chip[] }) {
  let list = chips.slice(0, 6);
  let size = 22;
  const total = () => list.reduce((sum, chip) => sum + chipWidth(chip, size), 0) + CHIP_GAP * (list.length - 1);
  while (size > 17 && total() > BODY_W) size -= 1;
  while (list.length > 1 && total() > BODY_W) list = list.slice(0, -1);
  return (
    <div style={{ display: "flex", alignItems: "center", gap: CHIP_GAP, height: CHIP_ROW_H }}>
      {list.map((chip, index) => (
        <MoverChip key={index} ticker={chip.ticker} label={chip.label} display={chip.display} tone={chip.tone} logo={chip.logo} size={size} />
      ))}
    </div>
  );
}

/** Words in outlined pills on the canvas, as many as fit in `rows` rows; one too wide for a row is left out. */
export function WordChips({ words, width, rows, size = 24 }: { words: readonly string[]; width: number; rows: number; size?: number }) {
  const lines: string[][] = [[]];
  let used = 0;
  for (const word of words) {
    const w = textWidth(word, size) * 1.04 + 36;
    if (w > width) continue;
    if (used > 0 && used + 10 + w > width) {
      if (lines.length === rows) break;
      lines.push([]);
      used = 0;
    }
    lines[lines.length - 1]!.push(word);
    used += (used > 0 ? 10 : 0) + w;
  }
  if (lines[0]!.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {lines.map((line, row) => (
        <div key={row} style={{ display: "flex", gap: 10 }}>
          {line.map((word) => (
            <div key={word} style={{ display: "flex", fontSize: size, lineHeight: 1.2, color: N.ink, background: N.page, border: `1.5px solid ${N.line}`, borderRadius: 999, padding: "6px 16px", flexShrink: 0 }}>
              {word}
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ── the poster: one big number ─────────────────────────────────────────── */

/**
 * The big number, its label and the headline on the canvas, a plate with the picture beside them, and the stocks as
 * chips under both. `panel` draws the plate at the size it is given; without one the words take the whole width.
 */
export function Poster({
  figure,
  headline: raw,
  note,
  panel,
  chips,
}: {
  figure: { value: string; label: string; tone: Tone };
  headline: string;
  note: string | null;
  panel: ((width: number, height: number) => React.ReactNode) | null;
  chips: Chip[];
}) {
  const leftW = panel ? 460 : BODY_W;
  const gap = 44;
  const bodyH = chips.length > 0 ? BODY_H - CHIP_ROW_H - 22 : BODY_H;
  const full = chips.length > 0 ? 122 : 148;
  const valueSize = oneLineSize(figure.value, leftW, figure.value.length > 7 ? 92 : figure.value.length > 5 ? 112 : full, 56, { tracking: -0.055 });
  const label = keep(fit(figure.label, 110));
  const headline = keep(fit(raw, panel ? 140 : 150));
  const step = panel ? headlineSize(headline, [[44, 38], [64, 33], [90, 29], [110, 26]], 25) : headlineSize(headline, [[60, 52], [100, 44]], 38);
  const room =
    bodyH -
    lineH(valueSize, 1) -
    6 -
    blockH(label, 26, { width: leftW, lineHeight: 1.2, bold: false }) -
    16 -
    (note ? 14 + blockH(note, 24, { width: leftW, lineHeight: 1.3, bold: false }) : 0);
  const size = sizeToFit(headline, step, 20, { width: leftW, lineHeight: 1.18, tracking: -0.02, room });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 22 }}>
      <div style={{ display: "flex", alignItems: "center", gap, height: bodyH }}>
        <div style={{ display: "flex", flexDirection: "column", width: leftW, flexShrink: 0 }}>
          <span style={{ fontSize: valueSize, fontWeight: 600, lineHeight: 1, letterSpacing: "-0.055em", color: nightTone(figure.tone) }}>{figure.value}</span>
          <span style={{ fontSize: 26, color: N.muted, lineHeight: 1.2, marginTop: 6 }}>{label}</span>
          <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.18, letterSpacing: "-0.02em", marginTop: 16 }}>{headline}</span>
          {note ? <span style={{ fontSize: 24, lineHeight: 1.3, color: N.muted, marginTop: 14 }}>{note}</span> : null}
        </div>
        {panel ? panel(BODY_W - leftW - gap, bodyH) : null}
      </div>
      {chips.length > 0 ? <ChipRow chips={chips} /> : null}
    </div>
  );
}

/** A ticker with its logo, the way a plate names a stock. */
export function StockName({ ticker, logo, size }: { ticker: string; logo: string | null | undefined; size: number }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: Math.round(size * 0.34), flexShrink: 0 }}>
      <LogoTile ticker={ticker} src={logo} size={Math.round(size * 1.6)} />
      <span style={{ fontSize: size, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1 }}>{ticker}</span>
    </div>
  );
}
