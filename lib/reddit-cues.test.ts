import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const docs = vi.hoisted(() => new Map<string, Record<string, unknown>>());
vi.mock("next/cache", () => ({ unstable_cache: (fn: unknown) => fn }));
vi.mock("@/lib/firebase-admin", () => ({
  adminFirestore: {
    collection: (name: string) => ({
      doc: (id: string) => ({ get: async () => ({ exists: docs.has(`${name}/${id}`), data: () => docs.get(`${name}/${id}`) }) }),
    }),
  },
}));

import { getRedditContextForTicker, getRedditCues } from "@/lib/reddit-cues";

const cue = { ticker: "NVDA", sentiment: "bearish", summary: "CEO worry", mention_count: 5 };
const RECENT = "2026-12-14T22:20:00Z";
const OLD = "2026-11-17T16:13:02+00:00";

describe("an old Reddit scan is no scan", () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: Date.parse("2026-12-15T07:00:00Z") });
    docs.clear();
  });
  afterEach(() => vi.useRealTimers());

  it("gives the latest scan only while its posts are recent", async () => {
    docs.set("reddit_snapshots/US__latest", { generated_at: RECENT, window_end: RECENT, tickers: [cue] });
    expect((await getRedditCues("US"))?.tickers).toHaveLength(1);
    docs.set("reddit_snapshots/US__latest", { generated_at: RECENT, window_end: OLD, tickers: [cue] });
    expect(await getRedditCues("US")).toBeNull();
  });

  it("does the same for one ticker's context, by the newest post when the doc says", async () => {
    docs.set("reddit_ticker_contexts/US__NVDA", { generated_at: RECENT, cue });
    expect((await getRedditContextForTicker("US", "nvda"))?.ticker_post_count).toBe(5);
    docs.set("reddit_ticker_contexts/US__NVDA", { generated_at: RECENT, window_end: OLD, cue });
    expect(await getRedditContextForTicker("US", "NVDA")).toBeNull();
    expect(await getRedditContextForTicker("US", "AMD")).toBeNull();
  });
});
