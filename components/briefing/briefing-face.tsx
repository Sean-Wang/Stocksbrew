import Link from "next/link";
import { ExampleUpsell } from "@/components/oa/example-upsell";
import * as React from "react";

import { Sparkline } from "@/components/markets/widgets";
import { KindIcon, NavIcon } from "@/components/oa/nav-icon";
import { ShowMoreGrid } from "@/components/oa/kit/show-more-grid";
import { StockLogo } from "@/components/stock-logo";
import type {
  CallWord,
  DoCard,
  DoToday,
  HeatCell,
  HoldingTrend,
  LevelRow,
  MarketTile,
  MovedCard,
  Strip,
  Tone,
  WeekDay,
} from "@/lib/briefing-face";
import { dayLabel, gapOf, gridColumns, levelSetAtClose, levelsTitle, lineStatesCall, trendFor, weekTitle, type LevelFact } from "@/lib/briefing-face";
import type { TopStory } from "@/lib/briefing-top-news";
import { capitalize, dayWords, etToday, onDayWords } from "@/lib/day-words";
import { caseWireHeadlines } from "@/lib/wire-casing";
import { shortCompanyName } from "@/lib/plain-copy";

import { EarlierBriefings } from "./earlier-briefings";
import { fullDay, longDay, sharePrice, shortDay, signedPct } from "./format";
import { FullRows } from "./full-rows";
import { HeatGrid } from "./heat-grid";
import { MoveRows, type MoveRow } from "./move-rows";
import { PathChart } from "./path-chart";

/**
 * Today (the approved Studio mock, Dec 2026): the title and the day, the market band, then two columns. On the left the
 * portfolio against the S&P 500 and the biggest moves; on the right every holding as a tinted tile and the market's top
 * stories. What needs the person follows across the page: Do today, the agent's desk (`top`), the names at their levels,
 * why things moved and the week's reports. Each module is gone when it has nothing.
 * Server-rendered: the client code is the logos, the saved-days menu and the "Show N more" toggles.
 */

export type BriefingFaceProps = {
  /** "personal" is a member's own briefing or the example's; "market" is the market's view (nothing tracked yet). */
  mode: "personal" | "market";
  viewer: "signed_out" | "empty" | "pending" | "member";
  pendingTracked?: number;
  date: string;
  /** The one clock: "Before the open", "Wed close", "As of 11:42 AM ET". */
  clock: string;
  days: Array<{ day: string }>;
  archived: boolean;
  degraded: boolean;
  example: boolean;
  strip: Strip;
  /** The market's top three stories today, or none (lib/briefing-top-news.ts). */
  topNews: TopStory[];
  doToday: DoToday | null;
  heat: HeatCell[];
  levels: LevelRow[];
  moved: MovedCard[];
  week: WeekDay[];
  /** The biggest events on the person's stocks (components/biggest bigRows), which lead "Biggest moves". */
  biggest?: MoveRow[];
  /** About a month of closes per held ticker with the quote each ends on, for the lines in "Biggest moves". */
  trends?: Record<string, HoldingTrend>;
  /** How many of the agent's proposals wait for an answer in `top`, for the header's "N need you". */
  waiting?: number;
  /** Rendered under Do today: the agent's desk, Overnight and "Since you looked yesterday" (app/(app)/briefing/page.tsx). */
  top?: React.ReactNode;
  /** Rendered right under the market band: the thesis strip (components/thesis-monitor/thesis-strip.tsx). */
  afterBand?: React.ReactNode;
  /** Standing-job findings today, for one quiet link to /agent. */
  agentFindings: number;
  /** Whether today's session has opened (9:30 ET), so a before-the-open report counts as out. True on a saved day. */
  sessionOpened: boolean;
  /** The Free "rest of your stocks moved too" card, rendered on the server. */
  locked?: React.ReactNode;
};

const CARD = "oa-surface border border-oa-border bg-oa-card";
const HOVER = "transition-colors hover:border-[color-mix(in_srgb,var(--oa-fg)_25%,transparent)] hover:bg-oa-accent";
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_50%,transparent)]";
/**
 * Card grids fill their module's width in equal columns (owner rule 4): no fixed pixel widths that leave the right
 * side empty, and an odd last card keeps its one column.
 */
const THREE = "grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4";
/** Every module takes the page's width; only two moves and the week share a row (MOVED_SPAN, WEEK_SPAN). */
const SPAN = { all: "lg:col-span-12" } as const;

const toneText = (tone: Tone) => (tone === "up" ? "text-signal-bullish" : tone === "down" ? "text-signal-bearish" : "text-oa-fg");
const toneOf = (pct: number | null | undefined): Tone => (pct == null || Math.abs(pct) < 0.005 ? "flat" : pct > 0 ? "up" : "down");

/** The page's section headings. */
const H2 = "text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]";

function Section({ id, title, span = SPAN.all, children }: { id: string; title: string; span?: string; children: React.ReactNode }) {
  return (
    <section aria-labelledby={`${id}-title`} className={`min-w-0 ${span}`}>
      <h2 id={`${id}-title`} className={`${H2} px-2 pb-3 sm:px-0`}>
        {title}
      </h2>
      {children}
    </section>
  );
}

/** The call. `quiet` keeps it in plain ink on a card whose one coloured figure is the move. */
function CallChip({ call, quiet = false }: { call: CallWord | null; quiet?: boolean }) {
  if (!call) return null;
  const tone = quiet
    ? "text-oa-fg border-oa-border"
    : call === "Buy more"
      ? "text-signal-bullish border-[color-mix(in_srgb,var(--signal-bullish)_35%,transparent)]"
      : call === "Sell some"
        ? "text-signal-bearish border-[color-mix(in_srgb,var(--signal-bearish)_35%,transparent)]"
        : "text-oa-muted-fg border-oa-border";
  return <span className={`inline-flex h-5 shrink-0 items-center rounded border px-1.5 text-[11.5px] font-medium leading-none ${tone}`}>{call}</span>;
}

/**
 * The price and the day's move in a card's corner. Where the move is the story it is the big coloured figure over a
 * quiet price. Where a decision is (`decide`: Do today), the line and the call lead, so the quote stays small and neutral.
 */
function TileQuote({ stock, decide = false }: { stock: DoCard | MovedCard; decide?: boolean }) {
  const price = sharePrice(stock.price);
  const move = stock.pct != null ? signedPct(stock.pct, 1) : null;
  if (decide) {
    return (
      <span className="oa-mono flex flex-col items-end text-[13px] leading-[18px] tabular-nums text-oa-muted-fg">
        {price ? <span className="text-[14px] font-medium leading-5 text-oa-fg">{price}</span> : null}
        {move ? <span>{move}</span> : null}
      </span>
    );
  }
  return (
    <span className="flex flex-col items-end leading-5">
      {move ? <span className={`oa-mono text-[18px] font-semibold tabular-nums tracking-[-0.01em] ${toneText(toneOf(stock.pct))}`}>{move}</span> : null}
      {price ? <span className="oa-mono text-[12px] tabular-nums text-oa-muted-fg">{price}</span> : null}
    </span>
  );
}

/**
 * One stock card: logo, ticker and short name, price and the day's %, the call, and one line. The card is the link;
 * where the line came from sits in its hover title, not under it (owner, Nov 12: "remove those sources").
 */
function StockTile({ stock, line, source, fit = false }: { stock: DoCard | MovedCard; line: string | null; source?: string | null; fit?: boolean }) {
  const short = shortCompanyName(stock.name);
  const named = short && short.toUpperCase() !== stock.ticker ? short : null;
  // A card with no line of its own (said once above the cards) is one row: the call sits beside the move.
  const oneRow = fit && !line;
  return (
    <li className="min-w-0">
      <Link
        href={stock.href}
        prefetch={false}
        title={source ?? undefined}
        // `fit`: Do today. As tall as its content, never padded to a minimum around a short card, and the decision leads.
        className={`${CARD} ${HOVER} ${FOCUS} flex h-full flex-col gap-2 px-3.5 py-3 ${fit ? "" : "sm:min-h-[7.25rem]"}`}
      >
        <span className="flex min-w-0 items-start justify-between gap-3">
          <span className="flex min-w-0 items-center gap-2.5">
            <StockLogo ticker={stock.ticker} size={28} eager />
            <span className="min-w-0 leading-5">
              <span className="oa-mono block text-[14px] font-semibold text-oa-fg">{stock.ticker}</span>
              {named ? <span className="block truncate text-[12.5px] leading-4 text-oa-muted-fg">{named}</span> : null}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-3">
            {oneRow ? <CallChip call={stock.call} /> : null}
            <TileQuote stock={stock} decide={fit} />
          </span>
        </span>
        {/* The line sits right under the header on every card; the call keeps to the bottom corner. */}
        {oneRow ? null : (
          <span className="flex min-w-0 flex-1 justify-between gap-2">
            <span className="min-w-0 self-start">
              {line ? <span className={`block text-pretty text-oa-fg ${fit ? "text-[15px] font-semibold leading-[21px]" : "text-[13.5px] leading-5"}`}>{line}</span> : null}
            </span>
            <span className="shrink-0 self-end">
              <CallChip call={stock.call} quiet={!fit} />
            </span>
          </span>
        )}
      </Link>
    </li>
  );
}

/**
 * A lone Do today card across the page, in one slim row (judges, Nov 12: never stretched to the treemap's height):
 * logo and name, the line, the call, then the move and price. On a phone it is the usual card.
 */
function SlimTile({ stock, title, decide = false }: { stock: DoCard | MovedCard; title?: string | null; decide?: boolean }) {
  const short = shortCompanyName(stock.name);
  const named = short && short.toUpperCase() !== stock.ticker ? short : null;
  return (
    <Link href={stock.href} prefetch={false} title={title ?? undefined} className={`${CARD} ${HOVER} ${FOCUS} flex flex-wrap items-center gap-x-5 gap-y-2 px-3.5 py-3`}>
      <span className="flex min-w-0 items-center gap-2.5 sm:w-[13rem] sm:shrink-0">
        <StockLogo ticker={stock.ticker} size={28} eager />
        <span className="min-w-0 leading-5">
          <span className="oa-mono block text-[14px] font-semibold text-oa-fg">{stock.ticker}</span>
          {named ? <span className="block truncate text-[12.5px] leading-4 text-oa-muted-fg">{named}</span> : null}
        </span>
      </span>
      <span className={`order-last min-w-0 basis-full text-pretty text-oa-fg sm:order-none sm:flex-1 sm:basis-auto ${decide ? "text-[15px] font-semibold leading-[21px]" : "text-[13.5px] leading-5"}`}>{stock.line}</span>
      <span className="ml-auto flex shrink-0 items-center gap-4 sm:ml-0">
        <CallChip call={stock.call} quiet={!decide} />
        <TileQuote stock={stock} decide={decide} />
      </span>
    </Link>
  );
}

/**
 * A line two or more cards would say word for word ("Our call moved to Keep") is said once above them, with the
 * tickers, and those cards keep only what differs (owner rule 1).
 */
function sharedLines<T extends { ticker: string; line: string }>(cards: readonly T[]): { notes: string[]; cards: Array<T & { shownLine: string | null }> } {
  const counts = new Map<string, string[]>();
  for (const card of cards) counts.set(card.line, [...(counts.get(card.line) ?? []), card.ticker]);
  const shared = new Map([...counts].filter(([, tickers]) => tickers.length >= 2));
  const join = (tickers: string[]) => (tickers.length === 2 ? tickers.join(" and ") : `${tickers.slice(0, -1).join(", ")} and ${tickers[tickers.length - 1]}`);
  return {
    notes: [...shared].map(([line, tickers]) => `${line} on ${join(tickers)}.`),
    cards: cards.map((card) => ({ ...card, shownLine: shared.has(card.line) ? null : card.line })),
  };
}

function SharedNotes({ notes }: { notes: string[] }) {
  if (notes.length === 0) return null;
  return (
    <div className="px-2 pb-2 sm:px-0">
      {notes.map((note) => (
        <p key={note} className="text-pretty text-[13.5px] leading-5 text-oa-fg">
          {note}
        </p>
      ))}
    </div>
  );
}

function SharedCards({ cards, label, grid = THREE, fit = false }: { cards: ReadonlyArray<DoCard>; label: string; grid?: string; fit?: boolean }) {
  const split = sharedLines(cards);
  // A card drops its call badge only when the line shared above it states that call ("Our call moved to Keep on ASTS,
  // NVDA and SMR"), never under a line that names no call ("Reported results"): the call is said once, never hidden.
  const saidAbove = (card: (typeof split.cards)[number]) => card.shownLine === null && lineStatesCall(card.line, card.call);
  return (
    <>
      <SharedNotes notes={split.notes} />
      <ShowMoreGrid count={split.cards.length} label={label} className={grid}>
        {split.cards.map((card) => (
          <StockTile key={card.ticker} stock={saidAbove(card) ? { ...card, call: null } : card} line={card.shownLine} fit={fit} />
        ))}
      </ShowMoreGrid>
    </>
  );
}

/** "Reuters, Nov 11": who said it and when, under the reason. Our own research is not named. */
export function sourceWords(card: MovedCard): string | null {
  const name = card.source?.name?.trim();
  if (!name || /^stocksbrew/i.test(name)) return null;
  const day = card.source?.at && /^\d{4}-\d{2}-\d{2}/.test(card.source.at) ? shortDay(card.source.at.slice(0, 10)) : "";
  return day ? `${name}, ${day}` : name;
}

/* ── the market band ───────────────────────────────────────────────────── */

type BandCell = { key: string; name: string; level: string | null; change: string; tone: Tone; spark: number[] | null };

const indexLevel = (price: number) => Math.round(price).toLocaleString("en-US");

/**
 * The band's figures. An index's level, change and month come from one stored figure (lib/briefing-face.ts marketStrip),
 * so they never belong to different sessions. The 10-year and the VIX carry their level in the tile's label.
 */
function bandCells(strip: Strip): BandCell[] {
  const cells: BandCell[] = [];
  if (strip.sp500) {
    const { level, spark } = strip.sp500.source === "index" ? strip.sp500 : { level: null, spark: null };
    const name = strip.sp500.source === "futures" ? "S&P 500 futures" : strip.sp500.source === "SPY" ? "S&P 500 ETF, pre-market" : "S&P 500";
    cells.push({ key: "sp500", name, level: level ? indexLevel(level) : null, change: signedPct(strip.sp500.pct, 1), tone: toneOf(strip.sp500.pct), spark: spark ?? null });
  }
  for (const tile of strip.tiles) {
    const split = tile.key === "us10y" || tile.key === "vix" ? tile.label.lastIndexOf(" ") : -1;
    cells.push({
      key: tile.key,
      name: split > 0 ? (tile.key === "us10y" ? "10-year yield" : tile.label.slice(0, split)) : tile.label,
      level: tile.level ? indexLevel(tile.level) : split > 0 ? tile.label.slice(split + 1) : null,
      change: tile.figure,
      tone: tile.good,
      spark: tile.spark,
    });
  }
  return cells;
}

const BAND_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };

/** The market in one ruled row: each figure's level with its change beside the name and its past month as a line. */
function MarketBand({ cells, clock }: { cells: BandCell[]; clock: string }) {
  return (
    <section aria-label={`Market, ${clock}`} className="min-w-0 border-y border-oa-border px-2 sm:px-0">
      <ul className={`grid grid-cols-2 ${BAND_COLS[Math.min(cells.length, 4)]}`}>
        {cells.map((cell) => (
          <li
            key={cell.key}
            title={cell.spark ? "The line is the past month." : undefined}
            className="my-3.5 flex min-w-0 items-center justify-between gap-3 border-oa-border px-3 max-lg:odd:border-r max-lg:odd:pl-0 max-lg:even:pr-0 max-lg:[&:last-child:nth-child(odd)]:col-span-2 max-lg:[&:last-child:nth-child(odd)]:border-r-0 sm:px-5 lg:my-4 lg:border-r lg:first:pl-0 lg:last:border-r-0 lg:last:pr-0"
          >
            <span className="min-w-0">
              <span className="flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
                {/* A long name ("S&P 500 ETF, pre-market") wraps in half a phone's width instead of running out of it. */}
                <span className="min-w-0 text-oa-muted-fg">{cell.name}</span>
                {cell.level ? <span className={`whitespace-nowrap font-medium tabular-nums ${toneText(cell.tone)}`}>{cell.change}</span> : null}
              </span>
              <span className={`oa-figure block text-[20px] leading-7 sm:text-[22px] ${cell.level ? "text-oa-fg" : toneText(cell.tone)}`}>{cell.level ?? cell.change}</span>
            </span>
            {cell.spark ? <Sparkline values={cell.spark} width={96} height={36} className="hidden h-9 w-[38%] max-w-[7rem] sm:block lg:hidden xl:block" /> : null}
          </li>
        ))}
      </ul>
    </section>
  );
}

/* ── the portfolio ─────────────────────────────────────────────────────── */

/** The day the strip's figures are for, in words for a sentence ("today", "on Thursday") and for a label ("Thursday"). */
function stripWhen(strip: Strip, live: boolean, date: string): { current: boolean; on: string; label: string } {
  // On a weekend, a holiday or overnight the figures are the last session's: said by its day, never as "today".
  const current = live && (!strip.day || strip.day === date);
  if (!live) return { current, on: "that day", label: "That day" };
  if (current || !strip.day) return { current, on: "today", label: "Today" };
  return { current, on: onDayWords(strip.day, date) || "that day", label: capitalize(dayWords(strip.day, date)) || shortDay(strip.day) };
}

function GapPill({ tone, children }: { tone: Tone; children: React.ReactNode }) {
  const fill = tone === "up" ? "bg-oa-up-tint text-signal-bullish" : tone === "down" ? "bg-oa-down-tint text-signal-bearish" : "bg-oa-secondary text-oa-fg";
  return <span className={`inline-flex w-fit items-center whitespace-nowrap rounded-md px-2 py-0.5 text-[13px] font-medium leading-5 ${fill}`}>{children}</span>;
}

/**
 * The portfolio: its return over the sessions on file with the chart against the S&P 500, and the day beside it. With no
 * line to draw (a saved day, or closes we don't have) the day is the big figure. The period is the one the closes cover
 * (lib/briefing-face.ts PATH_SESSIONS), so there is no period switch to offer.
 */
function PortfolioHero({ strip, example, live, date, banded }: { strip: Strip; example: boolean; live: boolean; date: string; banded: boolean }) {
  const you = strip.you;
  if (!you) return null;
  const when = stripWhen(strip, live, date);
  const gap = strip.gap;
  const gapTone: Tone = gap?.word === "Ahead" ? "up" : gap?.word === "Behind" ? "down" : "flat";
  const gapText = gap ? (gap.word === "Flat" ? "Even with the S&P 500" : `${gap.pts.toFixed(1)} pts ${gap.word === "Ahead" ? "ahead" : "behind"} ${when.on}`) : null;
  const weighted = you.label === "You";
  const name = example ? "Example portfolio" : weighted ? "Your portfolio" : "Your stocks";
  const equal = weighted ? null : "each stock counted equally";
  const sp = strip.sp500 ? `${strip.sp500.source === "futures" ? "S&P 500 futures" : strip.sp500.source === "SPY" ? "S&P 500 ETF" : "S&P 500"} ${signedPct(strip.sp500.pct, 1)}` : null;
  const path = strip.path && strip.path.length > 1 ? strip.path : null;
  if (!path) {
    return (
      <section aria-labelledby="portfolio-title">
        <h2 id="portfolio-title" className="text-[14px] font-normal leading-5 tracking-normal text-oa-muted-fg">
          {name}
        </h2>
        <p className={`oa-figure mt-1 text-[38px] leading-[46px] sm:text-[44px] sm:leading-[52px] ${toneText(toneOf(you.pct))}`}>{signedPct(you.pct, 1)}</p>
        <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13.5px] leading-5 text-oa-muted-fg">
          <span>{[when.label, equal].filter(Boolean).join(" · ")}</span>
          {sp ? <span className="tabular-nums text-oa-fg">{sp}</span> : null}
          {gapText ? <GapPill tone={gapTone}>{gapText}</GapPill> : null}
        </p>
      </section>
    );
  }
  const last = path[path.length - 1]!;
  const pts = Number((last.you - last.market).toFixed(2));
  const versus = pts === 0 ? "even with the S&P 500" : `${Math.abs(pts).toFixed(2)} pts ${pts > 0 ? "ahead of" : "behind"} the S&P 500`;
  return (
    <section aria-labelledby="portfolio-title">
      <div className="flex flex-wrap items-start justify-between gap-x-8 gap-y-3">
        <div className="min-w-0">
          <h2 id="portfolio-title" className="text-[14px] font-normal leading-5 tracking-normal text-oa-muted-fg">
            {name}
          </h2>
          <p className="oa-figure mt-1 text-[38px] leading-[46px] text-oa-fg sm:text-[44px] sm:leading-[52px]">{signedPct(last.you)}</p>
          <p className="mt-1 text-pretty text-[13.5px] leading-5 text-oa-muted-fg">{[`Past ${path.length - 1} trading days`, versus, equal].filter(Boolean).join(" · ")}</p>
        </div>
        {/* The day, beside the longer run. The S&P 500's own day is in the band; without a band it is said here. */}
        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[13.5px] leading-5 sm:flex-col sm:items-end">
          <span className="text-oa-muted-fg">
            {when.label} <span className={`ml-1 text-[16px] font-semibold tabular-nums ${toneText(toneOf(you.pct))}`}>{signedPct(you.pct, 1)}</span>
          </span>
          {!banded && sp ? <span className="tabular-nums text-oa-fg">{sp}</span> : null}
          {gapText ? <GapPill tone={gapTone}>{gapText}</GapPill> : null}
        </div>
      </div>
      <PathChart points={path} name={example ? "Portfolio" : name} live={when.current} />
    </section>
  );
}

/* ── top market news ───────────────────────────────────────────────────── */

/** "$166.04" for a stock's price, "6,812" for the S&P 500's level in points; null without one. */
function reactionLevel(story: TopStory): string | null {
  const value = story.reaction.price;
  if (value == null || !Number.isFinite(value) || value <= 0) return null;
  return story.kind === "macro" ? Math.round(value).toLocaleString("en-US") : sharePrice(value);
}

/**
 * The market's three biggest stories today (lib/briefing-top-news.ts), as a short list beside the portfolio: the stock's
 * logo or the event's icon, the headline, and the move it caused. The row opens the story; its hover title says who ran
 * it, when, and the measured line on why it matters.
 */
function TopNews({ stories }: { stories: TopStory[] }) {
  return (
    <ul aria-label="Top market news" className="divide-y divide-oa-border">
      {stories.map((story) => (
        <li key={story.id}>
          <a
            href={story.url}
            target="_blank"
            rel="noopener noreferrer"
            title={[[story.source, story.day ? capitalize(story.day) : ""].filter(Boolean).join(" · "), story.why].filter(Boolean).join(". ") || undefined}
            className={`${FOCUS} -mx-2 grid grid-cols-[28px_minmax(0,1fr)] gap-x-3 rounded-lg px-2 py-3 transition-colors hover:bg-oa-accent`}
          >
            {story.ticker ? (
              <StockLogo ticker={story.ticker} size={28} eager />
            ) : (
              <span className="flex size-7 items-center justify-center rounded-md bg-oa-secondary text-oa-fg">
                <KindIcon name={story.icon ?? "globe"} className="size-4" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-pretty text-[14.5px] font-medium leading-[21px] text-oa-fg">{story.headline}</span>
              {/* The move it caused, then the share price, or the index's level in points (no dollar sign), quiet after it. */}
              <span className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5 tabular-nums text-oa-muted-fg">
                <span>{story.ticker ?? story.reaction.label}</span>
                <span className={`font-semibold ${toneText(toneOf(story.reaction.pct))}`}>{signedPct(story.reaction.pct, 1)}</span>
                {reactionLevel(story) ? <span>{reactionLevel(story)}</span> : null}
              </span>
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/* ── the heat ──────────────────────────────────────────────────────────── */

/**
 * The tile's tint: the up or down colour mixed into the page, stronger for a bigger move (4% or more is full). It stops
 * at 40% so the page's own ink stays above 5:1 on the strongest tile in both themes; the sign says the direction.
 */
function heatTint(cell: HeatCell): string {
  if (cell.tone === "flat" || Math.abs(cell.pct) < 0.05) return "var(--oa-secondary)";
  const share = Math.round(12 + Math.min(Math.abs(cell.pct) / 4, 1) * 28);
  return `color-mix(in srgb, var(${cell.tone === "up" ? "--signal-bullish" : "--signal-bearish"}) ${share}%, var(--oa-page))`;
}

/** The biggest moves first in line for the visible tiles, each group from the best to the worst. */
function heatOrder(cells: readonly HeatCell[], shown: number): HeatCell[] {
  if (cells.length <= shown) return [...cells];
  const top = new Set([...cells].sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct)).slice(0, shown));
  return [...cells.filter((cell) => top.has(cell)), ...cells.filter((cell) => !top.has(cell))];
}

/** Every holding's move as a tinted tile with its logo, ticker, move and price (the mock's two-column map). */
function Heat({ cells, beside, when, label }: { cells: HeatCell[]; beside: boolean; when: string; label: string }) {
  return (
    <HeatGrid count={cells.length} label={label} beside={beside}>
      {heatOrder(cells, 8).map((cell) => {
        const move = signedPct(cell.pct, 1);
        const price = sharePrice(cell.price);
        return (
          <li key={cell.ticker} className="min-w-0">
            <Link
              href={cell.href}
              prefetch={false}
              aria-label={`${cell.ticker}${price ? ` ${price}` : ""}, ${move} ${when}`}
              title={shortCompanyName(cell.name) || cell.ticker}
              style={{ background: heatTint(cell) }}
              // Hover draws an ink edge and leaves the tint alone, so the text keeps its contrast.
              className="flex h-full min-h-[70px] flex-col justify-between gap-2 px-3 py-2.5 text-oa-fg outline-none transition-shadow hover:shadow-[inset_0_0_0_1.5px_var(--oa-fg)] focus-visible:shadow-[inset_0_0_0_2px_var(--oa-fg)]"
            >
              <span className="flex min-w-0 items-center gap-2">
                <StockLogo ticker={cell.ticker} size={20} eager />
                <span className="truncate text-[13.5px] font-semibold leading-5">{cell.ticker}</span>
              </span>
              <span className="flex flex-wrap items-baseline justify-between gap-x-2 tabular-nums">
                <span className="text-[17px] font-semibold leading-6 tracking-[-0.01em]">{move}</span>
                {price ? <span className="text-[13px] leading-5">{price}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </HeatGrid>
  );
}

/* ── levels ────────────────────────────────────────────────────────────── */

/** Equal columns by how many cards there are (lib/briefing-face.ts gridColumns), written out whole for Tailwind. */
const LG_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4" };
const XXL_COLS: Record<number, string> = { 3: "2xl:grid-cols-3", 4: "2xl:grid-cols-4", 5: "2xl:grid-cols-5" };
/** Two moves beside the week: a third of the row per card, the week the last third. */
const MOVED_SPAN = "lg:col-span-8";
const WEEK_SPAN = "lg:col-span-4";

/** A fact in a word or two, for the list beside the cards: "+49% sales", "$7.40 EPS", "22× P/E". */
function factWord(fact: LevelFact): string {
  if (fact.kind === "move") return fact.label === "past month" ? "in a month" : `in ${fact.label}`;
  return { sales: "sales", eps: "EPS", dividend: "yield", valuation: "P/E" }[fact.kind];
}

/** Where the price sits against its level: "0.4% under", "right at it". */
function whereWords(row: LevelRow): string {
  const away = Math.abs(row.level.gapPct);
  if (away < 0.05) return "right at it";
  const side = row.level.gapPct < 0 ? "under" : "over";
  // A level set at the last close is exactly as far off as the day's move beside it: the ruler shows how far, and
  // the words don't say −1.9% a second time (owner rule 1, Nov 13).
  if (levelSetAtClose(row.level, row.pct)) return side;
  return `${away.toFixed(1)}% ${side}`;
}

/** The level line on a card: "Level $309.92 · 0.4% under". */
function levelWords(row: LevelRow, mixed: boolean): string {
  return `${levelName(row, mixed)} ${sharePrice(row.level.level)} · ${whereWords(row)}`;
}

/**
 * The level cards and the short list beside them. A stock whose facts would only repeat another card's is listed
 * (lib/briefing-face.ts pickLevelFacts). When the cards and the list would leave the last row of a three- or
 * four-column grid short, the cards furthest from their level join the list until the row is whole, so the grid
 * fills the width with no gap (judges, Nov 12), and nothing is dropped.
 */
function levelCells(rows: LevelRow[], listBeside = true): { cards: Array<LevelRow & { fact: LevelFact }>; listed: LevelRow[] } {
  const all = rows.filter((row): row is LevelRow & { fact: LevelFact } => row.fact !== null);
  const repeats = rows.filter((row) => row.fact === null);
  const whole = (cells: number) => cells <= 4 || cells % 3 === 0 || cells % 4 === 0;
  for (let keep = all.length; keep >= Math.min(all.length, 3); keep -= 1) {
    const listed = [...all.slice(keep), ...repeats];
    if (whole(keep + (listBeside && listed.length > 0 ? 1 : 0))) return { cards: all.slice(0, keep), listed };
  }
  return { cards: all, listed: repeats };
}

/** The level's name on its bar: "Level", or "Buy level" / "Sell level" when the section mixes the two calls. */
function levelName(row: LevelRow, mixed: boolean): string {
  return mixed ? (row.level.call === "Sell some" ? "Sell level" : "Buy level") : "Level";
}

/**
 * The price against its level as a labelled ruler (judge92, owner rule 4: two prices compared get a picture you can
 * read): the level is the tick in the middle, the price the dot, under it to the left and over it to the right, on one
 * scale for the whole section (`span`, the furthest name's gap in percent). A card says under the ruler what each mark
 * is, on its own side (the level and its price under the tick's, how far the price is from it under the dot's), so the
 * two never overlap however close they are. A list row (`compact`) says it in one line beside a shorter ruler.
 */
function LevelRuler({ row, span, mixed, compact = false }: { row: LevelRow; span: number; mixed: boolean; compact?: boolean }) {
  const gap = row.level.gapPct;
  const at = Math.max(4, Math.min(96, 50 + (gap / span) * 46));
  const under = gap < 0;
  const tickGlyph = <span aria-hidden="true" className="inline-block h-2.5 w-0.5 shrink-0 rounded-full bg-oa-fg" />;
  const dotGlyph = <span aria-hidden="true" className="inline-block size-1.5 shrink-0 rounded-full bg-oa-primary" />;
  const ruler = (
    <span aria-hidden="true" className={`relative block rounded-full bg-[color-mix(in_srgb,var(--oa-fg)_8%,transparent)] ${compact ? "h-1 min-w-12 flex-1" : "h-1.5"}`}>
      <span className="absolute inset-y-0 rounded-full bg-[color-mix(in_srgb,var(--oa-primary)_45%,transparent)]" style={{ left: `${Math.min(at, 50)}%`, width: `${Math.abs(at - 50)}%` }} />
      <span className="absolute -bottom-1 -top-1 w-0.5 -translate-x-1/2 rounded-full bg-oa-fg" style={{ left: "50%" }} />
      <span className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full bg-oa-primary ring-2 ring-oa-card ${compact ? "size-2" : "size-2.5"}`} style={{ left: `${at}%` }} />
    </span>
  );
  if (compact) {
    // "● 0.1% over ▏$372.36": how far the price is, then the level it is measured from, each with its mark's glyph.
    return (
      <span className="flex min-w-0 items-center gap-2">
        {ruler}
        <span className="flex shrink-0 items-center gap-1 whitespace-nowrap text-[11.5px] leading-4 text-oa-muted-fg">
          {dotGlyph}
          <span className="oa-mono tabular-nums text-oa-fg">{whereWords(row)}</span>
          {tickGlyph}
          {mixed ? (row.level.call === "Sell some" ? "Sell " : "Buy ") : null}
          <span className="oa-mono tabular-nums">{sharePrice(row.level.level)}</span>
        </span>
      </span>
    );
  }
  const level = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {tickGlyph}
      {levelName(row, mixed)} <span className="oa-mono tabular-nums text-oa-fg">{sharePrice(row.level.level)}</span>
    </span>
  );
  const price = (
    <span className="inline-flex items-center gap-1 whitespace-nowrap">
      {dotGlyph}
      <span className="oa-mono tabular-nums text-oa-fg">{whereWords(row)}</span>
    </span>
  );
  return (
    <span className="flex min-w-0 flex-col gap-1">
      {ruler}
      <span className="flex items-center justify-between gap-2 text-[12px] leading-4 text-oa-muted-fg">
        {under ? price : level}
        {under ? level : price}
      </span>
    </span>
  );
}

function Levels({ rows }: { rows: LevelRow[] }) {
  const mixed = new Set(rows.map((row) => row.level.call)).size > 1;
  // The short list sits beside the cards only while it is about as tall as a card. Longer, it stretched the cards
  // in its row into mostly empty boxes (owner, Nov 13: "left cards being mostly empty"), so it becomes its own band
  // under the cards, laid across the width, and the cards fill whole rows on their own.
  const beside = levelCells(rows, true);
  const band = beside.listed.length > LIST_BESIDE_MAX;
  const { cards, listed } = band ? levelCells(rows, false) : beside;
  // One scale for every price-to-level ruler, cards and list alike: the furthest name sets it, never under 1%.
  const gapSpan = Math.max(1, ...[...cards, ...listed].map((row) => Math.abs(row.level.gapPct)));
  const cells = cards.length + (!band && listed.length > 0 ? 1 : 0);
  // The cells were made to fill three or four columns (levelCells), at every wide size.
  const columns = { sm: 2, lg: gridColumns(cells, [3, 4]), xxl: gridColumns(cells, [3, 4]) };
  const grid = `grid grid-cols-1 gap-3 sm:grid-cols-2 ${LG_COLS[columns.lg]} ${XXL_COLS[columns.xxl]}`;
  return (
    // Only names through their own call's price or within half a percent of it (lib/briefing-face.ts atYourLevels). The call is said once, in
    // the section's title; a card names its own level only when buys and sells are mixed. No two cards say the same.
    <div className="flex min-w-0 flex-col gap-3">
    <FullRows count={cells} columns={columns} label={levelsTitle(rows)} className={grid}>
      {cards.map((row) => {
        const fact = row.fact;
        return (
          <li key={row.ticker} className="min-w-0">
            <Link href={row.href} prefetch={false} className={`${CARD} ${HOVER} ${FOCUS} flex h-full flex-col gap-2.5 px-3.5 py-3`}>
              <span className="flex items-start justify-between gap-3">
                <span className="flex h-6 min-w-0 items-center gap-2">
                  <StockLogo ticker={row.ticker} size={24} eager />
                  <span className="oa-mono text-[14px] font-semibold text-oa-fg">{row.ticker}</span>
                </span>
                {/* The price is at the level, through it or within half a percent, so it is the card's figure. The day's move
                    is smaller under it and keeps its green or red. */}
                <span className="oa-mono flex shrink-0 flex-col items-end tabular-nums">
                  {sharePrice(row.price) ? <span className="text-[20px] font-semibold leading-6 tracking-[-0.02em] text-oa-fg">{sharePrice(row.price)}</span> : null}
                  {row.pct != null ? <span className={`text-[13px] leading-[18px] ${toneText(toneOf(row.pct))}`}>{signedPct(row.pct, 1)}</span> : null}
                </span>
              </span>
              {/* The price against its level, as a ruler whose marks say what they are (judge92, owner rule 4). */}
              <span title={levelWords(row, mixed)}>
                <LevelRuler row={row} span={gapSpan} mixed={mixed} />
              </span>
              {/* One measured fact, in plain ink and smaller than the price: a figure and what it is. The card already says the level and the price, so the
                  fact's own context line ("$5.38 expected, reported on Oct 29.") is the hover, not a third thing to
                  read (owner rule 8, judge 89). */}
              <span title={fact.line ?? undefined} className="flex min-w-0 flex-col gap-0.5 border-t border-oa-border pt-2.5">
                {/* A narrow card puts the label under the figure rather than cut either. */}
                <span className="flex min-w-0 flex-wrap items-baseline gap-x-2">
                  <span className="oa-mono whitespace-nowrap text-[15px] font-semibold leading-5 tabular-nums text-oa-fg">{fact.figure}</span>
                  <span className="text-[12.5px] leading-4 text-oa-muted-fg">{fact.label}</span>
                </span>
              </span>
            </Link>
          </li>
        );
      })}
      {!band && listed.length > 0 ? (
        <li className="min-w-0">
          {/* Two short lines a name: its price and move, then the same labelled ruler as the cards, smaller (judge92).
              Its strongest fact is the hover, so the list stays about as tall as the cards beside it (owner rules 4, 8). */}
          <ul aria-label="Also at their level" className={`${CARD} flex h-full flex-col justify-center divide-y divide-oa-border px-3.5 py-1`}>
            {listed.map((row) => (
              <ListedLevel key={row.ticker} row={row} span={gapSpan} mixed={mixed} />
            ))}
          </ul>
        </li>
      ) : null}
    </FullRows>
      {band ? (
        <ul aria-label="Also at their level" className={`${CARD} grid grid-cols-1 gap-x-6 gap-y-1 px-3.5 py-2 sm:grid-cols-2 ${LG_COLS[bandColumns(listed.length)]} ${XXL_COLS[bandColumns(listed.length)]}`}>
          {listed.map((row) => (
            <ListedLevel key={row.ticker} row={row} span={gapSpan} mixed={mixed} withFact />
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** A name in the short list: price and move, then the small labelled ruler; its strongest fact is the hover. */
function ListedLevel({ row, span, mixed, withFact = false }: { row: LevelRow; span: number; mixed: boolean; withFact?: boolean }) {
  const fact = row.fact ?? row.best;
  return (
    <li>
      <Link
        href={row.href}
        prefetch={false}
        title={`${levelWords(row, mixed)} · ${(row.fact ?? row.best).figure} ${factWord(row.fact ?? row.best)}`}
        className={`${FOCUS} -mx-1.5 flex flex-col gap-1 rounded px-1.5 py-1.5 transition-colors hover:bg-oa-accent`}
      >
        <span className="flex items-center justify-between gap-2">
          <span className="flex min-w-0 items-center gap-2">
            <StockLogo ticker={row.ticker} size={20} eager />
            <span className="oa-mono text-[13px] font-semibold text-oa-fg">{row.ticker}</span>
          </span>
          <span className="oa-mono flex shrink-0 items-baseline gap-1.5 text-[13px] tabular-nums">
            {sharePrice(row.price) ? <span className="font-semibold text-oa-fg">{sharePrice(row.price)}</span> : null}
            {row.pct != null ? <span className={`text-[12.5px] ${toneText(toneOf(row.pct))}`}>{signedPct(row.pct, 1)}</span> : null}
          </span>
        </span>
        {/* The same labelled ruler as the cards, smaller, so every price-and-level pair has its picture. */}
        <LevelRuler row={row} span={span} mixed={mixed} compact />
        {/* In the band under the cards every name keeps its one fact in sight (council, Nov 13: a card's fact must not
            vanish when it moves into the list); beside the cards it stays the hover so the list is no taller than them. */}
        {withFact ? (
          <span className="flex min-w-0 items-baseline gap-1.5 text-[12.5px] leading-4">
            <span className="oa-mono shrink-0 font-medium tabular-nums text-oa-fg">{fact.figure}</span>
            <span className="truncate text-oa-muted-fg">{fact.label}</span>
          </span>
        ) : null}
      </Link>
    </li>
  );
}

/** Past this many names the short list leaves the card grid for a band of its own under the cards. */
const LIST_BESIDE_MAX = 3;

/** The band's columns on a wide screen: three or four, whichever leaves its last row fullest (8 names: two rows of 4). */
export function bandColumns(count: number): 3 | 4 {
  const empty = (columns: number) => (columns - (count % columns)) % columns;
  return empty(4) <= empty(3) ? 4 : 3;
}

/* ── the week's reports ────────────────────────────────────────────────── */

/** A lone day's stocks laid across its card: across the page, or in one column beside two moves (`narrow`). */
const ACROSS = {
  // Three to a row up to 2xl: four at 1280 left each row too narrow, and a move ran into "After close" (judges, ship 81).
  full: "grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4",
  narrow: "grid grid-cols-1 gap-x-6 gap-y-1 sm:grid-cols-2 lg:grid-cols-1",
} as const;

function DayStocks({ day, across = false, narrow = false }: { day: WeekDay; across?: boolean; narrow?: boolean }) {
  const grid = narrow ? ACROSS.narrow : ACROSS.full;
  return (
    <ul className={across ? grid : "flex flex-col gap-1"}>
      {day.stocks.map((stock) => {
        const result = stock.result;
        const price = sharePrice(stock.price);
        // The day's move, or the reaction when there is no move of its own: never two percents.
        const move = stock.pct ?? result?.pct ?? null;
        return (
          <li key={stock.ticker}>
            <Link href={stock.href} prefetch={false} className={`${FOCUS} -mx-1.5 flex min-h-9 flex-col justify-center rounded px-1.5 py-1 transition-colors hover:bg-oa-accent`}>
              {/* The report leads: whose, then how it went or when it lands. */}
              <span className="flex items-center justify-between gap-2">
                <span className="flex min-w-0 items-center gap-1.5">
                  <StockLogo ticker={stock.ticker} size={20} eager />
                  <span className={`oa-mono text-[14px] font-semibold leading-5 ${stock.held ? "text-oa-fg" : "text-oa-muted-fg"}`}>{stock.ticker}</span>
                </span>
                {result ? (
                  result.verdict ? (
                    <span className={`shrink-0 text-[13.5px] font-semibold leading-5 ${result.verdict === "Beat" ? "text-signal-bullish" : result.verdict === "Miss" ? "text-signal-bearish" : "text-oa-fg"}`}>{result.verdict}</span>
                  ) : null
                ) : stock.when ? (
                  <span className="shrink-0 text-[13px] leading-5 text-oa-fg">{stock.when === "before the open" ? "Before open" : "After close"}</span>
                ) : null}
              </span>
              {/* Its quote on a quiet line of its own, in plain ink, so a red move never argues with a green Beat. */}
              {price || move != null ? (
                <span className="oa-mono flex items-baseline justify-between gap-2 pl-[26px] text-[12.5px] leading-[18px] tabular-nums text-oa-muted-fg">
                  <span>{price}</span>
                  {move != null ? <span>{signedPct(move, 1)}</span> : null}
                </span>
              ) : null}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

/** Columns for the week's day cards, by how many days there are, written out whole for Tailwind. */
const WEEK_COLS: Record<number, string> = { 1: "lg:grid-cols-1", 2: "lg:grid-cols-2", 3: "lg:grid-cols-3", 4: "lg:grid-cols-4", 5: "lg:grid-cols-5" };

/**
 * The week's reports by day: a card per day in equal columns that fill the row (as many columns as days, up to five),
 * each card as tall as the row's tallest day. A lone day lays its stocks across. Beside two moves (`narrow`, a third of
 * the row) the days stack in one column and keep their own height, top-aligned.
 */
function Week({ days, narrow = false }: { days: WeekDay[]; narrow?: boolean }) {
  const lone = days.length === 1;
  const cols = WEEK_COLS[narrow ? 1 : Math.min(days.length, 5)];
  return (
    <ol aria-label="Reports by day" className={`grid grid-cols-1 gap-3 ${lone ? "" : "min-[420px]:grid-cols-2"} ${cols}`}>
      {days.map((day) => (
        <li key={day.day} className={`${CARD} min-w-0 px-3.5 py-2.5`}>
          <p className="pb-1.5 text-[12.5px] font-medium leading-5 text-oa-muted-fg">{day.label}</p>
          <DayStocks day={day} across={lone} narrow={narrow} />
        </li>
      ))}
    </ol>
  );
}

/* ── the page ──────────────────────────────────────────────────────────── */

/** The saved days as the header menu's lines: "Today", "Yesterday", "Tuesday", never a bare date for the last week. */
function dayLinks(days: Array<{ day: string }>): Array<{ day: string; label: string; href: string }> {
  return days.map((entry, position) => ({
    day: entry.day,
    label: position === 0 ? "Today" : dayLabel(entry.day, days[0]!.day),
    href: position === 0 ? "/briefing" : `/briefing?day=${entry.day}`,
  }));
}

const LINK = "text-oa-fg underline decoration-oa-border underline-offset-2 hover:decoration-oa-fg";

function MarketNote({ viewer, pendingTracked }: { viewer: BriefingFaceProps["viewer"]; pendingTracked: number }) {
  if (viewer === "pending") return <>Yours appears once your {pendingTracked === 1 ? "stock is" : `${pendingTracked} stocks are`} ready.</>;
  if (viewer === "signed_out")
    return (
      <Link prefetch={false} href="/" className={LINK}>
        Try it on your stocks
      </Link>
    );
  return (
    <Link prefetch={false} href="/portfolio" className={LINK}>
      Add a stock you hold or watch
    </Link>
  );
}

/** The moved cards' lines in sentence case through the wire's shared casing (owner rule 8: no scraped Title Case). */
export function casedMoved(cards: MovedCard[]): MovedCard[] {
  const names = Object.fromEntries(cards.map((card) => [card.ticker, card.name]));
  return caseWireHeadlines(
    cards.map((card) => ({ ...card, title: card.line, tickers: [card.ticker] })),
    names,
  ).map(({ title, tickers: _tickers, ...card }) => ({ ...card, line: title }));
}

/** The briefing's day in words (owner rule 4): "Today", "Yesterday", "Tuesday", a date only past a week. */
function headDay(date: string): string {
  return capitalize(dayWords(date, etToday())) || longDay(date);
}

/** "Thu close" beside "Today" on a Thursday says the day twice: it reads "At the close" instead. */
function headClock(date: string, clock: string): string {
  return date === etToday() && clock === `${longDay(date).slice(0, 3)} close` ? "At the close" : clock;
}

/** How many rows "Biggest moves" lists. */
const MOVE_ROWS = 4;

/**
 * The rows of "Biggest moves". A person's: the biggest events first, then their largest moves of the day, each with the
 * confirmed reason when there is one. The market's: its movers, with their reasons. `told` are the stocks whose reason
 * is said here, so "Why it moved" does not say it again. A row gets its month's line only when it shows the quote the
 * line ends on (lib/briefing-face.ts trendFor).
 */
function moveRows(input: { personal: boolean; biggest: MoveRow[]; heat: HeatCell[]; moved: MovedCard[]; trends: Record<string, HoldingTrend> }): { rows: MoveRow[]; told: Set<string> } {
  const { personal, biggest, heat, moved, trends } = input;
  const reasonRow = (card: MovedCard): MoveRow => ({ ticker: card.ticker, name: card.name, price: card.price, pct: card.pct, href: card.href, line: card.line, title: sourceWords(card) });
  if (!personal) {
    const rows = moved.slice(0, MOVE_ROWS).map(reasonRow);
    return { rows, told: new Set(rows.map((row) => row.ticker)) };
  }
  const listed = new Set(biggest.map((row) => row.ticker.toUpperCase()));
  const reasons = new Map(moved.map((card) => [card.ticker.toUpperCase(), card]));
  const largest = [...heat].filter((cell) => !listed.has(cell.ticker.toUpperCase())).sort((a, b) => Math.abs(b.pct) - Math.abs(a.pct));
  const told = new Set<string>();
  const rows = [
    ...biggest,
    ...largest.map((cell): MoveRow => {
      const reason = reasons.get(cell.ticker.toUpperCase());
      return { ticker: cell.ticker, name: cell.name, price: cell.price, pct: cell.pct, href: cell.href, ...(reason ? { line: reason.line, title: sourceWords(reason) } : {}) };
    }),
  ].slice(0, MOVE_ROWS);
  for (const row of rows) if (!listed.has(row.ticker.toUpperCase()) && reasons.has(row.ticker.toUpperCase())) told.add(row.ticker);
  return { rows: rows.map((row) => ({ ...row, trend: trendFor(trends, row) })), told };
}

export function BriefingFace(props: BriefingFaceProps) {
  const { mode, viewer, date, clock, days, archived, degraded, example, strip, topNews, doToday, heat, levels, week, top, afterBand, agentFindings, locked, sessionOpened } = props;
  const personal = mode === "personal";
  const live = !archived;
  const when = stripWhen(strip, live, date);
  const cells = bandCells(strip);
  // Before the open the strip has only the S&P 500's morning move, which the portfolio says beside its own.
  const banded = cells.length > (strip.you ? 1 : 0);
  const { rows, told } = moveRows({ personal, biggest: props.biggest ?? [], heat: personal ? heat : [], moved: casedMoved(props.moved), trends: props.trends ?? {} });
  const moved = casedMoved(props.moved).filter((card) => !told.has(card.ticker));
  const hasHero = strip.you !== null;
  const showHeat = personal && heat.length > 0;
  const left = hasHero || rows.length > 0;
  const right = showHeat || topNews.length > 0;
  const showDo = personal && doToday !== null;
  const doCards = doToday?.kind === "cards" ? doToday.cards : [];
  const needs = live && personal ? doCards.length + (props.waiting ?? 0) : 0;
  const showMoved = moved.length > 0;
  const showWeek = week.length > 0;
  // A lone move is one slim row across the page. Two sit beside the week's reports in two thirds of the row, each side
  // as tall as its own content. Otherwise the cards keep their width in the page's three or four columns.
  const movedSlim = moved.length === 1;
  const movedBeside = showWeek && moved.length === 2;
  const movedColumns = movedBeside
    ? { sm: 2, lg: 2, xxl: 2 }
    : { sm: 2, lg: gridColumns(moved.length, [3, 4]), xxl: gridColumns(moved.length, [4, 5]) };
  const movedGrid = movedBeside
    ? "grid grid-cols-1 gap-3 sm:grid-cols-2"
    : `grid grid-cols-1 gap-3 sm:grid-cols-2 ${LG_COLS[movedColumns.lg]} ${XXL_COLS[movedColumns.xxl]}`;
  const trended = rows.some((row) => row.trend && row.trend.length > 1);
  const links = dayLinks(days);
  return (
    // Twelve columns from `lg` for the modules under the fold; the two columns at the top are their own grid, from `xl`,
    // where the sidebar leaves both enough room. One column below, in reading order. The bottom padding clears a
    // phone's tab bar.
    <div className="grid grid-cols-1 items-start gap-7 pb-24 lg:grid-cols-12 lg:pb-4">
      <div className={`flex min-w-0 flex-col gap-5 sm:gap-6 ${SPAN.all}`}>
        <header className="flex min-w-0 flex-col gap-2 px-2 sm:px-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex min-w-0 items-center gap-3">
              <NavIcon name="today" className="size-7 shrink-0 text-oa-primary sm:size-[34px]" />
              <div className="min-w-0">
                <h1 className="text-[26px] font-semibold leading-8 tracking-[-0.045em] text-oa-fg sm:text-[30px] sm:leading-9">{archived ? headDay(date) : "Today"}</h1>
                <p className="text-pretty text-[13.5px] leading-5 text-oa-muted-fg">
                  {[fullDay(date), archived ? "as it read that day" : headClock(date, clock), example ? "example portfolio, real prices" : null].filter(Boolean).join(" · ")}
                </p>
              </div>
            </div>
            {links.length > 1 ? <EarlierBriefings days={links} current={date} /> : null}
          </div>
          {needs > 0 || (agentFindings > 0 && live) ? (
            <p className="flex flex-wrap gap-x-4 text-[13.5px] leading-5">
              {needs > 0 ? (
                <a href="#needs-you" className={`${FOCUS} inline-flex min-h-10 items-center rounded sm:min-h-6 ${LINK}`}>
                  {needs} {needs === 1 ? "needs" : "need"} you
                </a>
              ) : null}
              {agentFindings > 0 && live ? (
                <Link prefetch={false} href="/agent" className={`${FOCUS} inline-flex min-h-10 items-center rounded sm:min-h-6 ${LINK}`}>
                  Agents flagged {agentFindings}
                </Link>
              ) : null}
            </p>
          ) : null}
          {!personal || degraded ? (
            <p className="text-pretty text-[13.5px] leading-5 text-oa-muted-fg">
              {!personal ? (
                <>
                  Market view. <MarketNote viewer={viewer} pendingTracked={props.pendingTracked ?? 0} />
                  {degraded ? " " : null}
                </>
              ) : null}
              {degraded ? (
                <>
                  Some updates couldn&apos;t load.{" "}
                  <a href={archived ? `/briefing?day=${date}` : "/briefing"} className={LINK}>
                    Try again
                  </a>
                </>
              ) : null}
            </p>
          ) : null}
        </header>

        {banded ? <MarketBand cells={cells} clock={clock} /> : null}
        {afterBand ? <div className="min-w-0">{afterBand}</div> : null}

        {left || right ? (
          <div className={`grid min-w-0 grid-cols-1 gap-y-7 px-2 sm:px-0 ${left && right ? "xl:grid-cols-[minmax(0,1.95fr)_minmax(19rem,1fr)]" : ""}`}>
            {left ? (
              <div className={`flex min-w-0 flex-col gap-7 ${right ? "xl:pr-9" : ""}`}>
                <PortfolioHero strip={strip} example={example} live={live} date={date} banded={banded} />
                {rows.length > 0 ? (
                  <section aria-labelledby="moves-title" className={hasHero ? "border-t border-oa-border pt-5" : ""}>
                    <div className="mb-1 flex flex-wrap items-baseline justify-between gap-x-4">
                      <h2 id="moves-title" className={H2}>
                        Biggest moves
                      </h2>
                      <span className="text-[13px] leading-5 text-oa-muted-fg">
                        {trended ? <span className="hidden sm:inline">1 month trend · </span> : null}
                        {when.label}
                      </span>
                    </div>
                    <MoveRows rows={rows} label="Biggest moves" />
                  </section>
                ) : null}
              </div>
            ) : null}
            {right ? (
              <div className={`flex min-w-0 flex-col gap-6 ${left ? "border-oa-border max-xl:border-t max-xl:pt-6 xl:border-l xl:pl-9" : ""}`}>
                {showHeat ? (
                  <section aria-labelledby="heat-title">
                    <div className="mb-3 flex items-baseline justify-between gap-4">
                      <h2 id="heat-title" className={H2}>
                        {example ? "Holdings" : "Your stocks"}
                      </h2>
                      <span className="text-[13px] leading-5 text-oa-muted-fg">{when.label}</span>
                    </div>
                    <Heat cells={heat} beside={left} when={when.on} label={example ? "The example's holdings" : "Your holdings"} />
                  </section>
                ) : null}
                {topNews.length > 0 ? (
                  <section aria-labelledby="top-news-title" className={showHeat ? "border-t border-oa-border pt-5" : ""}>
                    <h2 id="top-news-title" className={`${H2} mb-1`}>
                      Market news
                    </h2>
                    <TopNews stories={topNews} />
                  </section>
                ) : null}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Only a failed read says so, so quiet is never mistaken for a broken page. */}
      {showDo && doToday && doCards.length === 0 && doToday.kind !== "quiet" ? (
        <p className={`min-w-0 px-2 text-[13.5px] leading-5 text-oa-muted-fg sm:px-0 ${SPAN.all}`}>What needs you couldn&apos;t load just now.</p>
      ) : null}

      {(showDo && doCards.length > 0) || top ? (
        <div id="needs-you" className={`flex min-w-0 scroll-mt-[calc(var(--oa-bar-h,52px)+1rem)] flex-col gap-7 border-t border-oa-border pt-6 ${SPAN.all}`}>
          {showDo && doCards.length > 0 ? (
            <Section id="do-today" title={archived ? "Needed you that day" : "Do today"}>
              {doCards.length === 1 ? (
                <>
                  <ul aria-label="Stocks that need a decision" className="sm:hidden">
                    <StockTile stock={doCards[0]!} line={doCards[0]!.line} fit />
                  </ul>
                  <div className="hidden sm:block">
                    <SlimTile stock={doCards[0]!} decide />
                  </div>
                </>
              ) : (
                <SharedCards cards={doCards} label="Stocks that need a decision" fit />
              )}
            </Section>
          ) : null}
          {top}
        </div>
      ) : null}

      {levels.length > 0 ? (
        <Section id="levels" title={levelsTitle(levels)}>
          <Levels rows={levels} />
        </Section>
      ) : null}

      {showMoved ? (
        <Section id="moved" title="Why it moved" span={movedBeside ? MOVED_SPAN : SPAN.all}>
          {movedSlim ? (
            <>
              <ul aria-label="Moves with a confirmed reason" className="sm:hidden">
                <StockTile stock={moved[0]!} line={moved[0]!.line} source={sourceWords(moved[0]!)} />
              </ul>
              <div className="hidden sm:block">
                <SlimTile stock={moved[0]!} title={sourceWords(moved[0]!)} />
              </div>
            </>
          ) : (
            // Whole rows only: a short last row folds behind "Show N more" rather than leave a gap.
            <FullRows count={moved.length} columns={movedColumns} label="Moves with a confirmed reason" className={movedGrid}>
              {moved.map((card) => (
                <StockTile key={card.ticker} stock={card} line={card.line} source={sourceWords(card)} />
              ))}
            </FullRows>
          )}
        </Section>
      ) : null}

      {personal && locked && !movedBeside ? <div className={`min-w-0 ${SPAN.all}`}>{locked}</div> : null}

      {showWeek ? (
        <Section id="week" title={weekTitle(week, date, sessionOpened)} span={movedBeside ? WEEK_SPAN : SPAN.all}>
          <Week days={week} narrow={movedBeside} />
        </Section>
      ) : null}

      {personal && locked && movedBeside ? <div className={`min-w-0 ${SPAN.all}`}>{locked}</div> : null}

      {/* The example ends on what it does for the reader's own stocks (owner, Nov 30: "no upselling"). */}
      {example ? (
        <div className={`min-w-0 ${SPAN.all}`}>
          <ExampleUpsell surface="briefing_example" what="this briefing" />
        </div>
      ) : null}
    </div>
  );
}
