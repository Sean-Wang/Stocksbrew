import { addDays, weekdayIndex } from "@/lib/calendar-shared";
import { capitalize, dayWords } from "@/lib/day-words";
import { etDay } from "@/lib/insight-format";
import type { StockTimelineItem, StockTimelineKind } from "@/lib/stock-timeline";

import { fmtDate } from "./format";

/**
 * "What changed" grouped by week, worked out on the server (below.tsx) from every timeline row, so a busy news stretch
 * never pushes an older week's call change out before the grouping runs, and the browser gets only the kept cards.
 * Pure; shared by the server panel and the client list.
 */

/** Weeks the timeline shows at most: this week and the two before it (owner, Nov 30: "only last 3 weeks"). */
const WEEKS = 3;
/** How far back a week may start: two weeks before this week's Monday, so three weeks in all. */
const SPAN_DAYS = 14;
/** Events a week shows at most: the most important ones (KIND_RANK), so a busy news week never buries a call change. */
const PER_WEEK = 4;

/** The place filing alerts link to (`/stock/AMD#filing-changes`): the newest filing's row (./changed-timeline.tsx). */
export const FILING_ANCHOR = "filing-changes";

/** What matters first inside one week: our own call, the report, the move, then everything else. */
const KIND_RANK: Record<StockTimelineKind, number> = { call: 0, earnings: 1, move: 2, analyst: 3, filing: 4, dividend: 5, congress: 6, news: 7, discussion: 8 };

/** The Monday of a day's week. */
function mondayOf(day: string): string {
  return addDays(day, -weekdayIndex(day));
}

/**
 * The New York day an event happened on, YYYY-MM-DD. A month-long entry (analyst ratings, stamped the 1st) goes in
 * the month's first full week, so November's shift never sits in a week of late October.
 */
export function dayOf(item: Pick<StockTimelineItem, "at" | "precision">): string | null {
  if (item.precision === "time") return etDay(item.at);
  if (!/^\d{4}-\d{2}-\d{2}/.test(item.at)) return null;
  const day = item.at.slice(0, 10);
  if (item.precision !== "month") return day;
  const first = `${day.slice(0, 7)}-01`;
  const index = weekdayIndex(first);
  return index === 0 ? first : addDays(first, 7 - index);
}

export type TimelineWeek = { monday: string; label: string; items: StockTimelineItem[]; more: number };

/** "This week", "Last week", else the week's Monday ("Week of Nov 10"). */
function weekLabel(monday: string, thisMonday: string): string {
  if (monday === thisMonday) return "This week";
  if (monday === addDays(thisMonday, -7)) return "Last week";
  return `Week of ${fmtDate(monday, monday.slice(0, 4) !== thisMonday.slice(0, 4))}`;
}

/** The events by week, newest week first, each week's most important few, newest first, and how many were left out. */
export function weeksOf(items: readonly StockTimelineItem[], today: string): TimelineWeek[] {
  const thisMonday = mondayOf(today);
  const floor = addDays(thisMonday, -SPAN_DAYS);
  const byWeek = new Map<string, StockTimelineItem[]>();
  for (const item of items) {
    const day = dayOf(item);
    if (!day) continue;
    const monday = mondayOf(day);
    if (monday < floor) continue;
    byWeek.set(monday, [...(byWeek.get(monday) ?? []), item]);
  }
  return [...byWeek.entries()]
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, WEEKS)
    .map(([monday, all]) => {
      const kept = all
        .map((item, index) => ({ item, index }))
        .sort((a, b) => KIND_RANK[a.item.kind] - KIND_RANK[b.item.kind] || a.index - b.index)
        // A filing's alert links to its row, so a busy week adds it to its four rather than cutting it.
        .filter(({ item }, rank) => rank < PER_WEEK || item.kind === "filing")
        // Inside the week, newest first.
        .sort((a, b) => (dayOf(b.item) ?? "").localeCompare(dayOf(a.item) ?? "") || a.index - b.index)
        .map(({ item }) => item);
      return { monday, label: weekLabel(monday, thisMonday), items: kept, more: all.length - kept.length };
    });
}

export type TimelineDay = { key: string; day: string; label: string; items: StockTimelineItem[] };

/**
 * The kept events by day, newest first, each day named once ("Yesterday", "Sunday", "Dec 9"). A month-long entry
 * (analyst ratings) is its own group under the month's name, since it did not happen on one day.
 */
export function daysOf(items: readonly StockTimelineItem[], today: string): TimelineDay[] {
  return timelineOf(items, today).days;
}

/** The days, and how many stories of the same three weeks did not make them, so the page can say so. */
export function timelineOf(items: readonly StockTimelineItem[], today: string): { days: TimelineDay[]; more: number } {
  const weeks = weeksOf(items, today);
  // By key, not by neighbour: a month's entry sits among its week's days, and the day it lands on must not come twice.
  const days = new Map<string, TimelineDay>();
  for (const item of weeks.flatMap((week) => week.items)) {
    const day = dayOf(item);
    if (!day) continue;
    const label = item.precision === "month" ? fmtDate(`${item.at.slice(0, 7)}-01`, false).replace(/\s+\d+$/, "") : capitalize(dayWords(day, today));
    const key = item.precision === "month" ? `month-${item.at.slice(0, 7)}` : day;
    const known = days.get(key);
    if (known) known.items.push(item);
    else days.set(key, { key, day, label, items: [item] });
  }
  return { days: [...days.values()], more: weeks.reduce((sum, week) => sum + week.more, 0) };
}

/** The first amount or percentage in a headline: "$10 billion", "4.3%", "$1.2B". */
const FIGURE = /(?:[$€£₹]\s?\d[\d,.]*\d|[$€£₹]\s?\d)(?:\s?(?:billion|million|trillion)\b|[KMBT]\b)?|\d[\d,.]*%/i;
const UP_WORD = /\b(?:up|ris(?:es?|en|ing)|rose|gain(?:s|ed)?|jump(?:s|ed)?|surg(?:es?|ed)|climb(?:s|ed)?|soar(?:s|ed)?|beats?|adds?|added|rais(?:es?|ed)|gr[eo]ws?|wins?|won)\b/gi;
const DOWN_WORD = /\b(?:down|falls?|fell|drop(?:s|ped)?|sinks?|sank|slid(?:es?)?|plung(?:es?|ed)|tumbl(?:es?|ed)|loses?|lost|miss(?:es|ed)?|cuts?|below)\b/gi;

/**
 * How a headline that reads good or bad says so. On its figure, when the words before the figure say the same ("beat
 * by $600 million"); with the small ▲ or ▼ when they say nothing about it; not at all when they say the opposite, so
 * "Apple is up 20%" is never red because the rest of the story is bad.
 */
export function headlineMark(title: string, tone: "up" | "down" | "flat" | null | undefined): { start: number; end: number } | "glyph" | null {
  if (tone !== "up" && tone !== "down") return null;
  const figure = FIGURE.exec(title);
  if (!figure) return "glyph";
  const before = title.slice(0, figure.index);
  const last = (pattern: RegExp) => [...before.matchAll(pattern)].pop()?.index ?? -1;
  const up = last(UP_WORD);
  const down = last(DOWN_WORD);
  if (up < 0 && down < 0) return "glyph";
  return (up > down ? "up" : "down") === tone ? { start: figure.index, end: figure.index + figure[0].length } : null;
}
