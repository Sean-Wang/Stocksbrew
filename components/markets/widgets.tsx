/**
 * Small market widgets that take plain data and render anywhere under an
 * `.oa-landing` / `.oa-app` root: the landing grid, the briefing, /markets.
 * No hooks and no data fetching here, so they work in server and client trees.
 * Every widget has an empty state and shows how fresh its numbers are.
 */
import * as React from "react";

import { SectorHeatmap } from "@/components/markets/sector-heatmap";
import { type TreemapLayout } from "@/components/oa/kit/treemap";
import { KindIcon, type KindIconName } from "@/components/oa/nav-icon";
import { marketKindIcon } from "@/components/markets/market-kind";
import { Verdict } from "@/components/oa/kit/tone";
import { FUND_TOPIC } from "@/lib/markets-insights";
import { StockLogo } from "@/components/stock-logo";
import {
  assetAsOfText,
  assetHref,
  assetTone,
  signalTone,
  classHref,
  dayChangeLabel,
  formatAsOf,
  formatChange,
  formatCompactUsd,
  formatDay,
  formatLevel,
  formatPredictionVolume,
  formatProbability,
  formatProbabilityChange,
  predictionHref,
  predictionReading,
  SECTOR_SHORT,
  sparkPoints,
  volCurveReading,
  volCurveVerdict,
  yieldCurveReading,
  yieldCurveSpreadBps,
  type HeadlineReading,
  type MarketAsset,
  type MarketClassInfo,
  type MarketsOverviewTile,
  type PredictionMarket,
  type PredictionOutcome,
  type Tone,
  type TreasuryCurve,
  type VolCurve,
} from "@/lib/markets-shared";
import { yieldCurveWord, type ToneWord } from "@/lib/tone";
import { etDayOf } from "@/lib/day-words";
import Link from "next/link";
import { AppLink } from "@/components/oa/app-link";

/**
 * An open section: a hairline over its title, its rows straight on the page (Studio and Night, Dec 2026). No box, so
 * sections of different heights side by side leave no empty card. On a phone it keeps the text's 16px gutter.
 */
const SECTION = "mx-2 min-w-0 border-t border-oa-border pt-4 text-oa-fg sm:mx-0";
/** A row whose hover wash runs 8px past its text on both sides, so the text itself lines up with the title. */
const ROW_WASH = "-mx-2 rounded-lg px-2 outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent";

/**
 * A card's one-line reading, led by a good-or-bad word when the sentence needs
 * one ("Inverted", "Stressed"). Neutral gets no chip: the sentence already says it.
 */
function NoteLine({ text, verdict }: { text: string | null | undefined; verdict?: ToneWord | null }) {
  if (!text) return null;
  return (
    <p className="text-pretty text-[13.5px] leading-5 text-oa-fg">
      {verdict && verdict.tone !== "flat" ? (
        <Verdict tone={verdict.tone} className="mr-1.5 align-[-4px]">
          {verdict.word}
        </Verdict>
      ) : null}
      {text}
    </p>
  );
}
const MONO = "oa-mono tabular-nums";

export function toneText(tone: Tone): string {
  if (tone === "up") return "text-signal-bullish";
  if (tone === "down") return "text-signal-bearish";
  return "text-oa-muted-fg";
}

function toneStroke(tone: Tone): string {
  if (tone === "up") return "var(--oa-line-up)";
  if (tone === "down") return "var(--oa-line-down)";
  return "var(--oa-muted-fg)";
}

/** "2:49 PM ET": how fresh a block of quotes is. Live prices are the one place the time matters to the reader. */
export function AsOfLine({
  asOf,
  when: whenText,
  className = "",
  prefix,
}: {
  /** An ISO time, shown in New York time. */
  asOf?: string | null;
  /** Already formatted, for end-of-day data that has a date and no clock time. */
  when?: string | null;
  className?: string;
  prefix?: string;
}) {
  const when = whenText ?? formatAsOf(asOf);
  const text = [prefix, when].filter(Boolean).join(" · ");
  if (!text) return null;
  return <p className={`${MONO} text-[12.5px] leading-4 text-oa-muted-fg ${className}`}>{text}</p>;
}

export function EmptyState({ children }: { children: React.ReactNode }) {
  return <p className="py-4 text-[14px] leading-5 text-oa-muted-fg">{children}</p>;
}

/**
 * Points to a tenth of a pixel ("12.3,4" not "12.30,4.00"): a line 52px wide looks the same, and every page
 * with a few dozen of these sends noticeably less HTML.
 */
function tenthPoints(points: string): string {
  if (!points) return points;
  return points
    .split(" ")
    .map((pair) => pair.split(",").map((value) => String(Math.round(Number(value) * 10) / 10)).join(","))
    .join(" ");
}

/** At most `count` evenly spaced values, first and last kept: closer than about 1.5px apart, points only add bytes. */
function thin(values: number[], count: number): number[] {
  if (values.length <= count || count < 2) return values;
  const step = (values.length - 1) / (count - 1);
  return Array.from({ length: count }, (_, index) => values[Math.round(index * step)]);
}

/**
 * The values a sparkline `width` pixels wide draws. Thinning twice to the same width changes nothing, so a page
 * can send the thinned values (markets/compact.ts) and the line comes out the same.
 */
export function sparkValues(values: number[], width: number): number[] {
  return thin(values, Math.ceil(width / 1.5));
}

/** Sparkline widths: a row of a class card, and a tile of the ticker strip. */
export const ROW_SPARK_WIDTH = 52;
export const TILE_SPARK_WIDTH = 44;

/** A year of closes as one line. Renders nothing when there are fewer than two points. */
export function Sparkline({
  values,
  tone = "flat",
  width = 72,
  height = 24,
  className = "",
}: {
  values: number[];
  tone?: Tone;
  width?: number;
  height?: number;
  className?: string;
}) {
  const points = tenthPoints(sparkPoints(sparkValues(values, width), width, height, 2));
  if (!points) return <span aria-hidden="true" className={`inline-block ${className}`} style={{ width, height }} />;
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${width} ${height}`}
      width={width}
      height={height}
      className={`shrink-0 ${className}`}
      fill="none"
    >
      <polyline points={points} stroke={toneStroke(tone)} strokeWidth={1.25} strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function ChangeValue({
  value,
  mode,
  riseIsBad = false,
  className = "",
}: {
  value: number | null;
  /** A yield or the VIX: its rise is red (riseIsBad in lib/markets-shared.ts). */
  riseIsBad?: boolean;
  mode: MarketAsset["change_mode"];
  className?: string;
}) {
  const text = formatChange(value, mode);
  if (text === null) return <span className={`${MONO} text-oa-muted-fg ${className}`} title="Not available">·</span>;
  return <span className={`${MONO} ${toneText(signalTone(riseIsBad && value !== null ? -value : value, mode))} ${className}`}>{text}</span>;
}

/* ── ticker strip ───────────────────────────────────────────────────────── */

/** The strip's names, short enough for a tile at any width ("10-year yield", never "10-year Treas…"). */
const TILE_NAME: Record<string, string> = {
  sp500: "S&P 500",
  nasdaq100: "Nasdaq 100",
  us10y: "10-year yield",
  gold: "Gold",
  wti: "Crude oil",
  dxy: "Dollar index",
  btc: "Bitcoin",
};

/** The window most of the changes share; the first tile's when it is a tie. Null when no tile has a change. */
function sharedWindow(tiles: MarketsOverviewTile[]): string | null {
  const counts = new Map<string, number>();
  for (const tile of tiles) if (tile.change) counts.set(tile.changeLabel, (counts.get(tile.changeLabel) ?? 0) + 1);
  let shared: string | null = null;
  for (const [label, count] of counts) if (shared === null || count > counts.get(shared)!) shared = label;
  return shared;
}

/**
 * The shared window in words, for under the strip. Null when it is today, which is what a reader assumes. Markets whose
 * last sessions fell on different days (a yield is published a day behind) are not given one day's name.
 */
function windowNote(tiles: MarketsOverviewTile[], shared: string | null): string | null {
  if (shared === null || shared === "today") return null;
  if (shared === "24h") return "Past 24 hours";
  if (shared !== "last session") return shared;
  const days = new Set(tiles.filter((tile) => tile.change && tile.changeLabel === shared).map((tile) => etDayOf(tile.as_of)));
  return days.size > 1 ? "Each market's last session" : "Last session";
}

/**
 * The cross-asset strip: one tile per headline asset between two hairlines, scrolling sideways where they do not all
 * fit. The window most changes share is said once under the tiles when it is not today ("Last session" at a weekend),
 * outside the part that scrolls; a tile names its own ("24h") only when it differs. The hover title always does.
 */
export function MarketTickerStrip({ tiles, className = "" }: { tiles: MarketsOverviewTile[]; className?: string }) {
  if (tiles.length === 0) {
    return (
      <div className={`${SECTION} ${className}`}>
        <EmptyState>Market levels are not available right now.</EmptyState>
      </div>
    );
  }
  const shared = sharedWindow(tiles);
  const note = windowNote(tiles, shared);
  return (
    <div className={`-mx-2 border-y border-oa-border sm:mx-0 ${className}`}>
      <ul className="flex divide-x divide-oa-border overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tiles.map((tile, index) => (
          <li key={tile.id} className="min-w-[164px] flex-1">
            <AppLink
              href={tile.href}
              className={`flex h-full flex-col px-3.5 py-3.5 outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent ${index === 0 ? "pl-4 sm:pl-0" : ""}`}
              title={[tile.name, tile.change ? `${tile.change} ${tile.changeLabel}` : "", formatAsOf(tile.as_of)].filter(Boolean).join(", ")}
            >
              <span className="flex min-w-0 items-center gap-1.5 text-[13px] leading-5 text-oa-muted-fg">
                {/* Each market's kind icon before its name (owner VISUALS CHECK): an index, a yield, gold, oil, the dollar, a coin. */}
                <KindIcon name={marketKindIcon(tile)} className="size-3.5 shrink-0" />
                <span className="truncate">{TILE_NAME[tile.id] ?? tile.name}</span>
              </span>
              <span className="mt-1 whitespace-nowrap text-[20px] font-semibold leading-6 tracking-[-0.04em] tabular-nums text-oa-fg">{tile.level}</span>
              <span className="mt-1.5 flex items-center justify-between gap-1">
                {/* The window goes under the change where both do not fit beside the line, on a narrow tile. */}
                <span className={`min-w-0 text-[13px] font-medium leading-4 tabular-nums ${toneText(tile.tone)}`}>
                  <span className="whitespace-nowrap">{tile.change ?? "·"}</span>
                  {!tile.change ? null : tile.changeLabel !== shared ? (
                    <>
                      {" "}
                      <span className="whitespace-nowrap font-normal text-oa-muted-fg">{tile.changeLabel}</span>
                    </>
                  ) : (
                    <span className="sr-only"> {tile.changeLabel}</span>
                  )}
                </span>
                <Sparkline values={tile.spark} width={TILE_SPARK_WIDTH} height={18} />
              </span>
            </AppLink>
          </li>
        ))}
      </ul>
      {/* Each tile already says its window to a screen reader. */}
      {note ? (
        <p aria-hidden="true" className="px-4 pb-2.5 text-[12.5px] leading-4 text-oa-muted-fg sm:px-0">
          {note}
        </p>
      ) : null}
    </div>
  );
}

/* ── asset class card ───────────────────────────────────────────────────── */

function CardHead({ title, href, hrefLabel, icon }: { title: React.ReactNode; href?: string | null; hrefLabel?: string | null; icon?: KindIconName }) {
  const words = (
    <>
      {icon ? <KindIcon name={icon} className="size-[18px] shrink-0 text-oa-muted-fg" /> : null}
      <span className="truncate">{title}</span>
    </>
  );
  return (
    <div className="mb-1 flex min-h-7 items-center justify-between gap-3">
      <h3 className="oa-label min-w-0">
        {href ? (
          <AppLink href={href} className="flex min-w-0 items-center gap-2 rounded outline-none hover:underline focus-visible:underline">
            {words}
          </AppLink>
        ) : (
          <span className="flex min-w-0 items-center gap-2">{words}</span>
        )}
      </h3>
      {/* Only when there is more than the section shows; the title opens the page either way. */}
      {href && hrefLabel ? (
        <AppLink href={href} className="shrink-0 rounded text-[13px] font-medium text-oa-primary outline-none hover:underline focus-visible:underline">
          {hrefLabel}
        </AppLink>
      ) : null}
    </div>
  );
}

function latestAsOf(assets: MarketAsset[]): MarketAsset | null {
  return assets.reduce<MarketAsset | null>((latest, asset) => (!latest || asset.as_of > latest.as_of ? asset : latest), null);
}

/** The mark before a row: a fund's or a coin's logo, else the icon of its kind of market. */
function AssetMark({ asset }: { asset: MarketAsset }) {
  if (asset.class === "etf" || asset.class === "crypto") {
    // Coins use the logo store's "-USD" key (BTC-USD): a coin it has no picture for gets its lettered mark, never a
    // stock that happens to share the symbol (council, Nov 12).
    return <StockLogo ticker={asset.class === "crypto" && !asset.symbol.includes("-") ? `${asset.symbol}-USD` : asset.symbol} size={24} circle={asset.class === "crypto"} />;
  }
  return (
    <span className="inline-flex size-6 shrink-0 items-center justify-center rounded-full bg-oa-bg text-oa-muted-fg">
      <KindIcon name={marketKindIcon(asset)} className="size-3.5" />
    </span>
  );
}

/**
 * One row of a class section: what it is, a year as a line, the level over the day's move. A fund or a coin leads with
 * its ticker; an index, a yield, a metal or a currency with its name, since nobody says "GC=F".
 */
export function AssetRow({
  asset,
  marks = false,
  moveFirst = false,
}: {
  asset: MarketAsset;
  /** A kind icon on rows without a logo: a list that mixes kinds. */
  marks?: boolean;
  /** In a list ranked by its moves, the move is the big figure and the level sits quietly under it. */
  moveFirst?: boolean;
}) {
  // A yield's day is coloured by what it means for stocks (a rise is red), the same as the strip above it.
  const tone = assetTone(asset, asset.change.d1);
  // (Only yields and the VIX read that way; a spread such as 2s10s keeps its sign colour.)
  const logo = asset.class === "etf" || asset.class === "crypto";
  const lead = logo ? asset.symbol : asset.name;
  const sub = logo ? asset.name : asset.symbol;
  return (
    <Link prefetch={false}
      href={assetHref(asset)}
      className={`${ROW_WASH} flex min-h-[52px] items-center gap-3 py-2`}
    >
      {logo || marks ? <AssetMark asset={asset} /> : null}
      <span className="flex min-w-0 flex-1 flex-col">
        <span title={lead} className="truncate text-[14px] font-semibold leading-[18px] text-oa-fg">{lead}</span>
        <span title={sub} className="truncate text-[12.5px] leading-4 text-oa-muted-fg">{sub}</span>
      </span>
      <span className="shrink-0 max-[359px]:hidden" title="Past year">
        <Sparkline values={asset.spark} width={ROW_SPARK_WIDTH} height={22} />
      </span>
      <span className="flex min-w-[4.75rem] shrink-0 flex-col items-end">
        {moveFirst ? (
          <>
            <span className={`whitespace-nowrap text-[16px] font-semibold leading-5 tabular-nums ${toneText(tone)}`}>{formatChange(asset.change.d1, asset.change_mode) ?? "·"}</span>
            <span className="whitespace-nowrap text-[13px] leading-4 tabular-nums text-oa-muted-fg">{formatLevel(asset.price, asset.unit)}</span>
          </>
        ) : (
          <>
            <span className="whitespace-nowrap text-[15px] font-semibold leading-[18px] tabular-nums text-oa-fg">{formatLevel(asset.price, asset.unit)}</span>
            <span className={`whitespace-nowrap text-[13px] leading-4 tabular-nums ${toneText(tone)}`}>{formatChange(asset.change.d1, asset.change_mode) ?? "·"}</span>
          </>
        )}
      </span>
    </Link>
  );
}

/** A class as an open section of dense rows: name, a year as a line, level, day change. */
export function AssetClassCard({
  title,
  href,
  assets,
  limit = 6,
  note,
  noteVerdict = null,
  emptyText = "Nothing to show for this class right now.",
  className = "",
  icon,
  moveFirst = false,
}: {
  title: React.ReactNode;
  /** Null hides the header link. */
  href?: string | null;
  assets: MarketAsset[];
  limit?: number;
  /** The section's takeaway: one plain sentence built from the data, shown first, above the rows. */
  note?: string | null;
  /** Good or bad for stocks, in a word, shown before the note. */
  noteVerdict?: ToneWord | null;
  emptyText?: string;
  className?: string;
  /** The kind's icon beside the title (owner VISUALS CHECK). */
  icon?: KindIconName;
  /** The rows are ranked by their moves (AssetRow `moveFirst`). */
  moveFirst?: boolean;
}) {
  const rows = assets.slice(0, limit);
  const latest = latestAsOf(rows);
  const mixed = new Set(rows.map((asset) => asset.class)).size > 1;
  return (
    <section className={`${SECTION} flex flex-col ${className}`}>
      <CardHead title={title} href={href} icon={icon} hrefLabel={assets.length > rows.length ? `All ${assets.length}` : null} />
      {rows.length === 0 ? (
        <EmptyState>{emptyText}</EmptyState>
      ) : (
        <>
          {note ? (
            <div className="pb-2">
              <NoteLine text={note} verdict={noteVerdict} />
            </div>
          ) : null}
          <ul className="divide-y divide-oa-border">
            {rows.map((asset) => (
              <li key={asset.id}>
                <AssetRow asset={asset} marks={mixed} moveFirst={moveFirst} />
              </li>
            ))}
          </ul>
          {latest ? <AsOfLine when={[assetAsOfText(latest), mixed ? "1-year trend" : null].filter(Boolean).join(" · ")} className="mt-auto pt-2" /> : null}
        </>
      )}
    </section>
  );
}

/* ── sector heat grid ───────────────────────────────────────────────────── */

/**
 * In a section beside others, laid out at no more than the narrowest width each is drawn at (one column on a phone, two
 * from 768px, three from 1280px). From 768px the map is held to about the height of
 * the cards beside it (its biggest movers, when not every sector fits there in a tile that names it), and fills the
 * card's height when a neighbour is taller.
 */
const CARD_SHAPE = { maxHeight: 340 };
/** Two columns of cards (768 to 1279px): taller, so the day's biggest sector is visibly the biggest tile. */
const TWO_UP_SHAPE = { maxHeight: 480 };
const CARD_HEAT_LAYOUTS: TreemapLayout[] = [
  { width: 288, className: "md:hidden", short: true },
  { width: 344, className: "hidden flex-1 md:block lg:hidden", fill: true, shape: TWO_UP_SHAPE },
  { width: 352, className: "hidden flex-1 lg:block xl:hidden", fill: true, shape: TWO_UP_SHAPE },
  { width: 308, className: "hidden flex-1 xl:block", fill: true, shape: CARD_SHAPE },
];
/** With the page's width to itself (/markets/etfs): the page's own layouts. */
const WIDE_HEAT_LAYOUTS: TreemapLayout[] = [
  { width: 288, className: "sm:hidden", short: true },
  { width: 582, className: "hidden sm:block lg:hidden" },
  { width: 726, className: "hidden lg:block xl:hidden" },
  { width: 982, className: "hidden xl:block" },
];

/** Sector ETFs as a treemap tinted by the day's change, each tile as big as its move. */
export function SectorHeatGrid({
  assets,
  title = "Sectors",
  href = classHref("etfs"),
  wide = false,
  takeaway = null,
  className = "",
}: {
  /** Any assets: only sector ETFs are drawn. */
  assets: MarketAsset[];
  title?: React.ReactNode;
  /** Null hides the header link. */
  href?: string | null;
  /** True when the grid has the full page width: more cells per row. */
  wide?: boolean;
  /** One plain sentence on what the grid says, shown above it. */
  takeaway?: string | null;
  className?: string;
}) {
  const sectors = assets
    .filter((asset) => asset.class === "etf" && asset.group === "sector")
    .sort((a, b) => (b.change.d1 ?? -Infinity) - (a.change.d1 ?? -Infinity));
  const latest = latestAsOf(sectors);
  return (
    <section className={`${SECTION} flex flex-col ${className}`}>
      <CardHead title={title} href={href} icon="sectors" />
      {sectors.length === 0 ? (
        <EmptyState>Sector funds are not available right now.</EmptyState>
      ) : (
        <>
          {takeaway ? (
            <div className="pb-2">
              <NoteLine text={takeaway} />
            </div>
          ) : null}
          {/* A true treemap, each tile's area by its fund's move (owner, Nov 12), the same map as Market today's.
              Beside other cards it fills the card's height; with the page to itself it keeps its shape. */}
          <div className="mt-1 flex flex-1 flex-col">
            <SectorHeatmap
              rows={sectors.map((asset) => ({
                id: asset.id,
                name: FUND_TOPIC[asset.id] ?? SECTOR_SHORT[asset.id] ?? asset.symbol,
                slug: "",
                href: assetHref(asset),
                day: asset.change.d1,
                // The chip fund (SMH) shares Tech's chip.
                icon: asset.id === "smh" ? "xlk" : asset.id,
                title: `${asset.name}, ${asset.symbol}`,
              }))}
              layouts={wide ? WIDE_HEAT_LAYOUTS : CARD_HEAT_LAYOUTS}
              gap={3}
              label="Sector funds sized by how far they moved"
            />
          </div>
          {latest ? (
            <AsOfLine asOf={latest.as_of} prefix={`Change ${dayChangeLabel(latest)}`} className="pt-2" />
          ) : null}
        </>
      )}
    </section>
  );
}

/* ── curve charts ───────────────────────────────────────────────────────── */

interface CurvePoint {
  label: string;
  value: number;
  prior: number | null;
  /** Null hides the header link. */
  href?: string | null;
}

function niceBounds(values: number[], minSpan: number): { min: number; max: number } {
  const low = Math.min(...values);
  const high = Math.max(...values);
  const span = Math.max(high - low, minSpan);
  const pad = span * 0.14;
  const mid = (high + low) / 2;
  return { min: mid - span / 2 - pad, max: mid + span / 2 + pad };
}

/**
 * A curve across ordered points (maturities, horizons): today's line in ink,
 * the comparison line dashed. Labels are HTML so they stay sharp at any width.
 */
export function CurveChart({
  points,
  format,
  priorLabel,
  nowLabel,
  height = 150,
  minSpan = 0.4,
  wide = false,
}: {
  points: CurvePoint[];
  format: (value: number) => string;
  nowLabel: string;
  priorLabel?: string | null;
  height?: number;
  minSpan?: number;
  /** True when the chart has the full page width: every point keeps its label from sm up. */
  wide?: boolean;
}) {
  if (points.length < 2) return <EmptyState>Not enough points to draw the curve.</EmptyState>;
  const priors = points.map((item) => item.prior).filter((value): value is number => value !== null);
  const showPrior = Boolean(priorLabel) && priors.length === points.length;
  const { min, max } = niceBounds([...points.map((item) => item.value), ...(showPrior ? priors : [])], minSpan);
  const x = (index: number) => (index / (points.length - 1)) * 100;
  const y = (value: number) => (1 - (value - min) / (max - min)) * 100;
  const path = (values: number[]) => values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(2)},${y(value).toFixed(2)}`).join(" ");
  const ticks = [max - (max - min) * 0.1, (max + min) / 2, min + (max - min) * 0.1];
  return (
    <div className="pb-2 pt-2">
      <div className="mb-3 flex flex-wrap items-center gap-x-4 gap-y-1">
        <span className={`${MONO} flex items-center gap-1.5 text-[12.5px] text-oa-fg`}>
          <span aria-hidden="true" className="inline-block h-0.5 w-4 rounded-full bg-oa-fg" />
          {nowLabel}
        </span>
        {showPrior ? (
          <span className={`${MONO} flex items-center gap-1.5 text-[12.5px] text-oa-muted-fg`}>
            <span aria-hidden="true" className="inline-block h-0 w-4 border-t border-dashed border-oa-muted-fg" />
            {priorLabel}
          </span>
        ) : null}
      </div>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2">
        <div className="relative" style={{ height }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className={`${MONO} absolute right-0 -translate-y-1/2 text-[12.5px] leading-none text-oa-muted-fg`}
              style={{ top: `${y(tick)}%` }}
            >
              {format(tick)}
            </span>
          ))}
          <span className={`${MONO} invisible text-[12.5px]`}>{format(max)}</span>
        </div>
        <div className="relative ml-2 mr-5" style={{ height }}>
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" fill="none">
            {ticks.map((tick) => (
              <line key={tick} x1={0} x2={100} y1={y(tick)} y2={y(tick)} stroke="var(--oa-border)" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            ))}
            {showPrior ? (
              <path d={path(priors)} stroke="var(--oa-muted-fg)" strokeWidth={1.25} strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />
            ) : null}
            <path d={path(points.map((item) => item.value))} stroke="var(--oa-fg)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {points.map((item, index) => (
            <span
              key={item.label}
              aria-hidden="true"
              className="absolute size-[7px] -translate-x-1/2 -translate-y-1/2 rounded-full border border-oa-page bg-oa-fg"
              style={{ left: `${x(index)}%`, top: `${y(item.value)}%` }}
            />
          ))}
        </div>
        <div />
        <div className="relative ml-2 mr-5 mt-1.5 h-9">
          {points.map((item, index) => {
            const body = (
              <>
                <span className="text-[12.5px] text-oa-muted-fg">{item.label}</span>
                <span className="text-[12.5px] font-medium text-oa-fg">{format(item.value)}</span>
              </>
            );
            // Labels centre on their point, the last one too: the chart's right margin (mr-5)
            // holds half of a short value like "5.35%". Leaning it left ran it into the label
            // before it ("4.98%5.35%"). Only a longer value leans left to stay on the card.
            const last = index === points.length - 1;
            const lean = last && Math.max(format(item.value).length, item.label.length) > 5;
            const cls = `${MONO} absolute top-0 flex flex-col whitespace-nowrap leading-4 ${
              lean ? "-translate-x-[80%] items-end" : "-translate-x-1/2 items-center"
            } ${
              points.length > 7 && index % 2 === 1 ? (wide ? "max-sm:hidden" : "hidden") : ""
            }`;
            return item.href ? (
              <AppLink key={item.label} href={item.href} className={`${cls} outline-none hover:[&>span:last-child]:underline`} style={{ left: `${x(index)}%` }}>
                {body}
              </AppLink>
            ) : (
              <span key={item.label} className={cls} style={{ left: `${x(index)}%` }}>
                {body}
              </span>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/** The Treasury curve today against a month ago, with the 2s10s reading. */
export function YieldCurveChart({
  curve,
  title = "Treasury yield curve",
  href = classHref("rates"),
  wide = false,
  className = "",
}: {
  curve: TreasuryCurve | null;
  title?: React.ReactNode;
  /** Null hides the header link. */
  href?: string | null;
  wide?: boolean;
  className?: string;
}) {
  return (
    <section className={`${SECTION} flex flex-col ${className}`}>
      <CardHead title={title} href={href} icon="percent" />
      {!curve ? (
        <EmptyState>The Treasury curve is not available right now.</EmptyState>
      ) : (
        <>
          <CurveChart
            points={curve.points.map((item) => ({
              label: item.tenor,
              value: item.value,
              prior: item.value_1m_ago,
              href: item.asset_id ? `/markets/rates/${item.asset_id}` : undefined,
            }))}
            format={(value) => `${value.toFixed(2)}%`}
            wide={wide}
            height={wide ? 190 : 150}
            nowLabel={formatDay(curve.date) || "Latest"}
            priorLabel={curve.date_1m_ago ? `${formatDay(curve.date_1m_ago)} (a month earlier)` : null}
          />
          <div className="mt-3 flex flex-col gap-1">
            <NoteLine text={yieldCurveReading(curve, { figures: false })} verdict={yieldCurveWord(yieldCurveSpreadBps(curve))} />
            <AsOfLine when={`${formatDay(curve.date)} close`} />
          </div>
        </>
      )}
    </section>
  );
}

/** Implied volatility of the S&P 500 by horizon, from the Cboe VIX family. */
export function VolCurveChart({
  curve,
  title = "Implied volatility by horizon",
  href = classHref("options"),
  className = "",
}: {
  curve: VolCurve | null;
  title?: React.ReactNode;
  /** Null hides the header link. */
  href?: string | null;
  className?: string;
}) {
  return (
    <section className={`${SECTION} flex flex-col ${className}`}>
      <CardHead title={title} href={href} icon="pulse" />
      {!curve ? (
        <EmptyState>Implied volatility data is not available right now.</EmptyState>
      ) : (
        <>
          <CurveChart
            points={curve.points.map((item) => ({
              label: item.label,
              value: item.value,
              prior: item.value_1m_ago,
              href: item.asset_id ? (item.asset_id === "vix" ? "/markets/indices/vix" : `/markets/options/${item.asset_id}`) : undefined,
            }))}
            format={(value) => value.toFixed(1)}
            nowLabel={formatDay(curve.date) || "Latest"}
            priorLabel="a month earlier"
            minSpan={3}
          />
          <div className="mt-3 flex flex-col gap-1">
            <NoteLine text={volCurveReading(curve, { figures: false })} verdict={volCurveVerdict(curve)} />
            <AsOfLine when={`${formatDay(curve.date)} close`} />
          </div>
        </>
      )}
    </section>
  );
}

/* ── prediction markets ─────────────────────────────────────────────────── */

export function ProbabilityBar({ probability, lead = false }: { probability: number; lead?: boolean }) {
  const width = Math.max(1.5, Math.min(100, probability * 100));
  return (
    <span aria-hidden="true" className="block h-1.5 w-full overflow-hidden rounded-full bg-oa-secondary">
      <span className={`block h-full rounded-full ${lead ? "bg-oa-fg" : "bg-oa-muted-fg/45"}`} style={{ width: `${width}%` }} />
    </span>
  );
}

export function OutcomeRow({ outcome, lead }: { outcome: PredictionOutcome; lead: boolean }) {
  const change = formatProbabilityChange(outcome.change_24h);
  const tone: Tone = !change ? "flat" : (outcome.change_24h ?? 0) > 0 ? "up" : "down";
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_3.25rem_3rem] items-center gap-x-2.5 gap-y-1">
      <span className={`truncate text-[14px] leading-4 ${lead ? "font-medium text-oa-fg" : "text-oa-muted-fg"}`} title={outcome.label}>
        {outcome.label}
      </span>
      <span className={`${MONO} text-right text-[12.5px] leading-4 ${toneText(tone)}`}>{change ?? ""}</span>
      <span className={`${MONO} text-right ${lead ? "text-[17px] font-semibold leading-5 text-oa-fg" : "text-[14px] leading-4 text-oa-muted-fg"}`}>
        {formatProbability(outcome.probability)}
      </span>
      <span className="col-span-3">
        <ProbabilityBar probability={outcome.probability} lead={lead} />
      </span>
    </li>
  );
}

/** The outcomes a card shows: for a yes/no market just "Yes"; otherwise the top few in listed order. */
export function shownOutcomes(market: PredictionMarket, limit: number): PredictionOutcome[] {
  if (market.kind === "binary") return market.outcomes.slice(0, 1);
  if (market.outcomes.length <= limit) return market.outcomes;
  const ranked = [...market.outcomes].sort((a, b) => b.probability - a.probability).slice(0, limit);
  return market.outcomes.filter((outcome) => ranked.includes(outcome));
}

/** One prediction market: the question, outcomes with probability bars, volume, close date, venue. */

// Captions are no longer forced to upper case, so raw topic slugs ("fed", "economy") need a readable label.
const TOPIC_WORDS: Record<string, string> = { fed: "Fed", gdp: "GDP", cpi: "CPI", pce: "PCE", ai: "AI", ipo: "IPO", etf: "ETF" };
export function topicLabel(topic: string | null | undefined): string {
  const value = (topic ?? "").trim().replace(/[_-]+/g, " ");
  if (!value) return "";
  return value
    .split(" ")
    .map((word, index) => TOPIC_WORDS[word.toLowerCase()] ?? (index === 0 ? `${word.charAt(0).toUpperCase()}${word.slice(1)}` : word))
    .join(" ");
}

export function PredictionCard({
  market,
  limit = 4,
  className = "",
}: {
  market: PredictionMarket | null;
  limit?: number;
  className?: string;
}) {
  if (!market) {
    return (
      <section className={`${SECTION} ${className}`}>
        <CardHead title="Prediction markets" icon="target" href={classHref("predictions")} />
        <EmptyState>No open prediction market to show right now.</EmptyState>
      </section>
    );
  }
  const outcomes = shownOutcomes(market, limit);
  const top = Math.max(...outcomes.map((outcome) => outcome.probability));
  const reading = predictionReading(market, outcomes.map((outcome) => outcome.label));
  const volume = formatPredictionVolume(market);
  const closes = formatDay(market.close_time, true);
  return (
    <section className={`mx-2 flex min-w-0 flex-col border-t border-oa-border pt-2 text-oa-fg sm:mx-0 ${className}`}>
      <Link prefetch={false} href={predictionHref(market)} className={`${ROW_WASH} flex flex-col gap-3 py-2.5`}>
        <span className="flex items-center justify-between gap-2">
          <span className="oa-caption">{topicLabel(market.topic)}</span>
          <span className={`${MONO} text-[12.5px] text-oa-muted-fg`}>{market.source_name}</span>
        </span>
        <span className="text-pretty text-[16px] font-semibold leading-[22px] tracking-[-0.02em] text-oa-fg">{market.question}</span>
        <ul className="flex flex-col gap-2">
          {outcomes.map((outcome) => (
            <OutcomeRow key={outcome.label} outcome={outcome} lead={outcome.probability === top} />
          ))}
        </ul>
      </Link>
      <div className="mt-auto flex flex-col gap-1 pt-1">
        {reading ? <p className="text-pretty text-[13.5px] leading-5 text-oa-fg">{reading}</p> : null}
        <p className={`${MONO} text-[12.5px] leading-4 text-oa-muted-fg`}>
          {[volume, closes ? `closes ${closes}` : null, formatAsOf(market.as_of)].filter(Boolean).join(" · ")}
        </p>
      </div>
    </section>
  );
}

/* ── readings ───────────────────────────────────────────────────────────── */

/** Each reading's icon, by its key (lib/markets-shared.ts headlineReadings). */
const READING_ICON: Record<string, KindIconName> = {
  stocks: "markets",
  rates: "percent",
  commodities: "drop",
  dollar: "dollar",
  crypto: "block",
  sectors: "sectors",
  options: "pulse",
  odds: "target",
};

/** The sentence's first "up 1.10%" or "down 0.4%" in its colour, so the list scans by its moves.
 * Not used beside a good-or-bad chip, which is that line's colour. */
function withMove(text: string): React.ReactNode {
  const match = /\b(up|down) \d[\d,.]*%/.exec(text);
  if (!match) return text;
  return (
    <>
      {text.slice(0, match.index)}
      <span className={match[1] === "up" ? "text-signal-bullish" : "text-signal-bearish"}>{match[0]}</span>
      {text.slice(match.index + match[0].length)}
    </>
  );
}

/**
 * "What moved" as a list of statements: what happened in ink, the rest of the reading under it in gray, each line opening its asset.
 * On a phone the market's name sits over its sentence, so a long one ("Commodities") never runs into the words.
 */
export function MarketReadings({
  readings,
  title = "What moved across markets",
  asOf,
  className = "",
}: {
  readings: HeadlineReading[];
  title?: React.ReactNode;
  asOf?: string | null;
  className?: string;
}) {
  return (
    <section className={`${SECTION} ${className}`}>
      <CardHead title={title} />
      {readings.length === 0 ? (
        <EmptyState>Nothing to report yet. Readings appear once market data has loaded.</EmptyState>
      ) : (
        <ul className="divide-y divide-oa-border">
          {readings.map((reading) => {
            // The first sentence is the news; the ones after it are its context.
            const parts = /^(.*?[.!?])\s+(?=[A-Z])([\s\S]*)$/.exec(reading.text);
            const news = parts ? parts[1] : reading.text;
            const chip = reading.verdict && reading.verdict.tone !== "flat" ? reading.verdict : null;
            return (
              <li key={reading.key}>
                <AppLink href={reading.href} className={`${ROW_WASH} grid gap-x-4 gap-y-1 py-3 sm:grid-cols-[8.5rem_minmax(0,1fr)]`}>
                  <span className="flex min-w-0 items-center gap-2 self-start text-[13px] leading-[22px] text-oa-muted-fg">
                    <KindIcon name={READING_ICON[reading.key] ?? "markets"} className="size-4 shrink-0" />
                    <span className="whitespace-nowrap">{reading.label}</span>
                  </span>
                  <span className="min-w-0">
                    <span className="block text-pretty text-[15px] font-medium leading-[22px] text-oa-fg">
                      {chip ? (
                        <Verdict tone={chip.tone} className="mr-2 align-[-3px]">
                          {chip.word}
                        </Verdict>
                      ) : null}
                      {chip ? news : withMove(news)}
                    </span>
                    {parts ? <span className="mt-0.5 block text-pretty text-[14px] leading-5 text-oa-muted-fg">{parts[2]}</span> : null}
                  </span>
                </AppLink>
              </li>
            );
          })}
        </ul>
      )}
      {readings.length > 0 && asOf ? <AsOfLine asOf={asOf} className="pt-2" /> : null}
    </section>
  );
}

/** Each asset class's own icon, on its tab (owner VISUALS CHECK). Keyed by the class's page slug. */
const CLASS_ICON: Record<string, KindIconName> = {
  indices: "markets",
  etfs: "themes",
  rates: "percent",
  commodities: "drop",
  fx: "exchange",
  crypto: "block",
  options: "pulse",
  predictions: "target",
};

/** Links to every class, for the top of a markets page. */
export function ClassTabs({ classes, active, counts }: { classes: MarketClassInfo[]; active?: string; counts?: Record<string, number> }) {
  return (
    <nav aria-label="Asset classes" className="oa-scroll-fade -mx-2 overflow-x-auto border-b border-oa-border px-4 pr-8 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
      <ul className="flex w-max gap-6">
        <li>
          <Link prefetch={false}
            href="/markets"
            aria-current={!active ? "page" : undefined}
            className={`-mb-px flex h-10 items-center border-b-2 text-[14px] outline-none transition-colors ${
              !active ? "border-oa-fg font-semibold text-oa-fg dark:border-oa-primary" : "border-transparent text-oa-muted-fg hover:text-oa-fg"
            }`}
          >
            Overview
          </Link>
        </li>
        {classes.map((item) => {
          const on = item.slug === active;
          const count = counts?.[item.slug];
          return (
            <li key={item.slug}>
              <AppLink
                href={classHref(item.slug)}
                aria-current={on ? "page" : undefined}
                className={`-mb-px flex h-10 items-center gap-1.5 border-b-2 text-[14px] outline-none transition-colors ${
                  on ? "border-oa-fg font-semibold text-oa-fg dark:border-oa-primary" : "border-transparent text-oa-muted-fg hover:text-oa-fg"
                }`}
              >
                <KindIcon name={CLASS_ICON[item.slug] ?? "markets"} className="size-4" />
                {item.title}
                {count ? <span className={`${MONO} text-[12.5px] text-oa-muted-fg`}>{count}</span> : null}
              </AppLink>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}

/** "$6.1B" style money for stat cells; a dot when unknown. */
export function compactUsd(value: number | null): string {
  return formatCompactUsd(value) ?? "·";
}
