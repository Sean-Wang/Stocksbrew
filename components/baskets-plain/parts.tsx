import { StockLogo } from "@/components/stock-logo";
import * as React from "react";

import { EquityChart } from "@/components/backtest/equity-chart";
import { CaveatList, Panel as Section, ResultLead, StatGrid, YearTable } from "@/components/backtest/results";
import { Delta, NUM, Ticker, fmtDay } from "@/components/oa/kit";
import { CallTag } from "@/components/screener/shared";
import type { BasketMember } from "@/lib/baskets-plain/match";
import type { BasketCannot } from "@/lib/baskets-plain/parse";
import type { BasketBacktest } from "@/lib/baskets-plain/server";
import { BASKET_EXAMPLES } from "@/lib/baskets-plain/examples";
import { moneyWords } from "@/lib/baskets-plain/spec";

/** Server-rendered pieces of the plain-English basket pages. */

export const EXAMPLES = BASKET_EXAMPLES;

export function exampleHref(text: string): string {
  return `/api/baskets/build?q=${encodeURIComponent(text)}`;
}

/** One input, sent as a plain GET so it works before any script loads. */
export function BasketForm({ value = "", autoFocus = false, compact = false, placeholders }: { value?: string; autoFocus?: boolean; compact?: boolean; placeholders?: readonly string[] }) {
  return (
    <form action="/api/baskets/build" method="get" className={`flex flex-col gap-2 sm:flex-row sm:items-center ${compact ? "" : "sm:gap-3"}`} role="search">
      <label htmlFor="basket-q" className="sr-only">
        Describe the stocks you want in your own words
      </label>
      <input
        id="basket-q"
        name="q"
        type="text"
        required
        maxLength={200}
        defaultValue={value}
        autoFocus={autoFocus}
        autoComplete="off"
        placeholder={placeholders?.length ? `Try: ${placeholders[0]}` : "Describe a theme in your own words"}
        className={`w-full min-w-0 border border-oa-border-strong bg-oa-card text-[16px] text-oa-fg outline-none placeholder:text-oa-muted-fg focus:border-oa-fg sm:w-auto sm:flex-1 ${compact ? "h-11 rounded-lg px-3.5 sm:text-[14px]" : "h-[52px] rounded-[14px] px-4"}`}
      />
      <button
        type="submit"
        className={`inline-flex shrink-0 items-center justify-center text-[14px] font-medium outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] ${compact ? "oa-btn-outline h-11 rounded-lg px-4" : "h-[52px] rounded-[14px] bg-oa-action px-6 text-oa-action-fg hover:opacity-90"}`}
      >
        {compact ? "Rebuild" : "Build"}
      </button>
    </form>
  );
}

export function ExampleChips({ className = "" }: { className?: string }) {
  return (
    <div className={`flex flex-wrap gap-2 ${className}`}>
      {EXAMPLES.map((text) => (
        // A plain link with nofollow: opening one stores a basket, which a crawler should not do.
        <a
          key={text}
          href={exampleHref(text)}
          rel="nofollow"
          className="inline-flex min-h-9 items-center rounded-lg border border-oa-border bg-oa-card px-3 py-1 text-[13px] leading-5 text-oa-fg transition-colors hover:bg-oa-accent"
        >
          {text}
        </a>
      ))}
    </div>
  );
}

export function CannotList({ items, className = "" }: { items: BasketCannot[]; className?: string }) {
  if (items.length === 0) return null;
  return (
    <ul className={`flex flex-col gap-1.5 ${className}`}>
      {items.map((item, index) => (
        <li key={`${item.code}-${index}`} className="flex gap-2 text-[13.5px] leading-5 text-oa-muted-fg">
          <span aria-hidden="true" className="mt-[7px] size-1.5 shrink-0 rounded-full bg-oa-label" />
          <span>{item.line}</span>
        </li>
      ))}
    </ul>
  );
}

/** The rule read back, then what we could not use. */
export function RuleCard({ sentence, rank, cannot, count, covered }: { sentence: string; rank: string; cannot: BasketCannot[]; count: number | null; covered: number }) {
  return (
    <section aria-label="The rule" className="grid min-w-0 gap-4 border-y border-oa-border px-2 py-5 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center sm:gap-8 sm:px-0">
      <div className="min-w-0">
        <p className="max-w-[46rem] text-pretty text-[18px] font-semibold leading-[26px] tracking-[-0.02em] text-oa-fg sm:text-[20px] sm:leading-7">{sentence}</p>
        <p className="mt-1.5 text-[14px] leading-5 text-oa-muted-fg">{rank}</p>
        <CannotList items={cannot} className="mt-3" />
      </div>
      {count === null ? null : (
        <p className="border-t border-oa-border pt-4 sm:border-l sm:border-t-0 sm:py-1 sm:pl-8">
          <span className="oa-figure block text-[36px] leading-10 text-oa-fg">{count}</span>
          <span className="text-[13px] leading-5 text-oa-muted-fg">of {covered} stocks we cover</span>
        </p>
      )}
    </section>
  );
}

/** A quiet figure beside the member's lead one: its label and value on one line, in neutral ink. */
function Figure({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex items-baseline gap-1 whitespace-nowrap text-[12.5px] leading-[18px] text-oa-muted-fg">
      <dt>{label}</dt>
      <dd className={NUM}>{children}</dd>
    </div>
  );
}

/** The members, one row each: who, why it is in (full sentences), its year, and two quiet numbers. */
export function MemberList({ members, total }: { members: BasketMember[]; total: number }) {
  return (
    <>
      <ol className="border-y border-oa-border">
        {members.map((member, index) => {
          const row = member.row;
          return (
            <li
              key={row.symbol}
              className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 border-b border-oa-border px-2 py-3.5 last:border-0 sm:px-0 lg:grid-cols-[1.75rem_minmax(0,1fr)_15rem] lg:gap-x-5"
            >
              <span className={`${NUM} pt-0.5 text-[12px] text-oa-muted-fg`}>{String(index + 1).padStart(2, "0")}</span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <Ticker symbol={row.symbol} name={row.name} wrap />
                  <CallTag call={row.call} />
                </div>
                <p className="mt-1 text-pretty text-[13.5px] leading-5 text-oa-fg">{member.why}</p>
              </div>
              {/* The year leads (it is what the basket is tested on); the size and the day's move are quiet beside or under it. */}
              <dl className="col-start-2 mt-2 flex flex-wrap items-baseline gap-x-4 gap-y-0.5 lg:col-start-3 lg:mt-0 lg:w-[15rem] lg:justify-end">
                <div className="flex items-baseline gap-1.5 lg:basis-full lg:justify-end">
                  <dt className="oa-caption">1 year</dt>
                  <dd className="text-[18px] font-semibold leading-6 tracking-[-0.02em]">
                    <Delta value={row.ret_1y} digits={1} />
                  </dd>
                </div>
                <Figure label="Today">
                  <Delta value={row.day_pct} digits={1} className="!text-oa-muted-fg" />
                </Figure>
                <Figure label="Value">{row.market_cap ? moneyWords(row.market_cap).replace(" billion", "B").replace(" million", "M").replace(" trillion", "T") : "–"}</Figure>
              </dl>
            </li>
          );
        })}
      </ol>
      {total > members.length ? (
        <p className="px-2 pt-3 text-[13px] sm:px-0 leading-5 text-oa-muted-fg">
          {total - members.length} more fit the rule. The list and the backtest use the first {members.length} in the ranking above.
        </p>
      ) : null}
    </>
  );
}

function names(list: string[]): string {
  if (list.length <= 1) return list[0] ?? "";
  return `${list.slice(0, -1).join(", ")} and ${list[list.length - 1]}`;
}

export function BacktestBlock({ test }: { test: BasketBacktest }) {
  const result = test.result;
  const strategy = result.summary.strategy;
  const bench = result.summary.benchmark;
  const perYear = strategy.annualized_return !== null;
  const late = test.pick.lateStart;
  return (
    <div id="backtest" className="flex scroll-mt-[calc(var(--oa-bar-h,52px)+1rem)] flex-col gap-6">
      <ResultLead
        perYear={perYear}
        years={`${result.period.years.toFixed(1)} years`}
        ret={perYear ? strategy.annualized_return : strategy.total_return}
        benchRet={perYear ? bench.annualized_return : bench.total_return}
        benchmarkLabel="S&P 500"
        worstFall={strategy.max_drawdown}
        start={result.period.start}
        end={result.period.end}
        aside={
          <span className="mt-1 block">
            {test.pick.included.length} stocks, equal amounts, reset monthly, {result.costs.bps} bp a trade
          </span>
        }
      >
        <div className="pt-2">
          <EquityChart curve={result.curve} strategyLabel="This basket" benchmarkLabel="S&P 500 fund (SPY)" />
        </div>
      </ResultLead>
      {late.length > 0 || test.pick.noHistory.length > 0 ? (
        <p className="px-2 text-[13px] sm:px-0 leading-5 text-oa-muted-fg">
          {late.length > 0
            ? `${names(late.map((item) => item.symbol))} listed after ${fmtDay(result.period.start, true)}, so the test leaves ${late.length === 1 ? "it" : "them"} out rather than shorten the window for everyone. `
            : ""}
          {test.pick.noHistory.length > 0 ? `We hold no price history for ${names(test.pick.noHistory)}, so ${test.pick.noHistory.length === 1 ? "it is" : "they are"} not in the test.` : ""}
        </p>
      ) : null}
      <StatGrid
        strategy={strategy}
        benchmark={bench}
        benchmarkLabel="S&P 500"
        worstYear={result.worst_year}
        bestYear={result.best_year}
        hitRate={result.hit_rate}
        turnover={result.turnover.annual}
        headline={false}
      />
      <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-2">
        <Section open title="Year by year">
          <YearTable years={result.years} benchmarkLabel="S&P 500" strategyLabel="Basket" />
        </Section>
        <Section open title="The caveats">
          <CaveatList caveats={result.caveats} />
        </Section>
      </div>
    </div>
  );
}

/**
 * The examples as ready-made baskets (owner, Nov 30: "this page needs to be better"): a short name, three logos, how
 * many stocks fit and how they did over the past year against the S&P 500. One tap builds it.
 */
export function ExampleCards({ previews }: { previews: Array<{ text: string; count: number; symbols: string[]; avg1y: number | null; benchmark1y: number | null }> }) {
  if (!previews.length) return null;
  const pct = (value: number) => `${value >= 0 ? "+" : "−"}${Math.abs(value).toFixed(0)}%`;
  return (
    <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
      {previews.map((item) => {
        return (
          <li key={item.text}>
            <a
              href={exampleHref(item.text)}
              rel="nofollow"
              className="flex h-full flex-col oa-surface justify-between gap-5 border border-oa-border bg-oa-card p-4 outline-none transition-colors hover:bg-oa-accent focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]"
            >
              <span className="text-pretty text-[16px] font-semibold leading-[22px] tracking-[-0.02em] text-oa-fg">{item.text}</span>
              <span className="flex items-end justify-between gap-3">
                <span className="flex items-center gap-2">
                  <span className="flex -space-x-1.5">
                    {item.symbols.map((symbol) => (
                      <span key={symbol} className="rounded-full ring-2 ring-oa-card">
                        <StockLogo ticker={symbol} size={24} />
                      </span>
                    ))}
                  </span>
                  <span className="text-[13px] tabular-nums text-oa-muted-fg">{item.count} {item.count === 1 ? "stock" : "stocks"}</span>
                </span>
                {item.avg1y != null ? (
                  <span className="shrink-0 text-right">
                    <span className={`oa-figure block text-[24px] leading-7 ${item.avg1y >= 0 ? "text-signal-bullish" : "text-signal-bearish"}`}>
                      {pct(item.avg1y)}
                    </span>
                    {item.benchmark1y != null ? (
                      <span className="block text-[12.5px] leading-[18px] tabular-nums text-oa-muted-fg">{`S&P 500 ${pct(item.benchmark1y)}`}</span>
                    ) : null}
                  </span>
                ) : null}
              </span>
            </a>
          </li>
        );
      })}
    </ul>
  );
}
