import { describe, expect, it } from "vitest";

import { chartMarks, chartSpan, closesFromWindow, fitWhy, levelIsNear, quoteNote, rankStandOut, sparkGeometry, threeMonthCloses, wordCount } from "@/lib/landing-hero-demo";

/** A close for every weekday from one day to another, each different. */
function weekdays(from: string, to: string) {
  const days: Array<{ date: string; close: number }> = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += 86_400_000) {
    const day = new Date(at);
    if (day.getUTCDay() % 6 !== 0) days.push({ date: day.toISOString().slice(0, 10), close: 100 + days.length });
  }
  return days;
}

/** The day after the last price in these tests, so nothing here depends on when it runs. */
const NOW = new Date("2026-12-17T15:00:00Z");

describe("landing hero demo", () => {
  it("keeps a reason inside fifteen words, dropping only a trailing comparison", () => {
    expect(fitWhy("AMD's sales rose 42% over the last four quarters, to $45.4B.")).toBe("AMD's sales rose 42% over the last four quarters, to $45.4B.");
    expect(fitWhy("NVDA fell 13% in the five trading days to Nov 11, while the S&P 500 fell 0.9%.")).toBe("NVDA fell 13% in the five trading days to Nov 11.");
    expect(fitWhy("NVDA's sales rose 83% over the last four quarters, to $303B, faster than its 65% growth in fiscal 2026.")).toBe(
      "NVDA's sales rose 83% over the last four quarters, to $303B.",
    );
    // No clause that can go: dropped, never cut mid-sentence.
    expect(fitWhy("In its Oct 21 report, TSLA's earnings per share of $0.20 missed the $0.22 analysts expected by a lot.")).toBeNull();
    expect(fitWhy("")).toBeNull();
    for (const text of ["MSFT's sales rose 18% over the last four quarters, to $346B, about the same as its 18% growth in fiscal 2026."]) {
      expect(wordCount(fitWhy(text) ?? "")).toBeLessThanOrEqual(15);
    }
  });

  it("takes three months of closes by date and ends at the price on its own session", () => {
    const closes = threeMonthCloses(weekdays("2026-05-01", "2026-12-15"), 500, "2026-12-16T18:00:00+00:00", NOW);
    expect(closes[0]!.date).toBe("2026-09-16");
    expect(closes.at(-1)).toEqual({ date: "2026-12-16", close: 500 });
    expect(closes.at(-2)!.date).toBe("2026-12-15");
    expect(chartSpan(closes)).toBe("3 months to Dec 16");
    const marks = chartMarks(closes);
    expect(marks).toHaveLength(5);
    expect(marks[0]).toBe("Sep 16");
    expect(marks[4]).toBe("Dec 16");
    expect(threeMonthCloses(weekdays("2026-12-10", "2026-12-15"), 100, "2026-12-16T18:00:00+00:00", NOW)).toEqual([]);
  });

  it("says the real span of a short history", () => {
    const closes = threeMonthCloses(weekdays("2026-11-30", "2026-12-15"), 500, "2026-12-16T18:00:00+00:00", NOW);
    expect(closes).toHaveLength(13);
    expect(chartSpan(closes)).toBe("Nov 30 to Dec 16");
    expect(chartMarks(closes)[0]).toBe("Nov 30");
    expect(chartSpan([])).toBe("");
    // Three months back from May 31 is the end of February, not March 3.
    expect(chartSpan([{ date: "2027-03-01", close: 1 }, { date: "2027-05-31", close: 2 }])).toBe("3 months to May 31");
  });

  it("puts a price read in the evening, at the weekend or before the bell on the session it came from", () => {
    // The history dates the quote by its UTC day, so each of these arrives with an extra last point.
    const cases: Array<[readAt: string, extra: string, session: string]> = [
      ["2026-12-16T00:30:00+00:00", "2026-12-16", "2026-12-15"],
      ["2026-12-12T15:00:00+00:00", "2026-12-12", "2026-12-11"],
      ["2026-12-15T13:00:00+00:00", "2026-12-15", "2026-12-14"],
    ];
    for (const [readAt, extra, session] of cases) {
      const closes = threeMonthCloses([...weekdays("2026-09-01", session), { date: extra, close: 500 }], 500, readAt, NOW);
      expect(closes.at(-1)).toEqual({ date: session, close: 500 });
      expect(closes.filter((point) => point.close === 500)).toHaveLength(1);
      expect(new Set(closes.map((point) => point.date)).size).toBe(closes.length);
    }
  });

  it("leaves a stale or undated price off the line", () => {
    const history = weekdays("2026-09-01", "2026-12-15");
    const last = history.at(-1);
    expect(threeMonthCloses(history, 500, "2026-12-10T18:00:00+00:00", NOW).at(-1)).toEqual(last);
    expect(threeMonthCloses(history, 500, null, NOW).at(-1)).toEqual(last);
    // The same day again replaces its close, never repeats the day.
    expect(threeMonthCloses(history, 500, "2026-12-15T20:30:00+00:00", NOW).slice(-2).map((point) => point.date)).toEqual(["2026-12-14", "2026-12-15"]);
  });

  it("keeps a real close that is newer than a quote read that same morning", () => {
    // Read at 8 AM on Dec 16, so it is Dec 15's price; by now Dec 16 has closed at a price of its own.
    const history = [...weekdays("2026-09-01", "2026-12-15"), { date: "2026-12-16", close: 510 }];
    const closes = threeMonthCloses(history, 500, "2026-12-16T13:00:00+00:00", NOW);
    expect(closes.at(-1)).toEqual({ date: "2026-12-16", close: 510 });
    expect(closes.filter((point) => point.close === 500)).toEqual([]);
    expect(new Set(closes.map((point) => point.date)).size).toBe(closes.length);
  });

  it("puts each stored row on the session it was read for", () => {
    const row = (captured_at: string, current: number) => ({ captured_at, quote: { current } });
    const past = weekdays("2026-09-01", "2026-12-14").map((point) => row(`${point.date}T05:00:00+00:00`, point.close));
    const rows = [...past, row("2026-12-15T21:10:00.5+00:00", 500), row("2026-12-16T00:30:00.5+00:00", 500), row("2026-12-17T12:00:00.5+00:00", 510)];
    // Tuesday evening's read is Tuesday's; Thursday's 7 AM read is Wednesday's close.
    expect(threeMonthCloses(closesFromWindow(rows), 510, "2026-12-17T12:00:00.5+00:00", new Date("2026-12-17T13:00:00Z")).slice(-2)).toEqual([
      { date: "2026-12-15", close: 500 },
      { date: "2026-12-16", close: 510 },
    ]);
    // A row read after the quote, for the same session, is the newer of the two.
    const settled = [...past, row("2026-12-16T21:10:00.5+00:00", 510)];
    expect(threeMonthCloses(closesFromWindow(settled), 505, "2026-12-16T16:00:00.5+00:00", NOW).at(-1)).toEqual({ date: "2026-12-16", close: 510 });
    expect(closesFromWindow([{ quote: { current: 5 } }, { captured_at: "2026-12-16" }])).toEqual([]);
    expect(closesFromWindow(null)).toEqual([]);
  });

  it("draws nothing from the future and survives a bad row", () => {
    const now = new Date("2026-12-15T15:00:00Z");
    const history = weekdays("2026-09-01", "2026-12-14");
    const last = history.at(-1);
    const ahead = [{ date: "2026-12-16", close: 900 }, { date: "2027-12-16", close: 900 }, { date: "2026-12-15T20:00:00Z", close: 900 }];
    expect(threeMonthCloses([...history, ...ahead], 500, "2026-12-15T18:00:00Z", now).at(-1)).toEqual(last);
    // Before the bell, today has no close.
    expect(threeMonthCloses([...history, { date: "2026-12-15", close: 900 }], null, null, new Date("2026-12-15T13:00:00Z")).at(-1)).toEqual(last);
    const broken = ["2026-13-01", "2026-13-01T05:00:00Z", "2026-02-30", "2026-12-15T25:00:00Z", "soon", ""].map((date) => ({ date, close: 900 }));
    expect(threeMonthCloses([...broken, ...history], 500, "2026-13-01T05:00:00Z", now)).toEqual(threeMonthCloses(history, null, null, now));
  });

  it("dates a daily bar by its day, not by its midnight", () => {
    for (const bar of ["2026-12-15", "2026-12-15T00:00:00+00:00", "2026-12-15T05:00:00+00:00"]) {
      expect(threeMonthCloses(weekdays("2026-09-01", "2026-12-14"), 500, bar, NOW).at(-1)).toEqual({ date: "2026-12-15", close: 500 });
      expect(quoteNote(bar, new Date("2026-12-16T15:00:00Z"))).toEqual({ stamp: "Yesterday's close", day: "Yesterday", isToday: false, liveMs: 0 });
    }
  });

  it("calls a price live only while the market is open and the price is fresh", () => {
    const open = new Date("2026-12-16T18:00:00Z");
    expect(quoteNote("2026-12-16T17:55:00.5+00:00", open)).toMatchObject({ stamp: "12:55 PM ET", day: "Today", isToday: true });
    expect(quoteNote("2026-12-16T17:55:00.5+00:00", open).liveMs).toBeGreaterThan(14 * 60_000);
    expect(quoteNote("2026-12-16T17:30:00.5+00:00", open)).toMatchObject({ day: "Today", liveMs: 0 });
    expect(quoteNote("2026-12-15T20:59:00.5+00:00", open)).toEqual({ stamp: "Yesterday, 3:59 PM ET", day: "Yesterday", isToday: false, liveMs: 0 });
    // After the close, and before the next bell, when a fresh read still carries yesterday's price.
    expect(quoteNote("2026-12-16T21:10:00.5+00:00", new Date("2026-12-16T21:12:00Z"))).toMatchObject({ day: "Today", liveMs: 0 });
    expect(quoteNote("2026-12-16T13:00:00.5+00:00", new Date("2026-12-16T13:02:00Z"))).toEqual({ stamp: "Yesterday's close", day: "Yesterday", isToday: false, liveMs: 0 });
    expect(quoteNote(null, open)).toEqual({ stamp: "", day: "", isToday: false, liveMs: 0 });
  });

  it("claims no day and no live price for a time that is bad or still to come", () => {
    const open = new Date("2026-12-16T18:00:00Z");
    const blank = { stamp: "", day: "", isToday: false, liveMs: 0 };
    for (const bad of ["2026-12-16T18:00:01Z", "2026-12-17", "2026-12-17T05:00:00Z", "2026-13-01T05:00:00Z", "2026-12-16T25:00:00Z", "2026-12-16T17:55:00", "2026-02-30T17:55:00Z"]) {
      expect(quoteNote(bad, open)).toEqual(blank);
    }
    // A bar dated today before the bell has not traded yet.
    expect(quoteNote("2026-12-16T05:00:00Z", new Date("2026-12-16T13:00:00Z"))).toEqual(blank);
    expect(quoteNote("2026-12-16T05:00:00Z", open)).toEqual({ stamp: "Today", day: "Today", isToday: true, liveMs: 0 });
    // Never longer than a fresh quote's own twenty minutes.
    expect(quoteNote("2026-12-16T18:00:00Z", open).liveMs).toBe(20 * 60_000);
  });

  it("draws the level only when it sits near the line", () => {
    const closes = [100, 104, 102, 108, 110];
    expect(sparkGeometry(closes, 101).levelY).not.toBeNull();
    expect(sparkGeometry(closes, 40).levelY).toBeNull();
    expect(sparkGeometry(closes, null).points.split(" ")).toHaveLength(5);
    expect(levelIsNear(509, 552.96)).toBe(true);
    expect(levelIsNear(200, 552.96)).toBe(false);
  });

  it("puts an explained move first, then the bigger move", () => {
    const moves: Record<string, number> = { NVDA: 2.9, AMD: 7.3, MSFT: -2.2, AAPL: 0.4 };
    expect(rankStandOut(["NVDA", "AMD", "MSFT", "AAPL"], (t) => moves[t] ?? null, (t) => t === "MSFT")).toEqual(["MSFT", "AMD", "NVDA", "AAPL"]);
  });
});
