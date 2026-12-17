import { etDayOf, etToday } from "@/lib/day-words";
import { currentSessionDay, sessionDayOf } from "@/lib/session-label";

/**
 * What a stored quote time says, read once for every place that dates a price by its session (the landing demo, the
 * briefing, the sidebar's watchlist). The price jobs write three things into one field (backend/providers/
 * yfinance_provider.py): the time of the last one-minute bar, the time of the read, or a daily bar's date written as
 * midnight, UTC or the exchange's own, which is a day and not a moment. Anything else (no zone, a 13th month, hour 25)
 * is no time at all and reads as null: one bad row never throws.
 */

export type QuoteStamp = {
  /** The calendar day written on a daily bar, or the exchange's day at that moment. */
  day: string;
  /** The moment in epoch milliseconds; null for a daily bar, which has none. */
  ms: number | null;
};

type Market = "US" | "IN";

const DAY = /^\d{4}-\d{2}-\d{2}$/;
const INSTANT = /^(\d{4}-\d{2}-\d{2})T(\d{2})(:\d{2}(?::\d{2}(?:\.\d+)?)?)(Z|[+-]\d{2}:?\d{2})$/i;
const DAY_MS = 24 * 60 * 60 * 1000;
/** India sits half an hour off the hour. */
const HALF_HOUR_MS = 30 * 60 * 1000;

const clockIn = (timeZone: string) => new Intl.DateTimeFormat("en-US", { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const dayIn = (timeZone: string) => new Intl.DateTimeFormat("en-CA", { timeZone, year: "numeric", month: "2-digit", day: "2-digit" });
const CLOCK: Record<Market, Intl.DateTimeFormat> = { US: clockIn("America/New_York"), IN: clockIn("Asia/Kolkata") };
const CALENDAR: Record<Market, Intl.DateTimeFormat> = { US: dayIn("America/New_York"), IN: dayIn("Asia/Kolkata") };

/** A stored quote time, or null when it is not one. */
export function readQuoteStamp(value: unknown, market: Market = "US"): QuoteStamp | null {
  if (typeof value !== "string") return null;
  const text = value.trim();
  if (DAY.test(text)) return etDayOf(text) ? { day: text, ms: null } : null;
  const match = INSTANT.exec(text);
  // Date.parse rolls Feb 30 into March and takes hour 24: both are bad rows here.
  if (!match || !etDayOf(match[1]) || Number(match[2]) > 23) return null;
  const zone = /^[+-]\d{4}$/.test(match[4]!) ? `${match[4]!.slice(0, 3)}:${match[4]!.slice(3)}` : match[4]!.toUpperCase();
  const ms = Date.parse(`${match[1]}T${match[2]}${match[3]}${zone}`);
  if (!Number.isFinite(ms)) return null;
  if (ms % DAY_MS === 0) return { day: new Date(ms).toISOString().slice(0, 10), ms: null };
  const at = new Date(ms);
  const midnight = ms % HALF_HOUR_MS === 0 && /^(?:00|24):00$/.test(CLOCK[market].format(at));
  return { day: CALENDAR[market].format(at), ms: midnight ? null : ms };
}

/**
 * The New York session a quote's price and day's move belong to: a 7 AM read is still the session before, and so is a
 * weekend one. Null when the time is missing or unreadable (the day is unknown, never assumed to be today), and, given
 * `now`, when it is still to come or names a session that has not opened.
 */
export function quoteSessionDay(value: unknown, now?: number | Date | null): string | null {
  const stamp = readQuoteStamp(value);
  if (!stamp) return null;
  const session = sessionDayOf(stamp.ms ?? stamp.day);
  if (!session || now == null) return session;
  const ahead = stamp.ms === null ? stamp.day > etToday(now) : stamp.ms > new Date(now).getTime();
  return ahead || session > currentSessionDay(now) ? null : session;
}
