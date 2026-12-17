import type * as React from "react";

import { NUM, fmtMoney } from "@/components/oa/kit";
import { fin, signedPct } from "@/lib/insight-format";

/** A stock's latest price and move, as lib/wire-prices.ts hands them over. Anything missing is left out, never a dash. */
export type NewsQuote = {
  price?: number | null;
  pct?: number | null;
  /** The quote's day in words ("yesterday"), or what the move is; empty when it is today's or the group heading says it. */
  day?: string | null;
  /** Decimals on the move. */
  digits?: number;
};

/** The rows of a section as `splitByTone` hands them over, with what dates their quotes. */
type PricedRow = { price?: number | null; pct: number | null; priceDay?: string | null };

/**
 * The one day every quote in a section is from, for its group headings to say once (ToneColumns `priceDay`) in place of
 * a "yesterday" on every row. All rows count, folded and unread ones too. Null, so each row keeps its own day, when the
 * days differ, any quote has none (today's, or unknown), there are fewer than two quotes, or the section has no
 * headings to carry it (nothing read yet). A row with no price and no move has nothing to date.
 */
export function sharedPriceDay({ good, bad, unread }: { good: readonly PricedRow[]; bad: readonly PricedRow[]; unread: readonly PricedRow[] }): string | null {
  if (!good.length && !bad.length) return null;
  const quoted = [...good, ...bad, ...unread].filter((row) => fin(row.price) || fin(row.pct));
  const day = quoted[0]?.priceDay;
  return day && quoted.length > 1 && quoted.every((row) => row.priceDay === day) ? day : null;
}

/**
 * The quote on a news row: secondary to the news, so it is in neutral ink. The sentiment is the row's one colour; a red
 * move beside a green "61% positive" read as two answers to one question (owner, Dec 17). The price leads and its
 * smaller signed move sits under it, level with the sentiment. With a day of its own, the price and move share a line
 * and the day sits under both, because it dates both.
 */
function QuoteBlock({ price, pct, day, digits = 1 }: NewsQuote) {
  const hasPrice = fin(price);
  const hasMove = fin(pct);
  if (!hasPrice && !hasMove) return null;
  return (
    <div className={`${NUM} min-w-0 text-right text-oa-muted-fg`}>
      {/* The shared line wraps only on a very narrow card: the move then goes under the price, whole. */}
      <div className={`flex leading-6 ${day ? "flex-wrap items-baseline justify-end gap-x-1.5" : "flex-col items-end"}`}>
        {hasPrice ? <span className="whitespace-nowrap text-[14px] font-medium text-oa-fg">{fmtMoney(price)}</span> : null}
        {/* A move with no price beside it is the quote's lead figure, so it takes the price's size and ink. */}
        {hasMove ? <span className={`whitespace-nowrap ${hasPrice ? "text-[12.5px] leading-[18px]" : "text-[14px] font-medium text-oa-fg"}`}>{signedPct(pct, digits)}</span> : null}
      </div>
      {day ? <div className="text-[12.5px] leading-[18px]">{day}</div> : null}
    </div>
  );
}

/**
 * One stock in the news, the same everywhere on /news: the stock first, its sentiment right under it, the quote apart on
 * the right, and the headline across the full width below. Sentiment and headline line up under the ticker, past its
 * 22px logo. Sizes step down by role (16 ticker, 15 headline, 14 price, 13 the rest: the app floors small text at 13).
 * Every line is there only when it has something to say, and the layout is the same at every width.
 */
export function StockNews({
  stock,
  tone = null,
  quote,
  className = "",
  children,
}: {
  /** A 22px logo and the ticker, with the company's name where the row shows one. */
  stock: React.ReactNode;
  /** How the news leans (RowTone or ToneBar). */
  tone?: React.ReactNode;
  quote: NewsQuote;
  className?: string;
  /** The headline. */
  children?: React.ReactNode;
}) {
  return (
    <div className={`min-w-0 ${className}`}>
      {/* The quote wraps before it takes more than 45%, which leaves "100% positive" its room on a 320px phone. */}
      <div className="grid grid-cols-[minmax(0,1fr)_fit-content(45%)] items-start gap-x-4">
        <div className="min-w-0">
          <div className="flex h-6 min-w-0 items-center">{stock}</div>
          {tone ? <div className="flex pl-[30px] leading-[18px]">{tone}</div> : null}
        </div>
        <QuoteBlock {...quote} />
      </div>
      {children ? <div className="mt-1 pl-[30px]">{children}</div> : null}
    </div>
  );
}

/** The kit Ticker at this row's size: the ticker leads, the company's name stays the kit's quiet 14px. */
export const NEWS_TICKER = "[&_.oa-tk-sym]:text-[16px] [&_.oa-tk-sym]:font-semibold";
