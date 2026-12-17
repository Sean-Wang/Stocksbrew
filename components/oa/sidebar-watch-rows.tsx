"use client";

import * as React from "react";

import { IntentLink } from "@/components/oa/intent-link";
import { Delta } from "@/components/oa/kit/cells";
import { StockLogo } from "@/components/stock-logo";
import { usePublicPathname } from "@/lib/use-public-pathname";

/**
 * `move` is null when the quote is missing or from an earlier session (components/oa/sidebar-watchlist.tsx); `until` is
 * when the move it has stops being the current one, the next opening bell, and `at` when it was priced, both in epoch
 * milliseconds.
 */
export type WatchRow = { id: string; ticker: string; market: "US" | "IN"; move: number | null; until: number | null; at?: number };

const WATCHING_HREF = "/portfolio?tab=watching";

/**
 * /stock/<ticker> carries no market and looks for a US listing first, so an Indian ticker that is also a US one (INFY)
 * would open the wrong company. An Indian row goes to the person's own list instead.
 */
export function watchRowHref(row: Pick<WatchRow, "ticker" | "market">): string {
  return row.market === "IN" ? WATCHING_HREF : `/stock/${encodeURIComponent(row.ticker)}`;
}

/** The move to print at `at`, or null once its session is over. */
export function currentMove(row: Pick<WatchRow, "move" | "until">, at: number): number | null {
  return row.until !== null && row.until <= at ? null : row.move;
}

/** The next time one of these moves runs out, or null when none will. */
export function nextExpiry(rows: ReadonlyArray<Pick<WatchRow, "until">>, at: number): number | null {
  const ahead = rows.flatMap((row) => (row.until !== null && row.until > at ? [row.until] : []));
  return ahead.length > 0 ? Math.min(...ahead) : null;
}

/** The oldest time among the moves still shown: each of them is at least that fresh. Null when none is. */
export function movesAsOf(rows: ReadonlyArray<Pick<WatchRow, "move" | "until" | "at">>, at: number): number | null {
  const times = rows.flatMap((row) => (row.at !== undefined && currentMove(row, at) !== null ? [row.at] : []));
  return times.length > 0 ? Math.min(...times) : null;
}

const AS_OF = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short", hour: "numeric", minute: "2-digit" });

/**
 * "Wed 3:59 PM ET". Always with its weekday: the shell stays open past midnight, and a move never outlives a long
 * weekend, so the day is never in doubt. Put together from parts, since the server and a browser may space it apart
 * differently.
 */
export function asOfText(at: number): string {
  const parts = Object.fromEntries(AS_OF.formatToParts(new Date(at)).map((part) => [part.type, part.value]));
  return `${parts.weekday} ${parts.hour}:${parts.minute} ${parts.dayPeriod} ET`;
}

/**
 * The last time a move was found to have run out (0 until then, so the first render matches the server's). One timer to
 * the next opening bell, and a look when the tab comes back, since timers stop while a laptop sleeps. Nothing is fetched.
 */
function useExpiredAt(rows: WatchRow[]): number {
  const [expiredAt, setExpiredAt] = React.useState(0);
  React.useEffect(() => {
    let timer: number | undefined;
    const check = () => {
      window.clearTimeout(timer);
      const now = Date.now();
      if (rows.some((row) => row.until !== null && row.until <= now)) setExpiredAt(now);
      const next = nextExpiry(rows, now);
      if (next !== null) timer = window.setTimeout(check, next - now);
    };
    check();
    document.addEventListener("visibilitychange", check);
    window.addEventListener("pageshow", check);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", check);
      window.removeEventListener("pageshow", check);
    };
  }, [rows]);
  return expiredAt;
}

/** `tracked`: the person follows something, even if none of it can be shown here. */
export function SidebarWatchRows({ rows, tracked }: { rows: WatchRow[]; tracked: boolean }) {
  const pathname = usePublicPathname() ?? "/";
  const expiredAt = useExpiredAt(rows);
  const asOf = movesAsOf(rows, expiredAt);
  return (
    <nav aria-label="Watchlist" className="mt-5">
      <div className="flex h-8 items-center justify-between pl-3 pr-1.5">
        <p className="select-none text-[12.5px] font-medium text-oa-muted-fg">Watchlist</p>
        {asOf === null ? null : (
          <p className="ml-auto mr-0.5 whitespace-nowrap text-[11px] tabular-nums text-oa-muted-fg">
            <span className="sr-only">Moves as of </span>
            <time dateTime={new Date(asOf).toISOString()}>{asOfText(asOf)}</time>
          </p>
        )}
        <IntentLink
          href={WATCHING_HREF}
          aria-label="Add a stock to your watchlist"
          title="Add a stock"
          className="inline-flex size-7 items-center justify-center rounded-lg text-oa-muted-fg transition-colors hover:bg-[var(--shell-hover)] hover:text-oa-fg"
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true" className="size-[17px]">
            <path d="M5 12h14M12 5v14" />
          </svg>
        </IntentLink>
      </div>
      {rows.length > 0 ? (
        <ul>
          {rows.map((row) => {
            const href = watchRowHref(row);
            const move = currentMove(row, expiredAt);
            const here = row.market === "IN" ? undefined : pathname === href ? "page" : pathname.startsWith(`${href}/`) ? "location" : undefined;
            return (
              <li key={row.id}>
                <IntentLink href={href} aria-current={here} className="oa-side-watch">
                  <StockLogo ticker={row.ticker} market={row.market} size={22} />
                  <span className="min-w-0 truncate font-semibold text-oa-fg">{row.ticker}</span>
                  {move === null ? null : <Delta value={move} className="ml-auto text-[12.5px] font-medium" />}
                </IntentLink>
              </li>
            );
          })}
        </ul>
      ) : (
        <IntentLink href={WATCHING_HREF} className="oa-side-watch text-oa-muted-fg">
          {tracked ? "See your stocks" : "Add your first stock"}
        </IntentLink>
      )}
    </nav>
  );
}
