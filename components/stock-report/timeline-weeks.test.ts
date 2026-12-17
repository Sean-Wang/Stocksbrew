import { describe, expect, it } from "vitest";

import type { StockTimelineItem } from "@/lib/stock-timeline";

import { daysOf, headlineMark, timelineOf, weeksOf } from "./timeline-weeks";

const item = (id: string, at: string, kind: StockTimelineItem["kind"] = "news", precision: StockTimelineItem["precision"] = "day"): StockTimelineItem => ({
  id,
  kind,
  at,
  precision,
  title: id,
  source: "x",
});

describe("weeksOf", () => {
  // Monday Nov 30 2026.
  const today = "2026-11-30";

  it("groups by week, newest first, labels this and last week, and keeps only the last three weeks", () => {
    const weeks = weeksOf([item("a", "2026-11-30"), item("b", "2026-11-27"), item("c", "2026-11-18"), item("old", "2026-08-18")], today);
    expect(weeks.map((week) => week.label)).toEqual(["This week", "Last week", "Week of Nov 16"]);
  });

  it("keeps a week's most important events first, in the order they happened, and counts the rest", () => {
    const weeks = weeksOf(
      [
        item("n1", "2026-11-27"),
        item("n2", "2026-11-26"),
        item("n3", "2026-11-25"),
        item("call", "2026-11-24", "call"),
        item("n4", "2026-11-23"),
        item("earn", "2026-11-23", "earnings"),
      ],
      today,
    );
    expect(weeks).toHaveLength(1);
    // The call and the report before the news; the two newest headlines fill the rest, then all four newest first.
    expect(weeks[0]!.items.map((entry) => entry.id)).toEqual(["n1", "n2", "call", "earn"]);
    expect(weeks[0]!.more).toBe(2);
  });

  it("puts a month's analyst shift in that month's first full week", () => {
    // Dec 1 2026 is a Tuesday: the shift goes in the week of Dec 7, the month's first full week.
    const weeks = weeksOf([item("analyst", "2026-12-01", "analyst", "month")], "2026-12-09");
    expect(weeks.map((week) => week.monday)).toEqual(["2026-12-07"]);
  });
});

describe("daysOf", () => {
  // Thursday Dec 17 2026.
  const today = "2026-12-17";

  it("names each day once, newest first, with its stories together", () => {
    const days = daysOf([item("b", "2026-12-16"), item("a", "2026-12-16", "filing"), item("c", "2026-12-13"), item("d", "2026-12-09", "earnings")], today);
    expect(days.map((day) => day.label)).toEqual(["Yesterday", "Sunday", "Dec 9"]);
    expect(days[0]!.items.map((entry) => entry.id).sort()).toEqual(["a", "b"]);
  });

  it("keeps a month-long entry under its month, never under one day", () => {
    const days = daysOf([item("shift", "2026-12-01", "analyst", "month"), item("news", "2026-12-07")], today);
    expect(days.map((day) => day.label)).toEqual(["Dec", "Dec 7"]);
    expect(days.find((day) => day.label === "Dec")?.items.map((entry) => entry.id)).toEqual(["shift"]);
  });

  it("never lists a day twice when a month-long entry sits between its stories", () => {
    const days = daysOf([item("early", "2026-12-07"), item("shift", "2026-12-01", "analyst", "month"), item("late", "2026-12-07")], today);
    expect(new Set(days.map((day) => day.key)).size).toBe(days.length);
    expect(days.filter((day) => day.label === "Dec 7")).toHaveLength(1);
    expect(days.find((day) => day.label === "Dec 7")?.items.map((entry) => entry.id)).toEqual(["early", "late"]);
  });

  it("keeps a filing in a week already full of bigger events, and counts what it leaves out", () => {
    const busy = [
      item("call", "2026-12-16", "call"),
      item("earn", "2026-12-16", "earnings"),
      item("move", "2026-12-15", "move"),
      item("analyst", "2026-12-15", "analyst"),
      item("filing", "2026-12-14", "filing"),
      item("n1", "2026-12-14"),
      item("n2", "2026-12-14"),
    ];
    const { days, more } = timelineOf(busy, today);
    expect(days.flatMap((day) => day.items.map((entry) => entry.id))).toEqual(["call", "earn", "move", "analyst", "filing"]);
    expect(more).toBe(2);
  });

  it("has no days when nothing is recent", () => {
    expect(daysOf([item("old", "2026-10-01")], today)).toEqual([]);
  });
});

describe("headlineMark", () => {
  const text = (title: string, tone: "up" | "down" | "flat") => {
    const mark = headlineMark(title, tone);
    return mark && mark !== "glyph" ? title.slice(mark.start, mark.end) : mark;
  };

  it("marks the figure only when the words before it agree with the story's tone", () => {
    expect(text("Broadcom's AI chips beat by $600 million", "up")).toBe("$600 million");
    expect(text("Ford sinks 10% on recall", "down")).toBe("10%");
    expect(text("Apple is up 20% this year while Nvidia fell 34%", "down")).toBeNull();
  });

  it("falls back to the small glyph, and to nothing for a flat story", () => {
    expect(text("Almost 80% or more of the cuts came from GPU volumes", "down")).toBe("glyph");
    expect(text("Tesla stock rises on major EU breakthrough", "up")).toBe("glyph");
    expect(text("Apple pays $1.2B", "flat")).toBeNull();
  });
});
