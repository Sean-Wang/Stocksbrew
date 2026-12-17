import { SquircleCard } from "@/components/oa/squircle";
import { Reveal } from "@/components/reveal";
import { StockLogo } from "@/components/stock-logo";
import { exampleBookView } from "@/lib/landing-example-book";
import { pricesWords } from "@/lib/portfolio-prices";
import { loadExampleIdeas } from "@/lib/portfolio-ideas/server";
import { DEFAULT_RATES } from "@/lib/portfolio-ideas/tax";
import { withTimeout } from "@/lib/portfolio-home/server";
import { extraFacts, type PlainCall } from "@/lib/portfolio-home/stocks";
import { exampleBookOnce } from "@/lib/portfolio-home/stocks-server";
import { exampleReasonChecks } from "@/lib/thesis-watch/server";

import { shortFact } from "@/components/stock-report/format";
import { getScreenerSnapshot } from "@/lib/screener";

import { CallPill } from "./call-pill";
import { EmptyRow, QuietQuote, ROW_HOVER, fmtPct } from "./shared";
import Link from "next/link";

const GOOD_WORDS = /\b(?:grew|grow|rose|beat|raised|up \d|gained|higher|record|strong|cheaper)\b/i;
const BAD_WORDS = /\b(?:fell|fall|down|dropped|missed|cut|lower|weaker|slow(?:ed|ing)?|pricier|expensive|shrank|declin\w*|lost)\b/i;

/**
 * Proof two: one call on each stock you own. The example portfolio from My stocks (/portfolio), with the same
 * loaders (lib/portfolio-home/stocks-server.ts and the ideas and reason checks it reads), so the holdings, their
 * value, the day's move and each stock's line here are the ones /portfolio shows. Share counts are made up; prices
 * and calls are live.
 */
export async function OnePlace() {
  const [book, ideas, reasons] = await Promise.all([
    withTimeout(exampleBookOnce(), "landing book"),
    // Only the losses and trims are shown here, so no fund look-alikes (they read every covered fund's holdings).
    withTimeout(loadExampleIdeas(DEFAULT_RATES, { lookAlikes: false }), "landing ideas"),
    withTimeout(exampleReasonChecks().then((checks) => (checks.length > 0 ? checks : null)), "landing reasons"),
  ]);
  const extra = extraFacts({
    ideas: ideas.state === "ready" ? ideas.value : null,
    reasons: reasons.state === "ready" ? reasons.value : null,
  });
  const view = book.state === "ready" ? exampleBookView(book.value, extra) : null;
  if (!view) {
    return (
      <SquircleCard title="Example list" seeAllHref="/portfolio">
        <EmptyRow>Prices are refreshing. Open your stocks to see your own list.</EmptyRow>
      </SquircleCard>
    );
  }

  const prices = pricesWords(view.pricesDay);
  // Grouped by what we'd do (owner, Nov 30: "too bad, we need something better"): three columns, one per call, each
  // stock one row with its day's move and one short reason. Funds have no call, so they leave the example; so do the
  // lines that are about the example itself (a tax loss, its share of the book) rather than the company.
  const reasonOf = (line: string | null | undefined) => {
    if (!line || /book for tax|of the example,|biggest holding/i.test(line)) return null;
    // "The example's reason for owning it is weaker: Viking Global sold…" says the part after the colon.
    let text = line.replace(/^[^:]{0,60}:\s*/, "").replace(/,\s*in a filing on [^.]+/i, "");
    text = text.charAt(0).toUpperCase() + text.slice(1);
    return shortFact(text, 14) || null;
  };
  // Three rows a column (owner, Nov 30: "one is too few"): the example's own stocks first, then the largest covered
  // stocks with the same call, each with our call's own reason. The footnote says "example stocks", not portfolio.
  const snapshot = await getScreenerSnapshot().catch(() => null);
  const byTicker = new Map((snapshot?.rows ?? []).map((row) => [row.symbol, row]));
  const CALL_OF: Record<PlainCall, string> = { "Buy more": "Add", Keep: "Hold", "Sell some": "Trim" };
  const shown = new Set(view.rows.map((row) => row.ticker));
  const columns = (["Buy more", "Keep", "Sell some"] as PlainCall[]).map((call) => {
    const own = view.rows
      .filter((row) => row.call === call)
      .map((row) => ({ ticker: row.ticker, price: row.price, dayPct: row.dayPct, reason: reasonOf(row.line) ?? reasonOf(byTicker.get(row.ticker)?.call_reason) }));
    // A filler's reason must point the way of its call: "sales grew 36%" under Sell some reads as the opposite.
    const agrees = (reason: string | null | undefined) =>
      !reason ? false : call === "Buy more" ? GOOD_WORDS.test(reason) && !BAD_WORDS.test(reason) : call === "Sell some" ? BAD_WORDS.test(reason) && !GOOD_WORDS.test(reason) : true;
    const fill = (snapshot?.rows ?? [])
      .filter((row) => row.call === CALL_OF[call] && !shown.has(row.symbol) && !row.benchmark && !row.uncovered && typeof row.market_cap === "number" && agrees(row.call_reason))
      .sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0))
      .slice(0, Math.max(0, 3 - own.length))
      .map((row) => ({ ticker: row.symbol, price: typeof row.price === "number" && row.price > 0 ? row.price : null, dayPct: typeof row.day_pct === "number" ? row.day_pct : null, reason: reasonOf(row.call_reason) }));
    return { call, rows: [...own, ...fill].slice(0, 3) };
  });
  return (
    <Reveal delay={60}>
      <div className="grid grid-cols-1 gap-10 md:grid-cols-3 md:gap-8 lg:gap-12">
        {columns.map((column) => (
          <section key={column.call} aria-label={column.call} className="min-w-0">
            <h3 className="pb-4">
              <CallPill word={column.call} />
            </h3>
            {column.rows.length ? (
              <ul className="flex flex-col border-b border-oa-border">
                {column.rows.map((row) => {
                  const reason = row.reason;
                  return (
                    <li key={row.ticker} className="border-t border-oa-border">
                      <Link
                        prefetch={false}
                        href={`/stock/${encodeURIComponent(row.ticker)}`}
                        className={`-mx-2 flex items-start gap-3 rounded-lg px-2 py-4 outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-oa-fg/20 ${ROW_HOVER}`}
                      >
                        <StockLogo ticker={row.ticker} size={32} circle />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[17px] font-semibold leading-6 tracking-[-0.02em] text-oa-fg">{row.ticker}</span>
                          {/* The column's call is its one colour, and the reason for it is what the row says. The quote is context. */}
                          {reason ? <span className="mt-0.5 block text-pretty text-[14px] leading-5 text-oa-fg">{reason}</span> : null}
                          {row.price !== null ? (
                            <QuietQuote className="mt-1.5" price={row.price} move={row.dayPct !== null ? fmtPct(row.dayPct) : null} />
                          ) : row.dayPct !== null ? (
                            <span className="mt-1.5 block text-[13px] leading-5 tabular-nums text-oa-muted-fg">{fmtPct(row.dayPct)}</span>
                          ) : null}
                        </span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            ) : (
              <p className="border-y border-oa-border py-4 text-[14px] text-oa-muted-fg">Nothing here today.</p>
            )}
          </section>
        ))}
      </div>
      <p className="mt-6 text-[13px] leading-5 text-oa-muted-fg">
        Example stocks{prices ? ` · prices from ${prices}` : ""}
      </p>
    </Reveal>
  );
}
