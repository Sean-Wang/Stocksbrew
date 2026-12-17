import * as React from "react";

import { NUM, Ticker } from "@/components/oa/kit";
import { Panel } from "@/components/markets/open-panel";
import type { StockTally } from "@/lib/follow-insights";
import { alsoClassesLabel, oneRowPerCompany } from "@/lib/share-class";
import { shortBuyerName } from "@/lib/buyer-name";
import { hasStockPage, stockPagesAmong } from "@/lib/stock-page-set";

/**
 * "Most bought by funds" style list: one row per stock, how many of them were
 * on that side, and who. The takeaway sentence sits above the rows.
 */
export function StockTallyPanel({
  label,
  takeaway,
  rows,
  side,
  unit,
  empty,
  right,
  figure,
}: {
  label: React.ReactNode;
  takeaway?: React.ReactNode;
  rows: StockTally[];
  side: "buy" | "sell";
  /** "fund" / "member" / "insider": the counted thing, singular. */
  unit: string;
  empty: string;
  right?: React.ReactNode;
  /** The row's figure instead of the head count (e.g. the money in), for a list ranked by something else. */
  figure?: (row: StockTally) => string;
}) {
  // One row per company (Alphabet once, not GOOGL and GOOG); the other class is named on the row.
  const { rows: shown, also } = oneRowPerCompany(rows, (row) => row.ticker);
  return (
    // The head count's unit is said once, as the figure column's head, not on every row (owner rule 1).
    <Panel flush fill label={label} right={right ?? (figure ? undefined : <span className="text-oa-muted-fg">{`${unit[0]!.toUpperCase()}${unit.slice(1)}s`}</span>)}>
      {takeaway ? <p className="border-b border-oa-border px-4 py-2.5 text-pretty text-[14px] leading-5 text-oa-fg">{takeaway}</p> : null}
      {rows.length === 0 ? (
        <p className="px-4 py-4 text-[14px] leading-5 text-oa-muted-fg">{empty}</p>
      ) : (
        <ol className="divide-y divide-oa-border">
          {shown.map((row) => {
            const who = side === "buy" ? row.buyers : row.sellers;
            const other = side === "buy" ? row.sellers.length : row.buyers.length;
            const full = who.slice(0, 2).map((entry) => entry.name);
            const names = full.map((name) => shortBuyerName(name));
            const more = who.length - names.length;
            return (
              <li key={row.ticker} className="relative grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-1.5 transition-colors hover:bg-oa-accent">
                <div className="min-w-0">
                  {/* Ticker only in a dense list (owner rule 3); the company is a hover away on its page. */}
                  <Ticker symbol={row.ticker} size={18} stretch className="max-w-full" />
                  {/* Who bought, on one line, a long name cut with "…" so it never reads as the company's (judges, ship 50). */}
                  <p className="mt-0.5 truncate text-[13px] leading-[18px] text-oa-muted-fg" title={full.join(", ")}>
                    {names.join(", ")}
                    {more > 0 ? ` and ${more} more` : ""}
                    {alsoClassesLabel(also, row.ticker) ? <span className={NUM}> · {alsoClassesLabel(also, row.ticker)}</span> : null}
                  </p>
                </div>
                <div className="text-right">
                  <p className={`${NUM} flex items-center justify-end gap-2.5 text-[15px] font-semibold ${side === "buy" ? "text-signal-bullish" : "text-signal-bearish"}`}>
                    <span className={figure ? "min-w-[3.5rem]" : "min-w-[1.25rem]"}>{figure ? figure(row) : who.length}</span>
                  </p>
                  {other > 0 ? (
                    <p className={`${NUM} text-[12px] text-oa-muted-fg`}>
                      {other} {side === "buy" ? "sold" : "bought"}
                    </p>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}

/**
 * The same tally as an open list: one row per stock with how many of everyone
 * counted were on that side ("19 of 60 funds") and who they were under it.
 */
export async function TallyRows({
  rows,
  side,
  unit,
  total,
  empty,
}: {
  rows: StockTally[];
  side: "buy" | "sell";
  /** "fund" / "member" / "insider": the counted thing, singular. */
  unit: string;
  /** Everyone counted (funds that filed this quarter). */
  total?: number;
  empty: string;
}) {
  const { rows: shown, also } = oneRowPerCompany(rows, (row) => row.ticker);
  if (shown.length === 0) return <p className="py-4 text-[14px] leading-5 text-oa-muted-fg">{empty}</p>;
  // Fund and congress filings name stocks we hold no page for; those rows are printed, not linked (lib/stock-page-set.ts).
  const pages = await stockPagesAmong(shown.map((row) => row.ticker));
  return (
    <ol className="divide-y divide-oa-border">
      {shown.map((row) => {
        const who = side === "buy" ? row.buyers : row.sellers;
        const names = who.slice(0, 2).map((entry) => entry.name);
        const more = who.length - names.length;
        return (
          <li key={row.ticker} className={`relative py-2.5 transition-colors${hasStockPage(pages, row.ticker) ? " hover:bg-oa-accent/60" : ""}`}>
            <div className="flex items-center justify-between gap-3">
              <Ticker symbol={row.ticker} name={row.name} size={20} wrap stretch href={hasStockPage(pages, row.ticker) ? undefined : null} className="min-w-0 max-w-full" />
              <p className="shrink-0 text-right text-[13.5px] leading-5 text-oa-muted-fg">
                <span className={`${NUM} text-[17px] font-semibold tracking-[-0.03em] ${side === "buy" ? "text-signal-bullish" : "text-signal-bearish"}`}>{who.length}</span>
                {total ? (
                  <>
                    {" "}
                    of <span className={NUM}>{total}</span> {unit}s
                  </>
                ) : (
                  ` ${who.length === 1 ? unit : `${unit}s`}`
                )}
              </p>
            </div>
            <p className="mt-1 text-pretty text-[13px] leading-[18px] text-oa-muted-fg">
              {names.join(", ")}
              {more > 0 ? ` and ${more} more` : ""}
              {row.opened && side === "buy" ? (row.opened === who.length && who.length > 1 ? `. All ${who.length} bought it for the first time` : `. ${row.opened} bought it for the first time`) : ""}
              {row.opened && side === "buy" ? "." : ""}
              {alsoClassesLabel(also, row.ticker) ? <span className={NUM}> · {alsoClassesLabel(also, row.ticker)}</span> : null}
            </p>
          </li>
        );
      })}
    </ol>
  );
}
