import * as React from "react";

import { Delta, NUM, SignedBar, Ticker, barDomain, fmtMoney } from "@/components/oa/kit";
import { CallTag, Unknown } from "@/components/screener/shared";
import type { BasketLine, BasketPerf, BasketWindow } from "@/lib/screener-themes";
import { BASKET_WINDOWS } from "@/lib/screener-themes";

/** Server-rendered pieces of an idea basket: the performance strip and the book's lines. */

export function PerfCells({
  perf,
  benchmark,
  windows = BASKET_WINDOWS.map((window) => window.id),
  className = "",
}: {
  perf: BasketPerf;
  benchmark: Record<BasketWindow, number | null>;
  windows?: BasketWindow[];
  className?: string;
}) {
  return (
    <dl className={`grid gap-x-5 ${className}`} style={{ gridTemplateColumns: `repeat(${windows.length}, minmax(0, 1fr))` }}>
      {windows.map((id) => {
        const label = BASKET_WINDOWS.find((window) => window.id === id)?.label ?? id;
        const value = perf[id];
        const bench = benchmark[id];
        return (
          <div key={id} className="min-w-0 text-right">
            <dt className="oa-caption">{label}</dt>
            <dd className="mt-0.5 text-[15px] font-medium leading-5">
              {value ? <Delta value={value.pct} digits={1} /> : <Unknown />}
            </dd>
            <dd className={`${NUM} mt-0.5 whitespace-nowrap text-[11px] leading-4 text-oa-muted-fg`}>
              {value && bench !== null ? `${value.pct - bench >= 0 ? "+" : "−"}${Math.abs(value.pct - bench).toFixed(1)} vs SPY` : " "}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

/** One scale for this year's bars across every line in the book, so the column of bars reads as one chart. */
export type BookScales = { ytd: [number, number] };

export function bookScales(lines: readonly BasketLine[]): BookScales {
  return { ytd: barDomain(lines.map((line) => line.row?.ret_ytd)) };
}

/**
 * The price with the day's move under it, quiet, and beside it the year: the one figure that stands out and takes
 * colour, with its bar on the book's scale, and the month plain under it (owner, Dec 17: four figures of one size and
 * two colours read as clutter).
 */
function LineNumbers({ line, scales }: { line: BasketLine; scales?: BookScales }) {
  const row = line.row;
  if (!row) return <p className="text-right text-[12.5px] leading-4 text-oa-muted-fg">No price yet</p>;
  return (
    <div className="ml-auto grid w-fit grid-cols-[4.75rem_5.75rem] gap-x-2.5 text-right">
      <p className={`${NUM} whitespace-nowrap text-[12.5px] leading-[18px] text-oa-muted-fg`}>
        <span className="block text-[14px] font-medium leading-6 text-oa-fg">{row.price !== undefined ? fmtMoney(row.price) : <Unknown />}</span>
        <Delta value={row.day_pct} className="!text-oa-muted-fg" />
      </p>
      <div className="flex min-w-0 flex-col items-end">
        <span className="whitespace-nowrap leading-6">
          <span className="oa-caption mr-1">YTD</span>
          <Delta value={row.ret_ytd} digits={1} className="text-[17px] font-semibold tracking-[-0.02em]" />
        </span>
        {scales ? <SignedBar value={row.ret_ytd} domain={scales.ytd} strongZero className="my-1 h-1.5 w-full" /> : null}
        <span className="whitespace-nowrap text-[12.5px] leading-[18px] text-oa-muted-fg">
          1M <Delta value={row.ret_1m} digits={1} className="!text-oa-muted-fg" />
        </span>
      </div>
    </div>
  );
}

const BOOK_GRID = "lg:grid-cols-[13.5rem_minmax(0,1fr)_11.25rem]";

/** Desktop column heads for the book, said once so each line does not repeat them. */
export function BookHead() {
  return (
    <div className={`oa-caption hidden h-9 items-center gap-x-5 border-b border-oa-border px-2 lg:grid ${BOOK_GRID}`}>
      <span>Stock and our call</span>
      <span>Why it's here, and what would break it</span>
      <span className="text-right">Price, YTD, 1M</span>
    </div>
  );
}

/**
 * One line of the book: the company with our call beside it and its part in the idea under it, one sentence of at most
 * 15 words on why it is here and what would break it (lib/theme-book-lines.ts, one line at 1280), and its price. Only
 * the call, never the price zone: where the price sits against our levels lives on the stock page. The whole row opens
 * the stock.
 */
export function BookLine({ line, index, scales }: { line: BasketLine; index: number; scales?: BookScales }) {
  const row = line.row;
  return (
    <li
      className={`relative grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-2 border-b border-oa-border px-2 py-3.5 transition-colors last:border-b-0 hover:bg-oa-accent [grid-template-areas:'stock_nums'_'line_line'] lg:items-center lg:[grid-template-areas:'stock_line_nums'] ${BOOK_GRID}`}
    >
      <div className="min-w-0 [grid-area:stock]">
        <div className="flex items-center gap-2">
          <span className={`${NUM} w-5 shrink-0 text-[12.5px] text-oa-muted-fg`}>{String(index + 1).padStart(2, "0")}</span>
          <Ticker symbol={line.ticker} size={22} stretch />
          {/* Beside the ticker from lg; a phone's narrow column puts it under the line instead. */}
          {row?.call ? (
            <span className="hidden shrink-0 lg:inline-flex">
              <CallTag call={row.call} />
            </span>
          ) : null}
        </div>
        <p className="mt-0.5 text-pretty pl-7 text-[13px] leading-[18px] text-oa-muted-fg">
          {[line.company, line.role].filter(Boolean).join(" · ")}
        </p>
      </div>

      <div className="min-w-0 [grid-area:line]">
        <p data-book-line className="text-pretty text-[14px] leading-5 text-oa-fg">
          {line.line}
        </p>
        {row?.call ? (
          <div className="mt-2 lg:hidden">
            <CallTag call={row.call} />
          </div>
        ) : null}
      </div>

      <div className="min-w-0 [grid-area:nums]">
        <LineNumbers line={line} scales={scales} />
      </div>
    </li>
  );
}
