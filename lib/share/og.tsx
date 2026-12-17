import { ImageResponse } from "next/server";

import { loadOgFonts } from "@/lib/og/fonts";
import { fit, headlineSize } from "@/lib/og/format";
import { BODY_H, BODY_W, EDGE, Frame, N, Plate, Poster, blockH, clipTo, keep, nightTone, oneLineSize, runWidth, sizeToFit } from "@/lib/og/frame";
import { loadLogos } from "@/lib/og/logos";
import { C, LineChart, LogoTile, toneColor, weekdayOf } from "@/lib/og/pieces";
import { OG_HEIGHT, OG_WIDTH } from "@/lib/og/url";

import { cardLogos } from "./cards";
import type { ShareBars, ShareCard, ShareTone } from "./types";

/**
 * The share card as an image, 1200x630, so a posted link unfurls as a little
 * poster in the same frame as the page cards (lib/og/frame.tsx): the big
 * number and the short headline on the ink, the picture on a white plate (the
 * week's line against the S&P 500, bars with logos, the year's dividend
 * months) and the stocks as logo chips. Same parts and order as the page's
 * card (components/share/share-card.tsx). A card saved before cards had a big
 * number draws the words-only layout. No coloured edges anywhere.
 */

type Logos = Record<string, string | null>;

function Glyph({ tone, size }: { tone: ShareTone; size: number }) {
  if (tone === "flat") {
    return (
      <div style={{ display: "flex", width: size, height: size, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
        <div style={{ display: "flex", width: size * 0.45, height: size * 0.45, borderRadius: 999, background: N.copper }} />
      </div>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" style={{ display: "flex", flexShrink: 0 }}>
      <path d={tone === "up" ? "M12 4 L21 19 L3 19 Z" : "M3 5 L21 5 L12 20 Z"} fill={nightTone(tone)} />
    </svg>
  );
}

const TITLE_H = 30;

/** A panel's title: one line in a box of its own, which a full panel below never squeezes. */
function PanelTitle({ children, width }: { children: string; width: number }) {
  const size = oneLineSize(children, width, 23, 18, { bold: false });
  return (
    <div style={{ display: "flex", alignItems: "center", height: TITLE_H, flexShrink: 0 }}>
      <span style={{ fontSize: size, color: C.muted, lineHeight: 1.2, whiteSpace: "nowrap" }}>{keep(clipTo(children, size, width, { bold: false }))}</span>
    </div>
  );
}

/** A row's name on one line of `width`, its logo beside it and no taller than `height`. A name too long gives way to its ticker, then is cut. */
function RowLabel({
  label,
  ticker,
  logos,
  size,
  bold,
  width,
  height,
}: {
  label: string;
  ticker: string | null | undefined;
  logos: Logos;
  size: number;
  bold: boolean;
  width: number;
  height: number;
}) {
  const logo = Math.min(Math.round(size * 1.45), Math.floor(height));
  const room = width - (ticker ? logo + 10 : 0);
  const name = runWidth(label, size, { bold }) <= room ? label : clipTo(ticker || label, size, room, { bold });
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 10, flexShrink: 0 }}>
      {ticker ? <LogoTile ticker={ticker} src={logos[ticker]} size={logo} /> : null}
      <span style={{ fontSize: size, fontWeight: bold ? 600 : 400, lineHeight: 1.15, whiteSpace: "nowrap", color: C.ink }}>{keep(name)}</span>
    </div>
  );
}

function BarsPanel({ bars, width, height, logos }: { bars: ShareBars; width: number; height: number; logos: Logos }) {
  const inner = width - 56;
  const plate = { width, height, padding: "22px 28px", gap: 16 };
  // What is left under the title: the plate's lower edge, its padding, the title and the gap after it come off.
  const room = height - EDGE - 44 - TITLE_H - 16;

  if (bars.style === "months") {
    const max = Math.max(...bars.rows.map((row) => row.value), 0) || 1;
    const colW = Math.floor((inner - 11 * 7) / 12);
    const colH = room - 16 - 28;
    return (
      <Plate {...plate}>
        <PanelTitle width={inner}>{bars.title}</PanelTitle>
        <div style={{ display: "flex", alignItems: "flex-end", gap: 7, height: colH }}>
          {bars.rows.map((row, index) => (
            <div key={index} style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", width: colW, height: colH, gap: 6 }}>
              {row.highlight && row.display ? <span style={{ fontSize: 21, fontWeight: 600, letterSpacing: "-0.02em", lineHeight: 1.15, whiteSpace: "nowrap", color: C.copper }}>{row.display}</span> : null}
              <div
                style={{
                  display: "flex",
                  width: colW,
                  height: Math.max(row.value > 0 ? 8 : 3, Math.round((row.value / max) * (colH - 34))),
                  background: row.value <= 0 ? C.border : row.highlight || !bars.rows.some((item) => item.highlight) ? C.copper : C.copperSoft,
                  borderRadius: 6,
                }}
              />
            </div>
          ))}
        </div>
        <div style={{ display: "flex", gap: 7 }}>
          {bars.rows.map((row, index) => (
            <span key={index} style={{ display: "flex", justifyContent: "center", width: colW, fontSize: 21, lineHeight: 1.2, fontWeight: row.highlight ? 600 : 400, color: row.highlight ? C.ink : C.muted }}>
              {row.label}
            </span>
          ))}
        </div>
      </Plate>
    );
  }

  if (bars.style === "signed") {
    const rows = bars.rows.slice(0, 6);
    const max = Math.max(...rows.map((row) => Math.abs(row.value)), 0) || 1;
    const half = Math.floor((inner - 214 - 84) / 2);
    const rowH = Math.min(56, Math.floor(room / rows.length) - 6);
    return (
      <Plate {...plate}>
        <PanelTitle width={inner}>{bars.title}</PanelTitle>
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {rows.map((row, index) => {
            const len = Math.max(4, Math.round((Math.abs(row.value) / max) * half));
            const color = toneColor(row.tone) === C.ink ? C.faint : toneColor(row.tone);
            return (
              <div key={index} style={{ display: "flex", alignItems: "center", height: rowH }}>
                <div style={{ display: "flex", width: 214, flexShrink: 0 }}>
                  <RowLabel label={row.label} ticker={row.ticker} logos={logos} size={Math.min(22, Math.floor(rowH / 1.25))} bold={Boolean(row.highlight)} width={204} height={rowH} />
                </div>
                <div style={{ display: "flex", width: half, justifyContent: "flex-end" }}>
                  {row.value < 0 ? <div style={{ display: "flex", width: len, height: 18, background: color, borderRadius: "6px 0 0 6px" }} /> : null}
                </div>
                <div style={{ display: "flex", width: 2, height: rowH, background: C.border }} />
                <div style={{ display: "flex", width: half }}>
                  {row.value > 0 ? <div style={{ display: "flex", width: len, height: 18, background: color, borderRadius: "0 6px 6px 0" }} /> : null}
                </div>
                <span style={{ display: "flex", width: 80, flexShrink: 0, justifyContent: "flex-end", fontSize: 23, fontWeight: 600, letterSpacing: "-0.02em", color: toneColor(row.tone) }}>{row.display ?? ""}</span>
              </div>
            );
          })}
        </div>
      </Plate>
    );
  }

  const versus = bars.style === "versus";
  const rows = bars.rows.slice(0, versus ? 2 : 5);
  const max = Math.max(...rows.map((row) => Math.max(Math.abs(row.value), row.benchmark ?? 0)), 0) || 1;
  const legend = rows.some((row) => row.benchmark != null);
  // Each row is given its height first and its type from that, so five rows with logos and a legend still clear the
  // title and each other. `tight` is five rows over the chips.
  const list = room - (legend ? 16 + 24 : 0);
  const tight = !versus && list / Math.max(1, rows.length) < 62;
  const thick = versus ? 26 : tight ? 11 : 13;
  const inset = tight ? 5 : 7;
  const rowGap = versus ? 26 : tight ? 9 : 16;
  const rowH = Math.min(versus ? 86 : 53, Math.floor((list - rowGap * (rows.length - 1)) / Math.max(1, rows.length)));
  const textH = rowH - inset - thick;
  const labelSize = Math.min(versus ? 28 : 23, Math.floor(textH / 1.25));
  const displaySize = Math.min(versus ? 44 : 24, Math.floor(textH / 1.2));
  return (
    <Plate {...plate}>
      <PanelTitle width={inner}>{bars.title}</PanelTitle>
      <div style={{ display: "flex", flexDirection: "column", gap: rowGap }}>
        {rows.map((row, index) => {
          const color = versus ? (row.tone === "flat" ? (row.highlight ? C.copper : C.faint) : toneColor(row.tone)) : row.highlight ? C.copper : C.copperSoft;
          const displayW = row.display ? runWidth(row.display, displaySize, { tracking: -0.035 }) + 14 : 0;
          return (
            <div key={index} style={{ display: "flex", flexDirection: "column", gap: inset, height: rowH, flexShrink: 0 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", height: textH }}>
                <RowLabel label={row.label} ticker={row.ticker} logos={logos} size={labelSize} bold={Boolean(row.highlight)} width={inner - displayW} height={textH} />
                {row.display ? (
                  <span style={{ fontSize: displaySize, fontWeight: 600, letterSpacing: "-0.035em", lineHeight: 1.1, whiteSpace: "nowrap", color: versus && row.tone !== "flat" ? color : C.ink, flexShrink: 0 }}>{row.display}</span>
                ) : null}
              </div>
              <div style={{ display: "flex", position: "relative", width: inner, height: thick, background: C.well, borderRadius: 999 }}>
                <div style={{ display: "flex", width: Math.max(8, Math.round((Math.abs(row.value) / max) * inner)), height: thick, background: color, borderRadius: 999 }} />
                {row.benchmark != null ? (
                  <div style={{ display: "flex", position: "absolute", left: Math.round((row.benchmark / max) * inner) - 2, top: -5, width: 4, height: thick + 10, background: C.ink, borderRadius: 2 }} />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      {legend ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <div style={{ display: "flex", width: 4, height: 18, background: C.ink, borderRadius: 2 }} />
          <span style={{ fontSize: 20, lineHeight: 1.1, color: C.muted }}>{"S&P\u00a0500 share"}</span>
        </div>
      ) : null}
    </Plate>
  );
}

function CurvePanel({ card, width, height }: { card: ShareCard; width: number; height: number }) {
  const curve = card.curve!;
  return (
    <Plate width={width} height={height} padding="22px 28px 14px" gap={12}>
      <PanelTitle width={width - 56}>{curve.title}</PanelTitle>
      <LineChart mine={curve.mine} market={curve.market} labels={curve.days.map(weekdayOf)} width={width - 56} height={height - EDGE - 36 - TITLE_H - 12} mineLabel="My holdings" />
    </Plate>
  );
}

/** A card with a big number: the number and headline on the left, the picture on the right, the chips under both. */
function PosterCard({ card, path, logos }: { card: ShareCard; path: string; logos: Logos }) {
  const chips = (card.chips ?? []).map((chip) => ({ ...chip, logo: chip.ticker ? logos[chip.ticker] : null }));
  const { curve, bars } = card;
  return (
    <Frame eyebrow={card.topic} path={path} footnote={card.footnote}>
      <Poster
        figure={card.figure!}
        headline={card.headline}
        note={card.lines[0] && chips.length === 0 && card.headline.length <= 95 ? fit(card.lines[0].text, 90) : null}
        chips={chips}
        panel={
          curve
            ? (width, height) => <CurvePanel card={card} width={width} height={height} />
            : bars
              ? (width, height) => <BarsPanel bars={bars} width={width} height={height} logos={logos} />
              : null
        }
      />
    </Frame>
  );
}

/** The words-only layout, for cards saved before cards had a big number. */
function WordsCard({ card, path, logos }: { card: ShareCard; path: string; logos: Logos }) {
  const { bars } = card;
  const width = bars ? 560 : BODY_W;
  const headline = keep(fit(card.headline, bars ? 150 : 170));
  const lines = card.lines.slice(0, bars ? 1 : 2).map((line) => ({ tone: line.tone, text: keep(fit(line.text, bars ? 90 : 120)) }));
  const linesH = lines.reduce((sum, line) => sum + blockH(line.text, 26, { width: width - 34, lineHeight: 1.28, bold: false }), 0);
  const step = bars ? headlineSize(headline, [[60, 52], [90, 45], [120, 40]], 35) : headlineSize(headline, [[70, 70], [110, 60], [150, 52]], 47);
  const size = sizeToFit(headline, step, 28, { width, lineHeight: 1.08, tracking: -0.038, room: BODY_H - (lines.length > 0 ? 24 + linesH + 12 * (lines.length - 1) : 0) });
  return (
    <Frame eyebrow={card.topic} path={path} footnote={card.footnote}>
      <div style={{ display: "flex", alignItems: "center", gap: 44, height: BODY_H }}>
        <div style={{ display: "flex", flexDirection: "column", width, flexShrink: 0, gap: 24 }}>
          <span style={{ fontSize: size, fontWeight: 600, lineHeight: 1.08, letterSpacing: "-0.038em" }}>{headline}</span>
          {lines.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              {lines.map((line, index) => (
                <div key={index} style={{ display: "flex", alignItems: "flex-start", gap: 13 }}>
                  <div style={{ display: "flex", marginTop: 6 }}>
                    <Glyph tone={line.tone} size={21} />
                  </div>
                  <span style={{ fontSize: 26, lineHeight: 1.28, color: N.muted, width: width - 34 }}>{line.text}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
        {bars ? <BarsPanel bars={bars} width={BODY_W - width - 44} height={BODY_H} logos={logos} /> : null}
      </div>
    </Frame>
  );
}

export function ShareCardImage({ card, path, logos = {} }: { card: ShareCard; path: string; logos?: Logos }) {
  return card.figure ? <PosterCard card={card} path={path} logos={logos} /> : <WordsCard card={card} path={path} logos={logos} />;
}

/**
 * A snapshot never changes, but its owner can delete it, so the CDN keeps the
 * image only ten minutes: a deleted share stops showing soon after (sites that
 * already unfurled the link keep their own copy).
 */
export async function renderShareImage(card: ShareCard, path: string): Promise<Response> {
  const [fonts, logos] = await Promise.all([loadOgFonts(), loadLogos(cardLogos(card))]);
  return new ImageResponse(<ShareCardImage card={card} path={path} logos={logos} />, {
    width: OG_WIDTH,
    height: OG_HEIGHT,
    fonts,
    headers: {
      "cache-control": "public, max-age=300, s-maxage=600",
      "x-robots-tag": "noindex",
    },
  });
}
