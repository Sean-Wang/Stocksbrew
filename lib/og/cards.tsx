/**
 * The share cards, drawn with Satori (`next/server` ImageResponse) at
 * 1200x630: a Night ink canvas with the words on it, and the real data on
 * white Studio plates (lib/og/frame.tsx). Geist throughout, copper and sage
 * from our own mark. Green and red mean a gain or a loss, our call, or how the
 * news leans, and one thing on a plate has the colour: beside our call or a
 * stock's news, the price and its move are grey. No coloured edges or strips:
 * the owner does not want them on any card. Stocks show their logos.
 *
 * Timelines show these at 330 to 500 pixels wide, so each card has one thing
 * that still reads there, and nothing that matters sits in the bottom 90px,
 * where X prints the page title.
 *
 * Every card is a pure function of an `OgCard` spec built in `lib/og/data.ts`
 * from real data. A field the data cannot fill is null, and the card leaves
 * that part out instead of drawing a placeholder.
 *
 * Satori notes: every element with more than one child needs `display: flex`,
 * there are no CSS variables, and text is not clamped for us, so long text is
 * cut in `fit()` before it gets here. Inside an `<svg>` only plain elements
 * work, no components or fragments.
 */

import { fit, headlineSize, ogTone, whole } from "@/lib/og/format";
import {
  Address,
  BODY_H,
  BODY_W,
  Canvas,
  EDGE,
  Frame,
  Lockup,
  N,
  PAD_X,
  Plate,
  Poster,
  PriceLine,
  Relief,
  StockName,
  WordChips,
  blockH,
  clipTo,
  keep,
  lineH,
  nightTone,
  oneLineSize,
  runWidth,
  saysDay,
  sizeToFit,
} from "@/lib/og/frame";
import { C, LineChart, LogoTile, signedPct, toneColor } from "@/lib/og/pieces";
import { textWidth } from "@/lib/og/text-width";
import type {
  OgCall,
  OgCard,
  OgCheckupCard,
  OgCompareCard,
  OgHoldingsCard,
  OgLandingCard,
  OgLine,
  OgListCard,
  OgListRow,
  OgMapTile,
  OgQuote,
  OgQuoteCard,
  OgReadCard,
  OgRecordCard,
  OgStat,
  OgTextCard,
  OgTone,
  OgVerdict,
} from "@/lib/og/types";
import { CALL_PLAIN } from "@/lib/plain-copy";
import { saidParts } from "@/lib/said-moves";
import { squarify } from "@/lib/portfolio-analysis/money-map";

export { fit };

/* ── pieces on a plate ──────────────────────────────────────────────────── */

function ToneGlyph({ tone, size }: { tone: OgTone; size: number }) {
  if (tone === "flat") {
    return (
      <div style={{ display: "flex", width: size, height: size, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <div style={{ display: "flex", width: size * 0.5, height: size * 0.5, borderRadius: 999, background: C.copper }} />
      </div>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "flex", flexShrink: 0 }}>
      <path d={tone === "up" ? "M12 4 L21 19 L3 19 Z" : "M3 5 L21 5 L12 20 Z"} fill={toneColor(tone)} />
    </svg>
  );
}

/** A move's colour from the one decimal `signedPct` prints, so "0.0%" is neither green nor red. */
function pctTone(value: number | null | undefined): OgTone {
  return ogTone(value == null ? value : Number(value.toFixed(1)));
}

/** A day's move on a white plate: a flat one is grey, so it never reads as a second price. */
function moveColor(value: number | null | undefined): string {
  const tone = pctTone(value);
  return tone === "flat" ? C.muted : toneColor(tone);
}

const CALL_STYLE: Record<OgCall, { bg: string; fg: string }> = {
  Add: { bg: C.upTint, fg: C.up },
  Trim: { bg: C.downTint, fg: C.down },
  Hold: { bg: C.well, fg: C.ink },
};

/** A quote's move and its day on one line: the move in green or red by its printed sign, the day in grey. */
function MoveLine({ change, day, size, lineHeight }: { change: string | null; day: string | null; size: number; lineHeight: number }) {
  const tone: OgTone = !change || !/[1-9]/.test(change) ? "flat" : change.startsWith("+") ? "up" : /^[−-]/.test(change) ? "down" : "flat";
  return (
    <div style={{ display: "flex", columnGap: Math.round(size * 0.27), fontSize: size, lineHeight, whiteSpace: "nowrap", color: C.muted }}>
      {change ? <span style={{ color: tone === "flat" ? C.muted : toneColor(tone) }}>{change}</span> : null}
      {day ? <span>{day}</span> : null}
    </div>
  );
}

/**
 * A headline on the Night canvas with the moves it says in green or red. Satori cannot wrap a line made of several
 * spans, so one with a move is laid out word by word; the rest is one plain span.
 */
function Headline({ text, size, lineHeight, tracking }: { text: string; size: number; lineHeight: number; tracking: number }) {
  const type = { fontSize: size, fontWeight: 600, lineHeight, letterSpacing: `${tracking}em` } as const;
  const words: OgLine[][] = [[]];
  for (const part of saidParts(text)) {
    part.text.split(" ").forEach((piece, index) => {
      if (index > 0) words.push([]);
      if (piece) words[words.length - 1]!.push({ text: piece, tone: part.tone ?? "flat" });
    });
  }
  if (words.every((word) => word.every((piece) => piece.tone === "flat"))) return <span style={type}>{text}</span>;
  const space = runWidth("a b", size, { tracking }) - runWidth("ab", size, { tracking });
  return (
    <div style={{ display: "flex", flexWrap: "wrap", columnGap: space, ...type }}>
      {words.map((word, index) => (
        <div key={index} style={{ display: "flex" }}>
          {word.map((piece, at) => (
            <span key={at} style={{ color: nightTone(piece.tone) }}>{piece.text}</span>
          ))}
        </div>
      ))}
    </div>
  );
}

/** Our call in the words people read (Buy more / Keep / Sell some), in its tone. */
function CallPill({ call, size }: { call: OgCall; size: number }) {
  const style = CALL_STYLE[call];
  return (
    <div
      style={{
        display: "flex",
        background: style.bg,
        color: style.fg,
        borderRadius: 999,
        padding: `${Math.round(size * 0.26)}px ${Math.round(size * 0.7)}px`,
        fontWeight: 600,
        fontSize: size,
        lineHeight: 1.15,
        flexShrink: 0,
      }}
    >
      {CALL_PLAIN[call]}
    </div>
  );
}

function statSize(list: OgStat[]): number {
  const longest = Math.max(...list.map((stat) => stat.value.length));
  return list.length > 3 ? (longest > 8 ? 36 : longest > 6 ? 44 : 54) : longest > 8 ? 48 : 64;
}

/** How tall `StatRow` draws. */
function statRowH(stats: OgStat[]): number {
  const list = stats.slice(0, 4);
  return EDGE + 42 + lineH(23, 1.2) + 8 + lineH(statSize(list), 1.05) + (list.some((stat) => stat.sub) ? 8 + lineH(25, 1.2) : 0);
}

/** Up to four figures, each on its own plate. */
function StatRow({ stats }: { stats: OgStat[] }) {
  const list = stats.slice(0, 4);
  const gap = 18;
  const width = Math.floor((BODY_W - gap * (list.length - 1)) / Math.max(1, list.length));
  const size = statSize(list);
  return (
    <div style={{ display: "flex", gap }}>
      {list.map((stat, index) => (
        <Plate key={index} width={width} padding="20px 24px 22px" gap={8} radius={22}>
          <span style={{ fontSize: 23, lineHeight: 1.2, color: C.muted }}>{fit(stat.label, list.length > 3 ? 18 : 26)}</span>
          <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.045em", color: toneColor(stat.tone) }}>{stat.value}</span>
          {stat.sub ? <span style={{ fontSize: 25, fontWeight: 500, lineHeight: 1.2, color: stat.subTone ? toneColor(stat.subTone) : C.muted }}>{stat.sub}</span> : null}
        </Plate>
      ))}
    </div>
  );
}

/**
 * Whether the headline already gives this stock's move and its day: "NVDA rose 3.2% on Dec 16, …" beside "+3.2%"
 * "on Dec 16" (lib/stock-insights.ts writes it, in whole numbers from 10% up).
 */
function headlineSaysMove(headline: string | null, symbol: string, quote: OgQuote): boolean {
  if (!headline || quote.dayPct === null || !headline.startsWith(`${symbol} `)) return false;
  const day = quote.changeLabel?.replace(/^on /, "").replace(/, \d{4}$/, "");
  if (!day || !saysDay(headline, day)) return false;
  const said = /^(?:(rose|fell) (\d+(?:\.\d+)?)%|was flat\b)/.exec(headline.slice(symbol.length + 1));
  if (!said) return false;
  const abs = Math.abs(quote.dayPct);
  if (!said[1]) return abs < 0.05;
  return (said[1] === "rose") === quote.dayPct > 0 && (said[2] === abs.toFixed(1) || said[2] === abs.toFixed(0));
}

/**
 * The quote's price, move and closes, under whatever the plate says first. `room` is the height left for all of it.
 * `quiet` is for a plate our call leads: the price and the move step down in size. The day's move is always green or red; the
 * line stays grey under it, so a green day never sits on a red year, and is coloured only with no move above it.
 */
function QuoteBody({ quote, width, room, quiet, said }: { quote: OgQuote; width: number; room: number; quiet: boolean; said: string | null }) {
  const tone = pctTone(quote.dayPct);
  const spark = quote.spark && quote.spark.length > 1 ? quote.spark : null;
  const sparkTone: OgTone = quote.sparkPct === null ? "flat" : pctTone(quote.sparkPct);
  const sparkQuiet = quiet || !!quote.change;
  const levelSize = quote.level ? oneLineSize(quote.level, width, quiet ? 50 : 58, 32, { tracking: -0.045 }) : 0;
  const used = lineH(levelSize, 1) + (quote.change ? 8 + 34 : 0);
  const chartH = Math.floor(room - used - 14 - 34);
  return (
    <div style={{ display: "flex", flexDirection: "column", width }}>
      {quote.level ? <span style={{ fontSize: levelSize, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1 }}>{quote.level}</span> : null}
      {quote.change ? (
        <div style={{ display: "flex", alignItems: "center", gap: 9, marginTop: 8, height: 34 }}>
          <ToneGlyph tone={tone} size={quiet ? 18 : 22} />
          <span style={{ fontSize: quiet ? 24 : 29, fontWeight: quiet ? 500 : 600, letterSpacing: "-0.02em", lineHeight: 1.15, color: toneColor(tone) }}>{quote.change}</span>
          {quote.changeLabel ? <span style={{ fontSize: 24, lineHeight: 1.15, color: C.muted }}>{quote.changeLabel}</span> : null}
        </div>
      ) : null}
      {spark && chartH >= 60 ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 14 }}>
          <PriceLine values={spark} width={width} height={chartH} tone={sparkTone} quiet={sparkQuiet} />
          <SparkCaption quote={quote} tone={sparkTone} said={said} />
        </div>
      ) : null}
    </div>
  );
}

/**
 * What stretch the line covers and how far the price came over it. "3 months to Dec 16" is "3 months" when `said`, the
 * text that dates the price, already gives that day.
 */
function SparkCaption({ quote, tone, said }: { quote: OgQuote; tone: OgTone; said: string | null }) {
  const span = /^(\d+ months?) to (.+)$/.exec(quote.sparkLabel ?? "");
  const label = span && saysDay(said, span[2]!) ? span[1]! : (quote.sparkLabel ?? "");
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", height: 34 }}>
      <span style={{ fontSize: 22, lineHeight: 1.15, color: C.muted }}>{label}</span>
      <span style={{ fontSize: 22, fontWeight: 500, lineHeight: 1.15, color: toneColor(tone) }}>{quote.sparkPct === null ? "" : signedPct(quote.sparkPct)}</span>
    </div>
  );
}

/* ── the home card ──────────────────────────────────────────────────────── */

/** One real stock on a lit plate: our call in the biggest type; the quote small with its move in green or red, three months of closes in grey. */
function Specimen({ row, width, height }: { row: NonNullable<OgLandingCard["row"]>; width: number; height: number }) {
  const { quote } = row;
  const inner = width - 64;
  const spark = quote.spark && quote.spark.length > 1 ? quote.spark : null;
  const nameSize = row.ticker.length > 4 ? 36 : 44;
  // What the logo and the ticker leave for the price and its move.
  const quoteW = inner - Math.round(nameSize * 1.94) - runWidth(row.ticker, nameSize, { tracking: -0.035 }) - 16;
  const move = [quote.change, quote.changeLabel].filter(Boolean).join(" ");
  const moveSize = oneLineSize(move, quoteW, 21, 15, { bold: false });
  const callTop = 26;
  const callH = Math.ceil(lineH(25, 1.15) + lineH(86, 1));
  // The plate without its line: its edge and padding, the name row and the call.
  const base = EDGE + 48 + 72 + callTop + callH;
  return (
    <Plate width={width} height={spark ? height : base + 8} padding="28px 32px 20px" radius={34} shadow>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 72 }}>
        <StockName ticker={row.ticker} logo={row.logo} size={nameSize} />
        <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 4 }}>
          {quote.level ? (
            <span style={{ fontSize: oneLineSize(quote.level, quoteW, 30, 20, { tracking: -0.035 }), fontWeight: 500, letterSpacing: "-0.035em", lineHeight: 1.05, whiteSpace: "nowrap" }}>{quote.level}</span>
          ) : null}
          {move ? <MoveLine change={quote.change} day={quote.changeLabel} size={moveSize} lineHeight={1.2} /> : null}
        </div>
      </div>
      <div style={{ display: "flex", flexDirection: "column", marginTop: callTop }}>
        <span style={{ fontSize: 25, lineHeight: 1.15, color: C.muted }}>Our call</span>
        <span style={{ fontSize: 86, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1, color: CALL_STYLE[row.call].fg }}>{CALL_PLAIN[row.call]}</span>
      </div>
      {spark ? (
        <div style={{ display: "flex", flexDirection: "column", marginTop: 12 }}>
          <PriceLine values={spark} width={inner} height={height - base - 12 - 34} tone="flat" quiet />
          <SparkCaption quote={quote} tone={pctTone(quote.sparkPct)} said={quote.changeLabel} />
        </div>
      ) : null}
    </Plate>
  );
}

/**
 * The home card. Left, the question everyone who owns a stock has; right, the answer for one real stock today, on a
 * plate lying over our mark. With no stock to show, the mark is the picture.
 */
function LandingCard({ card }: { card: OgLandingCard }) {
  const width = 440;
  const height = 452;
  return (
    <Canvas>
      {card.row ? <Relief x={474} y={-134} scale={17} tone="colour" /> : <Relief x={512} y={-68} scale={13.6} tone="colour" />}
      <div style={{ display: "flex", flexDirection: "column", position: "absolute", left: PAD_X, top: 46 }}>
        {/* 46 + 70 + 24 + three lines of 111 + 20 + 39: the line under the question ends at 532, above SAFE_BOTTOM. */}
        <Lockup size={60} />
        <div style={{ display: "flex", flexDirection: "column", marginTop: 24 }}>
          {card.lines.map((line) => (
            <span key={line} style={{ fontSize: 110, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 0.93, whiteSpace: "nowrap" }}>
              {line}
            </span>
          ))}
        </div>
        <span style={{ fontSize: 30, lineHeight: 1.2, letterSpacing: "-0.01em", color: N.muted, marginTop: 20, whiteSpace: "nowrap" }}>{card.sub}</span>
      </div>
      {card.row ? (
        <div style={{ display: "flex", alignItems: "center", position: "absolute", left: 672, top: 80, height }}>
          <Specimen row={card.row} width={width} height={height} />
        </div>
      ) : null}
      <Address path="/" />
    </Canvas>
  );
}

/* ── reads ──────────────────────────────────────────────────────────────── */

const LINE_SIZE = 27;
const LINE_W = BODY_W - 60 - 38;

/** How tall `LinesPlate` draws. */
function linesPlateH(lines: OgLine[]): number {
  return EDGE + 48 + 16 * (lines.length - 1) + lines.reduce((sum, line) => sum + blockH(keep(fit(line.text, 130)), LINE_SIZE, { width: LINE_W, lineHeight: 1.28, bold: false }), 0);
}

/** The read's supporting sentences on one plate. */
function LinesPlate({ lines }: { lines: OgLine[] }) {
  return (
    <Plate width={BODY_W} padding="24px 30px" gap={16}>
      {lines.map((line, index) => (
        <div key={index} style={{ display: "flex", alignItems: "flex-start", gap: 16 }}>
          <div style={{ display: "flex", marginTop: 6 }}>
            <ToneGlyph tone={line.tone} size={22} />
          </div>
          <span style={{ fontSize: LINE_SIZE, lineHeight: 1.28, width: LINE_W }}>{keep(fit(line.text, 130))}</span>
        </div>
      ))}
    </Plate>
  );
}

function ReadCard({ card }: { card: OgReadCard }) {
  if (card.figure) {
    const curve = card.curve && card.curve.mine.length > 1 ? card.curve : null;
    const chips = (card.chips ?? []).map((chip) => ({ ...chip, label: chip.ticker }));
    return (
      <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
        <Poster
          figure={card.figure}
          headline={card.headline}
          note={!curve && chips.length === 0 && card.lines[0] ? fit(card.lines[0].text, 120) : null}
          chips={chips}
          panel={
            curve
              ? (width, height) => (
                  <Plate width={width} height={height} padding="22px 28px 14px" gap={12}>
                    <span style={{ fontSize: 23, lineHeight: 1.2, color: C.muted }}>{keep(fit(curve.title, 46))}</span>
                    <LineChart mine={curve.mine} market={curve.market} labels={curve.labels} width={width - 56} height={height - EDGE - 36 - 30 - 12} mineLabel={curve.mineLabel} />
                  </Plate>
                )
              : null
          }
        />
      </Frame>
    );
  }
  // 140 characters still fit at the smallest size with a line under them (lib/og/format.ts OG_HEADLINE_MAX).
  const headline = keep(fit(card.headline, 140));
  const stats = card.stats ?? [];
  const lines = stats.length > 0 ? [] : card.lines.slice(0, headline.length > 100 ? 1 : 2);
  const alone = stats.length === 0 && lines.length === 0;
  // Only a headline: the words take the left, and the mark is the picture, as on the word cards.
  if (alone) {
    return (
      <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote} art>
        <div style={{ display: "flex", width: 630 }}>
          <span style={{ fontSize: headlineSize(headline, [[24, 80], [40, 70], [58, 62], [80, 56], [110, 50]], 46), fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.045em" }}>{headline}</span>
        </div>
      </Frame>
    );
  }
  const step = headlineSize(headline, [[48, 78], [80, 60], [100, 54], [120, 52]], 48);
  const room = BODY_H - (lines.length > 0 ? 28 + linesPlateH(lines) : 0) - (stats.length > 0 ? 28 + statRowH(stats) : 0);
  const size = sizeToFit(headline, step, 34, { width: BODY_W, lineHeight: 1.05, tracking: -0.042, room });
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", gap: 28 }}>
        <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.042em" }}>{headline}</span>
        {lines.length > 0 ? <LinesPlate lines={lines} /> : null}
        {stats.length > 0 ? <StatRow stats={stats} /> : null}
      </div>
    </Frame>
  );
}

/* ── a stock or a market asset ──────────────────────────────────────────── */

function QuoteCard({ card }: { card: OgQuoteCard }) {
  const headline = card.headline ? keep(fit(card.headline, 105)) : null;
  const hasPlate = Boolean(card.quote.level || (card.quote.spark && card.quote.spark.length > 1));
  const plateW = 448;
  const leftW = hasPlate ? BODY_W - plateW - 48 : BODY_W;
  // The reason only where it leaves the headline room: two lines, whole, or not at all.
  const note = card.note && (!headline || headline.length <= 80) ? whole(card.note, headline ? 90 : 130) : null;
  const callH = card.call ? Math.ceil(lineH(25, 1) + 4 + lineH(74, 1)) + 20 : 0;
  const nameW = leftW - (card.showLogo ? 122 : 0);
  const symbolSize = oneLineSize(card.symbol, nameW, card.symbol.length > 6 ? 62 : 86, 40, { tracking: -0.05 });
  const name = card.name ? clipTo(fit(card.name, 32), 27, nameW, { bold: false }) : null;
  const idH = Math.max(card.showLogo ? 100 : 0, lineH(symbolSize, 0.95) + (name ? 6 + lineH(27, 1.15) : 0));
  const room =
    BODY_H -
    idH -
    24 -
    (note ? 24 + blockH(keep(note), 26, { width: leftW, lineHeight: 1.28, bold: false }) : 0) -
    (card.call && !hasPlate ? 24 + 20 + lineH(38, 1.15) : 0);
  const size = headline ? sizeToFit(headline, headlineSize(headline, [[50, 50], [80, 43]], 38), 26, { width: leftW, lineHeight: 1.12, tracking: -0.032, room }) : 0;
  // A move the headline already gives is not repeated on the plate; the price, the line and its three months stay.
  const quote = headlineSaysMove(headline, card.symbol, card.quote) ? { ...card.quote, change: null, changeLabel: null } : card.quote;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", alignItems: "center", gap: 48, height: BODY_H }}>
        <div style={{ display: "flex", flexDirection: "column", width: leftW, flexShrink: 0, gap: 24 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 22 }}>
            {card.showLogo ? <LogoTile ticker={card.symbol} src={card.logo} size={100} /> : null}
            <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
              <span style={{ fontSize: symbolSize, fontWeight: 600, letterSpacing: "-0.05em", lineHeight: 0.95 }}>{card.symbol}</span>
              {name ? <span style={{ fontSize: 27, lineHeight: 1.15, color: N.muted }}>{name}</span> : null}
            </div>
          </div>
          {headline ? <Headline text={headline} size={size} lineHeight={1.12} tracking={-0.032} /> : null}
          {note ? <span style={{ fontSize: 26, color: N.muted, lineHeight: 1.28 }}>{keep(note)}</span> : null}
          {card.call && !hasPlate ? (
            <div style={{ display: "flex" }}>
              <CallPill call={card.call} size={38} />
            </div>
          ) : null}
        </div>
        {hasPlate ? (
          <Plate width={plateW} height={BODY_H} padding="26px 32px 20px" radius={30}>
            {card.call ? (
              <div style={{ display: "flex", flexDirection: "column", height: callH }}>
                <span style={{ fontSize: 25, lineHeight: 1, color: C.muted }}>Our call</span>
                <span style={{ fontSize: 74, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1, marginTop: 4, color: CALL_STYLE[card.call].fg }}>{CALL_PLAIN[card.call]}</span>
              </div>
            ) : null}
            <QuoteBody quote={quote} width={plateW - 64} room={BODY_H - EDGE - 46 - callH} quiet={card.call !== null} said={card.footnote} />
          </Plate>
        ) : null}
      </div>
    </Frame>
  );
}

/* ── compare ────────────────────────────────────────────────────────────── */

/** Shorter figure names for three or four columns, so a name and its value share one line. */
const NARROW_LABELS: Record<string, string> = { "Forward P/E": "Fwd P/E", "Revenue growth": "Sales growth" };

/** Stocks side by side, a plate each. The best value of each figure sits on a tint, with no bars (owner, Dec 3). */
function CompareCard({ card }: { card: OgCompareCard }) {
  const cols = card.columns.slice(0, 4);
  const headline = keep(card.headline ? fit(card.headline, 95) : cols.map((col) => col.ticker).join(" vs "));
  const narrow = cols.length > 2;
  const gap = 18;
  const width = Math.floor((BODY_W - gap * (cols.length - 1)) / Math.max(1, cols.length));
  const rowGap = narrow ? 12 : 14;
  // The price, its move and its own day take a second line when one column is too narrow for them.
  const priceLines = cols.some((col) => {
    if (!col.price) return false;
    const used =
      runWidth(col.price, narrow ? 32 : 44, { tracking: -0.04 }) +
      (col.dayPct != null ? 10 + runWidth(signedPct(col.dayPct), narrow ? 22 : 28) : 0) +
      (col.priceDay ? 10 + runWidth(col.priceDay, narrow ? 19 : 22, { bold: false }) : 0);
    return used > width - (narrow ? 40 : 52);
  })
    ? 2
    : 1;
  const plateH = EDGE + (narrow ? 36 + 68 : 40 + 64) + rowGap * 2 + priceLines * lineH(narrow ? 32 : 44, 1.1) + 10 + 35 * 3;
  const size = sizeToFit(headline, headlineSize(headline, [[30, 72], [60, 46]], 43), 30, { width: BODY_W, lineHeight: 1.06, tracking: -0.04, room: BODY_H - 24 - plateH });
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <Headline text={headline} size={size} lineHeight={1.06} tracking={-0.04} />
        <div style={{ display: "flex", gap }}>
          {cols.map((col) => {
            const call = col.call ? <CallPill call={col.call} size={narrow ? 19 : 26} /> : null;
            return (
              <Plate key={col.ticker} width={width} padding={narrow ? "18px 20px" : "20px 26px"} gap={rowGap} radius={24}>
                <div style={{ display: "flex", alignItems: "center", gap: narrow ? 12 : 16, height: narrow ? 68 : 64 }}>
                  <LogoTile ticker={col.ticker} src={col.logo} size={narrow ? 54 : 64} />
                  <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", gap: 5, flexGrow: 1 }}>
                    <span style={{ fontSize: narrow ? 30 : 42, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1 }}>{col.ticker}</span>
                    {narrow ? call : null}
                    {!narrow && col.name ? <span style={{ fontSize: 20, lineHeight: 1.1, color: C.muted }}>{fit(col.name, 20)}</span> : null}
                  </div>
                  {narrow ? null : call}
                </div>
                {col.price ? (
                  <div style={{ display: "flex", alignItems: "baseline", flexWrap: "wrap", columnGap: 10 }}>
                    <span style={{ fontSize: narrow ? 32 : 44, fontWeight: 600, letterSpacing: "-0.04em", lineHeight: 1.1 }}>{col.price}</span>
                    {col.dayPct != null ? <span style={{ fontSize: narrow ? 22 : 28, fontWeight: 600, lineHeight: 1.1, color: moveColor(col.dayPct) }}>{signedPct(col.dayPct)}</span> : null}
                    {col.priceDay ? <span style={{ fontSize: narrow ? 19 : 22, lineHeight: 1.1, color: C.muted }}>{col.priceDay}</span> : null}
                  </div>
                ) : null}
                <div style={{ display: "flex", flexDirection: "column", borderTop: `1.5px solid ${C.border}`, paddingTop: 8 }}>
                  {col.stats.slice(0, 3).map((stat) => (
                    <div key={stat.label} style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 35 }}>
                      <span style={{ fontSize: narrow ? 19 : 23, color: C.muted }}>{narrow ? (NARROW_LABELS[stat.label] ?? stat.label) : stat.label}</span>
                      <div style={{ display: "flex", alignItems: "center", height: 29, borderRadius: 9, padding: "0 9px", ...(stat.bar?.best ? { background: C.copperTint } : {}) }}>
                        <span style={{ fontSize: narrow ? 22 : 26, fontWeight: 600, lineHeight: 1.1, letterSpacing: "-0.02em", color: toneColor(stat.tone) }}>{stat.value}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </Plate>
            );
          })}
        </div>
      </div>
    </Frame>
  );
}

/* ── lists ──────────────────────────────────────────────────────────────── */

const TILE_H = 262;

/** The facts that say how a stock's stories lean: "51%" negative, "Mixed" tone (lib/og/data.ts toneFact). */
const LEAN = /^(?:positive|negative|neutral|tone)$/;

/** A row's move, or null when it has none ("—" is a stock without a quote, lib/og/rules.ts tileMove). */
function moveOf(row: OgListRow): string | null {
  return row.value && row.value !== "—" ? row.value : null;
}

/**
 * Stocks side by side as equal plates. A row with facts is about its news: how the stories lean is the big figure and
 * the colour (the story count when they lean nowhere), and the quote sits small in the corner, its move in green or red. Any other row is about
 * its move: that is the big figure, with the reason under it.
 */
function StockPlates({ rows, footnote }: { rows: OgListRow[]; footnote: string | null }) {
  const list = rows.slice(0, 3);
  const gap = 18;
  const width = Math.floor((BODY_W - gap * 2) / 3);
  const inner = width - 44;
  // One day behind every move, and the header gives it: not said again on each tile.
  const days = [...new Set(list.filter(moveOf).map((row) => row.valueLabel ?? null))];
  const dated = days.length === 1 && days[0] !== null && saysDay(footnote, days[0]!.replace(/^on /, ""));
  // Room a headline would take goes to the lead figure when no tile has one.
  const leadSize = list.some((row) => row.facts?.length && row.note) ? 62 : 78;
  return (
    <div style={{ display: "flex", gap }}>
      {list.map((row, index) => {
        const ticker = row.ticker ?? row.label;
        const facts = row.facts ?? [];
        const lead = facts.find((fact) => LEAN.test(fact.label)) ?? facts[0] ?? null;
        if (lead) {
          const day = dated ? null : (row.valueLabel?.replace(/^on /, "") ?? null);
          const move = [moveOf(row), moveOf(row) ? day : null].filter(Boolean).join(" ");
          const nameSize = ticker.length > 4 ? 28 : 32;
          const quoteW = inner - Math.round(nameSize * 1.94) - runWidth(ticker, nameSize, { tracking: -0.035 }) - 14;
          return (
            <Plate key={`${row.label}-${index}`} width={width} height={TILE_H} padding="20px 22px" radius={24}>
              <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 54 }}>
                <StockName ticker={ticker} logo={row.logo} size={nameSize} />
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                  {row.price ? <span style={{ fontSize: oneLineSize(row.price, quoteW, 23, 16), fontWeight: 500, lineHeight: 1.1, whiteSpace: "nowrap", color: C.muted }}>{row.price}</span> : null}
                  {move ? <MoveLine change={moveOf(row)} day={moveOf(row) ? day : null} size={oneLineSize(move, quoteW, 20, 15, { bold: false })} lineHeight={1.1} /> : null}
                </div>
              </div>
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 12 }}>
                <span style={{ fontSize: leadSize, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1, color: toneColor(lead.tone) }}>{lead.value}</span>
                <span style={{ fontSize: 22, lineHeight: 1.1 }}>{lead.label}</span>
              </div>
              <div style={{ display: "flex", gap: 22, marginTop: 8 }}>
                {facts
                  .filter((fact) => fact !== lead)
                  .slice(0, 2)
                  .map((fact) => (
                    <div key={fact.label} style={{ display: "flex", alignItems: "baseline", gap: 6 }}>
                      <span style={{ fontSize: 23, fontWeight: 500, lineHeight: 1.15 }}>{fact.value}</span>
                      <span style={{ fontSize: 21, lineHeight: 1.15, color: C.muted }}>{fact.label}</span>
                    </div>
                  ))}
              </div>
              {row.note ? (
                // Chosen to fit whole in one line, measured with this font and size (lib/og/rules.ts TILE_HEADLINE); never cut.
                <span style={{ fontSize: 22, lineHeight: 1.25, marginTop: "auto", whiteSpace: "nowrap" }}>{row.note}</span>
              ) : null}
            </Plate>
          );
        }
        const note = row.note ? keep(fit(row.note, 76)) : null;
        // The plate less its edge, padding, name row and figure; a third line may lean on the bottom padding.
        const room = TILE_H - EDGE - 30 - 52 - (row.value ? 10 + lineH(62, 1) : 0) - 8;
        return (
          <Plate key={`${row.label}-${index}`} width={width} height={TILE_H} padding="20px 22px" radius={24}>
            <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 52 }}>
              <StockName ticker={ticker} logo={row.logo} size={32} />
              {row.price ? <span style={{ fontSize: 25, color: C.muted }}>{row.price}</span> : null}
            </div>
            {row.value ? (
              <div style={{ display: "flex", alignItems: "baseline", gap: 10, marginTop: 10 }}>
                <span style={{ fontSize: 62, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1, color: toneColor(row.tone) }}>{row.value}</span>
                {row.valueLabel && !dated ? <span style={{ fontSize: 22, lineHeight: 1.1, color: C.muted }}>{row.valueLabel}</span> : null}
              </div>
            ) : null}
            {note ? <span style={{ fontSize: sizeToFit(note, 22, 17, { width: inner, lineHeight: 1.22, bold: false, room }), lineHeight: 1.22, marginTop: 8 }}>{note}</span> : null}
          </Plate>
        );
      })}
    </div>
  );
}

function ListCard({ card }: { card: OgListCard }) {
  if (card.rows.some((row) => row.ticker)) {
    const headline = keep(fit(card.headline, 110));
    const setting = { tracking: -0.04 };
    // On one line when a slightly smaller size gets it there, rather than leaving a word alone on a second.
    const single = oneLineSize(headline, BODY_W, 58, 48, setting);
    const size =
      runWidth(headline, single, setting) <= BODY_W
        ? single
        : sizeToFit(headline, headlineSize(headline, [[50, 58], [80, 50]], 43), 32, { width: BODY_W, lineHeight: 1.05, ...setting, room: BODY_H - 24 - TILE_H });
    return (
      <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.04em" }}>{headline}</span>
          <StockPlates rows={card.rows} footnote={card.footnote} />
        </div>
      </Frame>
    );
  }
  const headline = keep(fit(card.headline, 100));
  const rows = card.rows.slice(0, 3);
  // The label column is as wide as its longest label needs ("Nov 12", "62%", "EURUSD").
  const labelW = Math.max(...rows.map((row) => row.label.length)) > 4 ? 140 : 100;
  const rowsH = rows.reduce((sum, row) => {
    const width = BODY_W - 60 - labelW - 20 - (row.value ? 160 : 0);
    return sum + 24 + Math.max(lineH(33, 1.1), blockH(keep(fit(row.note, 90)), 26, { width, lineHeight: 1.22, bold: false }));
  }, EDGE + 12);
  const size = sizeToFit(headline, headlineSize(headline, [[45, 58], [75, 52]], 45), 32, { width: BODY_W, lineHeight: 1.05, tracking: -0.04, room: BODY_H - 24 - rowsH });
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
        <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.05, letterSpacing: "-0.04em" }}>{headline}</span>
        <Plate width={BODY_W} padding="6px 30px">
          {rows.map((row, index) => (
            <div
              key={`${row.label}-${index}`}
              style={{ display: "flex", alignItems: "center", gap: 20, padding: "11px 0", ...(index === 0 ? {} : { borderTop: `1.5px solid ${C.border}` }) }}
            >
              <span style={{ fontSize: 33, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1.1, width: labelW, flexShrink: 0 }}>{row.label}</span>
              {row.value ? (
                <span style={{ fontSize: 33, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1.1, width: 140, flexShrink: 0, color: toneColor(row.tone) }}>{row.value}</span>
              ) : null}
              <span style={{ fontSize: 26, flex: 1, lineHeight: 1.22 }}>{keep(fit(row.note, 90))}</span>
            </div>
          ))}
        </Plate>
      </div>
    </Frame>
  );
}

/* ── records: a fund, a lawmaker, a strategy, a theme, a basket ─────────── */

/** The record's line against its benchmark, both from the same starting point; the benchmark is the dotted one. */
function RecordLines({ values, benchmark, width, height }: { values: number[]; benchmark: number[] | null; width: number; height: number }) {
  const other = benchmark && benchmark.length > 1 ? benchmark : null;
  const all = other ? [...values, ...other] : values;
  const lo = Math.min(...all);
  const span = Math.max(...all) - lo || 1;
  const pad = 7;
  const path = (series: number[]) =>
    series
      .map((value, index) => `${index === 0 ? "M" : "L"}${(pad + (index / Math.max(1, series.length - 1)) * (width - pad * 2)).toFixed(1)},${(pad + (1 - (value - lo) / span) * (height - pad * 2)).toFixed(1)}`)
      .join(" ");
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} style={{ display: "flex", flexShrink: 0 }}>
      {other ? <path d={path(other)} stroke={C.faint} strokeWidth={3} fill="none" strokeDasharray="2 8" strokeLinejoin="round" strokeLinecap="round" /> : null}
      <path d={path(values)} stroke={C.ink} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

function RecordPlate({ record, width }: { record: NonNullable<OgRecordCard["record"]>; width: number }) {
  const inner = width - 60;
  const period = record.period ? fit(record.period, 84) : null;
  // Only the big return is coloured; the lines under it are context and stay quiet.
  const bigs = record.rows.filter((row) => row.big).length;
  const used = 46 + 28 + bigs * (lineH(74, 1) + lineH(22, 1.2) + 12) + (record.rows.length - bigs) * 42 + (period ? 10 + 2 * lineH(18, 1.25) : 0);
  const chartH = Math.floor(Math.min(150, BODY_H - EDGE - used - 12));
  return (
    <Plate width={width} {...(record.spark ? { height: BODY_H } : {})} padding="24px 30px 22px" radius={30}>
      <span style={{ fontSize: 21, lineHeight: 1.2, color: C.muted, height: 28 }}>{fit(record.title, 38)}</span>
      {record.rows.map((row) =>
        row.big ? (
          <div key={row.label} style={{ display: "flex", flexDirection: "column", marginTop: 12 }}>
            <span style={{ fontSize: 74, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1, color: toneColor(row.tone) }}>{row.value}</span>
            <span style={{ fontSize: 22, lineHeight: 1.2 }}>{row.label}</span>
          </div>
        ) : (
          <div key={row.label} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: 42 }}>
            <span style={{ fontSize: 23, color: C.muted }}>{row.label}</span>
            <span style={{ fontSize: 27, fontWeight: 500, letterSpacing: "-0.025em" }}>{row.value}</span>
          </div>
        ),
      )}
      {record.spark && record.spark.length > 1 && chartH >= 44 ? (
        <div style={{ display: "flex", marginTop: 12 }}>
          <RecordLines values={record.spark} benchmark={record.benchmark} width={inner} height={chartH} />
        </div>
      ) : null}
      {period ? <span style={{ fontSize: 18, color: C.muted, lineHeight: 1.25, marginTop: record.spark ? "auto" : 12 }}>{keep(period)}</span> : null}
    </Plate>
  );
}

function RecordCard({ card }: { card: OgRecordCard }) {
  const plateW = 440;
  const record = card.record;
  const leftW = record ? BODY_W - plateW - 48 : BODY_W;
  const title = fit(card.title, 60);
  const headline = card.headline ? keep(fit(card.headline, 112)) : null;
  const room =
    BODY_H -
    (card.subtitle ? 8 + blockH(fit(card.subtitle, 44), 25, { width: leftW, lineHeight: 1.2, bold: false }) : 0) -
    (headline ? 20 + blockH(headline, 29, { width: leftW, lineHeight: 1.24, tracking: -0.015 }) : 0) -
    (card.chips.length > 0 ? 20 + (card.chipsLabel ? lineH(22, 1.2) + 9 : 0) + lineH(24, 1.2) + 15 : 0);
  const titleSize = sizeToFit(title, headlineSize(title, [[14, 82], [22, 70], [36, 56]], 46), 32, { width: leftW, lineHeight: 1, tracking: -0.047, room });
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", alignItems: "center", gap: 48, height: BODY_H }}>
        <div style={{ display: "flex", flexDirection: "column", width: leftW, flexShrink: 0, gap: 20 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <span style={{ fontSize: titleSize, fontWeight: 600, lineHeight: 1, letterSpacing: "-0.047em" }}>{title}</span>
            {card.subtitle ? <span style={{ fontSize: 25, lineHeight: 1.2, color: N.muted }}>{fit(card.subtitle, 44)}</span> : null}
          </div>
          {headline ? <span style={{ fontSize: 29, lineHeight: 1.24, fontWeight: 500, letterSpacing: "-0.015em" }}>{headline}</span> : null}
          {card.chips.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 9 }}>
              {card.chipsLabel ? <span style={{ fontSize: 22, lineHeight: 1.2, color: N.muted }}>{card.chipsLabel}</span> : null}
              <WordChips words={card.chips.slice(0, 6)} width={leftW} rows={1} />
            </div>
          ) : null}
        </div>
        {record ? <RecordPlate record={record} width={plateW} /> : null}
      </div>
    </Frame>
  );
}

/* ── holdings ───────────────────────────────────────────────────────────── */

/** A portfolio's holdings: the title and total value on the canvas, the biggest positions as rows on a plate. */
function HoldingsCard({ card }: { card: OgHoldingsCard }) {
  const rows = card.rows.slice(0, 6);
  const total = card.total;
  const tone = pctTone(total?.dayPct);
  const rowH = rows.length > 5 ? 66 : 74;
  const leftW = 384;
  const plateW = BODY_W - leftW - 40;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", alignItems: "center", gap: 40, height: BODY_H }}>
        <div style={{ display: "flex", flexDirection: "column", width: leftW, flexShrink: 0, gap: 34 }}>
          <span style={{ fontSize: 56, fontWeight: 600, lineHeight: 1.02, letterSpacing: "-0.045em" }}>{fit(card.title, 40)}</span>
          {total ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
              <span style={{ fontSize: total.value.length > 9 ? 66 : 80, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1 }}>{total.value}</span>
              {total.change ? (
                <div style={{ display: "flex", flexWrap: "wrap", alignItems: "baseline", columnGap: 9 }}>
                  <span style={{ fontSize: 29, fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.02em", color: nightTone(tone) }}>{total.change}</span>
                  {total.label ? <span style={{ fontSize: 25, lineHeight: 1.2, color: N.muted }}>{total.label}</span> : null}
                </div>
              ) : null}
            </div>
          ) : card.coverage ? (
            <span style={{ fontSize: 28, lineHeight: 1.25, color: N.muted }}>{fit(card.coverage, 44)}</span>
          ) : null}
        </div>
        <Plate width={plateW} padding="8px 26px" radius={30}>
          {rows.map((row, index) => (
            <div
              key={row.ticker}
              style={{ display: "flex", alignItems: "center", height: rowH, ...(index === 0 ? {} : { borderTop: `1.5px solid ${C.border}` }) }}
            >
              <div style={{ display: "flex", width: 190, flexShrink: 0 }}>
                <StockName ticker={row.ticker} logo={row.logo} size={28} />
              </div>
              <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                <span style={{ fontSize: 25, lineHeight: 1.15, color: C.muted }}>{row.price ?? ""}</span>
                {row.day ? <span style={{ fontSize: 18, lineHeight: 1.15, color: C.muted }}>{row.day}</span> : null}
              </div>
              <div style={{ display: "flex", width: 104, flexShrink: 0, justifyContent: "flex-end" }}>
                <span style={{ fontSize: 27, fontWeight: 600, letterSpacing: "-0.02em", color: moveColor(row.dayPct) }}>{row.dayPct != null ? signedPct(row.dayPct) : ""}</span>
              </div>
              <div style={{ display: "flex", width: 146, flexShrink: 0, justifyContent: "flex-end" }}>{row.call ? <CallPill call={row.call} size={22} /> : null}</div>
            </div>
          ))}
        </Plate>
      </div>
    </Frame>
  );
}

/* ── words ──────────────────────────────────────────────────────────────── */

function TextCard({ card }: { card: OgTextCard }) {
  const title = keep(fit(card.title, 90));
  if (card.stats && card.stats.length > 0) {
    const sub = whole(card.sub, 84);
    const room = BODY_H - 26 - statRowH(card.stats) - (sub ? 14 + blockH(sub, 27, { width: BODY_W, lineHeight: 1.25, bold: false }) : 0);
    const size = sizeToFit(title, headlineSize(title, [[30, 82], [55, 66]], 54), 34, { width: BODY_W, lineHeight: 1.04, tracking: -0.045, room });
    return (
      <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
        <div style={{ display: "flex", flexDirection: "column", gap: 26 }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.04, letterSpacing: "-0.045em" }}>{title}</span>
            {sub ? <span style={{ fontSize: 27, lineHeight: 1.25, color: N.muted }}>{sub}</span> : null}
          </div>
          <StatRow stats={card.stats} />
        </div>
      </Frame>
    );
  }
  // Only words: they take the left, and the mark is the picture.
  const width = 630;
  const sub = whole(card.sub, 110);
  const room =
    BODY_H -
    (sub ? 24 + blockH(keep(sub), 28, { width, lineHeight: 1.28, bold: false }) : 0) -
    (card.chips && card.chips.length > 0 ? 24 + 10 + 2 * (lineH(24, 1.2) + 15) : 0);
  const size = sizeToFit(title, headlineSize(title, [[24, 80], [40, 70], [58, 60], [75, 52]], 47), 34, { width, lineHeight: 1.02, tracking: -0.047, room });
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote} art>
      <div style={{ display: "flex", flexDirection: "column", gap: 24, width }}>
        <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.02, letterSpacing: "-0.047em" }}>{title}</span>
        {sub ? <span style={{ fontSize: 28, lineHeight: 1.28, color: N.muted }}>{keep(sub)}</span> : null}
        {card.chips && card.chips.length > 0 ? <WordChips words={card.chips} width={width} rows={2} /> : null}
      </div>
    </Frame>
  );
}

/* ── checkup (Analysis) ─────────────────────────────────────────────────── */

function mapPct(value: number): string {
  return `${value >= 9.95 ? Math.round(value) : value.toFixed(1)}%`;
}

/** The money map: squarified tiles (the page's own layout), each with its logo, ticker and share when it has room. */
function MapTiles({ tiles, width, height }: { tiles: OgMapTile[]; width: number; height: number }) {
  const ordered = [...tiles].sort((a, b) => (a.ticker === null ? 1 : b.ticker === null ? -1 : b.weight - a.weight));
  const rects = squarify(
    ordered.map((tile) => tile.weight),
    { x: 0, y: 0, w: width, h: height },
  );
  return (
    <div style={{ display: "flex", position: "relative", width, height }}>
      {ordered.map((tile, index) => {
        const rect = rects[index]!;
        const roomy = rect.w >= 100 && rect.h >= 92;
        // Width left inside the tile's gap and padding; semibold runs a little wider than the measured 400.
        const inner = rect.w - 4 - 28;
        const measure = (text: string, size: number) => textWidth(text, size) * 1.06;
        const tickerW = (size: number) => measure(tile.ticker ?? "", size);
        const big = rect.w >= 170 && rect.h >= 130 && 38 + 8 + tickerW(28) <= inner;
        // Beside the logo, under it in a tall narrow tile, or left to the logo alone.
        const beside = big || 28 + 8 + tickerW(22) <= inner;
        const under = !beside && rect.h >= 140 && tickerW(22) <= inner;
        const logoOnly = !roomy && rect.w >= 42 && rect.h >= 40;
        return (
          <div
            key={tile.ticker ?? "rest"}
            style={{
              position: "absolute",
              left: rect.x + 2,
              top: rect.y + 2,
              width: Math.max(0, rect.w - 4),
              height: Math.max(0, rect.h - 4),
              background: tile.tint,
              borderRadius: 12,
              display: "flex",
              flexDirection: "column",
              alignItems: logoOnly ? "center" : "flex-start",
              justifyContent: logoOnly ? "center" : "flex-start",
              padding: logoOnly ? 0 : 14,
              gap: 6,
            }}
          >
            {tile.ticker === null ? (
              roomy ? (
                <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                  <span style={{ fontSize: 20, color: C.muted }}>{measure("Everything else", 20) <= inner ? "Everything else" : "Rest"}</span>
                  <span style={{ fontSize: 26, fontWeight: 600, color: C.ink }}>{mapPct(tile.weight)}</span>
                </div>
              ) : null
            ) : roomy ? (
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", flexDirection: under ? "column" : "row", alignItems: under ? "flex-start" : "center", gap: 8 }}>
                  <LogoTile ticker={tile.ticker} src={tile.logo} size={big ? 38 : 28} />
                  {beside || under ? <span style={{ fontSize: big ? 28 : 22, fontWeight: 600, lineHeight: 1.2, letterSpacing: "-0.03em", color: C.ink }}>{tile.ticker}</span> : null}
                </div>
                <span style={{ fontSize: big ? 50 : 27, fontWeight: 600, lineHeight: 1.05, color: C.ink, letterSpacing: "-0.045em" }}>{mapPct(tile.weight)}</span>
              </div>
            ) : logoOnly ? (
              <LogoTile ticker={tile.ticker} src={tile.logo} size={Math.min(30, Math.floor(Math.min(rect.w, rect.h) - 14))} />
            ) : null}
          </div>
        );
      })}
    </div>
  );
}

const TILE_FILL: Record<OgVerdict["tone"], string> = { bad: C.downTint, good: C.upTint, flat: C.card };
const VERDICT_FG: Record<OgVerdict["tone"], string> = { bad: C.down, good: C.up, flat: C.ink };

function CheckupCard({ card }: { card: OgCheckupCard }) {
  const rows = card.rows.slice(0, 4);
  const spread = card.spread;
  const mapW = 536;
  const sideW = BODY_W - mapW - 20;
  const gap = 14;
  const tileW = (sideW - gap) / 2;
  return (
    <Frame eyebrow={card.eyebrow} path={card.path} footnote={card.footnote}>
      <div style={{ display: "flex", gap: 20, height: BODY_H }}>
        <MapTiles tiles={card.tiles} width={mapW} height={BODY_H} />
        <div style={{ display: "flex", flexDirection: "column", gap, width: sideW, flexShrink: 0 }}>
          <Plate width={sideW} height={170} padding="14px 24px" radius={22}>
            <span style={{ fontSize: 23, lineHeight: 1.2, color: C.muted }}>
              {card.unit === "stocks" ? `${card.holdings} ${card.holdings === 1 ? "holding that behaves" : "holdings that behave"} like` : `${card.holdings} ${card.holdings === 1 ? "holding" : "holdings"}, spread like`}
            </span>
            <div style={{ display: "flex", alignItems: "baseline", gap: 12, marginTop: 4 }}>
              <span style={{ fontSize: 66, fontWeight: 600, letterSpacing: "-0.055em", lineHeight: 1 }}>{card.bets}</span>
              <span style={{ fontSize: 32, fontWeight: 500, letterSpacing: "-0.02em", lineHeight: 1 }}>{card.unit}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 10, marginTop: 5 }}>
              {spread ? (
                <div style={{ display: "flex", fontSize: 20, lineHeight: 1.2, fontWeight: 600, color: VERDICT_FG[spread.tone], background: spread.tone === "flat" ? C.well : TILE_FILL[spread.tone], borderRadius: 999, padding: "3px 12px" }}>
                  {spread.word}
                </div>
              ) : null}
              {card.spBets ? <span style={{ fontSize: 20, color: C.muted }}>{`S&P ${card.spBets}`}</span> : null}
              {card.lean ? <div style={{ display: "flex", fontSize: 20, lineHeight: 1.2, fontWeight: 600, background: C.well, borderRadius: 999, padding: "3px 12px" }}>{card.lean}</div> : null}
            </div>
          </Plate>
          <div style={{ display: "flex", flexWrap: "wrap", gap }}>
            {rows.map((row, index) => {
              const tone = row.verdict?.tone ?? "flat";
              const wide = rows.length % 2 === 1 && index === rows.length - 1;
              return (
                <Plate key={row.label} width={wide ? sideW : tileW} height={115} padding="10px 16px" radius={20} fill={TILE_FILL[tone]}>
                  <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", height: 24 }}>
                    <span style={{ fontSize: 20, lineHeight: 1.2, color: C.muted }}>{row.label}</span>
                    <div style={{ display: "flex", gap: 4 }}>
                      {row.logos.map((item) => (
                        <LogoTile key={item.ticker} ticker={item.ticker} src={item.logo} size={24} />
                      ))}
                    </div>
                  </div>
                  <span style={{ fontSize: 40, fontWeight: 600, letterSpacing: "-0.045em", lineHeight: 1.05 }}>{row.figure}</span>
                  {row.verdict ? <span style={{ fontSize: 20, lineHeight: 1.15, fontWeight: 600, color: VERDICT_FG[tone] }}>{row.verdict.word}</span> : null}
                </Plate>
              );
            })}
          </div>
        </div>
      </div>
    </Frame>
  );
}

export function OgCardView({ card }: { card: OgCard }) {
  switch (card.kind) {
    case "read":
      return <ReadCard card={card} />;
    case "quote":
      return <QuoteCard card={card} />;
    case "landing":
      return <LandingCard card={card} />;
    case "compare":
      return <CompareCard card={card} />;
    case "list":
      return <ListCard card={card} />;
    case "record":
      return <RecordCard card={card} />;
    case "text":
      return <TextCard card={card} />;
    case "holdings":
      return <HoldingsCard card={card} />;
    case "checkup":
      return <CheckupCard card={card} />;
  }
}
