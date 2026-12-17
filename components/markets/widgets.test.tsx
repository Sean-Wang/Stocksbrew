import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { MarketsOverviewTile } from "@/lib/markets-shared";

import { MarketTickerStrip } from "./widgets";

// Shared components written for Next's automatic JSX runtime expect React in scope under vitest.
(globalThis as { React?: typeof React }).React = React;

const tile = (id: string, changeLabel: string, overrides: Partial<MarketsOverviewTile> = {}): MarketsOverviewTile => ({
  id,
  class: "index",
  name: id,
  symbol: id,
  level: "100",
  change: "+1.00%",
  changeLabel,
  tone: "up",
  spark: [],
  href: `/markets/index/${id}`,
  source_name: "Yahoo",
  as_of: "2026-12-18T21:00:00Z",
  ...overrides,
});

const strip = (tiles: MarketsOverviewTile[]) => renderToStaticMarkup(<MarketTickerStrip tiles={tiles} />);
/** The line under the tiles, or null. */
const note = (html: string) => /<p aria-hidden="true"[^>]*>([^<]*)<\/p>/.exec(html)?.[1]?.replace("&#x27;", "'") ?? null;
/** The windows printed on the tiles themselves. */
const own = (html: string) => [...html.matchAll(/font-normal text-oa-muted-fg">([^<]*)</g)].map((match) => match[1]);

describe("MarketTickerStrip", () => {
  it("says the last session once at a weekend, and the coin's own window on its tile", () => {
    const html = strip([tile("sp500", "last session"), tile("gold", "last session"), tile("btc", "24h", { as_of: "2026-12-19T15:00:00Z" })]);
    expect(note(html)).toBe("Last session");
    expect(own(html)).toEqual(["24h"]);
  });

  it("says nothing more on a trading day", () => {
    const html = strip([tile("sp500", "today"), tile("gold", "today"), tile("btc", "24h")]);
    expect(note(html)).toBeNull();
    expect(own(html)).toEqual(["24h"]);
  });

  it("goes by what most tiles share, and names the others", () => {
    const html = strip([tile("us10y", "last session"), tile("gold", "today"), tile("wti", "today")]);
    expect(note(html)).toBeNull();
    expect(own(html)).toEqual(["last session"]);
  });

  it("does not call sessions on different days one session", () => {
    expect(note(strip([tile("sp500", "last session"), tile("us10y", "last session", { as_of: "2026-12-17T20:30:00Z" })]))).toBe("Each market's last session");
  });

  it("says 24 hours when only coins show, and no window for a tile with no change", () => {
    expect(note(strip([tile("btc", "24h")]))).toBe("Past 24 hours");
    const html = strip([tile("sp500", "last session", { change: null }), tile("gold", "today")]);
    expect(note(html)).toBeNull();
    expect(own(html)).toEqual([]);
  });
});
