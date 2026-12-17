import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The lock cards bring sign-in and checkout, which this tab never draws.
vi.mock("@/components/oa/gate", () => ({ UnlockCard: () => null }));
vi.mock("./tab-lock", () => ({ LockedRows: () => null, TabLock: () => null }));

import { ValuationSection } from "./sections";
import type { SectionData } from "./types";

// Components written for Next's automatic JSX runtime expect React in scope under vitest.
(globalThis as { React?: typeof React }).React = React;

/** The Valuation tab for a stock at `price` with a middle target, on 24 times earnings; its rivals are on 20 when `rivals`. */
function tab(price: unknown, target: unknown, rivals = true): string {
  const data = {
    stock: { ticker: "AAA", name: "Triple A", price, sector: "Technology", industry: "Software" },
    currency: "$",
    nowIso: "2026-12-17T15:00:00Z",
    facts: { analyst_trend: { target: { low: 80, median: target, high: 150 } } },
    fundamentals: { pe_ttm: 24 },
    intelPro: null,
    multiple: null,
    sectorPe: null,
    peers: rivals ? ["BBB", "CCC"].map((ticker) => ({ ticker, pe_ttm: 20 })) : [],
  } as unknown as SectionData;
  return renderToStaticMarkup(<ValuationSection data={data} />);
}

const words = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");

describe("the Valuation tab's target", () => {
  it("says the gap once, in the targets panel, and keeps the rivals verdict on top", () => {
    const text = words(tab(100, 121));
    expect(text).toContain("Priced a bit above its rivals");
    expect(text).toContain("+21% to the middle target");
    expect(text).not.toMatch(/analysts see/i);
  });

  it("has no opening line when there is nothing to say about rivals", () => {
    const html = tab(100, 121, false);
    expect(html).toContain('<header class="">');
    expect(words(html)).toContain("+21% to the middle target");
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY, null])("shows the target without a gap at a price of %s", (price) => {
    const text = words(tab(price, 121));
    expect(text).toContain("Middle target $121");
    expect(text).not.toContain("to the middle target");
    expect(text).not.toMatch(/NaN|Infinity|Price \$/);
  });

  it.each([0, -5, Number.NaN, Number.POSITIVE_INFINITY])("draws no targets panel for a target of %s", (target) => {
    const text = words(tab(100, target));
    expect(text).not.toMatch(/middle target|NaN|Infinity/i);
    expect(text).toContain("Priced a bit above its rivals");
  });
});
