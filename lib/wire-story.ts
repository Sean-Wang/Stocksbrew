/**
 * One plain line per stock saying what happened in its news today, written by `backend/agentdata/news_story.py` from
 * the stock's stored headlines and its move (`tm_agent_news_story/{TICKER}`). The News page shows it in place of a
 * picked headline: a picked headline is the publisher's words for one story, often cut before its reason or an opinion
 * piece while the real news was elsewhere (owner, Dec 19: "the headlines are not explanatory").
 *
 * A line is only shown while at least one of the headlines it was written from is still among the stories the page
 * counts for that stock, so a line never outlives its news. Pure; the store read is in lib/wire.ts.
 */

import { titleKey } from "@/lib/wire-companies";
import type { WireItem } from "@/lib/wire-shared";

export type StoryCite = { id: string; title: string };

export type StoryLine = {
  ticker: string;
  line: string;
  /** The headlines it was written from, most important first. */
  cites: StoryCite[];
  /** The day move it was written against, when known: a line is hidden once the live move points the other way. */
  pct: number | null;
  writtenAt: string;
};

export type StoryLines = Record<string, StoryLine>;

/** At most this many words: a line past it is someone else's paragraph, not ours (the job asks for 18). */
const MAX_WORDS = 24;

/** A stored story doc as the page can use it, or null when it is malformed. */
export function toStoryLine(raw: unknown, fallbackTicker = ""): StoryLine | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as { ticker?: unknown; line?: unknown; cites?: unknown; pct?: unknown; written_at?: unknown };
  const ticker = String(data.ticker ?? fallbackTicker).trim().toUpperCase();
  const line = typeof data.line === "string" ? data.line.replace(/\s+/g, " ").trim() : "";
  if (!ticker || !line || line.split(" ").length > MAX_WORDS) return null;
  const cites = (Array.isArray(data.cites) ? data.cites : [])
    .map((cite) => {
      const value = cite as { id?: unknown; title?: unknown } | null;
      return value && value.id != null ? { id: String(value.id), title: typeof value.title === "string" ? value.title : "" } : null;
    })
    .filter((cite): cite is StoryCite => cite !== null);
  if (cites.length === 0) return null;
  const pct = typeof data.pct === "number" && Number.isFinite(data.pct) ? data.pct : null;
  return { ticker, line, cites, pct, writtenAt: typeof data.written_at === "string" ? data.written_at : "" };
}

/**
 * The ids and headline keys of every story in the page's window, per ticker, so a line can be checked against the
 * stories that stock is counted on (one feed's copy of a headline has another id than the next's: the key matches).
 */
export function storyIndex(items: readonly WireItem[], sinceMs: number, untilMs = Number.POSITIVE_INFINITY): Map<string, Set<string>> {
  const index = new Map<string, Set<string>>();
  for (const item of items) {
    const at = Date.parse(item.publishedAt);
    if (!Number.isFinite(at) || at < sinceMs || at >= untilMs) continue;
    const key = titleKey(item.title);
    for (const ticker of item.tickers) {
      const seen = index.get(ticker) ?? new Set<string>();
      seen.add(`id:${item.id}`);
      if (key) seen.add(`key:${key}`);
      index.set(ticker, seen);
    }
  }
  return index;
}

/** A move this small either way says nothing about direction: a line written at +0.2% still holds at -0.1%. */
const FLAT = 0.3;

/**
 * The stock's line, or null: when its main headline (the first it cites) has left the window (`storyIndex`), so a
 * line never outlives the story it leads with; or when `pct`, the move the page shows, points the other way from the
 * move the line was written against ("Nike fell after earnings" beside a green move the next morning).
 */
export function storyLineFor(lines: StoryLines, ticker: string, index: Map<string, Set<string>>, pct?: number | null): string | null {
  const story = lines[ticker];
  const seen = index.get(ticker);
  if (!story || !seen) return null;
  const lead = story.cites[0];
  if (!lead || !(seen.has(`id:${lead.id}`) || (lead.title && seen.has(`key:${titleKey(lead.title)}`)))) return null;
  if (typeof pct === "number" && story.pct !== null && Math.abs(pct) >= FLAT && Math.abs(story.pct) >= FLAT && Math.sign(pct) !== Math.sign(story.pct)) return null;
  return story.line;
}
