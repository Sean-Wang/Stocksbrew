import { describe, expect, it } from "vitest";

import { storyIndex, storyLineFor, toStoryLine, type StoryLines } from "@/lib/wire-story";
import type { WireItem } from "@/lib/wire-shared";

const NOW = Date.parse("2026-12-18T21:00:00Z");

function item(id: string, title: string, tickers: string[], hoursAgo = 1): WireItem {
  return {
    id,
    title,
    url: `https://example.com/${id}`,
    source: "Yahoo Finance",
    sourceKind: "publisher",
    publishedAt: new Date(NOW - hoursAgo * 3_600_000).toISOString(),
    excerpt: "",
    excerptOrigin: "",
    tickers,
    tone: null,
    topics: [],
  };
}

describe("story lines", () => {
  it("reads a stored line and drops malformed ones", () => {
    expect(toStoryLine({ ticker: "mu", line: "  Micron fell after earnings  ", cites: [{ id: 7, title: "Micron sinks" }], written_at: "2026-12-18T20:00:00Z" })).toEqual({
      ticker: "MU",
      line: "Micron fell after earnings",
      cites: [{ id: "7", title: "Micron sinks" }],
      pct: null,
      writtenAt: "2026-12-18T20:00:00Z",
    });
    expect(toStoryLine({ line: "Micron fell after earnings", cites: [{ id: "a" }] }, "MU")?.ticker).toBe("MU");
    expect(toStoryLine({ ticker: "MU", line: "", cites: [{ id: "a" }] })).toBeNull();
    expect(toStoryLine({ ticker: "MU", line: "Micron fell", cites: [] })).toBeNull();
    expect(toStoryLine({ ticker: "MU", line: Array(30).fill("word").join(" "), cites: [{ id: "a" }] })).toBeNull();
    expect(toStoryLine(null)).toBeNull();
  });

  it("shows a line only while a story it rests on is still in the window, matched by id or by headline", () => {
    const items = [
      item("a", "Micron Stock Sinks As Q1 Earnings Meet Cycle Peak Fears", ["MU"], 2),
      item("b", "Intel slides on target cut", ["INTC"], 30),
      item("c", "Apple signs Micron supply deal - Reuters", ["AAPL", "MU"], 3),
      item("o", "Oracle pipeline delayed again", ["ORCL"], 2),
    ];
    const index = storyIndex(items, NOW - 24 * 3_600_000, NOW + 1);
    const lines: StoryLines = {
      MU: { ticker: "MU", line: "Micron fell after earnings", cites: [{ id: "a", title: "" }], pct: -6.2, writtenAt: "" },
      INTC: { ticker: "INTC", line: "Intel slid on a target cut", cites: [{ id: "b", title: "Intel slides on target cut" }], pct: null, writtenAt: "" },
      // Another feed's copy of the same headline: a different id, the same words.
      AAPL: { ticker: "AAPL", line: "Apple signed a supply deal with Micron", cites: [{ id: "zz", title: "Apple Signs Micron Supply Deal" }], pct: null, writtenAt: "" },
      // The main story aged out; a side one still in the window does not keep the line.
      ORCL: { ticker: "ORCL", line: "Oracle refunded prepayments", cites: [{ id: "old", title: "" }, { id: "o", title: "" }], pct: null, writtenAt: "" },
    };
    expect(storyLineFor(lines, "MU", index)).toBe("Micron fell after earnings");
    expect(storyLineFor(lines, "INTC", index)).toBeNull();
    expect(storyLineFor(lines, "AAPL", index)).toBe("Apple signed a supply deal with Micron");
    expect(storyLineFor(lines, "TSLA", index)).toBeNull();
    expect(storyLineFor(lines, "ORCL", index)).toBeNull();
    // The move the page shows flipped since the line was written: hidden; a flat wobble is not a flip.
    expect(storyLineFor(lines, "MU", index, 1.4)).toBeNull();
    expect(storyLineFor(lines, "MU", index, -2)).toBe("Micron fell after earnings");
    expect(storyLineFor(lines, "MU", index, 0.1)).toBe("Micron fell after earnings");
  });
});
