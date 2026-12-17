import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The kit's index also carries the page shell (next/font, the signed-in header), which these rows never draw.
vi.mock("@/components/oa/font", () => ({ interTight: { className: "", variable: "" } }));
vi.mock("@/components/oa/oa-site-header", () => ({ OaSiteHeader: () => null }));
vi.mock("@/components/oa/place-nav", () => ({ PageIcon: () => null, PlaceTrail: () => null }));

import type { CompanyGroup } from "@/lib/wire-companies";
import type { StockBuzz } from "@/lib/wire-read";
import type { WireFilters, WireItem } from "@/lib/wire-shared";

import { CompanyFeed } from "./company-feed";
import { TalkedAbout } from "./news-read";
import { TickerStrip, WireStream } from "./wire-view";

// Components written for Next's automatic JSX runtime expect React in scope under vitest.
(globalThis as { React?: typeof React }).React = React;

const filters: WireFilters = { topic: null, ticker: null, theme: null, mine: false, q: "", limit: 80 };
const item: WireItem = {
  id: "s1",
  title: "Oracle raises its cloud forecast",
  url: "https://example.com/s1",
  source: "Reuters",
  sourceKind: "publisher",
  publishedAt: "2026-12-16T15:00:00Z",
  excerpt: "",
  excerptOrigin: "",
  tickers: ["ORCL"],
  tone: null,
  topics: [],
};
const POSITIVE = { positive: 6, negative: 1, neutral: 1 };
const NONE = { positive: 0, negative: 0, neutral: 0 };

const buzz = (patch: Partial<StockBuzz> = {}): StockBuzz => ({
  ticker: "ORCL",
  name: "Oracle",
  price: 326.49,
  pct: -0.4,
  priceDay: "yesterday",
  count: 8,
  prevCount: 0,
  share: 10,
  tones: POSITIVE,
  lead: item,
  score: 5,
  latestAt: item.publishedAt,
  ...patch,
});
const company = (patch: Partial<CompanyGroup> = {}): CompanyGroup => ({
  ticker: "ORCL",
  name: "Oracle",
  price: 326.49,
  pct: -0.4,
  priceDay: "yesterday",
  count: 8,
  items: [item],
  latestAt: item.publishedAt,
  mine: false,
  tones: POSITIVE,
  ...patch,
});

const talked = (...rows: StockBuzz[]) => renderToStaticMarkup(<TalkedAbout rows={rows} filters={filters} />);
const feed = (...groups: CompanyGroup[]) => renderToStaticMarkup(<CompanyFeed groups={groups} filters={filters} shown={16} canShowMore={false} signedIn={false} />);

/** The class of the element whose whole text is `text`. */
const classOf = (html: string, text: string) => {
  const at = html.indexOf(`>${text}<`);
  expect(at, `"${text}" is on the page`).toBeGreaterThan(-1);
  return /class="([^"]*)"/.exec(html.slice(html.lastIndexOf("<", at), at))?.[1] ?? "";
};
const times = (html: string, text: string) => html.split(text).length - 1;

describe.each([
  ["Most talked about", (patch: object = {}) => talked(buzz(patch))],
  ["the company card", (patch: object = {}) => feed(company(patch))],
])("a stock in the news: %s", (_name, render) => {
  it("colours the sentiment and leaves a move the other way in neutral ink", () => {
    const html = render();
    expect(classOf(html, "75% positive")).toContain("text-signal-bullish");
    expect(classOf(html, "−0.4%")).not.toContain("signal");
    expect(html).not.toContain("text-signal-bearish");
  });

  it("reads stock, sentiment, price, move, day, headline, each said once", () => {
    const html = render();
    const order = [">ORCL<", ">75% positive<", ">$326.49<", ">−0.4%<", ">yesterday<", ">Oracle raises its cloud forecast<"].map((text) => html.indexOf(text));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(times(html, ">yesterday<")).toBe(1);
    expect(html).toContain("6 positive, 1 negative, 1 neutral of 8 stories");
  });

  it("adds nothing for what is missing", () => {
    const today = render({ priceDay: null });
    expect(today).not.toContain("yesterday");
    // With no day of its own, the move goes under the price.
    expect(today).toContain("flex-col items-end");
    expect(render()).not.toContain("flex-col items-end");
    const bare = render({ price: null, pct: null, priceDay: null });
    expect(bare).not.toMatch(/\$|n\/a|NaN/);
    expect(bare).toContain(">75% positive<");
    // A move with no price is kept, and one that rounds to nothing has no sign.
    expect(render({ price: null, pct: 2.31, priceDay: null })).toContain(">+2.3%<");
    expect(render({ pct: -0.04 })).toContain(">0.0%<");
  });

  it("says no tone when no story has one", () => {
    const html = render({ tones: NONE });
    expect(html).not.toContain("No clear lean");
    expect(html).not.toContain("Too few to say");
    expect(html).toContain(">$326.49<");
  });
});

const NEGATIVE = { positive: 0, negative: 7, neutral: 1 };
type Row = { ticker: string; tones: typeof NONE; priceDay?: string | null; price?: number | null; pct?: number | null };
const run = (prefix: string, count: number, tones: typeof NONE): Row[] => Array.from({ length: count }, (_, index) => ({ ticker: `${prefix}${index}`, tones }));

describe.each([
  ["Most talked about", (rows: Row[]) => talked(...rows.map(buzz))],
  ["the company cards", (rows: Row[]) => feed(...rows.map(company))],
])("the day of a section's prices: %s", (_name, render) => {
  it("says a common day once per group heading, never on a row", () => {
    const html = render([...run("G", 6, POSITIVE), ...run("B", 6, NEGATIVE)]);
    expect(html).not.toContain(">yesterday<");
    expect(times(html, ">Prices · yesterday<")).toBe(2);
    // Side by side, only the right heading shows it; the left keeps it for screen readers.
    expect(times(html, "md:sr-only")).toBe(1);
    expect(classOf(html, "Prices · yesterday")).toContain("md:sr-only");
  });

  it("dates the unread group on its own heading, and leaves an empty side without a label", () => {
    const html = render([...run("G", 4, POSITIVE), ...run("U", 2, NONE)]);
    expect(html).not.toContain(">yesterday<");
    expect(html).toMatch(/No read yet<\/span><span[^>]*>2<\/span><span[^>]*>Prices · yesterday</);
    expect(html).toMatch(/None today<\/span><\/h3>/);
    expect(times(html, ">Prices · yesterday<")).toBe(2);
    expect(html).not.toContain("md:sr-only");
  });

  it.each([
    ["a folded row", "G", POSITIVE],
    ["an unread row", "U", NONE],
  ])("keeps every row's day when %s has another one", (_where, prefix, tones) => {
    const rows = [...run("A", 6, POSITIVE), ...run("B", 6, NEGATIVE)];
    const other = render([...rows, { ticker: `${prefix}9`, tones, priceDay: "Dec 12" }]);
    expect(other).not.toContain("Prices ·");
    expect(times(other, ">yesterday<")).toBe(12);
    expect(times(other, ">Dec 12<")).toBe(1);
    // Today's price, or one of unknown date, has no day to share.
    const undated = render([...rows, { ticker: `${prefix}9`, tones, priceDay: null }]);
    expect(undated).not.toContain("Prices ·");
    expect(times(undated, ">yesterday<")).toBe(12);
  });

  it("ignores a row with no quote, and needs two quotes to share a day", () => {
    const bare: Row = { ticker: "BARE", tones: POSITIVE, price: null, pct: null, priceDay: null };
    expect(render([...run("G", 2, POSITIVE), bare])).toContain(">Prices · yesterday<");
    const one = render([...run("G", 1, POSITIVE), bare]);
    expect(one).not.toContain("Prices ·");
    expect(times(one, ">yesterday<")).toBe(1);
  });

  it("keeps the days on the rows when nothing is read yet, as there is no heading", () => {
    const html = render(run("U", 3, NONE));
    expect(html).not.toContain("Prices ·");
    expect(times(html, ">yesterday<")).toBe(3);
  });
});

describe("links and rank", () => {
  it("keeps each row's overall rank and its link to the stock's stories", () => {
    const html = talked(buzz(), buzz({ ticker: "NKE", name: "Nike", tones: { positive: 0, negative: 7, neutral: 1 } }));
    expect(html).toContain('<li value="1"');
    expect(html).toContain('<li value="2"');
    expect(html).toContain('href="/news?ticker=NKE"');
  });

  it("keeps the card's link to every story, the stock's link and the headline's link", () => {
    const html = feed(company());
    expect(html).toContain('aria-label="All 8 stories about Oracle"');
    expect(html).toContain('href="/stock/ORCL"');
    expect(html).toContain('href="https://example.com/s1"');
  });
});

describe("TickerStrip", () => {
  const strip = (patch: Partial<React.ComponentProps<typeof TickerStrip>> = {}) =>
    renderToStaticMarkup(
      <TickerStrip ticker="ORCL" quote={{ pct: -0.4, name: "Oracle" }} count={12} tones={POSITIVE} toneStories={8} filters={{ ...filters, ticker: "ORCL" }} {...patch} />,
    );

  it("colours the sentiment only, and keeps the move's two decimals without claiming its day", () => {
    const html = strip();
    expect(classOf(html, "75% positive")).toContain("text-signal-bullish");
    expect(html).not.toContain("text-signal-bearish");
    expect(html).toContain(">−0.40%<");
    expect(html).toContain(">day move<");
    expect(html).toContain(">latest 24h<");
    expect(html).not.toContain("today");
  });

  it("drops the labels with the figures they explain", () => {
    expect(strip({ quote: undefined, tones: undefined })).not.toMatch(/day move|latest 24h/);
    expect(strip({ tones: NONE })).not.toMatch(/latest 24h|Too few to say|No clear lean/);
  });

  it("shows the price, the move and the quote's own day", () => {
    const html = strip({ quote: { name: "Oracle", price: 326.49, pct: -0.4, priceDay: "yesterday" } });
    const order = [">75% positive<", ">$326.49<", ">−0.40%<", ">yesterday<"].map((text) => html.indexOf(text));
    expect(order.every((at) => at > -1)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(html).not.toContain("day move");
  });

  it("puts no day on a current price", () => {
    const html = strip({ quote: { name: "Oracle", price: 326.49, pct: -0.4, priceDay: null } });
    expect(html).toContain(">$326.49<");
    expect(html).toContain(">−0.40%<");
    expect(html).not.toMatch(/day move|yesterday|today/);
  });

  it.each([
    ["75% neutral", { positive: 1, negative: 1, neutral: 6 }],
    ["Mixed", { positive: 3, negative: 3, neutral: 2 }],
  ])("says %s as the list does, in neutral ink", (word, tones) => {
    const html = strip({ tones });
    expect(classOf(html, word)).toContain("text-oa-muted-fg");
    expect(html).not.toContain("text-signal");
    expect(html).toContain(">latest 24h<");
  });
});

describe("WireStream tickers", () => {
  const quotes = { ORCL: { pct: -0.4, name: "Oracle" }, NKE: { pct: 1.2, name: "Nike" }, AMD: { pct: -2, name: "AMD" } };
  const stream = (tickers: string[], ticker: string | null) =>
    renderToStaticMarkup(
      <WireStream days={[{ day: "2026-12-16", label: "Wednesday", items: [{ ...item, tickers }] }]} quotes={quotes} filters={{ ...filters, ticker }} shown={1} total={1} />,
    );

  it("leaves the selected stock out of its own rows, before the cut and the rest count", () => {
    const html = stream(["NKE", "AMD", "ORCL", "MSFT", "META", "TSLA"], "ORCL");
    expect(html).not.toContain(">ORCL<");
    expect(html).not.toContain("−0.4%");
    for (const other of ["NKE", "AMD", "MSFT"]) expect(classOf(html, other)).toContain("text-oa-muted-fg");
    expect(html).toContain('href="/news?ticker=NKE"');
    expect(html).toContain(">+1.2%<");
    expect(html).not.toContain(">META<");
    expect(html).toContain(">+2<");
    // Three others fit, so there is no rest to count.
    expect(stream(["ORCL", "NKE", "AMD", "MSFT"], "ORCL")).not.toContain(">+1<");
    // A headline on the selected stock alone keeps its story link.
    expect(stream(["ORCL"], "ORCL")).toContain('href="https://example.com/s1"');
  });

  it("keeps every stock when none is selected, with signed moves in neutral ink", () => {
    const html = stream(["ORCL", "NKE", "AMD", "MSFT"], null);
    expect(classOf(html, "ORCL")).toContain("text-oa-fg");
    expect(html).toContain(">−0.4%<");
    expect(html).toContain(">−2.0%<");
    expect(html).toContain(">+1<");
    expect(html).not.toContain("text-signal");
  });
});
