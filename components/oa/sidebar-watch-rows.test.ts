import { describe, expect, it, vi } from "vitest";

vi.mock("@/components/oa/intent-link", () => ({ IntentLink: () => null }));
vi.mock("@/components/stock-logo", () => ({ StockLogo: () => null }));
vi.mock("@/lib/use-public-pathname", () => ({ usePublicPathname: () => "/" }));

import { asOfText, currentMove, movesAsOf, nextExpiry, watchRowHref } from "./sidebar-watch-rows";

describe("watchRowHref", () => {
  it("opens the stock page for a US stock only", () => {
    expect(watchRowHref({ ticker: "BRK.B", market: "US" })).toBe("/stock/BRK.B");
    // INFY is also a US ticker: the stock page would open that listing.
    expect(watchRowHref({ ticker: "INFY", market: "IN" })).toBe("/portfolio?tab=watching");
  });
});

describe("moves in a shell that stays open", () => {
  it("drops a move at the next opening bell", () => {
    expect(currentMove({ move: 2, until: 1000 }, 0)).toBe(2);
    expect(currentMove({ move: 2, until: 1000 }, 999)).toBe(2);
    expect(currentMove({ move: 2, until: 1000 }, 1000)).toBeNull();
    expect(currentMove({ move: null, until: null }, 1000)).toBeNull();
  });

  it("waits for the nearest bell still ahead", () => {
    const rows = [{ until: 3000 }, { until: 1000 }, { until: null }];
    expect(nextExpiry(rows, 0)).toBe(1000);
    expect(nextExpiry(rows, 1000)).toBe(3000);
    expect(nextExpiry(rows, 3000)).toBeNull();
    expect(nextExpiry([], 0)).toBeNull();
  });

  it("says the oldest time among the moves still shown", () => {
    const rows = [
      { move: 1, until: 1000, at: 100 },
      { move: 2, until: 3000, at: 500 },
      { move: null, until: null },
    ];
    expect(movesAsOf(rows, 0)).toBe(100);
    // The older move has run out, and its time goes with it.
    expect(movesAsOf(rows, 1000)).toBe(500);
    expect(movesAsOf(rows, 3000)).toBeNull();
    expect(movesAsOf([], 0)).toBeNull();
  });

  it("names the day with the time, in New York", () => {
    expect(asOfText(Date.parse("2026-12-16T20:59:00Z"))).toBe("Wed 3:59 PM ET");
    expect(asOfText(Date.parse("2026-07-01T14:02:30Z"))).toBe("Wed 10:02 AM ET");
  });
});
