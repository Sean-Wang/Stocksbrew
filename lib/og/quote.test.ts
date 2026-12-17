import { describe, expect, it } from "vitest";

import { closesThrough, commonSession, pickSessionQuote, quoteLine, quoteWhen, type QuoteRead, type SessionQuote } from "@/lib/og/quote";

/** A close for every weekday from one day to another, rising by 0.1 from 100. */
function weekdays(from: string, to: string) {
  const days: Array<{ date: string; close: number }> = [];
  for (let at = Date.parse(from); at <= Date.parse(to); at += 86_400_000) {
    const day = new Date(at);
    if (day.getUTCDay() % 6 !== 0) days.push({ date: day.toISOString().slice(0, 10), close: 100 + days.length / 10 });
  }
  return days;
}

/** 1 PM in New York on a Wednesday. */
const NOW = new Date("2026-12-16T18:00:00Z");
const read = (at: unknown, price: unknown = 110, dayPct: unknown = 1.5): QuoteRead => ({ price, dayPct, at });
const quote = (at: string, price = 110, now = NOW, dayPct: number | null = null): SessionQuote => pickSessionQuote([read(at, price, dayPct)], now)!;
const NO_LINE = { spark: null, sparkLabel: null, sparkPct: null };

describe("the quote on a share card", () => {
  it("takes the first usable read whole, never its move from another read", () => {
    const row = read("2026-12-15T20:59:00Z", 105, -3);
    expect(pickSessionQuote([read("2026-12-16T17:55:00Z", 110, null), row], NOW)).toEqual({ price: 110, dayPct: null, at: "2026-12-16T17:55:00Z", session: "2026-12-16" });
    expect(pickSessionQuote([null, row], NOW)).toMatchObject({ price: 105, dayPct: -3, session: "2026-12-15" });
    expect(pickSessionQuote([null, undefined], NOW)).toBeNull();
  });

  it("passes over a price that is zero, negative or not a number", () => {
    const row = read("2026-12-15T20:59:00Z", 105, -3);
    for (const bad of [0, -5, Number.NaN, Number.POSITIVE_INFINITY, null, "110"]) {
      expect(pickSessionQuote([read("2026-12-16T17:55:00Z", bad), row], NOW)).toMatchObject({ price: 105, dayPct: -3 });
    }
  });

  it("passes over a time that is missing, malformed or still to come, without throwing", () => {
    for (const bad of [null, "", "soon", 5, {}, "2026-13-01T05:00:00Z", "2026-02-30", "2026-12-16T25:00:00Z", "2026-12-16T17:55:00", "2026-12-16T18:00:01Z", "2026-12-17"]) {
      expect(pickSessionQuote([read(bad)], NOW)).toBeNull();
      expect(pickSessionQuote([read(bad), read("2026-12-15T20:59:00Z", 105, -3)], NOW)).toMatchObject({ price: 105, session: "2026-12-15" });
    }
  });

  it("dates a price by its session, and shows a clock only on that session's own day", () => {
    const cases: Array<[at: string, now: string, session: string, when: string]> = [
      ["2026-12-16T17:55:00Z", "2026-12-16T18:00:00Z", "2026-12-16", "Dec 16, 12:55 PM ET"],
      // Before the bell: still the day before's price.
      ["2026-12-16T12:00:00Z", "2026-12-16T12:05:00Z", "2026-12-15", "Dec 15"],
      // Saturday, and a Monday before the bell.
      ["2026-12-12T15:00:00Z", "2026-12-12T16:00:00Z", "2026-12-11", "Dec 11"],
      ["2026-12-14T12:00:00Z", "2026-12-14T12:05:00Z", "2026-12-11", "Dec 11"],
      // After midnight UTC, the same evening in New York.
      ["2026-12-16T00:30:00Z", "2026-12-16T01:00:00Z", "2026-12-15", "Dec 15, 7:30 PM ET"],
      // A daily bar is its date, not its midnight (7 PM the day before in New York).
      ["2026-12-15T00:00:00+00:00", "2026-12-16T18:00:00Z", "2026-12-15", "Dec 15"],
      ["2026-12-15", "2026-12-16T18:00:00Z", "2026-12-15", "Dec 15"],
    ];
    for (const [at, now, session, when] of cases) {
      const picked = quote(at, 110, new Date(now));
      expect(picked.session).toBe(session);
      expect(quoteWhen(picked, new Date(now))).toBe(when);
    }
  });
});

describe("the session most prices are from", () => {
  it("is null when no price has a day", () => {
    expect(commonSession([])).toBeNull();
    expect(commonSession([null, null])).toBeNull();
  });

  it("is the most common day as written, whatever is missing or newer", () => {
    expect(commonSession([null, "2026-12-15", "2026-12-16", null, "2026-12-15", null])).toBe("2026-12-15");
  });

  it("is the later day on a tie, in any order", () => {
    expect(commonSession(["2026-12-15", "2026-12-16"])).toBe("2026-12-16");
    expect(commonSession(["2026-12-16", "2026-12-15"])).toBe("2026-12-16");
  });
});

describe("the line under the price", () => {
  it("covers three months by date and ends at the price", () => {
    const line = quoteLine(weekdays("2026-05-01", "2026-12-15"), quote("2026-12-16T17:55:00Z"), NOW);
    expect(line.sparkLabel).toBe("3 months to Dec 16");
    expect(line.spark!.at(-1)).toBe(110);
    expect(line.sparkPct).toBeCloseTo((110 / line.spark![0]! - 1) * 100);
  });

  it("puts the price in place of the same session's stored close, not after it", () => {
    const history = weekdays("2026-09-01", "2026-12-16");
    const line = quoteLine(history, quote("2026-12-16T17:55:00Z"), NOW);
    const before = quoteLine(history.slice(0, -1), quote("2026-12-16T17:55:00Z"), NOW);
    expect(line).toEqual(before);
    expect(line.spark).not.toContain(history.at(-1)!.close);
  });

  it("never calls a short history three months, and draws none for a handful of closes", () => {
    expect(quoteLine(weekdays("2026-11-30", "2026-12-15"), quote("2026-12-16T17:55:00Z"), NOW).sparkLabel).toBe("Nov 30 to Dec 16");
    for (const history of [null, undefined, [], weekdays("2026-12-15", "2026-12-15"), weekdays("2026-12-10", "2026-12-15")]) {
      expect(quoteLine(history, quote("2026-12-16T17:55:00Z"), NOW)).toEqual(NO_LINE);
    }
  });

  it("ends a stale price's line on the price's own session, with nothing newer", () => {
    const line = quoteLine(weekdays("2026-05-01", "2026-12-15"), quote("2026-12-10T20:59:00Z"), NOW);
    expect(line.sparkLabel).toBe("3 months to Dec 10");
    expect(line.spark!.at(-1)).toBe(110);
  });

  it("puts a price read before the bell on the session before", () => {
    const now = new Date("2026-12-16T12:05:00Z");
    const history = weekdays("2026-05-01", "2026-12-15");
    const line = quoteLine(history, quote("2026-12-16T12:00:00Z", 110, now), now);
    expect(line.sparkLabel).toBe("3 months to Dec 15");
    expect(line.spark!.at(-1)).toBe(110);
    expect(line.spark).not.toContain(history.at(-1)!.close);
  });

  it("ends at the last close, and says its day, when no price can be shown", () => {
    const history = weekdays("2026-05-01", "2026-12-15");
    const line = quoteLine(history, null, NOW);
    expect(line.sparkLabel).toBe("3 months to Dec 15");
    expect(line.spark!.at(-1)).toBe(history.at(-1)!.close);
  });

  it("leaves out future, malformed and worthless closes", () => {
    const history = weekdays("2026-05-01", "2026-12-15");
    const bad = [
      { date: "2026-12-17", close: 900 },
      { date: "2027-12-16", close: 900 },
      { date: "2026-13-01", close: 900 },
      { date: "soon", close: 900 },
      { date: "2026-12-08", close: 0 },
      { date: "2026-12-09", close: Number.NaN },
    ];
    for (const picked of [quote("2026-12-16T17:55:00Z"), null]) {
      expect(quoteLine([...history, ...bad], picked, NOW)).toEqual(quoteLine(history, picked, NOW));
    }
    expect(closesThrough([...history, ...bad], "2026-12-15").some((point) => point.close === 900)).toBe(false);
  });

  it("draws no line across a split or a long break in the closes", () => {
    // Up 1.5% at 11 after a 10-for-1 split, over closes still near 115.
    expect(quoteLine(weekdays("2026-05-01", "2026-12-15"), quote("2026-12-16T17:55:00Z", 11, NOW, 1.5), NOW)).toEqual(NO_LINE);
    expect(quoteLine(weekdays("2026-05-01", "2026-11-30"), quote("2026-12-16T17:55:00Z"), NOW)).toEqual(NO_LINE);
    // A real crash of the same size is the quote's own move, so it is drawn.
    const history = weekdays("2026-05-01", "2026-12-15");
    const crash = history.at(-1)!.close * 0.4;
    expect(quoteLine(history, quote("2026-12-16T17:55:00Z", crash, NOW, -60), NOW).spark!.at(-1)).toBe(crash);
  });
});
