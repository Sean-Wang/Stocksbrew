import { Suspense, type ReactNode } from "react";

import { MarketStatusInline } from "@/components/market-status";
import { StockLogo } from "@/components/stock-logo";
import { TrackButton } from "@/components/track-button";
import { PricePanel } from "@/components/stock-report/price-panel";
import { NUM, OpenPanel, TONE_COLOR } from "@/components/stock-report/primitives";
import { compactMoney, fmtDate, moneyFormatter, priceStamp, signedPct } from "@/components/stock-report/format";
import { AppLink } from "@/components/oa/app-link";
import { dayPossessive } from "@/lib/day-words";
import { packChartRanges, type ChartRange } from "@/lib/stock-chart";
import type { FundPageData } from "@/lib/funds/page";
import { SectorIcon } from "@/components/oa/sector-icon";

import { FundFold } from "./fund-fold";
import { costOn10k, fmtDollars, fmtRatio, type FundHoldingRow, type FundSectorRow } from "@/lib/funds/view";

/**
 * A fund's page at /stock/<FUND>: price and chart (the stock page's own price
 * panel), four figures, what it holds, its sectors beside the S&P 500 and, for
 * a signed-in reader, how much of it is stocks they already hold. No call: we
 * make none on funds, and the page says so once.
 */

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
/** Whole rows each list shows before the one shared "Show all" (components/fund-page/fund-fold.tsx: nth-child(n+8)). */
const FOLD_ROWS = 7;

function sinceWords(iso: string | null): string | null {
  const match = /^(\d{4})-(\d{2})/.exec(iso ?? "");
  return match ? `since ${MONTHS[Number(match[2]) - 1]} ${match[1]}` : null;
}

function pctText(value: number): string {
  if (value >= 9.95) return `${Math.round(value)}%`;
  if (value >= 0.05) return `${value.toFixed(1)}%`;
  return value > 0 ? "<0.1%" : "0%";
}

/** The one button under both lists: what opening it shows. */
function foldLabel(holdings: number, sectors: number): string {
  const more = [holdings > FOLD_ROWS ? `${holdings} holdings` : null, sectors > FOLD_ROWS ? `${sectors} sectors` : null].filter(Boolean);
  return more.length ? `Show all ${more.join(" and ")}` : "Show all";
}

function packed(ranges: ChartRange[]) {
  const pack = packChartRanges(ranges);
  return pack ? { packed: pack } : { ranges };
}

/** From md the figures share the row evenly, so three never leave an empty fourth slot. */
const MD_COLUMNS: Record<number, string> = { 1: "md:grid-cols-4", 2: "md:grid-cols-4", 3: "md:grid-cols-3", 4: "md:grid-cols-4" };

type Figure = { key: string; value: string; label: string; line?: ReactNode; tone?: "up" | "down"; title?: string };

function figuresOf(data: FundPageData): Figure[] {
  const { facts, year } = data;
  const out: Figure[] = [];
  const cost = costOn10k(facts?.expenseRatio);
  if (cost !== null && facts?.expenseRatio != null) {
    out.push({ key: "cost", value: `${fmtDollars(cost)} a year`, label: "Cost on $10,000", line: `${fmtRatio(facts.expenseRatio)} expense ratio` });
  }
  if (facts?.aumUsd) out.push({ key: "size", value: compactMoney(facts.aumUsd), label: "Fund size" });
  if (facts?.dividendYield != null) out.push({ key: "yield", value: `${(facts.dividendYield * 100).toFixed(2)}%`, label: "Dividend yield" });
  if (year) {
    out.push({
      key: "year",
      value: signedPct(year.fundPct, 1),
      label: "Past year",
      line: `S&P 500 ${signedPct(year.sp500Pct, 1)}`,
      tone: year.fundPct >= 0 ? "up" : "down",
      title: `Total return with dividends, ${fmtDate(year.from)} to ${fmtDate(year.to)}`,
    });
  }
  return out;
}

function HoldingRows({ rows }: { rows: FundHoldingRow[] }) {
  return (
    <ul role="list" data-fold className="divide-y divide-oa-border">
      {rows.map((row) => (
        <li key={row.ticker}>
          <AppLink
            href={`/stock/${encodeURIComponent(row.ticker)}`}
            className="flex min-h-11 items-center gap-3 py-2 transition-colors hover:bg-oa-accent"
          >
            <StockLogo ticker={row.ticker} size={24} circle eager />
            <span className="oa-mono w-14 shrink-0 text-[14px] font-semibold text-oa-fg">{row.ticker}</span>
            <span className="min-w-0 flex-1 truncate text-[14px] text-oa-muted-fg">{row.name}</span>
            <span className={`${NUM} shrink-0 text-[14px] font-medium text-oa-fg`}>{pctText(row.weightPct)}</span>
          </AppLink>
        </li>
      ))}
    </ul>
  );
}

/** Each sector's share of the fund beside its share of the S&P 500, as two columns of figures. */
function SectorTable({ rows, ticker }: { rows: FundSectorRow[]; ticker: string }) {
  const compared = rows.some((row) => row.benchmarkPct !== null);
  const cols = compared ? "grid-cols-[minmax(0,1fr)_4.5rem_4.5rem]" : "grid-cols-[minmax(0,1fr)_4.5rem]";
  return (
    <>
      <div className={`grid ${cols} items-center gap-x-3 border-b border-oa-border py-2 text-[13px] leading-5 text-oa-muted-fg`}>
        <span>Sector</span>
        <span className="text-right">{ticker}</span>
        {compared ? <span className="text-right">S&amp;P 500</span> : null}
      </div>
      <ul role="list" data-fold className="divide-y divide-oa-border">
        {rows.map((row) => (
          <li key={row.sector} className={`grid min-h-11 ${cols} items-center gap-x-3 py-2 text-[14px] leading-5`}>
            <span className="flex min-w-0 items-center gap-2.5 text-oa-fg">
              <SectorIcon id={row.sector} size={16} />
              <span className="truncate">{row.sector}</span>
            </span>
            <span className={`${NUM} text-right font-medium text-oa-fg`}>{pctText(row.pct)}</span>
            {compared ? <span className={`${NUM} text-right text-oa-muted-fg`}>{row.benchmarkPct !== null ? pctText(row.benchmarkPct) : ""}</span> : null}
          </li>
        ))}
      </ul>
    </>
  );
}

export function FundReport({
  data,
  nowIso,
  isTracked,
  subscribed,
  overlap,
}: {
  data: FundPageData;
  nowIso: string;
  isTracked: boolean;
  subscribed: boolean;
  /** "Overlap with your stocks", streamed in for a signed-in reader. */
  overlap?: ReactNode;
}) {
  const { ticker, quote, facts } = data;
  const money = moneyFormatter("$");
  const tone = quote?.changePct == null ? "flat" : quote.changePct >= 0 ? "up" : "down";
  const subline = [facts?.family, facts?.category, sinceWords(facts?.inceptionDate ?? null)].filter(Boolean).join(" · ");
  const figures = figuresOf(data);
  const { inside, doc } = data.holdings;
  const stamp = quote?.capturedAt ? priceStamp(quote.capturedAt) : quote?.closeDate ? `${dayPossessive(quote.closeDate)} close`.replace(/^./, (c) => c.toUpperCase()) : "";
  const both = inside.top.length > 0 && Boolean(inside.sectors);

  return (
    <div className="mx-auto w-full max-w-[84rem] px-2 pb-10 pt-3 sm:px-6 sm:pt-6 lg:pb-8">
      <div className="grid grid-cols-1 gap-9 px-2 sm:px-0">
        <section className="min-w-0 text-oa-fg">
          <header className="pb-5">
            <div className="flex min-w-0 items-center gap-3">
              <StockLogo ticker={ticker} market="US" size={36} eager />
              <div className="min-w-0 flex-1">
                <h1 className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[22px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg sm:text-[28px] sm:leading-9">
                  <span className="min-w-0">{data.name}</span>
                  <span className="oa-mono text-[14px] font-semibold text-oa-muted-fg">{ticker}</span>
                </h1>
                {subline ? <p className="text-pretty text-[13px] leading-5 text-oa-muted-fg">{subline}</p> : null}
              </div>
              <div className="oa-track-outline hidden shrink-0 sm:block">
                <TrackButton
                  ticker={ticker}
                  instrumentId={data.instrumentId}
                  isSubscribed={subscribed}
                  isTracked={isTracked}
                  untrackedLabel={`+ Follow ${ticker}`}
                  signedOutLabel={`+ Follow ${ticker}`}
                />
              </div>
            </div>

            <div className="mt-3">
              {quote ? (
                <p className="flex flex-wrap items-baseline gap-x-2.5">
                  <span className={`${NUM} oa-figure text-[44px] font-semibold leading-[50px] text-oa-fg sm:text-[56px] sm:leading-[62px]`}>{money(quote.price)}</span>
                  {quote.changePct != null ? (
                    <span className={`${NUM} text-[16px] font-medium`} style={{ color: TONE_COLOR[tone] }}>
                      {quote.changeAbs != null ? `${quote.changeAbs >= 0 ? "+" : "−"}${Math.abs(quote.changeAbs).toFixed(2)} ` : ""}({signedPct(quote.changePct, 2)})
                    </span>
                  ) : null}
                </p>
              ) : (
                <p className="text-[15px] leading-6 text-oa-muted-fg">We don&apos;t have a price for {ticker} yet.</p>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
                {stamp ? <p className="text-[13px] leading-5 text-oa-muted-fg">{stamp}</p> : null}
                {data.dailyPriced ? (
                  <p className="text-[13px] leading-5 text-oa-muted-fg">Priced once a day</p>
                ) : (
                  <MarketStatusInline nowIso={nowIso} surface="stock" />
                )}
                <p className="text-[13px] leading-5 text-oa-muted-fg">No call on funds</p>
              </div>
            </div>
            <div className="oa-track-outline mt-3 sm:hidden [&_button]:w-full">
              <TrackButton
                ticker={ticker}
                instrumentId={data.instrumentId}
                isSubscribed={subscribed}
                isTracked={isTracked}
                untrackedLabel={`+ Follow ${ticker}`}
                signedOutLabel={`+ Follow ${ticker}`}
              />
            </div>
          </header>

          {figures.length ? (
            <div className={`grid grid-cols-2 border-t border-oa-border ${MD_COLUMNS[figures.length] ?? "md:grid-cols-4"}`}>
              {figures.map((figure, index) => (
                <div
                  key={figure.key}
                  title={figure.title}
                  className={`min-w-0 py-4 pr-3 ${index % 2 === 1 ? "border-l border-oa-border pl-4" : ""} ${index >= 2 ? "max-md:border-t max-md:border-oa-border" : ""} ${index > 0 ? "md:border-l md:border-oa-border md:pl-5" : ""}`}
                >
                  <p className={`${NUM} text-[22px] font-semibold leading-7 tracking-[-0.035em] sm:text-[26px] sm:leading-8`} style={{ color: figure.tone ? TONE_COLOR[figure.tone] : "var(--oa-fg)" }}>
                    {figure.value}
                  </p>
                  <p className="text-[13px] leading-5 text-oa-fg">{figure.label}</p>
                  {figure.line ? <div className="text-[13px] leading-5 text-oa-muted-fg">{figure.line}</div> : null}
                </div>
              ))}
            </div>
          ) : null}

          {data.chart ? (
            <div className="border-t border-oa-border">
              <PricePanel
                ticker={ticker}
                {...packed(data.chart.ranges)}
                events={[]}
                currency="$"
                defaultRange={data.chart.ranges.some((range) => range.key === "1Y") ? "1Y" : "6M"}
              />
            </div>
          ) : null}
        </section>

        {inside.top.length || inside.sectors ? (
          <FundFold
            hidden={Math.max(inside.top.length, inside.sectors?.length ?? 0) - FOLD_ROWS}
            label={foldLabel(inside.top.length, inside.sectors?.length ?? 0)}
            className={`grid grid-cols-1 gap-x-10 gap-y-9 ${both ? "lg:grid-cols-2" : ""}`}
          >
            {/* Whole rows only, both panels level (owner rules 4 and 5), and one "Show all" under the pair. */}
            {inside.top.length ? (
              <OpenPanel label={`Top ${inside.top.length} holdings`} meta={inside.companyCount > inside.top.length ? `of ${inside.companyCount.toLocaleString("en-US")} companies` : undefined}>
                <HoldingRows rows={inside.top} />
              </OpenPanel>
            ) : null}
            {inside.sectors ? (
              <OpenPanel label="Sectors against the S&P 500">
                <SectorTable rows={inside.sectors} ticker={ticker} />
              </OpenPanel>
            ) : null}
          </FundFold>
        ) : null}

        {overlap ? <Suspense fallback={null}>{overlap}</Suspense> : null}

        {doc?.asOf ? (
          <p className="text-[13px] leading-5 text-oa-muted-fg" title="SEC Form N-PORT">
            Holdings as of {fmtDate(doc.asOf)}
            {doc.filedAt ? `, filed ${fmtDate(doc.filedAt)}` : ""}.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** How much of the fund is stocks the reader already holds directly, and which. Not shown when none are. */
export function FundOverlapPanel({ ticker, overlap }: { ticker: string; overlap: { pct: number; stocks: FundHoldingRow[] } | null }) {
  if (!overlap || overlap.pct <= 0) return null;
  return (
    <OpenPanel label="Overlap with your stocks">
      <div className="flex flex-col gap-3 py-2">
        <p className="flex flex-wrap items-baseline gap-x-2">
          <span className={`${NUM} text-[24px] font-semibold leading-8 text-oa-fg`}>{pctText(overlap.pct)}</span>
          <span className="text-[14px] leading-5 text-oa-muted-fg">
            of {ticker} is in {overlap.stocks.length === 1 ? "a stock" : `${overlap.stocks.length} stocks`} you already hold
          </span>
        </p>
        <ul role="list" className="flex flex-wrap gap-2">
          {overlap.stocks.map((row) => (
            <li key={row.ticker}>
              <AppLink
                href={`/stock/${encodeURIComponent(row.ticker)}`}
                title={row.name}
                className="flex items-center gap-2 rounded-lg border border-oa-border-strong px-2.5 py-1.5 text-[13px] transition-colors hover:bg-oa-accent"
              >
                <StockLogo ticker={row.ticker} size={18} circle eager />
                <span className="oa-mono font-semibold text-oa-fg">{row.ticker}</span>
                <span className={`${NUM} text-oa-muted-fg`}>{pctText(row.weightPct)}</span>
              </AppLink>
            </li>
          ))}
        </ul>
      </div>
    </OpenPanel>
  );
}
