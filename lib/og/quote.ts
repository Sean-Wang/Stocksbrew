/**
 * The price, its day and the line under it for a share card (the home card and a US stock's card), from what is
 * already read. Pure, so tests can pin it: a card outlives its day, so every figure on it must say its own.
 */

import { chartSpan, periodChange, threeMonthCloses, type ChartDay } from "@/lib/landing-hero-demo";
import { previousTradingDay } from "@/lib/market-session";
import { ogDayLabel, ogStamp } from "@/lib/og/format";
import type { OgQuote } from "@/lib/og/types";
import { quoteSessionDay, readQuoteStamp } from "@/lib/quote-session";

/** A price, its own day's move and its own time, all from one read. */
export type QuoteRead = { price: unknown; dayPct: unknown; at: unknown };

/** A read that can be shown: a real price and the New York session it and its move belong to. */
export type SessionQuote = { price: number; dayPct: number | null; at: string; session: string };

const finite = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value);

/**
 * The first read with a real price and a usable time, whole: its move is never filled in from another read. Null when
 * no read has both, since a price that cannot be dated is not shown.
 */
export function pickSessionQuote(reads: ReadonlyArray<QuoteRead | null | undefined>, now: Date = new Date()): SessionQuote | null {
  for (const read of reads) {
    if (!read || !finite(read.price) || read.price <= 0) continue;
    const session = quoteSessionDay(read.at, now);
    if (session) return { price: read.price, dayPct: finite(read.dayPct) ? read.dayPct : null, at: read.at as string, session };
  }
  return null;
}

/**
 * When the price is from: "Dec 16, 3:59 PM ET", or only its session's day for a daily bar and for a price read before
 * the bell or at the weekend, when the clock would put it on a day it did not trade.
 */
export function quoteWhen(quote: Pick<SessionQuote, "at" | "session">, now: Date = new Date()): string | null {
  const stamp = readQuoteStamp(quote.at);
  return stamp?.ms != null && stamp.day === quote.session ? ogStamp(new Date(stamp.ms).toISOString(), now) : ogDayLabel(quote.session, now);
}

/**
 * The session most prices are from, the later one on a tie. Takes session days (quoteSessionDay), never times: a day
 * read as a time is the evening before in New York. Null when none has a day.
 */
export function commonSession(days: ReadonlyArray<string | null>): string | null {
  const counts = new Map<string, number>();
  for (const day of days) if (day) counts.set(day, (counts.get(day) ?? 0) + 1);
  let best: string | null = null;
  let most = 0;
  for (const [day, count] of counts) {
    if (count > most || (count === most && best !== null && day > best)) {
      best = day;
      most = count;
    }
  }
  return best;
}

/** The newest of some dated prices: the latest session, then the latest time in it (a daily bar has none). */
export function newestQuote<T extends Pick<SessionQuote, "at" | "session">>(quotes: ReadonlyArray<T | null>): T | null {
  const time = (quote: T) => readQuoteStamp(quote.at)?.ms ?? 0;
  let best: T | null = null;
  for (const quote of quotes) {
    if (!quote) continue;
    if (!best || quote.session > best.session || (quote.session === best.session && time(quote) > time(best))) best = quote;
  }
  return best;
}

/** Closes up to the quote's session, so nothing on the card is newer than its price. All of them without a quote. */
export function closesThrough<T extends ChartDay>(series: ReadonlyArray<T> | null | undefined, session: string | null): T[] {
  return (series ?? []).filter((point) => {
    const day = readQuoteStamp(point.date)?.day;
    return day !== undefined && (session === null || day <= session);
  });
}

/** The longest break between the last stored close and the price that still draws as one line: a long weekend. */
const SEAM_DAYS = 7;
/** How far the quote's own previous close may sit from the stored one. A dividend moves it a little, a split a lot. */
const SEAM_DRIFT = 0.15;

/**
 * Does the price continue the stored closes? They are adjusted for splits and dividends as of their last fetch
 * (backend/agentdata/prices.py), so after a split the price and the older closes are in different units.
 */
function continues(points: ReadonlyArray<ChartDay>, quote: SessionQuote): boolean {
  const before = points[points.length - 2];
  if (!before) return false;
  if ((Date.parse(quote.session) - Date.parse(before.date)) / 86_400_000 > SEAM_DAYS) return false;
  if (quote.dayPct === null || quote.dayPct <= -100 || before.date !== previousTradingDay(quote.session)) return true;
  const previousClose = quote.price / (1 + quote.dayPct / 100);
  return Math.abs(previousClose / before.close - 1) <= SEAM_DRIFT;
}

/**
 * Up to three months of closes ending at the price on the card, in place of that session's stored close when there is
 * one, labelled with the days they really cover ("3 months to Dec 16", "Nov 20 to Dec 16"). With no quote to show the
 * line ends at the last close, and its label says which day that is. No line at all for fewer than ten closes, or for a
 * price that does not continue them.
 */
export function quoteLine(series: ReadonlyArray<ChartDay> | null | undefined, quote: SessionQuote | null, now: Date = new Date()): Pick<OgQuote, "spark" | "sparkLabel" | "sparkPct"> {
  const points = threeMonthCloses(closesThrough(series, quote?.session ?? null), quote?.price ?? null, quote?.at ?? null, now);
  if (points.length < 2 || (quote && !continues(points, quote))) return { spark: null, sparkLabel: null, sparkPct: null };
  const closes = points.map((point) => point.close);
  return { spark: closes, sparkLabel: chartSpan(points), sparkPct: periodChange(closes) };
}
