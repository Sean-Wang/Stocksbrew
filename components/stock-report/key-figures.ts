import { figureVerdict, type FigureVerdict, type SectorMedians, type SectorMetric } from "@/lib/sector-medians-shared";
import type { StockFacts } from "@/lib/stock";
import type { StockIntelPillar, StockIntelPro } from "@/lib/types";

import { compactMoney, fin, plainPct } from "./format";

/**
 * Overview's Key figures: each figure with its sector's middle figure and whether the stock does better, about the
 * same or worse (owner, Nov 30: "these things don't mean anything unless I have comparison from rivals or sector or
 * some info about good or bad"). Revenue and net income are sizes, so they carry the figure that judges them instead:
 * revenue its growth, net income its margin. Pure, so the tiles and the tests share it.
 */

export type KeyFigure = {
  key: string;
  label: string;
  value: string;
  /** The small line under the figure: "Sector 22.1%", "Up 6.1%, sector up 4.2%". */
  compare: string | null;
  /** The sector's middle figure the verdict is against; null when there is none. */
  sector: number | null;
  verdict: FigureVerdict | null;
  /** The verdict in words: "Better", or what is judged when the figure is a size ("Grows faster", "Thinner margin"). */
  word: string | null;
};

export type KeyFigureInput = {
  facts: StockFacts | null | undefined;
  /** The latest fiscal year's row of `financial_history` (margins). */
  latest: NonNullable<StockFacts["financial_history"]>[number] | undefined;
  /** Today's dividend yield (annual dividend over today's price). */
  yieldPct: number | null | undefined;
  /** A bank or insurer: no gross margin, debt to equity or current ratio; its payout ratio instead. */
  balanceSheet: boolean;
  currency: string;
  medians: SectorMedians | null | undefined;
};

export const VERDICT_WORDS: Record<FigureVerdict, string> = { better: "Better", same: "About the same", worse: "Worse" };
// Beside "$71.8B" a bare "Better" would judge the size; these say what is judged.
const GROWTH_WORDS: Record<FigureVerdict, string> = { better: "Grows faster", same: "Grows in line", worse: "Grows slower" };
const MARGIN_WORDS: Record<FigureVerdict, string> = { better: "Wider margin", same: "Margin in line", worse: "Thinner margin" };

function ratio(value: number): string {
  return value.toFixed(2);
}

/** "up 6.1%", "down 3.0%", "flat". */
function moveWords(value: number): string {
  if (Math.abs(value) < 0.05) return "flat";
  return `${value > 0 ? "up" : "down"} ${Math.abs(value).toFixed(1)}%`;
}

function capital(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** "FY 2025", "FY2025" and "2025" are one period; "TTM" is its own. */
function periodKey(period: string | null | undefined): string {
  return String(period ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "").replace(/^FY(?=\d)/, "");
}

/** The same amount give or take rounding: a figure in another unit or currency is never this close. */
function sameAmount(a: number, b: number): boolean {
  return Math.abs(a - b) <= Math.abs(b) * 0.02;
}

/**
 * Whether the facts' revenue can be the same company-wide, same-unit figure as its profits. An operating profit is what
 * is left of revenue, so one larger than the revenue usually means the two came from different places (one source in
 * rupees, the other in thousands or a single unit): then any margin or price / sales over it is wrong too. A net profit
 * above revenue is not proof, since a one-off gain can do that.
 *
 * A real operating margin over 100% is kept when one statement says so: the history row for the same period carries
 * both amounts as the facts have them. A stored margin alone proves nothing (it may be worked out from the same bad
 * revenue), and one that disagrees with the two amounts counts against them.
 */
export function revenueFits(facts: StockFacts | null | undefined): boolean {
  const { revenue, operating_income: operating, fiscal_year: period } = facts?.financials ?? {};
  if (!fin(revenue) || !fin(operating) || operating <= revenue) return true;
  const key = periodKey(period);
  const row = key ? facts?.financial_history?.find((item) => periodKey(item.period) === key) : undefined;
  if (revenue <= 0 || !row || !fin(row.revenue) || !fin(row.operating_income)) return false;
  if (!sameAmount(row.revenue, revenue) || !sameAmount(row.operating_income, operating)) return false;
  return !fin(row.operating_margin_pct) || sameAmount(row.operating_margin_pct, (operating / revenue) * 100);
}

type HistoryRow = NonNullable<StockFacts["financial_history"]>[number];

/** Whether a history row's revenue and margins may stay once the facts' own revenue is refused. */
function rowFits(row: HistoryRow, refused: { revenue: number; operating: number }, ownPeriod: boolean): boolean {
  const { revenue, operating_income: operating, operating_margin_pct: margin } = row;
  // The refused figure's own period: only another revenue, one the operating profit fits inside, can be right.
  if (ownPeriod) return fin(revenue) && !sameAmount(revenue, refused.revenue) && (fin(operating) ? operating : refused.operating) <= revenue;
  if (!fin(revenue) || !fin(operating)) {
    // Half a statement: not the refused amount again, nor a margin over 100% with nothing to back it.
    return !(fin(revenue) && sameAmount(revenue, refused.revenue)) && !(fin(margin) && margin > 100);
  }
  if (operating <= revenue) return true;
  // Another year's own statement may say over 100%, on the terms `revenueFits` sets.
  return revenue > 0 && !sameAmount(revenue, refused.revenue) && (!fin(margin) || sameAmount(margin, (operating / revenue) * 100));
}

/**
 * The facts as the whole report may use them: when the revenue does not fit (`revenueFits`), it goes, with what is
 * worked out from it (its growth, price / sales) and the history rows that repeat it or rest on it (their revenue and
 * margins only). Every tab, sentence and signal then reads the same facts. Profits, EPS, cash flow and the years that
 * hold together stay. Facts with nothing to refuse come back as they are; the input is never changed.
 */
export function reportFacts<T extends StockFacts | null | undefined>(facts: T): T {
  const stored: StockFacts | null | undefined = facts;
  if (!stored?.financials || revenueFits(stored)) return facts;
  const { revenue, operating_income: operating, fiscal_year: period } = stored.financials;
  const refused = { revenue: revenue!, operating: operating! };
  const key = periodKey(period);
  const out: StockFacts = {
    ...stored,
    financials: { ...stored.financials, revenue: null, revenue_growth_yoy_pct: null },
    valuation: stored.valuation ? { ...stored.valuation, price_to_sales: null } : stored.valuation,
    // Newest first: a figure with no period of its own is taken to be the newest row's.
    financial_history: stored.financial_history?.map((row, index) =>
      rowFits(row, refused, key ? periodKey(row.period) === key : index === 0)
        ? row
        : { ...row, revenue: null, gross_margin_pct: null, operating_margin_pct: null, profit_margin_pct: null },
    ),
  };
  return out as T;
}

/** The scorecard's measures worked out from revenue; the job fills them from the same facts when it has no others. */
function restsOnRevenue(label: string): boolean {
  return label === "Operating margin" || label.startsWith("Revenue ");
}

/**
 * The scorecard beside those facts: with the revenue refused, its measures over revenue are not listed, so the pillar
 * rows cannot fall back to them. The stored scores are untouched.
 */
export function reportScorecard(intelPro: StockIntelPro | null, revenueOk: boolean): StockIntelPro | null {
  if (!intelPro?.pillars || revenueOk) return intelPro;
  const { growth, quality } = intelPro.pillars;
  const without = (pillar: StockIntelPillar): StockIntelPillar =>
    pillar?.metrics ? { ...pillar, metrics: pillar.metrics.filter((metric) => !restsOnRevenue(metric.label)) } : pillar;
  return { ...intelPro, pillars: { ...intelPro.pillars, growth: without(growth), quality: without(quality) } };
}

export function keyFigures(input: KeyFigureInput): KeyFigure[] {
  const { facts, latest, yieldPct, balanceSheet, currency } = input;
  const medians = input.medians?.values ?? {};
  const fin0 = facts?.financials;
  const quality = facts?.quality;
  const dividends = facts?.dividends;
  const out: KeyFigure[] = [];

  /** A figure set beside its sector's median, both in the same format. */
  const compared = (key: string, label: string, metric: SectorMetric, value: number, format: (value: number) => string): KeyFigure => {
    const median = medians[metric];
    const verdict = figureVerdict(metric, value, median);
    return { key, label, value: format(value), compare: fin(median) ? `Sector ${format(median)}` : null, sector: median ?? null, verdict, word: verdict ? VERDICT_WORDS[verdict] : null };
  };

  // Revenue that cannot belong with the profits is left out rather than shown beside them, with every margin over it.
  const revenueOk = revenueFits(facts);
  if (fin(fin0?.revenue) && revenueOk) {
    const growth = fin0.revenue_growth_yoy_pct;
    const median = medians.rev_growth;
    const verdict = fin(growth) ? figureVerdict("rev_growth", growth, median) : null;
    out.push({
      key: "revenue",
      label: `Revenue (${fin0.fiscal_year || "TTM"})`,
      value: compactMoney(fin0.revenue, currency),
      compare: fin(growth) ? `${capital(moveWords(growth))}${fin(median) ? `, sector ${moveWords(median)}` : " on last year"}` : null,
      sector: fin(growth) ? (median ?? null) : null,
      verdict,
      word: verdict ? GROWTH_WORDS[verdict] : null,
    });
  }
  if (fin(fin0?.net_income)) {
    // The margin the sector's figure is worked out from (the screener's net_margin); else net income over revenue.
    // With no revenue beside it, the row's margin only counts when it is this same net income's.
    const otherIncome = !fin(fin0.revenue) && fin(latest?.net_income) && !sameAmount(latest.net_income, fin0.net_income);
    const margin = !revenueOk || otherIncome
      ? null
      : fin(latest?.profit_margin_pct)
        ? latest.profit_margin_pct
        : fin(fin0.revenue) && fin0.revenue > 0
          ? (fin0.net_income / fin0.revenue) * 100
          : null;
    const median = medians.net_margin;
    const verdict = fin(margin) ? figureVerdict("net_margin", margin, median) : null;
    out.push({
      key: "net_income",
      label: "Net income",
      value: compactMoney(fin0.net_income, currency),
      compare: fin(margin) ? `Margin ${plainPct(margin)}${fin(median) ? `, sector ${plainPct(median)}` : ""}` : null,
      sector: fin(margin) ? (median ?? null) : null,
      verdict,
      word: verdict ? MARGIN_WORDS[verdict] : null,
    });
  }
  if (revenueOk && !balanceSheet && fin(latest?.gross_margin_pct)) out.push(compared("gross_margin", "Gross margin", "gross_margin", latest.gross_margin_pct, (v) => plainPct(v)));
  if (revenueOk && fin(latest?.operating_margin_pct)) out.push(compared("op_margin", "Operating margin", "op_margin", latest.operating_margin_pct, (v) => plainPct(v)));
  // A negative debt to equity is negative equity: return on equity and the debt figure then compare nothing.
  const negativeEquity = fin(quality?.debt_to_equity) && quality.debt_to_equity < 0;
  if (fin(quality?.roe_pct)) {
    const figure = compared("roe", "Return on equity", "roe", quality.roe_pct, (v) => plainPct(v));
    out.push(negativeEquity ? { ...figure, compare: null, sector: null, verdict: null, word: null } : figure);
  }
  if (fin(quality?.roic_pct)) out.push(compared("roic", "Return on capital", "roic", quality.roic_pct, (v) => plainPct(v)));
  // A bank's debt to equity is the leverage it is built on, and it has no current ratio: both read as alarms that are not.
  if (!balanceSheet && fin(quality?.debt_to_equity)) {
    const figure = compared("debt_equity", "Debt to equity", "debt_equity", quality.debt_to_equity, ratio);
    out.push(negativeEquity ? { ...figure, compare: null, sector: null, verdict: null, word: null } : figure);
  }
  if (!balanceSheet && fin(quality?.current_ratio)) out.push(compared("current_ratio", "Current ratio", "current_ratio", quality.current_ratio, ratio));
  if (fin(yieldPct) && yieldPct > 0) out.push(compared("div_yield", "Dividend yield", "div_yield", yieldPct, (v) => plainPct(v, 2)));
  if (balanceSheet && fin(dividends?.payout_ratio_pct) && dividends.payout_ratio_pct > 0) {
    out.push(compared("payout", "Payout ratio", "payout", dividends.payout_ratio_pct, (v) => plainPct(v)));
  }
  if (fin(dividends?.buyback_yield_pct)) out.push(compared("buyback_yield", "Buyback yield", "buyback_yield", dividends.buyback_yield_pct, (v) => plainPct(v, 2)));

  // Bare figures (no line under them) last, each part in its own order: revenue and net income stay first whenever
  // they carry their growth or margin.
  return [...out.filter((figure) => figure.compare != null), ...out.filter((figure) => figure.compare == null)];
}

/**
 * Columns from md up: three or four, whichever leaves fewer empty slots in the last row (four on a tie), so ten
 * figures are 4·4·2, nine are 3·3·3 and six are 3·3. Fewer than four fill one row.
 */
export function keyFigureColumns(count: number): 2 | 3 | 4 {
  if (count <= 2) return 2;
  if (count === 3) return 3;
  const emptyFour = (4 - (count % 4)) % 4;
  const emptyThree = (3 - (count % 3)) % 3;
  return emptyThree < emptyFour ? 3 : 4;
}
