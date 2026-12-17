import Link from "next/link";
import * as React from "react";

import { Sparkline } from "@/components/markets/widgets";
import { StockLogo } from "@/components/stock-logo";
import { shortCompanyName } from "@/lib/plain-copy";

import { sharePrice, signedPct } from "./format";

/** One stock in "Biggest moves": its move, its price and, when there is one, the sentence that explains it. */
export type MoveRow = {
  ticker: string;
  name: string;
  price: number | null;
  pct: number | null;
  href: string;
  line?: string | null;
  /** Said under the price for a move outside the regular session: "after hours". */
  session?: string | null;
  /** The hover: what kind of event, when, and who reported it. */
  title?: string | null;
  /** About a month of closes, oldest first, ending on the price beside it. */
  trend?: number[] | null;
};

const toneText = (pct: number) => (Number(Math.abs(pct).toFixed(1)) === 0 ? "text-oa-fg" : pct > 0 ? "text-signal-bullish" : "text-signal-bearish");

/**
 * Flat rows on a hairline: logo, ticker and name (then its line), the month as a line, then the quote. The move is why the
 * stock is listed, so it leads in size and colour; the price sits quietly under it, with the session that dates both.
 */
export function MoveRows({ rows, label }: { rows: readonly MoveRow[]; label: string }) {
  const trends = rows.some((row) => row.trend && row.trend.length > 1);
  return (
    <ul aria-label={label} className="divide-y divide-oa-border">
      {rows.map((row) => {
        const short = shortCompanyName(row.name);
        const named = short && short.toUpperCase() !== row.ticker.toUpperCase() ? short : null;
        const price = sharePrice(row.price);
        return (
          <li key={row.ticker}>
            <Link
              href={row.href}
              prefetch={false}
              title={row.title ?? undefined}
              className={`-mx-2 grid min-h-[68px] grid-cols-[32px_minmax(0,1fr)_auto] items-center gap-x-3 rounded-lg px-2 py-3 outline-none transition-colors hover:bg-oa-accent focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] ${
                trends ? "sm:grid-cols-[36px_minmax(0,1fr)_7rem_6.5rem]" : "sm:grid-cols-[36px_minmax(0,1fr)_6.5rem]"
              } sm:gap-x-4`}
            >
              <StockLogo ticker={row.ticker} size={36} eager className="max-sm:!size-8" />
              <span className="min-w-0">
                <span className="flex min-w-0 items-baseline gap-2">
                  <span className="text-[15px] font-semibold leading-5 text-oa-fg">{row.ticker}</span>
                  {row.line && named ? <span className="min-w-0 truncate text-[13px] leading-5 text-oa-muted-fg">{named}</span> : null}
                </span>
                {row.line ? (
                  <span className="mt-0.5 block text-pretty text-[14px] leading-5 text-oa-fg">{row.line}</span>
                ) : named ? (
                  <span className="block truncate text-[13px] leading-5 text-oa-muted-fg">{named}</span>
                ) : null}
              </span>
              {trends ? (
                <span className="hidden sm:block">{row.trend && row.trend.length > 1 ? <Sparkline values={row.trend} width={112} height={30} className="h-[30px] w-full" /> : null}</span>
              ) : null}
              <span className="flex flex-col items-end whitespace-nowrap text-right tabular-nums">
                {row.pct != null ? <span className={`text-[18px] font-semibold leading-6 tracking-[-0.01em] ${toneText(row.pct)}`}>{signedPct(row.pct, 1)}</span> : null}
                {/* With no move, the price is the row's figure. */}
                {price ? <span className={row.pct != null ? "text-[13px] leading-[18px] text-oa-muted-fg" : "text-[15px] font-semibold leading-5 text-oa-fg"}>{price}</span> : null}
                {row.session ? <span className="text-[13px] leading-[18px] text-oa-muted-fg">{row.session}</span> : null}
              </span>
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
