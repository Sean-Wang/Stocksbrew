import type { CallLevel } from "@/lib/call-level";
import { absoluteDay, capitalize, dayPossessive, etToday, stampWords } from "@/lib/day-words";
import { getMarketSessionState, isNyseTradingDay } from "@/lib/market-session";
import { quoteSessionDay, readQuoteStamp } from "@/lib/quote-session";
import { currentSessionDay, sessionDayOf, sessionLabel } from "@/lib/session-label";
import type { CallWord } from "@/lib/stock-chart";

/**
 * The landing hero's demo card (components/oa/landing/hero-demo.tsx): a few of today's stand-out showcase stocks, each
 * with its price and move, our call with its own level, one short reason and three months of closes. Types and pure
 * helpers only, safe on the client.
 */

export type HeroDemoStock = {
  ticker: string;
  name: string;
  price: number;
  dayPct: number | null;
  /** When the price was taken (ISO). */
  priceAt: string | null;
  call: CallWord;
  /** The call's own level (owner rule 8), only when it is near enough to today's price to mean something. */
  level: CallLevel | null;
  /** Why we make the call, fifteen words at most, or null. */
  why: string | null;
  /** Daily closes over three months at most, oldest first, ending at the shown price unless it is older than the last close. */
  closes: number[];
};

/** The reason line's hard word budget (owner rule 8). */
export const WHY_MAX_WORDS = 15;

export function wordCount(text: string): number {
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** A line short enough for the card, or null. Never cut mid-sentence: a long line is dropped, not trimmed. */
export function shortLine(text: string | null | undefined, max = WHY_MAX_WORDS): string | null {
  const value = String(text ?? "").trim();
  return value && wordCount(value) <= max ? value : null;
}

/**
 * A trailing comparison after the last comma (", while the S&P 500 fell 0.9%."), which can go and leave a whole,
 * still true sentence ("NVDA fell 13% in the five trading days to Nov 11.").
 */
const TRAILING_CLAUSE = /,\s+(?:while|whereas|after|before|faster than|slower than|about the same as|compared with|up from|down from|against)\b[^,]*[.!]?$/;

/**
 * The reason line for the card: the line as written when it fits the word budget, else the line without its trailing
 * comparison when that fits, else null. Never cut mid-clause.
 */
export function fitWhy(text: string | null | undefined, max = WHY_MAX_WORDS): string | null {
  const whole = shortLine(text, max);
  if (whole) return whole;
  const value = String(text ?? "").trim();
  const trimmed = TRAILING_CLAUSE.test(value) ? `${value.replace(TRAILING_CLAUSE, "").trim()}.` : "";
  return trimmed ? shortLine(trimmed, max) : null;
}

/** One close. `date` is a plain day in what comes out; a history row going in may carry its full time instead. */
export type ChartDay = { date: string; close: number };

export type QuoteNote = {
  /** "3:59 PM ET", "Yesterday, 3:59 PM ET", or "Friday's close" for a price read after that session was over and before the next. */
  stamp: string;
  /** The session the price and its day's move belong to: "Today", "Yesterday", "Friday", "Nov 3". */
  day: string;
  isToday: boolean;
  /** How much longer the price counts as live, in ms. 0 outside market hours and for an older price. */
  liveMs: number;
};

/** A price older than this is not live. Quotes are read about every 15 minutes while the market is open. */
const LIVE_MS = 20 * 60_000;

/**
 * What the card may say about when a price is from. All blank without a usable time, or with one still to come: no day
 * is claimed then.
 */
export function quoteNote(priceAt: string | null | undefined, now: Date = new Date()): QuoteNote {
  const at = readQuoteStamp(priceAt);
  const session = sessionLabel(quoteSessionDay(priceAt, now), now);
  if (!at || !session) return { stamp: "", day: "", isToday: false, liveMs: 0 };
  const ms = at.day === session.day ? at.ms : null;
  const stamp = ms !== null ? stampWords(ms, now) : session.isToday ? session.words : `${dayPossessive(session.day, etToday(now))} close`;
  const market = getMarketSessionState(now);
  const left = ms !== null && session.isToday && market.kind === "open" ? Math.min(LIVE_MS - (now.getTime() - ms), market.next.ms) : 0;
  return { stamp: capitalize(stamp), day: session.label, isToday: session.isToday, liveMs: Math.max(0, left) };
}

/** The same day three months earlier; the month's last day when it has no such day (May 31 to Feb 28). */
function threeMonthsBefore(day: string): string {
  const date = new Date(`${day}T00:00:00Z`);
  const dayOfMonth = date.getUTCDate();
  date.setUTCMonth(date.getUTCMonth() - 3);
  if (date.getUTCDate() !== dayOfMonth) date.setUTCDate(0);
  return date.toISOString().slice(0, 10);
}

/** The price doc's history rows as chart points, each still carrying its own full time. Rows without one are left out. */
export function closesFromWindow(rows: ReadonlyArray<{ captured_at?: string; quote?: { current?: number } }> | null | undefined): ChartDay[] {
  return (rows ?? []).flatMap((row) => (row.captured_at && typeof row.quote?.current === "number" ? [{ date: row.captured_at, close: row.quote.current }] : []));
}

/**
 * The closes since three months before the last one (by date, not by count), one per trading day, ending at the shown
 * price when its session is the newest. Fewer than ten is not a chart: empty.
 *
 * A history row goes on the session it was read for: the jobs append one at the first read of each UTC day, so a price
 * read on Monday evening is filed under Tuesday, and one read at 7 AM under a day that has not traded yet. A row with
 * only a plain day is taken at its word, with one exception: lib/price-history-series.ts lays the quote over the day it
 * was read, and that copy (same day, same price) is the quote, not a close. A different price there is a real close
 * that is newer than the quote, and stays. Nothing dated after `now` is drawn.
 */
export function threeMonthCloses(history: ReadonlyArray<ChartDay>, price: number | null, priceAt: string | null, now: Date = new Date()): ChartDay[] {
  const current = currentSessionDay(now);
  const byDay = new Map<string, { close: number; at: number | null }>();
  for (const point of history) {
    const stamp = readQuoteStamp(point.date);
    if (!stamp || !Number.isFinite(point.close) || point.close <= 0) continue;
    if (stamp.ms === null ? !isNyseTradingDay(stamp.day) : stamp.ms > now.getTime()) continue;
    const day = sessionDayOf(stamp.ms ?? stamp.day);
    if (day && day <= current) byDay.set(day, { close: point.close, at: stamp.ms });
  }
  const newest = () => [...byDay.keys()].reduce((last, day) => (day > last ? day : last), "");
  const session = quoteSessionDay(priceAt, now);
  if (session) {
    const readOn = priceAt!.trim().slice(0, 10);
    const filed = byDay.get(readOn);
    if (filed && filed.at === null && filed.close === price && readOn > session && readOn === newest()) byDay.delete(readOn);
    const quoteMs = readQuoteStamp(priceAt)?.ms ?? null;
    const held = byDay.get(session);
    const heldIsNewer = held?.at != null && quoteMs !== null && held.at > quoteMs;
    // A price from before the newest close is stale: the line ends at the close instead.
    if (price != null && Number.isFinite(price) && price > 0 && session >= newest() && !heldIsNewer) byDay.set(session, { close: price, at: quoteMs });
  }
  const last = newest();
  if (!last) return [];
  const from = threeMonthsBefore(last);
  const points = [...byDay].filter(([day]) => day >= from).map(([date, { close }]) => ({ date, close }));
  points.sort((a, b) => (a.date < b.date ? -1 : 1));
  return points.length >= 10 ? points : [];
}

/** How far into the three months the first close may fall (a weekend, a holiday) for the chart to still cover them. */
const SPAN_SLACK_DAYS = 7;

/** The time the chart covers, with its last day: "3 months to Dec 16", or "Nov 20 to Dec 16" when the history is shorter. */
export function chartSpan(points: ReadonlyArray<ChartDay>): string {
  const first = points[0]?.date;
  const last = points[points.length - 1]?.date;
  if (!first || !last) return "";
  const late = (Date.parse(first) - Date.parse(threeMonthsBefore(last))) / 86_400_000;
  return `${late <= SPAN_SLACK_DAYS ? "3 months" : absoluteDay(first, last)} to ${absoluteDay(last, last)}`;
}

/** Five evenly spaced days for under the chart, from its first close to its last. */
export function chartMarks(points: ReadonlyArray<ChartDay>): string[] {
  if (points.length < 2) return [];
  return [0, 0.25, 0.5, 0.75, 1].map((share) => {
    const { date } = points[Math.round(share * (points.length - 1))]!;
    return absoluteDay(date, date);
  });
}

/** Is a level close enough to the price to say something about today? Half the price away says little. */
export function levelIsNear(level: number, price: number, within = 0.5): boolean {
  return price > 0 && level > 0 && Math.abs(level - price) / price <= within;
}

/**
 * The sparkline in a 100 x 40 box: the polyline points, and the level's height when it falls within a quarter of the
 * chart's own range (further out it would squash the line into a flat stroke).
 */
export function sparkGeometry(closes: readonly number[], level: number | null): { points: string; levelY: number | null } {
  if (closes.length < 2) return { points: "", levelY: null };
  let min = Math.min(...closes);
  let max = Math.max(...closes);
  const span = max - min || max * 0.01 || 1;
  const showLevel = level != null && level >= min - span * 0.25 && level <= max + span * 0.25;
  if (showLevel) {
    min = Math.min(min, level);
    max = Math.max(max, level);
  }
  const range = max - min || 1;
  const y = (value: number) => 37 - ((value - min) / range) * 34;
  const points = closes.map((close, index) => `${((index / (closes.length - 1)) * 100).toFixed(2)},${y(close).toFixed(2)}`).join(" ");
  return { points, levelY: showLevel ? Number(y(level).toFixed(2)) : null };
}

/** The change over the chart, as a signed percentage, or null. */
export function periodChange(closes: readonly number[]): number | null {
  const first = closes[0];
  const last = closes[closes.length - 1];
  if (first == null || last == null || !(first > 0)) return null;
  return ((last - first) / first) * 100;
}

/**
 * Which stocks stood out: a move with a confirmed reason first (it makes the better example), then the size of the
 * move. Ties keep the pool's order.
 */
export function rankStandOut(
  tickers: readonly string[],
  moveOf: (ticker: string) => number | null,
  explained: (ticker: string) => boolean,
): string[] {
  const size = (ticker: string) => Math.abs(moveOf(ticker) ?? 0);
  const isExplained = (ticker: string) => (explained(ticker) && size(ticker) >= 1 ? 1 : 0);
  return [...tickers].sort((a, b) => isExplained(b) - isExplained(a) || size(b) - size(a));
}
