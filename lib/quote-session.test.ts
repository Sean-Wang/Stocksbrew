import { describe, expect, it } from "vitest";

import { quoteSessionDay, readQuoteStamp } from "@/lib/quote-session";

describe("readQuoteStamp", () => {
  it("reads a daily bar's midnight as its day, in UTC or on the exchange", () => {
    for (const bar of ["2026-12-16", "2026-12-16T00:00:00+00:00", "2026-12-16T05:00:00+00:00", "2026-12-16T00:00:00-0500"]) {
      expect(readQuoteStamp(bar)).toEqual({ day: "2026-12-16", ms: null });
    }
    expect(readQuoteStamp("2026-07-01T04:00:00Z")).toEqual({ day: "2026-07-01", ms: null });
    expect(readQuoteStamp("2026-12-15T18:30:00Z", "IN")).toEqual({ day: "2026-12-16", ms: null });
  });

  it("keeps any other time as a moment on the exchange's day", () => {
    expect(readQuoteStamp("2026-12-16T00:30:00.123456+00:00")).toEqual({ day: "2026-12-15", ms: Date.parse("2026-12-16T00:30:00.123Z") });
    expect(readQuoteStamp("2026-12-16T05:00:01Z")?.ms).toBe(Date.parse("2026-12-16T05:00:01Z"));
  });

  it("is null for anything that is not a time", () => {
    for (const bad of ["2026-13-01T05:00:00Z", "2026-13-01", "2026-02-30T15:00:00Z", "2026-12-16T24:00:00Z", "2026-12-16T15:61:00Z", "2026-12-16T15:00:00", "soon", "", null, undefined, 5]) {
      expect(readQuoteStamp(bad)).toBeNull();
    }
  });
});

describe("quoteSessionDay", () => {
  it("is the session before the bell, at night and over a weekend", () => {
    expect(quoteSessionDay("2026-12-17T12:00:00.5Z")).toBe("2026-12-16");
    expect(quoteSessionDay("2026-12-17T14:30:00Z")).toBe("2026-12-17");
    expect(quoteSessionDay("2026-12-19T15:00:00Z")).toBe("2026-12-18");
    expect(quoteSessionDay(null)).toBeNull();
  });

  it("refuses what has not happened by `now`", () => {
    const now = new Date("2026-12-17T13:00:00Z");
    expect(quoteSessionDay("2026-12-17T13:00:00Z", now)).toBe("2026-12-16");
    expect(quoteSessionDay("2026-12-17T13:00:01Z", now)).toBeNull();
    expect(quoteSessionDay("2026-12-17", now)).toBeNull();
    expect(quoteSessionDay("2026-12-19", new Date("2026-12-18T20:00:00Z"))).toBeNull();
  });
});
