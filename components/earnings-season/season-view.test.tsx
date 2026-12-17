import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The kit's index also carries the page shell (next/font, the signed-in header), which these rows never draw.
vi.mock("@/components/oa/font", () => ({ interTight: { className: "", variable: "" } }));
vi.mock("@/components/oa/oa-site-header", () => ({ OaSiteHeader: () => null }));
vi.mock("@/components/oa/place-nav", () => ({ PageIcon: () => null, PlaceTrail: () => null }));

import { buildSeason, type PastReport } from "@/lib/earnings-season";
import type { ResultSummary } from "@/lib/results/types";

import { SeasonView } from "./season-view";

// Components written for Next's automatic JSX runtime expect React in scope under vitest.
(globalThis as { React?: typeof React }).React = React;

const TODAY = "2026-12-17";

const past = (date: string, move: number | null, patch: Partial<PastReport> = {}): PastReport => ({
  date,
  session: "amc",
  from: "calendar",
  epsEstimate: 1,
  epsActual: 1.18,
  result: "beat",
  surprisePct: 18,
  move,
  basis: move === null ? null : "1d",
  ...patch,
});

const result = (reportDate: string, fact: string): ResultSummary => ({ ticker: "AAA", reportDate, tone: "up", fact, sentence: "The full read.", call: null });

/** The history cell's markup: the moves and the result line, before the usual-move column. */
function cell(reports: PastReport[], summary?: ResultSummary): string {
  const season = buildSeason(
    [
      {
        ticker: "AAA",
        name: "Triple A",
        kind: "holding",
        value: 100,
        fund: false,
        history: { past: reports, next: { date: "2027-01-12", session: "amc", epsEstimate: 1, reported: false, result: null }, typicalDayPct: 2 },
      },
    ],
    TODAY,
  );
  const html = renderToStaticMarkup(<SeasonView season={season} source="" missing={[]} results={summary ? { AAA: summary } : {}} />);
  const from = html.indexOf('<span class="min-w-0 max-sm:order-4">');
  const to = html.indexOf('<span class="text-right max-sm:order-5">');
  expect(from).toBeGreaterThan(-1);
  expect(to).toBeGreaterThan(from);
  return html.slice(from, to);
}

const words = (html: string) => html.replace(/<[^>]+>/g, "");
const colours = (html: string) => html.match(/text-signal-(?:bullish|bearish)/g) ?? [];

describe("a report row's history", () => {
  it("leads with a result newer than any measured move, over smaller dated moves", () => {
    const html = cell([past("2026-09-16", -5.2), past("2026-06-17", 3.1)], result("2026-12-16", "Beat by 18%, up 25% today"));
    expect(words(html)).toContain("Yesterday: Beat by 18%, up 25% today");
    expect(words(html)).toContain("Sep 16−5.2%");
    expect(html.indexOf("Beat by 18%")).toBeLessThan(html.indexOf("After earlier reports"));
    // The result, then each older move by its own sign.
    expect(colours(html)).toEqual(["text-signal-bullish", "text-signal-bearish", "text-signal-bullish"]);
  });

  it("leads with the result when its own report is listed but not measured yet", () => {
    const html = cell([past("2026-12-16", null), past("2026-09-16", -5.2)], result("2026-12-16", "Beat by 18%, up 12% before the open"));
    expect(words(html)).toContain("Yesterday: Beat by 18%, up 12% before the open");
    expect(words(html)).toContain("Sep 16−5.2%");
    expect(colours(html)).toEqual(["text-signal-bullish", "text-signal-bearish"]);
  });

  it("shows the result alone when there are no earlier moves", () => {
    const html = cell([], result("2026-12-16", "Beat by 18%, up 25% today"));
    expect(words(html)).toBe("Yesterday: Beat by 18%, up 25% today");
  });

  it("says the same report's move once, with the result quiet under it", () => {
    const html = cell([past("2026-12-15", 25.3), past("2026-09-16", -5.2)], result("2026-12-15", "Beat by 18%, up 25% yesterday"));
    expect(words(html)).toContain("Dec 15+25.3%");
    expect(words(html)).toContain("Beat by 18%");
    expect(words(html)).not.toContain("up 25%");
    expect(colours(html)).toEqual(["text-signal-bullish", "text-signal-bearish"]);
  });

  it("keeps the two-day window when it drops the repeated move", () => {
    const html = cell([past("2026-12-14", -3.2, { session: "unknown", basis: "2d" })], result("2026-12-14", "Beat by 18%, down 3.2% over two days"));
    expect(words(html)).toContain("−3.2%over two days");
    expect(words(html)).not.toContain("down 3.2%");
  });

  it("keeps a move that is another figure or another window", () => {
    const report = [past("2026-12-15", 25.3)];
    expect(words(cell(report, result("2026-12-15", "Beat by 18%, up 21% yesterday")))).toContain("Beat by 18%, up 21% yesterday");
    expect(words(cell(report, result("2026-12-15", "Beat by 18%, up 25% before the open")))).toContain("up 25% before the open");
    expect(words(cell(report, result("2026-12-15", "Beat by 18%, up 25% over two days")))).toContain("up 25% over two days");
  });

  it("keeps an older result's own day and move under the newer report", () => {
    const html = cell([past("2026-12-15", 4.1), past("2026-12-08", 25.3)], result("2026-12-08", "Beat by 18%, up 25% on Dec 9"));
    expect(words(html)).toContain("Dec 8: Beat by 18%, up 25% on Dec 9");
  });

  it("gives a move that rounds to 0.0% no colour", () => {
    const html = cell([past("2026-12-01", -0.04, { result: null })]);
    expect(words(html)).toContain("0.0%");
    expect(colours(html)).toEqual([]);
  });
});
