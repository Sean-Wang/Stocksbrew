import { describe, expect, it } from "vitest";

import { leansAgainst, moveStamp, parseTasteTickers, pickLines, quoteStamps, type TasteLine } from "@/lib/landing-taste-shared";

const sales = (t: string): TasteLine => ({ id: "sales", text: `${t}'s sales rose 10% over the last four quarters.`, source: "From the 10-Q" });

describe("landing taste", () => {
  it("reads up to three valid tickers, once each", () => {
    expect(parseTasteTickers("nvda, JPM ,ko,nvda,aapl")).toEqual(["NVDA", "JPM", "KO"]);
    expect(parseTasteTickers("brk.b <script> 123")).toEqual(["BRK.B"]);
    expect(parseTasteTickers("brk-b")).toEqual(["BRK.B"]);
    expect(parseTasteTickers(null)).toEqual([]);
  });

  it("dates the move in New York time, with the day when it is not today", () => {
    const now = new Date("2026-11-11T22:00:00Z");
    expect(moveStamp("2026-11-11T20:59:00+00:00", now)).toBe("3:59 PM ET");
    expect(moveStamp("2026-11-10T21:00:00Z", now)).toBe("yesterday, 4:00 PM ET");
    expect(moveStamp("2026-11-06T21:00:00Z", now)).toBe("Friday, 4:00 PM ET");
    expect(moveStamp("2026-11-03T21:00:00Z", now)).toBe("Nov 3, 4:00 PM ET");
    expect(moveStamp("not a date", now)).toBe("");
  });

  it("dates the row once only when every quote shown is from the same day", () => {
    const now = new Date("2026-11-11T22:00:00Z");
    const quote = (priceAt: string | null, price: number | null = 10, dayPct: number | null = 1) => ({ price, dayPct, priceAt });
    const today = quote("2026-11-11T20:59:00Z");
    const earlier = quote("2026-11-11T20:55:00Z");
    const yesterday = quote("2026-11-10T21:00:00Z");
    expect(quoteStamps([today, earlier], now)).toEqual({ shared: "3:55 PM ET", own: ["", ""] });
    expect(quoteStamps([today, yesterday], now)).toEqual({ shared: "", own: ["3:59 PM ET", "yesterday, 4:00 PM ET"] });
    // A quote with no time is not given its neighbour's.
    expect(quoteStamps([today, quote(null)], now)).toEqual({ shared: "", own: ["3:59 PM ET", ""] });
    // A card that shows no quote does not date the row; a move without a price does.
    expect(quoteStamps([today, quote("2026-11-03T21:00:00Z", null, null)], now)).toEqual({ shared: "3:59 PM ET", own: ["", ""] });
    expect(quoteStamps([quote("2026-11-10T21:00:00Z", null)], now).shared).toBe("yesterday, 4:00 PM ET");
    expect(quoteStamps([], now)).toEqual({ shared: "", own: [] });
  });

  it("never leads a card with a line that argues against its call", () => {
    const missed: TasteLine = { id: "eps", text: "In its Oct 13 report, JPM's earnings per share of $5.75 missed the $5.80 analysts expected.", source: "Nasdaq" };
    const fell: TasteLine = { id: "move", text: "KO fell 8% in the month to Nov 10, while the S&P 500 rose 1%.", source: "Yahoo" };
    expect(leansAgainst(missed, "Add")).toBe(true);
    expect(leansAgainst(missed, "Hold")).toBe(false);
    expect(leansAgainst(fell, "Add")).toBe(true);
    expect(leansAgainst(fell, "Trim")).toBe(false);
  });

  it("varies the kind of reason across cards when it can", () => {
    const div: TasteLine = { id: "dividend", text: "JPM pays $6.60 a share.", source: "Dividend history" };
    const missed: TasteLine = { id: "eps", text: "JPM's earnings per share missed the forecast.", source: "Nasdaq" };
    const picked = pickLines([
      { call: "Hold", lines: [sales("NVDA")] },
      { call: "Add", lines: [sales("JPM"), missed, div] },
      { call: "Add", lines: [sales("KO")] },
      { call: "Add", lines: [missed] },
    ]);
    expect(picked.map((line) => line?.id ?? null)).toEqual(["sales", "dividend", "sales", null]);
  });
});
