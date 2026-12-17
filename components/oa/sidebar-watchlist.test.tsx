import * as React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { WatchRow } from "./sidebar-watch-rows";

const { getLandingUserContext, getLatestPriceQuotes } = vi.hoisted(() => ({
  getLandingUserContext: vi.fn(),
  getLatestPriceQuotes: vi.fn(),
}));
vi.mock("@/components/landing-data", () => ({ getLandingUserContext }));
vi.mock("@/lib/firestore", () => ({ getLatestPriceQuotes }));
vi.mock("./sidebar-watch-rows", () => ({ SidebarWatchRows: () => null }));
vi.mock("@/components/oa/sidebar-watch-rows", () => ({ SidebarWatchRows: () => null }));

import { SidebarWatchlist } from "./sidebar-watchlist";

// The component is written for Next's automatic JSX runtime; under vitest it expects React in scope.
(globalThis as { React?: typeof React }).React = React;

type Doc = { ticker?: string; captured_at?: unknown; quote?: { day_change_pct?: unknown } };

/** The rows at `now` for these tracked ids and price documents. */
async function rowsAt(now: string, docs: Record<string, Doc | null>): Promise<WatchRow[]> {
  vi.setSystemTime(new Date(now));
  getLandingUserContext.mockResolvedValue({ signedIn: true, isSubscribed: false, trackedIds: Object.keys(docs) });
  getLatestPriceQuotes.mockResolvedValue(new Map(Object.entries(docs).filter(([, doc]) => doc !== null)));
  const element = (await SidebarWatchlist()) as React.ReactElement<{ rows: WatchRow[] }>;
  return element.props.rows;
}

/** One US stock quoted at `capturedAt`, seen at `now`: its move, and when it runs out. */
async function us(now: string, capturedAt: unknown) {
  const [row] = await rowsAt(now, { US_NVDA: { ticker: "NVDA", captured_at: capturedAt, quote: { day_change_pct: 3.3 } } });
  return { move: row!.move, until: row!.until === null ? null : new Date(row!.until).toISOString() };
}

async function india(now: string, capturedAt: unknown) {
  const [row] = await rowsAt(now, { IN_TCS: { ticker: "TCS", captured_at: capturedAt, quote: { day_change_pct: 1.1 } } });
  return { move: row!.move, until: row!.until === null ? null : new Date(row!.until).toISOString() };
}

const HIDDEN = { move: null, until: null };

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  vi.useRealTimers();
});

describe("SidebarWatchlist, US moves", () => {
  // Thursday Dec 17 2026; New York is UTC-5, so the bell is 14:30Z.
  const WED_CLOSE = "2026-12-16T20:59:00+00:00";

  it("keeps the last session's move up to the bell and drops it at 9:30", async () => {
    expect(await us("2026-12-17T14:29:59Z", WED_CLOSE)).toEqual({ move: 3.3, until: "2026-12-17T14:30:00.000Z" });
    expect(await us("2026-12-17T14:30:00Z", WED_CLOSE)).toEqual(HIDDEN);
    expect(await us("2026-12-17T15:15:00Z", WED_CLOSE)).toEqual(HIDDEN);
  });

  it("shows today's move from the first bar until the next bell", async () => {
    expect(await us("2026-12-17T14:31:00Z", "2026-12-17T14:30:00+00:00")).toEqual({ move: 3.3, until: "2026-12-18T14:30:00.000Z" });
    expect(await us("2026-12-18T02:00:00Z", "2026-12-17T20:59:00Z")).toEqual({ move: 3.3, until: "2026-12-18T14:30:00.000Z" });
  });

  it("reads a quote fetched before the bell as the session before", async () => {
    expect((await us("2026-12-17T13:00:00Z", "2026-12-17T12:00:00.123456+00:00")).move).toBe(3.3);
    expect(await us("2026-12-17T14:45:00Z", "2026-12-17T12:00:00.123456+00:00")).toEqual(HIDDEN);
  });

  it("reads midnight UTC as the date of a daily bar", async () => {
    expect((await us("2026-12-17T16:00:00Z", "2026-12-17T00:00:00+00:00")).move).toBe(3.3);
    expect(await us("2026-12-17T16:00:00Z", "2026-12-16T00:00:00+00:00")).toEqual(HIDDEN);
    expect((await us("2026-12-17T13:00:00Z", "2026-12-16T00:00:00+00:00")).move).toBe(3.3);
  });

  it("rejects a time still to come, without a zone, or that does not read", async () => {
    for (const bad of ["2026-12-17T18:00:00Z", "2027-12-17T15:00:00Z", "2026-12-17T15:00:00", "2026-12-17", "soon", "", null, undefined, 1_797_000_000_000]) {
      expect(await us("2026-12-17T16:00:00Z", bad)).toEqual(HIDDEN);
    }
  });

  it("carries Friday's move over the weekend, and no older one", async () => {
    expect(await us("2026-12-20T17:00:00Z", "2026-12-18T20:59:00Z")).toEqual({ move: 3.3, until: "2026-12-21T14:30:00.000Z" });
    expect(await us("2026-12-20T17:00:00Z", "2026-12-17T20:59:00Z")).toEqual(HIDDEN);
  });

  it("carries the Christmas Eve half day over the holiday", async () => {
    expect(await us("2026-12-25T17:00:00Z", "2026-12-24T17:59:00Z")).toEqual({ move: 3.3, until: "2026-12-28T14:30:00.000Z" });
  });

  it("follows daylight saving: the bell is 13:30Z in summer", async () => {
    expect((await us("2026-07-01T13:29:00Z", "2026-06-30T19:59:00Z")).move).toBe(3.3);
    expect(await us("2026-07-01T13:30:00Z", "2026-06-30T19:59:00Z")).toEqual(HIDDEN);
  });
});

describe("SidebarWatchlist, Indian moves", () => {
  // The NSE opens at 9:15 in India, 03:45Z.
  it("runs on the NSE's own day", async () => {
    expect(await india("2026-12-17T03:44:00Z", "2026-12-16T09:59:00Z")).toEqual({ move: 1.1, until: "2026-12-17T03:45:00.000Z" });
    expect(await india("2026-12-17T03:45:00Z", "2026-12-16T09:59:00Z")).toEqual(HIDDEN);
    expect(await india("2026-12-17T05:00:00Z", "2026-12-17T04:59:00Z")).toEqual({ move: 1.1, until: "2026-12-18T03:45:00.000Z" });
  });

  it("carries Friday's move over the weekend", async () => {
    expect(await india("2026-12-20T12:00:00Z", "2026-12-18T09:59:00Z")).toEqual({ move: 1.1, until: "2026-12-21T03:45:00.000Z" });
  });
});

describe("SidebarWatchlist, when a move is from", () => {
  const at = async (now: string, capturedAt: string, id = "US_NVDA") => {
    const [row] = await rowsAt(now, { [id]: { captured_at: capturedAt, quote: { day_change_pct: 1 } } });
    return row!.at === undefined ? null : new Date(row!.at).toISOString();
  };

  it("is the quote's own time while its session trades, and the close once it is over", async () => {
    expect(await at("2026-12-17T20:00:00Z", "2026-12-17T15:02:00Z")).toBe("2026-12-17T15:02:00.000Z");
    expect(await at("2026-12-17T23:00:00Z", "2026-12-17T22:00:00Z")).toBe("2026-12-17T21:00:00.000Z");
    // Read at 7 AM, but Wednesday's price.
    expect(await at("2026-12-17T13:00:00Z", "2026-12-17T12:00:00.5Z")).toBe("2026-12-16T21:00:00.000Z");
    expect(await at("2026-12-24T23:00:00Z", "2026-12-24T22:00:00Z")).toBe("2026-12-24T18:00:00.000Z");
    expect(await at("2026-12-17T12:00:00Z", "2026-12-17T11:00:00Z", "IN_TCS")).toBe("2026-12-17T10:00:00.000Z");
  });

  it("claims no more than a daily bar says", async () => {
    expect(await at("2026-12-17T16:00:00Z", "2026-12-17T00:00:00Z")).toBe("2026-12-17T14:30:00.000Z");
    // Midnight in New York labels the day as midnight UTC does.
    expect(await at("2026-12-17T23:00:00Z", "2026-12-17T05:00:00Z")).toBe("2026-12-17T21:00:00.000Z");
  });

  it("is missing with the move", async () => {
    expect(await at("2026-12-17T16:00:00Z", "2026-12-16T20:59:00Z")).toBeNull();
    expect(await at("2026-12-17T16:00:00Z", "2026-13-17T05:00:00Z")).toBeNull();
  });
});

describe("SidebarWatchlist, the list", () => {
  const NOW = "2026-12-17T16:00:00Z";

  it("prints the price document's ticker, else the one in the id", async () => {
    const rows = await rowsAt(NOW, {
      US_BRK_B: null,
      IN_BAJAJ_AUTO: null,
      IN_MANDM: { ticker: "M&M" },
      US_NVDA: { ticker: "not a ticker" },
    });
    expect(rows.map((row) => [row.ticker, row.market, row.move])).toEqual([
      ["BRK.B", "US", null],
      ["BAJAJ-AUTO", "IN", null],
      ["M&M", "IN", null],
      ["NVDA", "US", null],
    ]);
  });

  it("never asks for an id that is not one of ours", async () => {
    await rowsAt(NOW, { "US_A/B": null, AAPL: null, US_AAPL: null });
    expect(getLatestPriceQuotes).toHaveBeenCalledWith(["US_AAPL"]);
  });

  it("drops a move that is not a number", async () => {
    const [row] = await rowsAt(NOW, { US_NVDA: { captured_at: "2026-12-17T15:59:00Z", quote: { day_change_pct: "3.3" } } });
    expect(row).toMatchObject({ move: null, until: null });
  });

  it("keeps the tickers when the price read fails", async () => {
    vi.setSystemTime(new Date(NOW));
    getLandingUserContext.mockResolvedValue({ signedIn: true, isSubscribed: false, trackedIds: ["US_NVDA"] });
    getLatestPriceQuotes.mockRejectedValue(new Error("down"));
    const element = (await SidebarWatchlist()) as React.ReactElement<{ rows: WatchRow[] }>;
    expect(element.props.rows).toEqual([{ id: "US_NVDA", ticker: "NVDA", market: "US", move: null, until: null }]);
  });

  it("reads nothing for a signed-out visitor", async () => {
    getLandingUserContext.mockResolvedValue({ signedIn: false, isSubscribed: false, trackedIds: [] });
    expect(await SidebarWatchlist()).toBeNull();
    expect(getLatestPriceQuotes).not.toHaveBeenCalled();
  });
});
