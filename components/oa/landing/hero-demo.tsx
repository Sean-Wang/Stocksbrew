import { Bar } from "@/components/oa/kit/skeleton";
import { ownCallLevel } from "@/lib/call-level";
import { getDailyAnomalies } from "@/lib/daily-anomalies";
import { chartMarks, chartSpan, closesFromWindow, fitWhy, levelIsNear, quoteNote, rankStandOut, threeMonthCloses, type ChartDay } from "@/lib/landing-hero-demo";
import { getTasteCard } from "@/lib/landing-taste";
import { pickLines, type TasteLine } from "@/lib/landing-taste-shared";
import { shortCompanyName } from "@/lib/plain-copy";
import { getScreenerRows } from "@/lib/screener";
import type { ScreenerRow } from "@/lib/screener-shared";
import { FEATURED_STOCK_TICKERS } from "@/lib/seo/stock-pages";
import { sharedCache } from "@/lib/shared-cache";
import { getLatestPriceHistory } from "@/lib/firestore";
import { loadServedSnapshotRows } from "@/lib/serve/stock-serve";
import { historyWindowFromRows } from "@/lib/serve/stock-serve-shared";
import { getStockIntelligenceDoc, getStockSummary } from "@/lib/stock";
import { buildStockRead } from "@/lib/stock-read";

import { HeroDemoCard, WindowFrame, type DemoFact, type DemoStock } from "./hero-demo-card";

/**
 * The hero's app window: a live demo of the product on today's real data. Up to three of the showcase stocks
 * (lib/seo/stock-pages.ts, whose levels are public) that stood out today, each with its price and move, our call
 * with its own level, one short reason, three months of closes and a few key facts; the visitor flips between them.
 * The call and its reason are the landing taste's own (lib/landing-taste.ts), so typing the same ticker into the
 * search shows the same call. Renders nothing at all without data (owner rule 4: no empty card).
 */

/** How many stocks the card flips between. */
const SHOWN = 3;
/** How many of the ranked pool are read in full: a stock without a current call drops out, so read a few spare. */
const READ = 5;

type Loaded = { stock: DemoStock; lines: TasteLine[] };

const positive = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value) && value > 0;

/** 1.67e12 as "$1.67T", the way the stock report prints a market cap. */
function shortDollars(value: number): string {
  const size = value >= 1e12 ? 1e12 : value >= 1e9 ? 1e9 : 1e6;
  const scaled = value / size;
  return `$${scaled.toFixed(scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2)}${size === 1e12 ? "T" : size === 1e9 ? "B" : "M"}`;
}

/** The facts the screener already holds for it, in whole pairs so the two columns end level. Unknown ones are left out. */
function keyFacts(row: ScreenerRow | undefined): DemoFact[] {
  if (!row) return [];
  const facts: DemoFact[] = [];
  if (positive(row.market_cap)) facts.push({ label: "Market cap", value: shortDollars(row.market_cap) });
  if (positive(row.pe)) facts.push({ label: "P/E ratio", value: `${row.pe.toFixed(1)}×` });
  if (typeof row.rev_growth === "number" && Number.isFinite(row.rev_growth)) {
    facts.push({ label: "Sales growth", value: `${row.rev_growth < 0 ? "−" : ""}${Math.abs(row.rev_growth).toFixed(1)}%` });
  }
  if (positive(row.div_yield)) facts.push({ label: "Dividend yield", value: `${row.div_yield.toFixed(2)}%` });
  return facts.slice(0, facts.length - (facts.length % 2));
}

/**
 * The stock's stored closes from its served price window (lib/serve, ~8 KB), or from the whole ~120 KB price doc when
 * that is not served fresh. Each row keeps its own time and the quote is not laid over them (as getStockPriceHistory
 * does): a quote read before the bell would replace that day's real close.
 */
async function recentCloses(ticker: string, instrumentId: string): Promise<ChartDay[]> {
  const rows = await loadServedSnapshotRows(ticker, instrumentId);
  return closesFromWindow(rows ? historyWindowFromRows(rows) : (await getLatestPriceHistory(instrumentId))?.history_window);
}

/**
 * One stock, or null when it has no current call or price. A failed read throws rather than returning less: the
 * result is shared for everyone (sharedCache), and a blip must not leave a card with one stock and no chart cached.
 */
async function loadStock(ticker: string, row: ScreenerRow | undefined): Promise<Loaded | null> {
  const [card, stock] = await Promise.all([getTasteCard(ticker), getStockSummary(ticker, "US")]);
  if (!card?.call || !stock || !(typeof stock.price === "number" && stock.price > 0)) return null;
  const [intelligence, history] = await Promise.all([getStockIntelligenceDoc(stock.instrument_id, "US"), recentCloses(ticker, stock.instrument_id)]);
  const zones = buildStockRead(intelligence)?.zones ?? null;
  const own = zones ? ownCallLevel(card.call, zones) : null;
  const points = threeMonthCloses(history, stock.price, stock.captured_at ?? null, new Date());
  const shown: DemoStock = {
    ticker: card.ticker,
    name: shortCompanyName(card.name) || card.ticker,
    price: stock.price,
    // From the same read as the price: the taste card is cached on its own and can be a few minutes older.
    dayPct: typeof stock.day_change_pct === "number" && Number.isFinite(stock.day_change_pct) ? stock.day_change_pct : null,
    priceAt: stock.captured_at ?? null,
    call: card.call,
    level: own && levelIsNear(own.price, stock.price) ? own : null,
    why: null,
    closes: points.map((point) => point.close),
    span: chartSpan(points),
    marks: chartMarks(points),
    facts: keyFacts(row),
  };
  // Only lines that fit the card's word budget compete for it, a trailing comparison dropped when that makes one fit.
  const lines = card.lines.flatMap((line) => {
    const text = fitWhy(line.text);
    return text ? [{ ...line, text }] : [];
  });
  return { stock: shown, lines };
}

const getHeroDemo = sharedCache(
  async (): Promise<DemoStock[]> => {
    const [rows, anomalies] = await Promise.all([
      getScreenerRows(FEATURED_STOCK_TICKERS),
      // Puts a move with a confirmed reason first; without the feed the order is by the size of the move alone.
      getDailyAnomalies("US")
        .then((doc) => doc?.anomalies ?? [])
        .catch(() => []),
    ]);
    if (rows.size === 0) throw new Error("hero_demo_no_rows");
    const explained = new Set(anomalies.filter((row) => row.move_explanation?.headline?.trim()).map((row) => row.ticker.toUpperCase()));
    const order = rankStandOut(FEATURED_STOCK_TICKERS, (ticker) => rows.get(ticker)?.day_pct ?? null, (ticker) => explained.has(ticker));
    const loaded = (await Promise.all(order.slice(0, READ).map((ticker) => loadStock(ticker, rows.get(ticker))))).filter((item): item is Loaded => item !== null);
    // A stock with a reason that fits makes the better demo; the move order holds within each group.
    const chosen = [...loaded].sort((a, b) => Number(b.lines.length > 0) - Number(a.lines.length > 0)).slice(0, SHOWN);
    if (chosen.length === 0) throw new Error("hero_demo_empty");
    // One reason per stock, not the same kind twice in a row (the taste's own rule).
    const lines = pickLines(chosen.map((item) => ({ call: item.stock.call, lines: item.lines })));
    return chosen.map((item, index) => ({ ...item.stock, why: lines[index]?.text ?? null }));
  },
  // v5: the stocks carry the time their chart covers.
  ["landing-hero-demo-v5"],
  { revalidate: 120 },
);

export async function HeroDemo() {
  const stocks = await getHeroDemo().catch(() => null);
  if (!stocks || stocks.length === 0) return null;
  // When each price is from, worded here on the server so the client renders the same text it hydrates.
  const now = new Date();
  return <HeroDemoCard stocks={stocks} notes={stocks.map((stock) => quoteNote(stock.priceAt, now))} />;
}

/** The window's shape while today's data loads: the same frame and about its height, so nothing jumps when it arrives. */
export function HeroDemoGhost() {
  return (
    <div aria-hidden="true">
      <WindowFrame>
        <div className="flex flex-col gap-2.5 border-b border-oa-border px-4 py-3 sm:px-6 lg:h-14 lg:flex-row lg:items-center lg:px-8 lg:py-0">
          <div className="flex flex-1 items-center justify-between gap-3">
            <Bar className="h-4 w-40" />
            <Bar className="h-4 w-20" />
          </div>
          <div className="grid grid-cols-3 gap-1.5 sm:flex lg:hidden">
            <Bar className="h-10 sm:w-28" />
            <Bar className="h-10 sm:w-28" />
            <Bar className="h-10 sm:w-28" />
          </div>
        </div>
        <div className="grid gap-x-10 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:gap-x-0 lg:px-8 lg:py-7">
          <div className="flex items-center gap-3.5">
            <Bar className="size-12" />
            <div>
              <Bar className="h-7 w-40" />
              <Bar className="mt-1.5 h-4 w-14" />
            </div>
          </div>
          <div className="mt-5 border-t border-oa-border pt-5 sm:col-span-2 lg:col-span-1 lg:mt-6 lg:pr-9 lg:pt-6">
            <Bar className="h-11 w-44" />
            <Bar className="mt-2 h-4 w-56" />
            <Bar className="mt-4 h-[208px] sm:h-[248px] lg:h-[276px]" />
          </div>
          <div className="mt-6 border-t border-oa-border pt-5 sm:col-span-2 lg:col-span-1 lg:pt-6">
            <div className="h-full lg:border-l lg:border-oa-border lg:pl-8">
              <div className="flex items-center justify-between">
                <Bar className="h-6 w-20" />
                <Bar className="h-7 w-24" />
              </div>
              <Bar className="mt-4 h-4" />
              <Bar className="mt-2 h-4 w-2/3" />
              <Bar className="mt-7 h-4 w-28" />
              <div className="mt-5 grid grid-cols-2 gap-4 border-t border-oa-border pt-5 sm:max-lg:grid-cols-4">
                {Array.from({ length: 4 }, (_, index) => (
                  <Bar key={index} className="h-12 w-20" />
                ))}
              </div>
            </div>
          </div>
          <Bar className="mt-6 h-11 sm:col-start-2 sm:row-start-1 sm:mt-0 sm:w-44 sm:self-center sm:justify-self-end" />
        </div>
      </WindowFrame>
    </div>
  );
}
