import { getLandingUserContext } from "@/components/landing-data";
import { SidebarWatchRows, type WatchRow } from "@/components/oa/sidebar-watch-rows";
import { getLatestPriceQuotes } from "@/lib/firestore";
import { etWallTimeToUtcMs, getMarketSessionState, isNyseTradingDay, millisecondsUntilNextOpen, previousTradingDay, sessionCloseMinutes } from "@/lib/market-session";
import { readQuoteStamp } from "@/lib/quote-session";
import { etDayOfStamp } from "@/lib/quote-time";
import { normalizeStockSymbolParam } from "@/lib/stock-symbol";

/** The sidebar scrolls, so the list is long enough for most people; the rest are one click away on My stocks. */
const MAX_ROWS = 20;
const DAY_MS = 24 * 60 * 60 * 1000;
const US_OPEN_MINUTES = 9 * 60 + 30;
const IN_OPEN_MINUTES = 9 * 60 + 15;
const IN_CLOSE_MINUTES = 15 * 60 + 30;
/** India has no daylight saving: always UTC+5:30. */
const IST_MS = 5.5 * 60 * 60 * 1000;

type Market = "US" | "IN";
type WatchId = { id: string; ticker: string; market: Market };

/**
 * "US_BRK_B" -> BRK.B, "IN_BAJAJ_AUTO" -> BAJAJ-AUTO (backend/scripts/expand_universe.py writes NSE ids that way). The
 * price document's own ticker replaces this when there is one. Null for anything that is not one of our ids: it has no
 * price document and no stock page, and one holding a slash would fail the price read for the whole list.
 */
function readWatchId(raw: string): WatchId | null {
  const id = raw.trim().toUpperCase();
  const match = /^(US|IN)_([A-Z0-9][A-Z0-9_.&-]*)$/.exec(id);
  if (!match) return null;
  const market = match[1] as Market;
  const ticker = tickerOf(match[2]!.replace(/_/g, market === "IN" ? "-" : "."), market);
  return ticker ? { id, ticker, market } : null;
}

/** A ticker as it is printed, or null. A US one must also be an address the stock page accepts; NSE has names like M&M. */
function tickerOf(value: unknown, market: Market): string | null {
  if (typeof value !== "string") return null;
  if (market === "IN") {
    const ticker = value.trim().toUpperCase();
    return /^[A-Z0-9][A-Z0-9.&-]{0,15}$/.test(ticker) ? ticker : null;
  }
  try {
    return normalizeStockSymbolParam(value);
  } catch {
    return null;
  }
}

/** There is no NSE calendar here. On an Indian holiday this names a session that never ran, so the move is hidden. */
function isInTradingDay(day: string): boolean {
  const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
  return weekday !== 0 && weekday !== 6;
}

function shiftDay(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * DAY_MS).toISOString().slice(0, 10);
}

/** The session whose move was the newest there was at this instant: today's from the opening bell, else the one before. */
function sessionAt(ms: number, market: Market): string | null {
  const at = new Date(ms);
  if (market === "US") {
    const day = etDayOfStamp(at.toISOString());
    if (!day) return null;
    return isNyseTradingDay(day) && getMarketSessionState(at).minutesOfDay >= US_OPEN_MINUTES ? day : previousTradingDay(day);
  }
  const ist = new Date(ms + IST_MS);
  let day = ist.toISOString().slice(0, 10);
  if (isInTradingDay(day) && ist.getUTCHours() * 60 + ist.getUTCMinutes() >= IN_OPEN_MINUTES) return day;
  do day = shiftDay(day, -1);
  while (!isInTradingDay(day));
  return day;
}

/** When a session opens and closes, in epoch milliseconds. */
function sessionHours(day: string, market: Market): { open: number; close: number } {
  if (market === "IN") {
    const midnight = Date.parse(`${day}T00:00:00Z`) - IST_MS;
    return { open: midnight + IN_OPEN_MINUTES * 60_000, close: midnight + IN_CLOSE_MINUTES * 60_000 };
  }
  const [year, month, date] = day.split("-").map(Number) as [number, number, number];
  const at = (minutes: number) => etWallTimeToUtcMs(year, month, date, Math.floor(minutes / 60), minutes % 60);
  return { open: at(US_OPEN_MINUTES), close: at(sessionCloseMinutes(day)) };
}

/**
 * The session a quote's move belongs to, and the time to print for it. `captured_at` is one of three things (backend/providers/yfinance_provider.py):
 * the time of the last one-minute bar, the time of the read (so a 7 AM read still carries yesterday's move), or, when
 * only the daily bar came back, that bar's date written as midnight, which is a label and not a moment
 * (lib/quote-session.ts). Null for a time that is missing, unreadable, has no zone or is still to come.
 *
 * `at` never says more than is known: a price read after its session closed is that close, and a bar that only names a
 * day still trading is at least as fresh as its open.
 */
function quoteMoment(capturedAt: unknown, market: Market, now: number): { session: string; at: number } | null {
  if (typeof capturedAt !== "string" || !capturedAt.includes("T")) return null;
  const stamp = readQuoteStamp(capturedAt, market);
  if (!stamp || (stamp.ms !== null && stamp.ms > now)) return null;
  const session = stamp.ms === null ? stamp.day : sessionAt(stamp.ms, market);
  if (!session) return null;
  const { open, close } = sessionHours(session, market);
  return { session, at: stamp.ms !== null ? Math.min(stamp.ms, close) : close <= now ? close : open };
}

/** When the current session's move stops being the current one: the next opening bell. */
function nextOpen(now: number, market: Market): number {
  if (market === "US") return now + millisecondsUntilNextOpen(new Date(now));
  let day = new Date(now + IST_MS).toISOString().slice(0, 10);
  for (;;) {
    const open = Date.parse(`${day}T00:00:00Z`) + IN_OPEN_MINUTES * 60_000 - IST_MS;
    if (isInTradingDay(day) && open > now) return open;
    day = shiftDay(day, 1);
  }
}

/**
 * The signed-in person's own stocks with the current session's move, from the same quotes the stock pages print: one
 * read for the whole list. It streams in after the shell. Signed out there is no list to show; a failed price read, or a
 * quote from an earlier session, leaves the ticker without a move. The shell stays mounted for days, so each move also
 * carries the time it runs out and the time it is from.
 */
export async function SidebarWatchlist() {
  const user = await getLandingUserContext();
  if (!user.signedIn) return null;
  const byId = new Map<string, WatchId>();
  for (const raw of user.trackedIds) {
    const entry = readWatchId(raw);
    if (entry) byId.set(entry.id, entry);
    if (byId.size === MAX_ROWS) break;
  }
  const entries = [...byId.values()];
  const quotes = entries.length > 0 ? await getLatestPriceQuotes(entries.map((entry) => entry.id)).catch(() => null) : null;
  const now = Date.now();
  const rows: WatchRow[] = entries.map(({ id, ticker, market }) => {
    const doc = quotes?.get(id);
    const move: unknown = doc?.quote?.day_change_pct;
    const quoted = quoteMoment(doc?.captured_at, market, now);
    const current = typeof move === "number" && Number.isFinite(move) && quoted !== null && quoted.session === sessionAt(now, market);
    return {
      id,
      ticker: tickerOf(doc?.ticker, market) ?? ticker,
      market,
      move: current ? move : null,
      until: current ? nextOpen(now, market) : null,
      ...(current ? { at: quoted.at } : {}),
    };
  });
  return <SidebarWatchRows rows={rows} tracked={user.trackedIds.length > 0} />;
}
