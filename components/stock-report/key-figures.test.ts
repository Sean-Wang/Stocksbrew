import { describe, expect, it } from "vitest";

import { allSectorMedians, figureVerdict } from "@/lib/sector-medians-shared";
import type { StockFacts } from "@/lib/stock";
import { cashFlowReading, growthReading } from "@/lib/stock-readings";
import { buildStockSignals } from "@/lib/stock-signals";

import { keyFigureColumns, keyFigures, reportFacts, reportScorecard, revenueFits } from "./key-figures";
import { pillarCandidates } from "./pillar-rows";
import { stockSignalsInput } from "./signals-input";
import { NO_EXTRAS } from "./section-data";
import type { ReportData, SectionData } from "./types";

describe("figureVerdict", () => {
  it("reads higher as better for margins and lower as better for debt", () => {
    expect(figureVerdict("gross_margin", 42, 31)).toBe("better");
    expect(figureVerdict("gross_margin", 20, 31)).toBe("worse");
    expect(figureVerdict("debt_equity", 0.4, 1.2)).toBe("better");
    expect(figureVerdict("debt_equity", 2.5, 1.2)).toBe("worse");
  });

  it("calls a gap within 10% of the median about the same", () => {
    expect(figureVerdict("roe", 21.9, 20)).toBe("same");
    expect(figureVerdict("roe", 18.1, 20)).toBe("same");
    expect(figureVerdict("roe", 22.5, 20)).toBe("better");
    expect(figureVerdict("current_ratio", 1.08, 1.0)).toBe("same");
    expect(figureVerdict("current_ratio", 1.2, 1.0)).toBe("better");
  });

  it("does not call a small gap better or worse because the median sits near zero", () => {
    expect(figureVerdict("rev_growth", 1.4, 1.0)).toBe("same");
    expect(figureVerdict("rev_growth", -0.5, 0.3)).toBe("same");
    expect(figureVerdict("rev_growth", -3, 0.3)).toBe("worse");
    expect(figureVerdict("buyback_yield", 0.15, 0.05)).toBe("same");
    expect(figureVerdict("rev_growth", -8, -4)).toBe("worse");
    expect(figureVerdict("debt_equity", 0.12, 0.1)).toBe("same");
  });

  it("gives no verdict without both figures or for a metric with no better side", () => {
    expect(figureVerdict("roe", 20, null)).toBeNull();
    expect(figureVerdict("roe", undefined, 20)).toBeNull();
    expect(figureVerdict("roe", Number.NaN, 20)).toBeNull();
    expect(figureVerdict("payout", 30, 50)).toBeNull();
  });
});

describe("allSectorMedians", () => {
  const row = (symbol: string, sector: string, extra: Record<string, number>, industry = "") => ({ symbol, sector, industry, ...extra });

  it("takes the middle of at least five stocks per sector and metric, and files each stock under its sector", () => {
    const rows = [1, 2, 3, 4, 5, 6].map((value) => row(`I${value}`, "Industrials", { roe: value * 10 }));
    rows.push(row("NEE", "Utilities", { roe: 5 }));
    const out = allSectorMedians(rows);
    expect(out.bySector.industrials).toEqual({ sector: "Industrials", values: { roe: 35 } });
    // One utility is not a sector median.
    expect(out.bySector.utilities).toBeUndefined();
    expect(out.symbolSector.I3).toBe("industrials");
  });

  it("leaves out negative equity, zero yields, missing sectors and banks' debt", () => {
    const rows = [
      ...[0.5, 0.8, 1.0, 1.4, 2.0].map((debt_equity, index) => row(`S${index}`, "Consumer Staples", { debt_equity, div_yield: 0, roe: 20 })),
      row("NEG", "Consumer Staples", { debt_equity: -4, roe: 900 }),
      { symbol: "X", sector: "", roe: 99 },
    ];
    const out = allSectorMedians(rows);
    expect(out.bySector["consumer-staples"]?.values.debt_equity).toBe(1);
    expect(out.bySector["consumer-staples"]?.values.roe).toBe(20);
    expect(out.bySector["consumer-staples"]?.values.div_yield).toBeUndefined();
    expect(Object.keys(out.bySector)).toEqual(["consumer-staples"]);
    const banks = allSectorMedians([1, 2, 3, 4, 5].map((value) => row(`B${value}`, "Financials", { debt_equity: value, roe: value }, "Banks - Regional")));
    expect(banks.bySector.financials?.values.debt_equity).toBeUndefined();
    expect(banks.bySector.financials?.values.roe).toBe(3);
  });
});

describe("keyFigures", () => {
  const facts = {
    financials: { fiscal_year: "FY2025", revenue: 61.6e9, revenue_growth_yoy_pct: 6.1, net_income: 3.5e9 },
    quality: { roe_pct: 25, roic_pct: 9, debt_to_equity: 1.3, current_ratio: 0.4 },
    dividends: { buyback_yield_pct: 0 },
  } as StockFacts;
  const latest = { period: "FY2025", gross_margin_pct: 30, operating_margin_pct: 10, profit_margin_pct: 5.7 };

  it("sets each figure against its sector and words revenue and net income by growth and margin", () => {
    const figures = keyFigures({
      facts,
      latest,
      yieldPct: 1.1,
      balanceSheet: false,
      currency: "$",
      medians: { sector: "Industrials", values: { rev_growth: 4.2, net_margin: 8.1, gross_margin: 31, roe: 14, debt_equity: 0.6, div_yield: 2 } },
    });
    const byKey = Object.fromEntries(figures.map((figure) => [figure.key, figure]));
    expect(byKey.revenue).toMatchObject({ value: "$61.6B", compare: "Up 6.1%, sector up 4.2%", verdict: "better", word: "Grows faster" });
    expect(byKey.net_income).toMatchObject({ value: "$3.5B", compare: "Margin 5.7%, sector 8.1%", verdict: "worse", word: "Thinner margin" });
    expect(byKey.gross_margin).toMatchObject({ compare: "Sector 31.0%", verdict: "same", word: "About the same" });
    expect(byKey.debt_equity).toMatchObject({ value: "1.30", compare: "Sector 0.60", verdict: "worse" });
    expect(byKey.div_yield).toMatchObject({ value: "1.10%", compare: "Sector 2.00%", verdict: "worse" });
    // No sector figure: plain, and after every compared one.
    expect(byKey.current_ratio).toMatchObject({ compare: null, verdict: null });
    const firstPlain = figures.findIndex((figure) => figure.compare == null);
    expect(figures.slice(firstPlain).every((figure) => figure.compare == null)).toBe(true);
    expect(figures.some((figure) => figure.label.includes("EPS"))).toBe(false);
  });

  it("keeps revenue growth and net margin words without a sector", () => {
    const figures = keyFigures({ facts, latest, yieldPct: null, balanceSheet: false, currency: "$", medians: null });
    expect(figures[0]).toMatchObject({ key: "revenue", compare: "Up 6.1% on last year", verdict: null });
    expect(figures[1]).toMatchObject({ key: "net_income", compare: "Margin 5.7%", verdict: null });
  });

  it("drops a bank's gross margin, debt and current ratio, and judges nothing on negative equity", () => {
    const bank = keyFigures({ facts, latest, yieldPct: null, balanceSheet: true, currency: "$", medians: { sector: "Financials", values: { roe: 10 } } });
    expect(bank.map((figure) => figure.key)).not.toContain("gross_margin");
    expect(bank.map((figure) => figure.key)).not.toContain("debt_equity");
    const negative = keyFigures({
      facts: { ...facts, quality: { ...facts.quality, debt_to_equity: -3 } },
      latest,
      yieldPct: null,
      balanceSheet: false,
      currency: "$",
      medians: { sector: "Industrials", values: { roe: 10, debt_equity: 0.8 } },
    });
    expect(negative.find((figure) => figure.key === "roe")).toMatchObject({ compare: null, verdict: null });
    expect(negative.find((figure) => figure.key === "debt_equity")).toMatchObject({ compare: null, verdict: null });
  });
});

describe("revenue that cannot belong with the profits", () => {
  const figures = (financials: NonNullable<StockFacts["financials"]>, latest?: Parameters<typeof keyFigures>[0]["latest"]) =>
    keyFigures({ facts: { financials } as StockFacts, latest, yieldPct: null, balanceSheet: false, currency: "₹", medians: null });

  it("leaves out the revenue and its margin when the operating profit is larger than it", () => {
    // Reliance's stored facts: profits in rupees, revenue from another source in another unit.
    const out = figures({ revenue: 150_000_000, operating_income: 1_789_490_000_000, net_income: 957_540_000_000 });
    expect(out.map((figure) => figure.key)).toEqual(["net_income"]);
    expect(out[0]).toMatchObject({ value: "₹958B", compare: null, verdict: null });
  });

  it("keeps a net margin over 100%, which a one-off gain can make", () => {
    // A one-off gain below the operating line can take net income past revenue.
    expect(figures({ revenue: 100e6, operating_income: 20e6, net_income: 180e6 }).find((figure) => figure.key === "net_income")?.compare).toBe("Margin 180.0%");
    expect(figures({ revenue: 100e6, net_income: 180e6 }).map((figure) => figure.key).sort()).toEqual(["net_income", "revenue"]);
  });

  type Row = NonNullable<StockFacts["financial_history"]>[number];
  const odd = (history: Row[], period: string | null = "FY 2025") =>
    ({ financials: { fiscal_year: period, revenue: 100, operating_income: 500, net_income: 90 }, financial_history: history }) as StockFacts;

  it("does not take a stored margin as proof of the revenue", () => {
    expect(revenueFits(odd([]))).toBe(false);
    expect(revenueFits(odd([{ period: "FY 2025", operating_margin_pct: 500, profit_margin_pct: 90 }]))).toBe(false);
    // Only the revenue matches: the operating income still has no source beside it.
    expect(revenueFits(odd([{ period: "FY 2025", revenue: 100, operating_margin_pct: 500 }]))).toBe(false);
  });

  it("keeps an operating margin over 100% when the same period's statement has both amounts", () => {
    expect(revenueFits(odd([{ period: "FY2025", revenue: 100, operating_income: 500, operating_margin_pct: 500 }]))).toBe(true);
    expect(revenueFits(odd([{ period: "2025", revenue: 101, operating_income: 498 }]))).toBe(true);
    expect(revenueFits(odd([{ period: "TTM", revenue: 100, operating_income: 500 }], "TTM"))).toBe(true);
  });

  it("refuses another period, another unit, an unknown period and a margin that disagrees", () => {
    expect(revenueFits(odd([{ period: "FY 2024", revenue: 100, operating_income: 500 }]))).toBe(false);
    expect(revenueFits(odd([{ period: "FY 2025", revenue: 100_000, operating_income: 500 }]))).toBe(false);
    expect(revenueFits(odd([{ period: "FY 2025", revenue: 100, operating_income: 500 }], null))).toBe(false);
    expect(revenueFits(odd([{ period: "FY 2025", revenue: 100, operating_income: 500, operating_margin_pct: 20 }]))).toBe(false);
  });

  it("drops the margins over a refused revenue too", () => {
    const row: Row = { period: "FY 2025", gross_margin_pct: 600, operating_margin_pct: 500, profit_margin_pct: 90 };
    const out = keyFigures({ facts: odd([row]), latest: row, yieldPct: null, balanceSheet: false, currency: "$", medians: null });
    expect(out.map((figure) => figure.key)).toEqual(["net_income"]);
    expect(out[0]).toMatchObject({ compare: null, verdict: null });
  });
});

describe("the report's facts when the revenue is refused", () => {
  type Row = NonNullable<StockFacts["financial_history"]>[number];
  const bad = (history: Row[], period: string | null = "FY 2025") =>
    ({
      financials: { fiscal_year: period, revenue: 150, revenue_growth_yoy_pct: 12, operating_income: 1800, net_income: 950, eps_diluted: 7 },
      financial_history: history,
      valuation: { price_to_sales: 90_000, forward_pe: 20 },
      quality: { roe_pct: 9 },
    }) as StockFacts;
  const own: Row = { period: "FY 2025", revenue: 150, net_income: 950, eps_diluted: 7, free_cash_flow: 400, gross_margin_pct: 3000, operating_margin_pct: 1200, profit_margin_pct: 633 };
  const y24: Row = { period: "FY 2024", revenue: 9000, operating_income: 1700, net_income: 900, eps_diluted: 6, operating_margin_pct: 18.9, profit_margin_pct: 10 };
  const y23: Row = { period: "FY 2023", revenue: 8000, operating_income: 1500, net_income: 800, eps_diluted: 5, operating_margin_pct: 18.75, profit_margin_pct: 10 };

  it("takes out the revenue and what rests on it, and nothing else", () => {
    const facts = bad([own, y24, y23]);
    const before = structuredClone(facts);
    const out = reportFacts(facts);
    expect(facts).toEqual(before);
    expect(out.financials).toEqual({ ...facts.financials, revenue: null, revenue_growth_yoy_pct: null });
    expect(out.valuation).toEqual({ price_to_sales: null, forward_pe: 20 });
    expect(out.quality).toBe(facts.quality);
    expect(out.financial_history![0]).toEqual({ ...own, revenue: null, gross_margin_pct: null, operating_margin_pct: null, profit_margin_pct: null });
    // The years that hold together are the same rows.
    expect(out.financial_history![1]).toBe(y24);
    expect(out.financial_history![2]).toBe(y23);
    expect(reportFacts(out)).toBe(out);
  });

  it("returns good facts, a proven margin over 100% and no facts as they came", () => {
    const good = { financials: { fiscal_year: "FY 2025", revenue: 100, operating_income: 20 }, financial_history: [y24] } as StockFacts;
    expect(reportFacts(good)).toBe(good);
    const proven = bad([{ ...own, operating_income: 1800 }]);
    expect(reportFacts(proven)).toBe(proven);
    expect(reportFacts(null)).toBeNull();
  });

  it("judges each history row by its own amounts", () => {
    const kept = (row: Row, period: string | null = "TTM") => reportFacts(bad([{ period: "FY 2030" }, row], period)).financial_history![1]!.revenue != null;
    // The same refused figure under another period's name.
    expect(kept({ period: "FY 2025", revenue: 150 })).toBe(false);
    expect(kept({ period: "FY 2025", revenue: 150, operating_income: 1800 })).toBe(false);
    // Another year's whole statement over 100% stands, unless its own margin disagrees.
    expect(kept({ period: "FY 2022", revenue: 100, operating_income: 130, operating_margin_pct: 130 })).toBe(true);
    expect(kept({ period: "FY 2022", revenue: 100, operating_income: 130, operating_margin_pct: 20 })).toBe(false);
    // A year of about the same sales whose profit fits inside them is its own figure.
    expect(kept({ period: "FY 2022", revenue: 151, operating_income: 20 })).toBe(true);
    // The same period from a source where the profit fits (the revenue in the right unit).
    expect(kept({ period: "2025", revenue: 10_000, operating_income: 1800 }, "FY 2025")).toBe(true);
    expect(kept({ period: "2025", revenue: 160 }, "FY 2025")).toBe(false);
  });

  it("reads revenue with no period as the newest row's", () => {
    const rows = reportFacts(bad([{ period: "2026", gross_margin_pct: 3000 }, { period: "2025", gross_margin_pct: 35 }], null)).financial_history!;
    expect(rows.map((row) => row.gross_margin_pct)).toEqual([null, 35]);
  });

  it("keeps the refused figure out of the sentences, pillar rows, signals and key figures", () => {
    const stored = bad([own, y24, y23]);
    const facts = reportFacts(stored);
    // The years that hold together still say how sales grew; the cash is no longer set against the refused revenue.
    expect(growthReading(stored, "₹")?.statement).toContain("12%");
    expect(growthReading(facts, "₹")?.statement).toBe("Revenue grew 12.5% between FY 2023 and FY 2024, to ₹9,000.");
    expect(cashFlowReading(facts, "₹")?.statement).toBe("It generated ₹400 of free cash flow in FY 2025.");

    const metric = (label: string, value: number) => ({ label, value, benchmark: null, benchmark_label: "", signal: "green", summary: "", score: 90 });
    const scorecard = {
      pillars: {
        growth: { score: 80, metrics: [metric("Revenue CAGR (3Y)", 40), metric("Profit CAGR (3Y)", 11)] },
        quality: { score: 80, metrics: [metric("Operating margin", 1200), metric("ROE", 9)] },
      },
    } as unknown as NonNullable<ReportData["intelPro"]>;
    expect(reportScorecard(scorecard, true)).toBe(scorecard);
    const intelPro = reportScorecard(scorecard, revenueFits(stored));
    expect(scorecard.pillars.quality.metrics).toHaveLength(2);
    const section = { stock: { ticker: "T", price: 1 }, facts, intelPro } as unknown as SectionData;
    expect(pillarCandidates("growth", section, false).map((row) => row.label)).toEqual(["Profit growth, 3-year average"]);
    expect(pillarCandidates("quality", section, false).map((row) => row.label)).toEqual(["Return on equity"]);

    const input = stockSignalsInput({
      data: { stock: { ticker: "T", price: 1 }, market: "US", currency: "₹", facts, fundamentals: null, intelPro, multiple: null } as unknown as ReportData,
      extras: NO_EXTRAS,
      today: "2026-12-17",
      closes: null,
      calendar: [],
    });
    expect(input.ttmRevenueGrowth).toBeNull();
    expect(input.self.revenueGrowth).toBeNull();
    const signals = buildStockSignals(input);
    expect(signals.byId["fin.revenue"]?.eligible).toBe(false);
    expect(signals.byId["fin.net_margin"]?.eligible).toBe(false);
    expect(signals.byId["fin.eps"]?.eligible).toBe(true);

    const latest = facts.financial_history![0];
    expect(keyFigures({ facts, latest, yieldPct: null, balanceSheet: false, currency: "₹", medians: null }).map((figure) => figure.key).sort()).toEqual(["net_income", "roe"]);
    // Another year's margin is not set beside this year's profit.
    expect(keyFigures({ facts, latest: y24, yieldPct: null, balanceSheet: false, currency: "₹", medians: null }).find((figure) => figure.key === "net_income")?.compare).toBeNull();
  });
});

describe("keyFigureColumns", () => {
  it("picks three or four columns, whichever leaves fewer empty slots", () => {
    expect(keyFigureColumns(2)).toBe(2);
    expect(keyFigureColumns(3)).toBe(3);
    expect(keyFigureColumns(5)).toBe(3);
    expect(keyFigureColumns(6)).toBe(3);
    expect(keyFigureColumns(7)).toBe(4);
    expect(keyFigureColumns(8)).toBe(4);
    expect(keyFigureColumns(9)).toBe(3);
    expect(keyFigureColumns(10)).toBe(4);
    expect(keyFigureColumns(11)).toBe(4);
  });
});
