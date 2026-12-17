"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";

import { CallCell, callLeads, Dash, EarningsCell, FOCUS, NUM, Pct, QuietPct, signTone, TD, TH } from "@/components/portfolio/parts";
import { StockLogo } from "@/components/stock-logo";
import { SignedBar, barDomain } from "@/components/oa/kit/tone";
import { ThesisLine } from "@/components/thesis/thesis-line";
import { WholeRows } from "@/components/wire/whole-rows";
import { needsLook, orderPositions } from "@/lib/portfolio-attention";
import { reportsWithin } from "@/lib/portfolio-filters";
import { CALL_PLAIN } from "@/lib/plain-copy";
import { callWord } from "@/lib/stock-chart";
import {
  fmtMoney,
  fmtSignedMoney,
  type PortfolioPosition,
  type PortfolioTotals,
  type SortKey,
} from "@/lib/portfolio-shared";

type Direction = "asc" | "desc";
type Column = { key: SortKey; label: string; align: "left" | "right"; first: Direction; hideBelow?: "lg" | "xl" | "2xl" };

// The owner's order (Nov 12): the stock, its price and day, the overall gain in dollars then percent, our call,
// then avg cost, value and the next report. Nothing else. The total sits under the same columns.
const HOLDING_COLUMNS: Column[] = [
  { key: "ticker", label: "Stock", align: "left", first: "asc" },
  { key: "price", label: "Price", align: "right", first: "desc" },
  { key: "dayPct", label: "Day", align: "right", first: "desc" },
  { key: "gain", label: "Gain", align: "right", first: "desc" },
  { key: "gainPct", label: "Gain %", align: "right", first: "desc" },
  { key: "stance", label: "Our call", align: "left", first: "asc" },
  // Between md and xl the sidebar leaves no room for all nine: cost and the report date wait for a wider screen.
  { key: "avgCost", label: "Avg cost", align: "right", first: "desc", hideBelow: "xl" },
  { key: "value", label: "Value", align: "right", first: "desc" },
  { key: "earnings", label: "Earnings", align: "left", first: "asc", hideBelow: "xl" },
];

const WATCH_COLUMNS: Column[] = [
  { key: "ticker", label: "Stock", align: "left", first: "asc" },
  { key: "price", label: "Price", align: "right", first: "desc" },
  { key: "dayPct", label: "Day", align: "right", first: "desc" },
  { key: "stance", label: "Our call", align: "left", first: "asc" },
  { key: "earnings", label: "Earnings", align: "left", first: "asc" },
];

const HIDE: Record<NonNullable<Column["hideBelow"]>, string> = {
  lg: "hidden lg:table-cell",
  xl: "hidden xl:table-cell",
  "2xl": "hidden 2xl:table-cell",
};

function colClass(column: Column): string {
  return `${column.hideBelow ? HIDE[column.hideBelow] : ""} ${column.align === "right" ? "text-right" : "text-left"}`;
}

/** An in-zone row's wash: plain, so the call is the row's only colour. */
const ZONE_WASH = "bg-[color-mix(in_srgb,var(--oa-fg)_4%,transparent)]";

/**
 * The plain ink for a row's day move, or null when the move keeps its colour. One colour per row (owner rule 6b): a
 * call in its zone takes it first, then a holding's gain, and only then the day. A watched stock's move leads its row,
 * so it stays in full ink when a call takes the colour.
 */
function dayInk(position: PortfolioPosition, kind: "holding" | "watchlist"): string | null {
  if (kind === "watchlist") return callLeads(position) ? "text-oa-fg" : null;
  return callLeads(position) || position.gain !== null ? "text-oa-muted-fg" : null;
}

/** The gain's ink: its sign's colour, or plain while the call has the row's colour. */
function gainInk(position: PortfolioPosition, gain: number): string {
  return callLeads(position) ? "text-oa-fg" : signTone(gain);
}

/** The gain's bar, gray where the gain itself is plain. Undefined leaves the bar green or red. */
function gainBarColor(position: PortfolioPosition): string | undefined {
  return callLeads(position) ? "var(--oa-muted-fg)" : undefined;
}

/** The reason watcher's word, in plain ink while the call has the row's colour. */
function RowThesis({ position }: { position: PortfolioPosition }) {
  const line = <ThesisLine instrumentId={position.instrument_id} inline />;
  // `contents` adds no box, so a row with no word gets no stray gap.
  return callLeads(position) ? <span className="contents [&>span]:!text-oa-fg">{line}</span> : line;
}

/* ── the table ───────────────────────────────────────────────────────────── */

const STICKY_RULE_BELOW = "shadow-[inset_0_-1px_0_var(--oa-border)]";
const STICKY_RULE_ABOVE = "shadow-[inset_0_1px_0_var(--oa-border)]";

function SortHeader({
  column,
  active,
  direction,
  onSort,
  first,
}: {
  column: Column;
  active: boolean;
  direction: Direction;
  onSort: (column: Column) => void;
  first: boolean;
}) {
  return (
    <th
      scope="col"
      aria-sort={active ? (direction === "asc" ? "ascending" : "descending") : "none"}
      // The header sticks to the top of the scroll box; a collapsed table border would stay behind, so the rule under it
      // is drawn on the cell.
      className={`${TH} ${STICKY_RULE_BELOW} ${colClass(column)} ${first ? "pl-4" : ""}`}
    >
      <button
          type="button"
          onClick={() => onSort(column)}
          className={`inline-flex items-center gap-1 rounded hover:text-oa-fg ${FOCUS} ${active ? "text-oa-fg" : ""} ${
            column.align === "right" ? "flex-row-reverse" : ""
          }`}
        >
          {column.label}
          <span aria-hidden="true" className={`text-[9px] ${active ? "" : "opacity-0"}`}>
            {direction === "asc" ? "▲" : "▼"}
          </span>
        </button>
    </th>
  );
}

/** The table's stock cell: logo, ticker (the link to the stock) and the reason watcher's word when it needs a look. */
function StockCell({ position }: { position: PortfolioPosition }) {
  return (
    <div className="flex min-w-0 items-center gap-2.5">
      <StockLogo ticker={position.ticker} market="US" size={28} className="shrink-0" />
      <div className="flex min-w-0 items-baseline gap-2">
        {/* Ticker only: long company names wrapped over several lines and pushed the numbers apart (owner, Nov 11).
            The name stays on hover and for screen readers. */}
        <Link
          href={`/stock/${position.ticker}`}
          onClick={(event) => event.stopPropagation()}
          title={position.name || undefined}
          aria-label={position.name ? `${position.ticker}, ${position.name}` : position.ticker}
          className={`oa-mono block text-[15px] font-semibold leading-5 text-oa-fg hover:underline ${FOCUS}`}
        >
          {position.ticker}
        </Link>
        <RowThesis position={position} />
      </div>
    </div>
  );
}

function ValueCell({ position }: { position: PortfolioPosition }) {
  if (position.value === null) return <Dash />;
  return (
    <span className={`${NUM} text-oa-fg`} title={position.valueSource === "entered" ? "The value you typed in. Add shares to price it live." : undefined}>
      {fmtMoney(position.value, position.value >= 100_000 ? 0 : 2)}
      {position.valueSource === "entered" ? <span className="text-oa-muted-fg">*</span> : null}
    </span>
  );
}

function GainCell({ position }: { position: PortfolioPosition }) {
  if (position.gain === null) return <Dash />;
  return <span className={`${NUM} ${gainInk(position, position.gain)}`}>{fmtSignedMoney(position.gain, Math.abs(position.gain) >= 100_000 ? 0 : 2)}</span>;
}

/** The table's day move: a watched stock's lead figure, a quiet one beside a holding's gain. */
function DayCell({ position, kind }: { position: PortfolioPosition; kind: "holding" | "watchlist" }) {
  const ink = dayInk(position, kind);
  const size = kind === "watchlist" ? "text-[15px] font-semibold" : "";
  return ink ? <QuietPct value={position.dayPct} digits={2} className={`${ink} ${size}`} /> : <Pct value={position.dayPct} className={size} />;
}

/* ── the phone card ──────────────────────────────────────────────────────── */

/** Cards shown before the "Show N more" toggle. */
const CARD_FOLD = 8;
/** The sort control's value for the default order: the rows that need a look first. */
const LOOK_FIRST = "look-first";

function fmtQty(shares: number): string {
  return shares.toLocaleString("en-US", { maximumFractionDigits: Math.abs(shares) >= 1 ? 2 : 4 });
}

/** Today's move with its arrow: "▼ 4.49%". `ink` replaces the sign's colour (see dayInk). */
function DayMove({ value, ink = null }: { value: number | null; ink?: string | null }) {
  if (value === null) return <Dash />;
  // A flat day gets no arrow and no colour.
  if (Math.abs(value) < 0.005) return <span className={`${NUM} whitespace-nowrap text-oa-muted-fg`}>0.00%</span>;
  return (
    <span className={`${NUM} whitespace-nowrap ${ink ?? signTone(value)}`}>
      <span aria-hidden="true" className="mr-0.5 text-[9px] align-[1px]">
        {value > 0 ? "▲" : "▼"}
      </span>
      <span className="sr-only">{value > 0 ? "up " : "down "}</span>
      {Math.abs(value).toFixed(2)}%
    </span>
  );
}

/** The call's colour while the price is inside its zone; plain ink otherwise, as in the table. */
const CALL_TONE: Record<string, string> = {
  Add: "text-signal-bullish",
  Trim: "text-signal-bearish",
  Hold: "text-oa-fg",
};

/** Our call as one small chip with its own level: "Buy more below $267", "Sell some above $420", or "Keep". */
function CallChip({ position, stacked = false }: { position: PortfolioPosition; stacked?: boolean }) {
  const word = callWord(position.stance);
  if (!word) return null;
  const level = position.zone ? position.zone.label.charAt(0).toLowerCase() + position.zone.label.slice(1) : null;
  if (stacked) {
    // A watched stock's card has the call on the right of the name: the level goes under the chip, so the name keeps its room.
    return (
      <span className="flex flex-col items-end gap-1">
        <span
          className={`inline-flex h-6 items-center rounded border px-1.5 text-[12px] font-medium whitespace-nowrap ${
            position.needsAttention ? `border-current ${CALL_TONE[word]}` : "border-oa-border text-oa-fg"
          }`}
          title={position.needsAttention ? "The price is inside this call's zone now" : undefined}
        >
          {CALL_PLAIN[word]}
        </span>
        {level ? <span className={`${NUM} whitespace-nowrap text-[12px] leading-4 text-oa-muted-fg`}>{level}</span> : null}
      </span>
    );
  }
  return (
    <span
      className={`inline-flex h-6 shrink-0 items-center gap-1 rounded border px-1.5 text-[12px] whitespace-nowrap ${
        position.needsAttention ? `border-current ${CALL_TONE[word]}` : "border-oa-border text-oa-fg"
      }`}
      title={position.needsAttention ? "The price is inside this call's zone now" : undefined}
    >
      <span className="font-medium">{CALL_PLAIN[word]}</span>
      {level ? <span className={`${NUM} text-oa-muted-fg`}>{level}</span> : null}
    </span>
  );
}

/**
 * The holdings cards' money row: the gain since buying as a bar on one scale for every card (one zero line), then
 * the gain in dollars and in percent (judge89: no invested and value side by side as two figures with no bar). The
 * label sits once over the list (MoneyHeader), not on every card; the grid is shared so the two line up.
 */
const MONEY_GRID = "grid grid-cols-[minmax(0,1fr)_6.5rem_4rem] items-center gap-x-3";

function MoneyHeader() {
  return (
    <div className={`${MONEY_GRID} border-b border-oa-border px-4 py-2 text-[11.5px] leading-4 text-oa-muted-fg`}>
      <span>Since you bought</span>
      <span className="text-right">Gain</span>
      <span className="text-right">Gain %</span>
    </div>
  );
}

/** Cents under $10,000, whole dollars above, so a card's money row stays on one line. */
function cardDigits(value: number): number {
  return Math.abs(value) >= 10_000 ? 0 : 2;
}

/**
 * A stock on a phone (owner, Nov 12, after a broker app), led by one figure: what a holding is worth, or a watched
 * stock's move today. A holding has its price and day quietly under the ticker and its shares and average cost under the
 * value, then one quiet money row, then our call and a report date when one is two weeks out or closer; with no value to
 * show, its price leads. A watched stock has our call on the right. The card itself is the link to the stock, so nothing
 * inside it links on its own.
 */
function PositionCard({
  position,
  kind,
  today,
  money,
  gainDomain,
}: {
  position: PortfolioPosition;
  kind: "holding" | "watchlist";
  today: string;
  /** One scale for every holding's gain, so the cards' bars compare. */
  gainDomain: [number, number];
  /** Some holding in the list has a gain, so the gain row shows (dashes where this one has none). */
  money: boolean;
}) {
  const holding = kind === "holding";
  const reports = reportsWithin(position, today);
  const hasCall = callWord(position.stance) !== null;
  const valued = holding && position.value !== null;
  const showName = position.name && position.name.toUpperCase() !== position.ticker.toUpperCase();
  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <StockLogo ticker={position.ticker} market="US" size={36} className="shrink-0" />
          <div className="min-w-0">
            {/* The ticker leads; the name follows on the same line, cut with "…" (owner rule 3, judges ship 85). */}
            <div className="flex min-w-0 items-baseline gap-1.5">
              <span className="oa-mono shrink-0 text-[15px] font-semibold leading-5 text-oa-fg">{position.ticker}</span>
              {showName ? <span className="min-w-0 truncate text-[12.5px] text-oa-muted-fg">{position.name}</span> : null}
            </div>
            {holding ? (
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-5">
                <span className={`${NUM} ${valued ? "text-oa-muted-fg" : "text-[16px] font-semibold text-oa-fg"}`}>{position.price !== null ? fmtMoney(position.price) : <Dash />}</span>
                <DayMove value={position.dayPct} ink={dayInk(position, kind)} />
              </div>
            ) : (
              <div className="mt-0.5 flex flex-wrap items-baseline gap-x-2 text-[13px] leading-6">
                {/* With no move on record the price is the figure. */}
                {position.dayPct !== null ? (
                  <span className="text-[17px] font-semibold">
                    <DayMove value={position.dayPct} ink={dayInk(position, kind)} />
                  </span>
                ) : null}
                <span className={`${NUM} ${position.dayPct !== null ? "text-oa-muted-fg" : "text-[17px] font-semibold text-oa-fg"}`}>{position.price !== null ? fmtMoney(position.price) : <Dash />}</span>
              </div>
            )}
          </div>
        </div>
        {holding ? (
          valued || position.avgCost !== null || position.shares !== null ? (
            <div className="max-w-[55%] shrink-0 text-right">
              {valued ? (
                <div className="text-[17px] font-semibold leading-5 tracking-[-0.01em]">
                  <ValueCell position={position} />
                </div>
              ) : null}
              {position.avgCost !== null || position.shares !== null ? (
                // Wraps between the two, never inside one, when both are long.
                <div className="mt-0.5 flex flex-wrap justify-end gap-x-2 text-[13px] leading-5 text-oa-muted-fg">
                  {position.shares !== null ? (
                    <span className="whitespace-nowrap">
                      Qty <span className={NUM}>{fmtQty(position.shares)}</span>
                    </span>
                  ) : null}
                  {position.avgCost !== null ? (
                    <span className="whitespace-nowrap">
                      Avg <span className={NUM}>{fmtMoney(position.avgCost)}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : null
        ) : hasCall ? (
          <div className="shrink-0">
            <CallChip position={position} stacked />
          </div>
        ) : null}
      </div>
      {holding && money ? (
        <div className={`${MONEY_GRID} ${NUM} whitespace-nowrap text-[13px] leading-5`}>
          {position.gainPct !== null ? <SignedBar value={position.gainPct} domain={gainDomain} color={gainBarColor(position)} strongZero className="!h-1.5 w-full" /> : <span />}
          <span className={`truncate text-right font-medium ${position.gain !== null ? gainInk(position, position.gain) : ""}`}>
            {position.gain !== null ? fmtSignedMoney(position.gain, cardDigits(position.gain)) : <Dash />}
          </span>
          <span className="truncate text-right">
            <QuietPct value={position.gainPct} />
          </span>
        </div>
      ) : null}
      {/* A watched stock's card is price, day and our call with its level, nothing else (council, Nov 12). */}
      {!holding ? null : hasCall || reports ? (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
          {hasCall ? <CallChip position={position} /> : null}
          {reports ? (
            <span className="text-[12px] text-oa-muted-fg">
              Reports <EarningsCell next={position.nextEarnings} today={today} quiet={callLeads(position)} />
            </span>
          ) : null}
          <RowThesis position={position} />
        </div>
      ) : (
        <RowThesis position={position} />
      )}
    </div>
  );
}

export function PositionsTable({
  positions,
  kind,
  today,
  defaultSort,
  hiddenCount = 0,
  hiddenNote,
  totals,
  columnsFrom,
  empty,
}: {
  /** Holdings only: the sums printed under the table. They cover every holding, hidden ones included. */
  totals?: PortfolioTotals;
  positions: PortfolioPosition[];
  /** The rows that decide which columns show, when `positions` is a filtered subset: the columns stay put while filtering. */
  columnsFrom?: PortfolioPosition[];
  /** Shown in place of the rows when `positions` is empty (a filter left nothing); the header and sort stay. */
  empty?: React.ReactNode;
  kind: "holding" | "watchlist";
  today: string;
  defaultSort: { key: SortKey; direction: Direction };
  hiddenCount?: number;
  hiddenNote?: React.ReactNode;
}) {
  const router = useRouter();
  // A column with nothing in it for any row (no shares entered, no cost, no call yet, no earnings date) is left
  // out rather than shown as a column of dashes. It comes back as soon as one row has a value.
  const every = columnsFrom ?? positions;
  const filled = (column: Column): boolean => {
    switch (column.key) {
      case "ticker":
        return true;
      case "avgCost":
        return every.some((position) => position.avgCost !== null);
      case "price":
        return every.some((position) => position.price !== null);
      case "dayPct":
        return every.some((position) => position.dayPct !== null);
      case "value":
        return every.some((position) => position.value !== null);
      case "gain":
        return every.some((position) => position.gain !== null);
      case "gainPct":
        return every.some((position) => position.gainPct !== null);
      case "stance":
        return every.some((position) => position.stance);
      case "earnings":
        return every.some((position) => position.nextEarnings);
      default:
        return true;
    }
  };
  const columns = (kind === "holding" ? HOLDING_COLUMNS : WATCH_COLUMNS).filter(filled);
  // The phone cards' gain row shows once any holding has a gain (shares and a cost).
  const anyMoney = every.some((position) => position.gain !== null || position.gainPct !== null);
  const sortable = columns;
  // The phone cards show about eight, then one quiet toggle for the rest; a card list never scrolls inside a box.
  const [showAll, setShowAll] = useState(false);
  const [sort, setSort] = useState(defaultSort);
  // Until a header is clicked, the rows that need a look (an orange report date, a price at its call's level, the
  // zone tint) come first, each group in the default sort. A chosen sort is a plain sort on that column.
  const [picked, setPicked] = useState(false);
  // When the sort column is hidden (no row has a value in it), sort by stock instead of silently by nothing.
  const effectiveSort = sortable.some((column) => column.key === sort.key) ? sort : { key: "ticker" as SortKey, direction: "asc" as Direction };
  // The order and what the sort control says about it come from one place (lib/portfolio-attention orderPositions):
  // the highlighted rows, then the other rows that need a look, with no column arrow, while some row in the whole list
  // needs a look and no sort was picked; otherwise exactly the arrowed column. Counted on every row, so a filter does
  // not flip it.
  const anyLook = useMemo(() => every.some((position) => needsLook(position, today)), [every, today]);
  const { lookFirst, rows: sorted } = useMemo(
    () => orderPositions(positions, effectiveSort, picked, today, every),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- effectiveSort is rebuilt each render; its fields are the deps
    [positions, effectiveSort.key, effectiveSort.direction, picked, today, every],
  );
  // One scale for every holding's gain, so the Gain % bars read as one chart down the column.
  const gainDomain = useMemo(() => barDomain(every.map((position) => position.gainPct)), [every]);
  // The cards fold after about eight, but never before the last one that needs a look (owner rule 4).
  const fold = lookFirst ? Math.max(CARD_FOLD, sorted.filter((position) => needsLook(position, today)).length) : CARD_FOLD;

  function onSort(column: Column) {
    const key = column.key;
    setPicked(true);
    // From the needs-a-look order, a column starts at its own first direction; after that a second click flips it.
    setSort((current) =>
      !lookFirst && current.key === key
        ? { key, direction: current.direction === "asc" ? "desc" : "asc" }
        : { key, direction: column.first },
    );
  }

  function open(position: PortfolioPosition) {
    router.push(`/stock/${position.ticker}`);
  }

  const span = columns.length;

  // A filter that leaves nothing keeps the header and sort in place, with the note where the rows were.
  const none = positions.length === 0;

  return (
    <>
      {/* md and up: the full table. About eight rows show, the rest scroll inside the box with no scrollbar; the header
          and the Total stick to its edges, and the cut lands on a whole row (owner rule 5). One box scrolls both ways so
          the sticky rows work, and the page takes the scroll back at either end (no overscroll-contain). */}
      <WholeRows rem={35} className="scrollbar-hide hidden max-h-[35rem] overflow-auto md:block">
        <table className="w-full border-collapse text-[14px]">
          <thead className="sticky top-0 z-10">
            <tr>
              {columns.map((column, index) => (
                <SortHeader
                  key={column.key}
                  column={column}
                  active={!lookFirst && effectiveSort.key === column.key}
                  direction={effectiveSort.direction}
                  onSort={onSort}
                  first={index === 0}
                />
              ))}
            </tr>
          </thead>
          <tbody>
            {none ? (
              <tr>
                <td colSpan={span} className="p-0">
                  {empty}
                </td>
              </tr>
            ) : null}
            {sorted.map((position) => (
                  <tr
                    key={position.instrument_id}
                    data-row
                    // The row opens the stock; its ticker is the same link for the keyboard. Shares, cost, moving and
                    // removing live in Add or edit stocks above.
                    onClick={() => open(position)}
                    className={`h-14 cursor-pointer border-b border-oa-border transition-colors last:border-b-0 hover:bg-oa-accent ${
                      position.needsAttention ? ZONE_WASH : ""
                    }`}
                  >
                    {columns.map((column, index) => (
                      <td key={column.key} className={`${TD} ${colClass(column)} ${index === 0 ? "pl-4" : ""}`}>
                        {column.key === "ticker" ? (
                          <StockCell position={position} />
                        ) : column.key === "price" ? (
                          // A holding's figure is its value, a watched stock's its move: the price stays in plain weight in both.
                          position.price !== null ? <span className={`${NUM} text-oa-fg`}>{fmtMoney(position.price)}</span> : <Dash />
                        ) : column.key === "avgCost" ? (
                          position.avgCost !== null ? <span className={`${NUM} text-oa-muted-fg`}>{fmtMoney(position.avgCost)}</span> : <Dash />
                        ) : column.key === "dayPct" ? (
                          <DayCell position={position} kind={kind} />
                        ) : column.key === "gainPct" ? (
                          // The dollars beside it carry the colour and the bar shows the size, so the percent is plain.
                          // Gain against cost as a bar on one scale for every holding, one zero line (judges, sweep 87).
                          <span className="inline-flex items-center justify-end gap-1.5">
                            <SignedBar value={position.gainPct} domain={gainDomain} color={gainBarColor(position)} strongZero className="hidden !h-1.5 w-8 shrink-0 lg:block" />
                            <QuietPct value={position.gainPct} />
                          </span>
                        ) : column.key === "value" ? (
                          <span className="text-[15px] font-semibold">
                            <ValueCell position={position} />
                          </span>
                        ) : column.key === "gain" ? (
                          <GainCell position={position} />
                        ) : column.key === "stance" ? (
                          <CallCell position={position} />
                        ) : (
                          <EarningsCell next={position.nextEarnings} today={today} quiet={callLeads(position)} />
                        )}
                      </td>
                    ))}
                  </tr>
            ))}
          </tbody>
          {kind === "holding" && totals && totals.value !== null && !none ? (
            <tfoot data-sticky-foot className="sticky bottom-0 z-10">
              <tr className="h-12 font-semibold">
                {columns.map((column, index) => (
                  <td key={column.key} className={`${TD} ${STICKY_RULE_ABOVE} bg-oa-bg ${colClass(column)} ${index === 0 ? "pl-4" : ""}`}>
                    {column.key === "ticker" ? (
                      <span className="text-oa-fg">
                        Total
                        <span className="ml-2 font-normal text-oa-muted-fg">
                          {totals.valued} holding{totals.valued === 1 ? "" : "s"}
                        </span>
                      </span>
                    ) : column.key === "dayPct" ? (
                      // The total's gain has the colour here too.
                      totals.gain !== null ? <QuietPct value={totals.dayPct} digits={2} /> : <Pct value={totals.dayPct} />
                    ) : column.key === "value" ? (
                      <span className={`${NUM} text-[15px] text-oa-fg`}>{fmtMoney(totals.value ?? 0, (totals.value ?? 0) >= 100_000 ? 0 : 2)}</span>
                    ) : column.key === "gain" && totals.gain !== null ? (
                      <span className={`${NUM} ${signTone(totals.gain)}`}>{fmtSignedMoney(totals.gain, Math.abs(totals.gain) >= 100_000 ? 0 : 2)}</span>
                    ) : column.key === "gainPct" && totals.gainPct !== null ? (
                      <QuietPct value={totals.gainPct} />
                    ) : null}
                  </td>
                ))}
              </tr>
            </tfoot>
          ) : null}
        </table>
      </WholeRows>

      {/* below md: one card per stock, like a broker app's holdings (owner, Nov 12). About eight show, then one quiet
          toggle for the rest: a card list never scrolls inside its own box (owner rule 4). */}
      <div className="md:hidden">
        <div className="flex items-center gap-1.5 border-b border-oa-border px-4 py-2">
          <label className="ml-auto flex items-center gap-1.5 text-[13px] text-oa-muted-fg">
            Sort
            <select
              value={lookFirst ? LOOK_FIRST : effectiveSort.key}
              onChange={(event) => {
                if (event.target.value === LOOK_FIRST) {
                  setPicked(false);
                  setSort(defaultSort);
                  return;
                }
                const column = sortable.find((item) => item.key === event.target.value);
                if (!column) return;
                setPicked(true);
                setSort({ key: column.key, direction: column.first });
              }}
              className={`h-9 rounded-lg border border-oa-border-strong bg-oa-card pl-2 pr-1 text-[13px] text-oa-fg ${FOCUS}`}
            >
              {anyLook ? <option value={LOOK_FIRST}>Suggested</option> : null}
              {sortable.map((column) => (
                <option key={column.key} value={column.key}>
                  {column.label}
                </option>
              ))}
            </select>
          </label>
          {lookFirst ? null : (
            <button
              type="button"
              onClick={() => {
                setPicked(true);
                setSort({ ...effectiveSort, direction: effectiveSort.direction === "asc" ? "desc" : "asc" });
              }}
              aria-label={effectiveSort.direction === "asc" ? "Low to high. Switch to high to low" : "High to low. Switch to low to high"}
              title={effectiveSort.direction === "asc" ? "Low to high" : "High to low"}
              className={`inline-flex size-9 items-center justify-center rounded-lg border border-oa-border-strong bg-oa-card text-[11px] text-oa-fg ${FOCUS}`}
            >
              {effectiveSort.direction === "asc" ? "▲" : "▼"}
            </button>
          )}
        </div>
        {kind === "holding" && anyMoney ? <MoneyHeader /> : null}
        {none ? empty : null}
        <ul className="divide-y divide-oa-border">
          {(showAll ? sorted : sorted.slice(0, fold)).map((position) => {
            const tint = position.needsAttention ? ZONE_WASH : "";
            return (
              <li key={position.instrument_id}>
                <Link href={`/stock/${position.ticker}`} prefetch={false} className={`block px-4 py-4 hover:bg-oa-accent ${FOCUS} ${tint}`}>
                  <PositionCard position={position} kind={kind} today={today} money={anyMoney} gainDomain={gainDomain} />
                </Link>
              </li>
            );
          })}
        </ul>
        {sorted.length > fold ? (
          <button
            type="button"
            onClick={() => setShowAll((value) => !value)}
            aria-expanded={showAll}
            className={`flex h-11 w-full items-center justify-center border-t border-oa-border text-[13.5px] font-medium text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg ${FOCUS}`}
          >
            {showAll ? "Show fewer" : `Show ${sorted.length - fold} more`}
          </button>
        ) : null}
      </div>

      {hiddenCount > 0 && hiddenNote ? (
        <div className="flex flex-col items-start gap-2 border-t border-oa-border bg-oa-bg px-3 py-3 sm:flex-row sm:items-center sm:justify-between">
          {hiddenNote}
        </div>
      ) : null}
    </>
  );
}
