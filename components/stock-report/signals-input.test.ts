import { describe, expect, it } from "vitest";

import { buildStockSignals } from "@/lib/stock-signals";

import { stockSignalsInput } from "./signals-input";
import { NO_EXTRAS } from "./section-data";
import type { ReportData } from "./types";

/** Only what the signals read; the rest of the page's data is not needed here. */
function data(overrides: Partial<ReportData> = {}): ReportData {
  return {
    stock: { ticker: "JPM", sector: "Financial Services", industry: "Banks - Diversified", price: 344, instrument_id: "US_JPM" },
    currency: "$",
    readState: "ready",
    read: null,
    facts: { financials: { revenue_growth_yoy_pct: 14.1 } },
    fundamentals: null,
    intelPro: null,
    multiple: null,
    ...overrides,
  } as unknown as ReportData;
}

const extras = { ...NO_EXTRAS, ownership: { funds: null, insiders: null } };

describe("stockSignalsInput", () => {
  it("takes the latest report that has happened, and leaves out figures it does not have yet", () => {
    const input = stockSignalsInput({
      data: data(),
      extras,
      today: "2026-11-12",
      closes: null,
      calendar: [
        { event_date: "2026-07-14", eps_estimate: 5.4, reported_eps: 6.14 },
        // The newest report has no reported EPS on file yet: it is still the last report, with nothing to judge.
        { event_date: "2026-10-13", eps_estimate: 5.94, reported_eps: null },
        // Not yet: a later report has not happened.
        { event_date: "2026-11-19", eps_estimate: 1 },
      ],
    });
    expect(input.lastReport).toEqual({ date: "2026-10-13", actual: null, estimate: null });
  });

  it("judges a report from today once its EPS is in", () => {
    const input = stockSignalsInput({
      data: data(),
      extras,
      today: "2026-11-12",
      closes: null,
      calendar: [
        { event_date: "2026-08-13", eps_estimate: 1, reported_eps: 1.5 },
        { event_date: "2026-11-12", time: "bmo", eps_estimate: 2, reported_eps: 2.2 },
      ],
    });
    expect(input.lastReport).toEqual({ date: "2026-11-12", actual: 2.2, estimate: 2 });
  });

  it("leaves the earnings signals empty while today's results are not in, never showing last quarter as the latest", () => {
    const spy = [
      { date: "2026-08-13", close: 500 },
      { date: "2026-08-14", close: 505 },
    ];
    const stock = [
      { date: "2026-08-13", close: 100 },
      { date: "2026-08-14", close: 110 },
    ];
    const input = stockSignalsInput({
      data: data(),
      extras,
      today: "2026-11-12",
      closes: { JPM: stock, SPY: spy },
      calendar: [
        { event_date: "2026-08-13", time: "amc", eps_estimate: 1, reported_eps: 1.5 },
        { event_date: "2026-11-12", time: "amc", eps_estimate: 2 },
      ],
    });
    expect(input.lastReport).toEqual({ date: "2026-11-12", actual: null, estimate: null });
    expect(input.reaction).toBeNull();
  });

  it("drops both figures when the stored surprise disagrees with them", () => {
    const input = stockSignalsInput({
      data: data(),
      extras,
      today: "2026-11-12",
      closes: null,
      calendar: [{ event_date: "2026-10-13", estimated_eps: 5.81, eps_estimate: 4.74, reported_eps: 5.75, eps_surprise: 0.15 }],
    });
    expect(input.lastReport).toEqual({ date: "2026-10-13", actual: null, estimate: null });
  });

  describe("the P/E against its sector", () => {
    const scorecard = (...metrics: object[]) => ({ pillars: { valuation: { metrics } } }) as unknown as ReportData["intelPro"];
    const pair = { label: "P/E TTM", value: 60.6, benchmark: 33, benchmark_label: "Sector avg" };
    const multiple = { points: [{ date: "2026-12-16", value: 37 }] } as unknown as ReportData["multiple"];
    const withPe = (pe_ttm: number | null) => ({ pe_ttm }) as ReportData["fundamentals"];
    const input = (overrides: Partial<ReportData> = {}) =>
      stockSignalsInput({
        data: data({ market: "US", intelPro: scorecard(pair), fundamentals: withPe(38.6), sectorPe: 29.7, multiple, ...overrides }),
        extras,
        today: "2026-12-17",
        closes: null,
        calendar: [],
      });
    const eligible = (value: ReturnType<typeof input>) => buildStockSignals(value).byId["val.pe_sector"]?.eligible;

    it("compares today's P/E with the current sector median, never the scorecard's older pair", () => {
      expect(input()).toMatchObject({ pe: 38.6, sectorPe: 29.7, self: { pe: 38.6 } });
      expect(buildStockSignals(input()).byId["val.pe_sector"]).toMatchObject({ eligible: true, verdict: "watch", value: expect.closeTo(29.97, 1) });
    });

    it.each([
      ["no scorecard on this plan", null],
      ["no valuation metrics", { pillars: {} } as unknown as ReportData["intelPro"]],
      ["no trailing P/E metric", scorecard({ ...pair, label: "Forward P/E" })],
      ["no sector figure", scorecard({ ...pair, benchmark: null })],
      ["a benchmark that is not the sector's", scorecard({ ...pair, benchmark_label: "5Y avg" })],
      ["a loss in the scorecard", scorecard({ ...pair, value: -12 })],
      ["a sector figure that is not positive", scorecard({ ...pair, benchmark: 0 })],
    ])("leaves the sector out with %s, and keeps the stock's own P/E", (_, intelPro) => {
      const value = input({ intelPro });
      expect(value).toMatchObject({ pe: 38.6, sectorPe: null, self: { pe: 38.6 }, peHistory: { points: [{ date: "2026-12-16", value: 37 }] } });
      expect(eligible(value)).toBe(false);
    });

    it("does not fall back on the scorecard when a current figure is missing", () => {
      for (const sectorPe of [null, undefined, 0]) {
        const value = input({ sectorPe });
        expect(value).toMatchObject({ pe: 38.6, sectorPe: null });
        expect(eligible(value)).toBe(false);
      }
      for (const pe of [null, -4]) {
        const value = input({ fundamentals: withPe(pe) });
        expect(value).toMatchObject({ pe: null, self: { pe: null } });
        expect(eligible(value)).toBe(false);
      }
    });

    it("never sets an Indian stock against the US median", () => {
      const value = input({ market: "IN" });
      expect(value).toMatchObject({ pe: 38.6, sectorPe: null });
      expect(eligible(value)).toBe(false);
    });
  });

  it("passes the stock's currency, the twelve-month revenue growth and the bank flag", () => {
    const input = stockSignalsInput({ data: data({ currency: "₹" }), extras, today: "2026-11-12", closes: null, calendar: [] });
    expect(input.currency).toBe("₹");
    expect(input.ttmRevenueGrowth).toBe(14.1);
    expect(input.bank).toBe(true);
  });
});
