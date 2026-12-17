import { Suspense, type ReactNode } from "react";

import { CALL_PLAIN, plainAction, shortCompanyName, wholeSentences } from "@/lib/plain-copy";
import { ReportUpsell, ZonesNotice } from "@/components/oa/gate";
import { limitFor } from "@/lib/entitlements";
import { ProCheckoutButton } from "@/components/oa/pro-checkout-button";
import { StockLogo } from "@/components/stock-logo";
import { TrackButton } from "@/components/track-button";
import { TrackView } from "@/components/track-view";
import { AskPageHint } from "@/components/ask/ask-page-hint";
import { sessionLabel } from "@/lib/session-label";
import { packChartRanges, type ChartRange, type ChartRangeKey, type PackedChartRanges } from "@/lib/stock-chart";

import type { SuggestedAlert } from "./alert-controls";
import { callMeaning } from "./call-line";
import { briefFacts, briefLeadOf, compactMoney, fin, fmtStamp, levelFormatter, moneyFormatter, shortFact, signedPct } from "./format";
import { ExtendedHoursLine } from "./extended-hours-line";
import { FactCards } from "./fact-cards";
import { KeyFactTiles, type KeyFact } from "./key-facts";
import { PricePanel, type PanelZone } from "./price-panel";
import { firstTabs } from "./below";
import { toneOf } from "@/components/oa/kit/cells";
import { BLOCK, HEADING, LockIcon, Missing, MoreLink, NUM, TONE_COLOR, tabsOf } from "./primitives";
import { OverviewOnly, ReportTabs } from "./section-tabs";
import type { ReportData } from "./types";
import { AppLink } from "@/components/oa/app-link";
import { ownCallLevel, type CallLevel } from "@/lib/call-level";
import { askContext, formatAskContext } from "@/lib/ask-context";
import { LatestResults } from "@/components/results/latest-results";


/** A hook, not a fact: "isn't just financial", "more than meets the eye", "here's why", "what it means". */
const TEASER = /\b(?:isn['’]t just|is(?:n['’]t| not) only|more than (?:meets|just)|here['’]s (?:why|what|how)|what (?:it|this) means|the real story|the bigger picture|why it matters)\b/i;

/** Words in a "news behind our call" row at most: one concise line (judges, ship 85). */
const NEWS_FACT_WORDS = 12;


/**
 * The long research report on a US stock, for a signed-in reader, who can run it on their plan's monthly allowance.
 * Not for a signed-out reader who sees the full-report box: it says the long report comes with a free account, so the
 * page keeps one lock.
 */
function ProLock({ ticker, market, what, compact = false }: { ticker: string; market: "US" | "IN"; what: string; compact?: boolean }) {
  return (
    <div className="mt-3 flex flex-col gap-3">
      <p className="flex items-start gap-2 text-[14px] leading-5 text-oa-fg">
        <span className="mt-0.5 text-oa-primary">
          <LockIcon />
        </span>
        <span>
          {what}
          {compact ? null : ` The numbers, filings, news and charts on this page are free for every stock, including ${ticker}.`}
        </span>
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {market === "US" ? (
          <ProCheckoutButton size="sm">Unlock with Pro</ProCheckoutButton>
        ) : null}
        <MoreLink href="/pricing">See what Pro includes</MoreLink>
      </div>
    </div>
  );
}

/** The exchange as people write it: "NASDAQ" is Nasdaq; NYSE, NSE and BSE are initials. */
function exchangeName(exchange: string | null | undefined): string | null {
  const name = exchange?.trim();
  if (!name) return null;
  return /^nasdaq/i.test(name) ? "Nasdaq" : name;
}

const CURRENCY_CODE: Record<string, string> = { $: "USD", "₹": "INR" };

function capitalizeFirst(text: string): string {
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`;
}

/** The call as one small tinted tag: Buy more in green with an arrow up, Sell some in red with one down, Keep plain. */
function CallTag({ word }: { word: string }) {
  const tone = /^buy/i.test(word) ? "up" : /^sell/i.test(word) ? "down" : "flat";
  const color = tone === "flat" ? "var(--oa-fg)" : TONE_COLOR[tone];
  return (
    <span
      className="inline-flex shrink-0 items-center gap-1.5 rounded-[7px] px-[9px] py-[5px] text-[13px] font-semibold leading-[19px] tracking-[-0.01em]"
      style={{ color, background: `color-mix(in srgb, ${color} ${tone === "flat" ? 7 : 11}%, transparent)` }}
    >
      {tone === "flat" ? null : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[15px]">
          <path d={tone === "up" ? "M5 18 18 5M6 5h12v12" : "M5 6l13 13M18 7v12H6"} />
        </svg>
      )}
      {word}
    </span>
  );
}

/** The chart's ranges as one shared series when they pack (a quarter of the bytes), else as they are. */
function packedOrRanges(ranges: ChartRange[]): { packed: PackedChartRanges } | { ranges: ChartRange[] } {
  const packed = packChartRanges(ranges);
  return packed ? { packed } : { ranges };
}

/** The range the chart opens on: three months, else the nearest one the history covers (none: the panel's longest). */
function openingRange(ranges: ChartRange[]): ChartRangeKey {
  return (["3M", "1Y", "6M"] as const).find((key) => ranges.some((range) => range.key === key)) ?? "1M";
}

export function StockReport({
  data,
  related,
  below,
  signals,
  changed,
  upcoming,
}: {
  data: ReportData;
  /** What changed (below.tsx `StockChangedPanel`), streamed in under the chart. */
  changed?: ReactNode;
  /** What is scheduled (below.tsx `StockComingUp`), streamed in beside the chart with its own spacing; nothing scheduled, no block. */
  upcoming?: (className: string) => ReactNode;
  /** The good and watch tally (./signal-ui.tsx `SignalStrip`), streamed in once every section it counts has loaded. */
  signals?: ReactNode;
  /** Links to the stock's sector, insiders and earnings pages, streamed in at the foot of the overview. */
  related?: ReactNode;
  /** The sections behind the tabs (below.tsx), streamed in after the top. */
  below?: ReactNode;
}) {
  const { stock, market, currency, nowIso, read, readState, facts, fundamentals } = data;
  const money = moneyFormatter(currency);
  const level = levelFormatter(currency);


  const dayPct = fin(stock.day_change_pct) ? stock.day_change_pct : null;
  const dayAbs = fin(stock.day_change_abs) ? stock.day_change_abs : null;
  const marketCap = facts?.quick_stats?.market_cap ?? fundamentals?.market_cap ?? null;
  // "AVGO · Nasdaq · USD", the line under the name.
  const subline = [stock.ticker, exchangeName(stock.exchange), CURRENCY_CODE[currency]].filter(Boolean).join(" · ");
  const priceDay = sessionLabel(stock.captured_at, Date.parse(nowIso) || Date.now());

  // ── the call on the chart ─────────────────────────────────────────────────
  const zones: PanelZone[] = [];
  const suggested: SuggestedAlert[] = [];
  // The call's own price level, the one source for the chart, the alert suggestions and the call block below.
  let own: CallLevel | null = null;
  if (read && readState === "ready") {
    // Levels more than half the price away are left out everywhere on the page: header, chart, read and alert suggestions.
    const within = (value: number | null | undefined) =>
      value && fin(stock.price) && stock.price > 0 && Math.abs(value - stock.price) / stock.price <= 0.5 ? value : null;
    const addBelow = within(read.zones.addBelow);
    const addAbove = within(read.zones.addAbove);
    const trimAbove = within(read.zones.trimAbove);
    // The call shows only its own level (owner rule 8, lib/call-level.ts): the buy-more price on Buy more, the
    // sell-some price on Sell some, none on Keep. The chart and the alert suggestions follow it, so a Keep never sits
    // beside a price to buy or sell at.
    own = ownCallLevel(read.call, { addBelow, addAbove, trimAbove: trimAbove && (!addBelow || trimAbove > addBelow) ? trimAbove : null });
    if (own?.label === "We'd buy more below") {
      zones.push({ key: "add", price: own.price, side: "below", tone: "up", label: `Buy more below ${level(own.price)}` });
      suggested.push({ id: "add", label: "Buy-more price", condition: "below", price: own.price, note: `Buy more below ${level(own.price)}` });
    } else if (own?.label === "We'd buy more above") {
      suggested.push({ id: "add", label: "Buy if it breaks higher", condition: "above", price: own.price, note: `Buy more above ${level(own.price)}` });
    } else if (own?.label === "We'd sell some above") {
      zones.push({ key: "trim", price: own.price, side: "above", tone: "down", label: `Sell some above ${level(own.price)}` });
      suggested.push({ id: "trim", label: "Sell-some price", condition: "above", price: own.price, note: `Sell some above ${level(own.price)}` });
    } else if (read.call === "Hold") {
      // A Keep draws both sides as quiet bands (owner, Nov 30), so the price is seen sitting between them: the reason
      // it is a Keep. Only a sell price above the buy price, so the bands never cross.
      const trim = trimAbove && (!addBelow || trimAbove > addBelow) ? trimAbove : null;
      if (addBelow) zones.push({ key: "add", price: addBelow, side: "below", tone: "up", label: `Buy more below ${level(addBelow)}` });
      if (trim) zones.push({ key: "trim", price: trim, side: "above", tone: "down", label: `Sell some above ${level(trim)}` });
    }
  }
  // Support and resistance stay in Technicals: the chart carries at most two labels.

  // ── header stats ──────────────────────────────────────────────────────────
  const pe = fundamentals?.pe_ttm ?? facts?.quick_stats?.pe_ttm ?? null;
  const high52 = fundamentals?.week_52_high;
  const low52 = fundamentals?.week_52_low;
  // Each figure with what it is set against (./key-facts.tsx): the sector's middle P/E, the market's own 1.0×, the
  // dividend in money. Not yesterday's close (the day's change says it) nor the next report (Coming up says it).
  const sectorPe = data.sectorPe;
  const keyFacts: KeyFact[] = [
    fin(marketCap) && marketCap > 0 ? { label: "Market cap", value: compactMoney(marketCap, currency) } : null,
    fin(pe) && pe > 0
      ? {
          label: "P/E ratio",
          value: `${pe.toFixed(1)}×`,
          meaning: fin(sectorPe) && sectorPe > 0 ? `Sector ${sectorPe.toFixed(1)}×` : undefined,
          title: "Price over the last four quarters' earnings per share",
        }
      : null,
    fin(fundamentals?.beta)
      ? { label: "Beta", value: `${fundamentals.beta.toFixed(1)}×`, meaning: "Market 1.0×", title: "How much the stock swings when the market moves" }
      : null,
    // One yield on the whole page: the annual dividend at the current rate over today's price (lib/stock-header-facts.ts).
    fin(fundamentals?.dividend_yield_pct) && fundamentals.dividend_yield_pct > 0
      ? {
          label: "Dividend yield",
          value: `${fundamentals.dividend_yield_pct.toFixed(2)}%`,
          meaning: fin(fundamentals.annual_dividend) && fundamentals.annual_dividend > 0 ? `${money(fundamentals.annual_dividend)} a year` : undefined,
        }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));
  const keyRanges = [
    fin(stock.day_low) && fin(stock.day_high) && stock.day_high > stock.day_low
      // The session the quote is from: "Yesterday" before the next open, never "Today" over yesterday's range.
      ? { label: priceDay?.label ?? "Today", low: stock.day_low, high: stock.day_high, value: fin(stock.price) ? stock.price : null, format: (n: number) => money(n), span: "day" as const }
      : null,
    fin(low52) && fin(high52) && high52 > low52
      ? { label: "Past year", low: low52, high: high52, value: fin(stock.price) ? stock.price : null, format: (n: number) => money(n), span: "year" as const }
      : null,
  ].filter((item): item is NonNullable<typeof item> => Boolean(item));

  const askStock = askContext("stock", { ticker: stock.ticker });

  const ready = readState === "ready" && read ? read : null;
  // A missing or zero quote must not turn into "Infinity% from here".
  // The evidence under the call (each line with its source and date) and the measurable conditions that would change
  // it (lib/call-evidence.ts). Both are open on every stock, for every reader, like the call itself.
  const evidence = ready ? data.callEvidence?.evidence ?? [] : [];
  // The brief leads with its own first sentence (what is happening to the company, in plain facts), not the
  // engine's title ("AI growth remains powerful as scrutiny raises the proof required"); the title is the fallback.
  // The lead goes through plainBriefLead (./format.ts): a sentence that only describes the coverage ("Recent coverage is
  // thin for AA.") is dropped and the next one leads; "X's fresh news centers on a partnership..." says what happened.
  const { lead: briefLead } = briefLeadOf(ready);
  // "The news behind our call" as rows: the lead and the reasons, one specific fact each, with the story behind it.
  // One concise line each, at most 12 words (judges, ship 85), and the sourced ones only when there are any: a row is
  // stock-specific evidence with its story behind it, not another unsourced sentence.
  // A reason says a figure or a named event, never a teaser ("The $2B Marvell investment isn't just financial.": owner,
  // Nov 30, "wtf is this line"): a line with a number that is only a hook, or with no figure and no event, is left out.
  const concrete = (text: string) =>
    !TEASER.test(text) && (/\d/.test(text) ? true : /\b(?:beat|missed|raised|cut|launched|signed|bought|sold|agreed|approved|named|reported|won|lost|added|dropped|grew|fell|rose)\b/i.test(text));
  const cutFacts = briefFacts(ready, briefLead, { ticker: stock.ticker, companyName: stock.name ?? "" })
    .map((fact) => ({ ...fact, text: shortFact(fact.text, NEWS_FACT_WORDS) }))
    .filter((fact) => fact.text && concrete(fact.text));
  const sourcedFacts = cutFacts.filter((fact) => fact.source);
  const shortFacts = sourcedFacts.length ? sourcedFacts : cutFacts;
  // A brief with no clause short enough still says its lead's first sentence, rather than leave the panel empty.
  const leadSentence = shortFacts.length ? "" : [wholeSentences(briefLead, 1)].filter((text) => text && concrete(text))[0] ?? "";
  const newsFacts = leadSentence ? [{ text: leadSentence, source: null }] : shortFacts;
  const changeReason = shortFact(ready?.changed?.reason);
  const callWord = ready?.call ? (CALL_PLAIN[ready.call as keyof typeof CALL_PLAIN] ?? ready.call) : null;
  const callAction = ready ? plainAction(ready.actionLabel, ready.call) : null;
  // The heading is the call word alone (Buy more, Keep, Sell some); the line under it is the call's own price against
  // today's, in plain words, or, where the plan does not show the price, what the call waits for (./call-line.ts).
  // `meaning` is the heading when there is no call word.
  const meaning = callMeaning(callWord, callAction);
  const nothingSaid = Boolean(ready) && !callWord && !meaning && !ready?.changed && !newsFacts.length;
  // The page's one lock, beside the call it unlocks: only the full report is behind it (the call, its reasons and
  // what would change it are open on every stock).
  const showLock = Boolean(ready) && !data.gate.levels;
  // No "What would change it" cards on the page (owner, Nov 30: "soo confusing to look at"); Ask still answers it.

  // What the call rests on: rows with a big figure and what it is set against (./fact-cards.tsx). Only facts with
  // structured figures become rows; without any they are not shown.
  const evidenceRows = ready && evidence.some((line) => line.card) ? <FactCards lines={evidence} label={`Why we say ${callWord ?? "this"}`} /> : null;
  const researchHref = `/stock/${encodeURIComponent(stock.ticker)}/research`;
  const linkClass = "inline-flex min-h-8 items-center text-[13px] font-medium text-oa-primary outline-none hover:underline focus-visible:underline";

  const quote = <p className="oa-figure text-[34px] leading-[1.15] text-oa-fg lg:text-[42px]">{money(stock.price)}</p>;
  // The day's own move and after-hours trading. With a chart they sit under the picked range's move, so each starts with
  // its own period. Both are green or red.
  const dayTone = toneOf(dayPct, 2);
  const dayColor = dayTone === "flat" ? undefined : TONE_COLOR[dayTone];
  const quoteNote = (
    <div className="mt-2">
      {dayPct != null ? (
        <p className="flex flex-wrap items-baseline gap-x-1.5 text-[13px] leading-5 text-oa-muted-fg">
          <span>{priceDay?.label ?? "Last session"}</span>
          <span className={`${NUM} font-medium`} style={{ color: dayColor }}>
            {signedPct(dayPct, 2)}
          </span>
          {dayAbs != null ? <span className={NUM} style={{ color: dayColor }}>{`${dayAbs >= 0 ? "+" : "−"}${currency}${Math.abs(dayAbs).toFixed(2)}`}</span> : null}
        </p>
      ) : null}
      {/* After hours or pre-market, the one line under the price (owner, Nov 30: no clock or exchange line under it). */}
      <Suspense fallback={null}>
        <ExtendedHoursLine ticker={stock.ticker} market={market} regularAt={stock.captured_at ?? null} premarket={data.premarketQuote} nowIso={nowIso} />
      </Suspense>
    </div>
  );

  // Beside the chart on a wide screen; on a phone every block joins one column, in the order set on each block.
  const rightRule = "max-lg:mt-6 max-lg:border-t max-lg:border-oa-border max-lg:pt-5";
  const overview = (
    <div className="pt-5 lg:pt-[26px]">
      <div className="flex flex-col lg:grid lg:grid-cols-[minmax(0,1.95fr)_minmax(290px,1fr)]">
        <div className="min-w-0 max-lg:contents lg:pr-11">
          <div className="order-1 min-w-0">
            {data.chart ? (
              <PricePanel
                ticker={stock.ticker}
                {...packedOrRanges(data.chart.ranges)}
                events={data.chart.events}
                zones={zones}
                currency={currency}
                defaultRange={openingRange(data.chart.ranges)}
                quote={quote}
                quoteNote={quoteNote}
                moveTitle={data.chart.note}
                notice={
                  // The zones are hidden for this reader: one small line on the plot says how to see them.
                  showLock && market === "US" ? (
                    <ZonesNotice plan={data.gate.plan} ticker={stock.ticker} instrumentId={stock.instrument_id} tracked={data.isTracked} slotsLeft={data.gate.slotsLeft} />
                  ) : null
                }
              />
            ) : (
              <>
                {quote}
                {quoteNote}
                <Missing className="mt-3">We do not have enough price history for {stock.ticker} to draw a chart yet.</Missing>
              </>
            )}
          </div>

          {changed ? (
            <section id="changed" aria-labelledby="changed-title" className={`order-3 min-w-0 scroll-mt-28 ${BLOCK}`}>
              <header className="flex items-baseline justify-between gap-3">
                <h2 id="changed-title" className={HEADING}>
                  What changed
                </h2>
                {market === "US" ? (
                  <AppLink href={`/news?ticker=${encodeURIComponent(stock.ticker)}`} className="text-[13px] font-medium text-oa-primary outline-none hover:underline focus-visible:underline">
                    All news
                  </AppLink>
                ) : null}
              </header>
              {changed}
            </section>
          ) : null}
        </div>

        <div className="min-w-0 max-lg:contents lg:border-l lg:border-oa-border lg:pl-10">
          {/* id "call": the briefing and the example check link here; "read" is the older name for the same place. */}
          <section id={ready ? "call" : undefined} aria-label={`Our call on ${stock.ticker}`} className={`order-2 min-w-0 scroll-mt-28 ${rightRule}`}>
            <div id="read" className="flex scroll-mt-28 items-center justify-between gap-3">
              <h2 className={HEADING}>Our call</h2>
              {callWord ? <CallTag word={callWord} /> : null}
            </div>
            {ready ? (
              <>
                {!callWord && meaning ? <p className="mt-3 text-pretty text-[15px] font-medium leading-[1.55] text-oa-fg">{meaning}</p> : null}
                {/* An old brief with no call and nothing concrete in it: say so, not a heading over a date. */}
                {nothingSaid ? (
                  <p className="mt-3 text-[14px] leading-5 text-oa-muted-fg">We have no call on {stock.ticker} right now.</p>
                ) : null}
                {ready.changed ? (
                  <p className="mt-3 text-pretty text-[14px] leading-[1.5] text-oa-muted-fg">
                    <span className="font-medium text-oa-fg">
                      {ready.changed.from && callWord
                        ? `Changed from ${CALL_PLAIN[ready.changed.from as keyof typeof CALL_PLAIN] ?? ready.changed.from}.`
                        : "We changed our call."}
                    </span>
                    {changeReason ? ` ${changeReason}` : ""}
                  </p>
                ) : null}
                {/* One specific fact a line; the story behind it is the line's link and its hover title. */}
                {newsFacts.length ? (
                  <ul aria-label={`Why we made the call on ${stock.ticker}`} className="mt-3 flex flex-col gap-2">
                    {newsFacts.map((fact, index) => (
                      <li key={index} className="text-pretty text-[15px] leading-[1.55] tracking-[-0.01em] text-oa-fg">
                        {fact.source ? (
                          <a
                            href={fact.source.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            title={fact.source.source ? `${fact.source.source}: ${fact.source.title}` : fact.source.title}
                            className="rounded-sm decoration-oa-border underline-offset-4 outline-none hover:underline focus-visible:underline"
                          >
                            {fact.text}
                          </a>
                        ) : (
                          fact.text
                        )}
                      </li>
                    ))}
                  </ul>
                ) : null}
                <div className="mt-2 flex flex-wrap items-center justify-between gap-x-4">
                  {market === "US" ? (
                    // Signed out, the long report asks to sign in first: the link goes to that box at the foot of the page.
                    data.gate.plan === "anon" ? (
                      <a href="#full-report" className={linkClass}>
                        Read the full report
                      </a>
                    ) : (
                      <AppLink href={researchHref} data-track="research_entry_clicked" data-track-ticker={stock.ticker} className={linkClass}>
                        Read the full report
                      </AppLink>
                    )
                  ) : (
                    <span />
                  )}
                  {ready.writtenAt && !nothingSaid ? <span className="text-[12.5px] leading-5 text-oa-muted-fg">{capitalizeFirst(fmtStamp(ready.writtenAt))}</span> : null}
                </div>
                {/* Zero-size marker: `read_viewed` once the end of the brief is on screen. */}
                <TrackView event="read_viewed" properties={{ ticker: stock.ticker, full_read: data.gate.levels, call: ready.call ?? null }} />
              </>
            ) : readState === "locked" ? (
              <ProLock ticker={stock.ticker} market={market} what={`The written brief on ${stock.ticker}, with the reasons behind the call and what would change it, is part of Pro.`} />
            ) : readState === "held" ? (
              <Missing>
                We are holding back the last brief on {stock.ticker}. The article it was written from never loaded properly, so what it says is not about the company. A fresh brief is being prepared and will appear here.
              </Missing>
            ) : readState === "stale" ? (
              <Missing>The last brief was written before a large price change, so we are not showing it. A fresh brief is being prepared and will appear here.</Missing>
            ) : (
              // The signed-out line brings a card's side padding; this column has none.
              <div className="mt-3 [&>.flex-wrap]:!px-0 [&>.flex-wrap]:!pt-0">{data.briefFallback ?? <p className="text-[14px] leading-5 text-oa-muted-fg">We have not written a brief on {stock.ticker} yet.</p>}</div>
            )}
          </section>

          {keyFacts.length || keyRanges.length ? (
            <section aria-labelledby="key-facts" className={`order-4 min-w-0 ${BLOCK}`}>
              <h2 id="key-facts" className={HEADING}>
                Key facts
              </h2>
              <KeyFactTiles facts={keyFacts} ranges={keyRanges} />
            </section>
          ) : null}

          {upcoming?.(`order-5 min-w-0 ${BLOCK}`)}

          {/* What the call rests on, then the good and watch signals across the report (./signal-ui.tsx). */}
          {evidenceRows || (ready && signals) ? (
            // With no evidence rows and no signals to count, the heading goes too.
            <section aria-labelledby="behind-call" className={`order-6 min-w-0 ${BLOCK} ${evidenceRows ? "" : "[&:has(>[data-signals]:empty)]:hidden"}`}>
              <h2 id="behind-call" className={HEADING}>
                Behind the call
              </h2>
              {evidenceRows}
              {ready && signals ? <div data-signals className="mt-5 empty:hidden">{signals}</div> : null}
            </section>
          ) : null}
        </div>
      </div>

      {/* Results night: the latest report's figures, move and call for ten days after it (components/results). */}
      {market === "US" ? (
        <div className="mt-6 empty:hidden">
          <Suspense fallback={null}>
            <LatestResults ticker={stock.ticker} call={callWord} />
          </Suspense>
        </div>
      ) : null}
    </div>
  );

  return (
    <div className="mx-auto w-full max-w-[86.875rem] px-4 pb-10 pt-5 sm:px-6 lg:px-9 lg:pt-7">
      <header className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5 lg:gap-3.5">
          <StockLogo ticker={stock.ticker} logoUrl={stock.logo_url} market={market} size={50} eager className="!size-[39px] !rounded-[27%] lg:!size-[50px]" />
          <div className="min-w-0">
            <h1 className="text-balance text-[25px] font-semibold leading-[1.18] tracking-[-0.045em] text-oa-fg lg:text-[30px]" title={stock.name}>
              {shortCompanyName(stock.name) || stock.ticker}
            </h1>
            <p className="mt-0.5 text-[12.5px] leading-[18px] text-oa-muted-fg lg:mt-1 lg:text-[13px]">{subline}</p>
          </div>
        </div>
        {/* One action up here, Follow, on every width. A quiet outline: the call leads the page. */}
        <div className="oa-track-outline shrink-0">
          <TrackButton
            ticker={stock.ticker}
            instrumentId={stock.instrument_id}
            tier={data.tier}
            isSubscribed={data.subscribed}
            isTracked={data.isTracked}
            untrackedLabel="Follow"
            signedOutLabel="Follow"
          />
        </div>
      </header>

      <div className="mt-2.5 lg:mt-3">
        <ReportTabs
          tabs={tabsOf(firstTabs(data))}
          overview={overview}
          rest={
            <>
              {below}
              <OverviewOnly>
                {/* The long report, with what it holds; signed out it asks to sign in first (gate.tsx ReportUpsell). */}
                {market === "US" ? (
                  <div id="full-report" className="mt-8 scroll-mt-28">
                    <ReportUpsell
                      plan={data.gate.plan}
                      ticker={stock.ticker}
                      href={researchHref}
                      freePerMonth={limitFor("deep_research", "free")}
                      proPerMonth={limitFor("deep_research", "pro")}
                    />
                  </div>
                ) : null}
                {related ? <div className="mt-6 [&>nav]:px-0 [&>nav]:pt-5">{related}</div> : null}
              </OverviewOnly>
            </>
          }
        />
      </div>

      {/* No Ask link here (owner rule 1): the shell's Ask is the page's one Ask, and this tells it the stock. */}
      {askStock ? <AskPageHint context={formatAskContext(askStock)} /> : null}
    </div>
  );
}
