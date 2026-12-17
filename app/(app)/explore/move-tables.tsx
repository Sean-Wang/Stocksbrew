import Link from "next/link";
import type * as React from "react";

import { FOCUS } from "@/components/oa/kit";
import { StockLogo } from "@/components/stock-logo";
import { fitLine } from "@/lib/fit-line";

/**
 * The day's biggest moves as two tables side by side (owner, Nov 12: "do table here left side gainers right side
 * losers"): gainers on the left, losers on the right, stacked gainers first on a phone. Each row is the logo, the
 * ticker, its confirmed reason (moves without one are not listed) cut to two lines (whole on a phone), and the move over
 * the price. Each table scrolls inside a box about seven and a half rows tall, so the half row at the foot says there
 * is more; the header row stays put while it scrolls, and the scroll hands back to the page at either end (no
 * overscroll containment). Both boxes are the same height. Server-rendered, no hooks.
 */

export type MoveRow = { ticker: string; name: string; changePct: number; price: number | null; line: string | null };

/** "$173.85", "$1,204": a share price, with cents under $1,000. */
function sharePrice(value: number): string {
  const cents = value < 1000 ? 2 : 0;
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: cents, maximumFractionDigits: cents })}`;
}

/** One row's height, in rem (each item's `h-[3.5rem]`, its 1px border inside it): two lines of the reason plus padding, so the cut is exact. */
const ROW_REM = 3.5;
/** The sticky header row's height, in rem. */
const HEAD_REM = 2.5;
/** Rows in view before the box scrolls: seven whole rows and half of the eighth. */
const ROWS_IN_VIEW = 7.5;

const MINUS = "−";

/**
 * The reason's room in characters: two lines of the narrow cell (md to xl, two tables side by side, about 22 a line),
 * two of the wide one (xl up); a phone shows the whole reason.
 */
const SHORT_CHARS = 42;
const LONG_CHARS = 78;
/** A phone row's height allowance, in rem: about three lines of the reason plus padding (a longer reason scrolls). */
const PHONE_ROW_REM = 4.4;

function signedPct(value: number): string {
  const rounded = Number(value.toFixed(1));
  if (rounded === 0) return "0.0%";
  return `${rounded > 0 ? "+" : MINUS}${Math.abs(rounded).toFixed(1)}%`;
}

/** The box's height for a table of `count` rows: the rows themselves, up to seven and a half. */
function boxRem(count: number): number {
  return HEAD_REM + Math.min(count, ROWS_IN_VIEW) * ROW_REM;
}

function MoveTable({ title, rows, side, heightRem, when }: { title: string; rows: MoveRow[]; side: "up" | "down"; heightRem: number; when: string }) {
  const id = `moves-${side}`;
  return (
    <section aria-labelledby={id} className="mx-2 min-w-0 border-y border-oa-border sm:mx-0">
      {/* The box is the same height on both sides on a wide screen; on a phone each is only as tall as its rows. */}
      <div
        // A phone's rows grow to three lines, so its box allows for taller rows (`--box-sm`); from md the rows are fixed
        // and both boxes share one height.
        style={{ "--box": `${heightRem}rem`, "--box-sm": `${HEAD_REM + Math.min(rows.length, ROWS_IN_VIEW) * PHONE_ROW_REM}rem` } as React.CSSProperties}
        className="max-h-[var(--box-sm)] overflow-y-auto scrollbar-hide md:h-[var(--box)] md:max-h-[var(--box)]"
      >
        <h3
          id={id}
          className="sticky top-0 z-10 flex h-10 items-center gap-2 border-b border-oa-border bg-oa-page !text-[15px] font-semibold text-oa-fg"
        >
          {title}
          <span className="text-[13px] font-normal tabular-nums tracking-normal text-oa-muted-fg">{rows.length}</span>
        </h3>
        <ul>
          {rows.map((row) => (
            <li key={row.ticker} className="min-h-[3.5rem] border-b border-oa-border last:border-b-0 md:h-[3.5rem]">
              <Link
                href={`/stock/${encodeURIComponent(row.ticker)}`}
                prefetch={false}
                aria-label={`${row.ticker}, ${signedPct(row.changePct)} ${when}`}
                title={row.line ? `${row.name || row.ticker}: ${row.line}` : row.name || row.ticker}
                className={`grid h-full grid-cols-[5.25rem_minmax(0,1fr)_auto] items-center gap-x-3 py-2.5 transition-colors md:grid-cols-[6rem_minmax(0,1fr)_auto] md:gap-x-3.5 md:py-0 hover:bg-oa-accent ${FOCUS}`}
              >
                <span className="flex min-w-0 items-center gap-2">
                  <StockLogo ticker={row.ticker} size={26} eager />
                  <span className="truncate text-[14px] font-semibold text-oa-fg">{row.ticker}</span>
                </span>
                {/* Cut to two lines at a clause or a whole word on the server, never mid-word by the clamp (owner
                    rule 8): the narrow cut from md to xl (the two tables side by side), the longer one on a phone and
                    from xl. The full reason is the row's hover title. */}
                <span className="text-pretty text-[13px] leading-[18px] text-oa-fg md:line-clamp-2">
                  {/* A phone gives the row the room it needs: the whole reason, as many lines as it takes, never cut
                      (council, ship 85). */}
                  <span className="md:hidden">{row.line}</span>
                  <span className="hidden md:inline xl:hidden">{fitLine(row.line, SHORT_CHARS)}</span>
                  <span className="hidden xl:inline">{fitLine(row.line, LONG_CHARS)}</span>
                </span>
                {/* The move is what this list ranks, so it is the row's one big figure; the current price (owner, Nov 12: on
                    every stock) sits quietly under it. */}
                <span className="flex min-w-[4rem] flex-col items-end">
                  <span className={`text-right text-[16px] font-semibold leading-5 tabular-nums ${side === "up" ? "text-signal-bullish" : "text-signal-bearish"}`}>
                    {signedPct(row.changePct)}
                  </span>
                  {row.price !== null ? <span className="text-[13px] leading-[18px] tabular-nums text-oa-muted-fg">{sharePrice(row.price)}</span> : null}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

/** Gainers and losers side by side; one table alone takes the whole width. */
export function MoveTables({ up, down, when }: { up: MoveRow[]; down: MoveRow[]; when: string }) {
  if (up.length === 0 && down.length === 0) return null;
  const heightRem = boxRem(Math.max(up.length, down.length));
  const both = up.length > 0 && down.length > 0;
  return (
    <div className={`grid grid-cols-1 gap-x-10 gap-y-6 ${both ? "md:grid-cols-2" : ""}`}>
      {up.length > 0 ? <MoveTable title="Gainers" rows={up} side="up" heightRem={heightRem} when={when} /> : null}
      {down.length > 0 ? <MoveTable title="Losers" rows={down} side="down" heightRem={heightRem} when={when} /> : null}
    </div>
  );
}
