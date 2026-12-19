import type { Metadata } from "next";

import { AppPage, PageHead, fmtStampET } from "@/components/oa/kit";
import { EmailCapture } from "@/components/email-capture";
import { MarketingSchema } from "@/components/seo/marketing-schema";
import { CompanyFeed } from "@/components/wire/company-feed";
import { TalkedAbout } from "@/components/wire/news-read";
import { TickerStrip, WireFilterBar, WireSearch, WireStream } from "@/components/wire/wire-view";
import { getSessionUser } from "@/lib/auth-server";
import { getTrackedStocks } from "@/lib/watchlist";
import { loadWire, modelLabel } from "@/lib/wire";
import { COMPANY_PAGE, groupByCompany, labelFor, withoutShown } from "@/lib/wire-companies";
import { caseWireHeadlines } from "@/lib/wire-casing";
import { withHeadlineTones } from "@/lib/wire-headline-tone";
import { withLivePrices } from "@/lib/wire-prices";
import { loadLivePrices } from "@/lib/wire-prices-server";
import { countTones, hasCardHeadline, readTheWire, storiesBetween, storiesNaming } from "@/lib/wire-read";
import { storyIndex, storyLineFor } from "@/lib/wire-story";
import {
  WIRE_TOPICS,
  filterWire,
  groupByDay,
  WIRE_MAX_ROWS,
  WIRE_PAGE_SIZE,
  parseWireFilters,
  themeKey,
  type WireTopic,
} from "@/lib/wire-shared";
import { ogImage } from "@/lib/og/url";

export const dynamic = "force-dynamic";

const DESCRIPTION =
  "Which US companies are in the news today, how their stocks are moving and the headlines worth reading. Filter by topic or your own stocks.";

export function generateMetadata(): Metadata {
  const shareImage = ogImage(["page", "news"], "US stock news today, read by company", { daily: true });
  return {
    title: "US Stock Market News Today",
    description: DESCRIPTION,
    keywords: ["US stock market news", "stock news today", "stock market headlines", "company news", "earnings news"],
    alternates: { canonical: "/news" },
    openGraph: {
      title: "US Stock Market News Today · stocksbrew",
      description: DESCRIPTION,
      url: "https://www.stocksbrew.online/news",
      images: [shareImage],
    },
    twitter: { card: "summary_large_image", title: "US Stock Market News Today · stocksbrew", description: DESCRIPTION, images: [shareImage] },
  };
}

type SearchParams = Record<string, string | string[] | undefined>;

/** Any filter that narrows the wire below "everything today". */
function hasNarrowing(filters: { topic: unknown; mine: boolean; q: string }): boolean {
  return Boolean(filters.topic || filters.mine || filters.q);
}

export default async function NewsPage({ searchParams }: { searchParams?: SearchParams }) {
  const filters = parseWireFilters(searchParams);
  const now = Date.now();

  const session = await getSessionUser().catch(() => null);
  const [loaded, tracked, tickerLive] = await Promise.all([
    loadWire({ ticker: filters.ticker, now }),
    session ? getTrackedStocks(session.uid).catch(() => []) : Promise.resolve([] as string[]),
    // One stock's own latest quote, for the strip above its headlines; no ticker, no read.
    loadLivePrices(filters.ticker ? [filters.ticker] : []),
  ]);
  // Read by company: the last 24 hours, anchored on the newest headline so a quiet weekend still shows something.
  // Never later than now, so one headline stamped in the future cannot push the window past real news.
  const anchor = loaded.freshness.newestAt ? Math.min(now, Date.parse(loaded.freshness.newestAt)) : now;
  const since = anchor - 24 * 3_600_000;
  // Every headline the page can show in sentence case, before anything reads or groups them (owner rule 8): the
  // scraped capitals the shared casing cannot judge alone are lowered where the day's other writing has the word in
  // lower case (lib/wire-casing.ts). Only the last two days' stories, or a filtered stock's or theme's, reach the page.
  const names = Object.fromEntries(Object.entries(loaded.quotes).map(([ticker, quote]) => [ticker, quote.name]));
  const sentenceCased = (items: typeof loaded.items) =>
    caseWireHeadlines(items, names, {
      // The same wire gives the same words: its newest time, size, first and last story, and the stock it was read for.
      key: [loaded.freshness.newestAt ?? "", loaded.items.length, loaded.items[0]?.id ?? "", loaded.items.at(-1)?.id ?? "", filters.ticker ?? ""].join("|"),
      shown: (item) =>
        (filters.ticker ? item.tickers.includes(filters.ticker) : false) ||
        (filters.theme ? themeKey(loaded.labels[item.id]?.theme ?? "") === themeKey(filters.theme) : false) ||
        Date.parse(item.publishedAt) >= anchor - 48 * 3_600_000,
    });
  const wire = { ...loaded, items: sentenceCased(loaded.items) };
  // Tracked ids look like "US_NVDA".
  const mine = new Set(tracked.map((id) => id.replace(/^[A-Z]{2}_/, "").toUpperCase()));
  const mineSet = session && mine.size > 0 ? mine : null;
  // "My stocks" in a shared link means nothing to someone signed out, so it is dropped rather than showing an empty wire.
  const effective = { ...filters, mine: filters.mine && mineSet !== null };

  const themeOf = Object.fromEntries(Object.entries(wire.labels).map(([id, label]) => [id, label.theme]));
  const matched = filterWire(wire.items, effective, mineSet, themeOf);
  const visible = matched.slice(0, effective.limit);
  const days = groupByDay(visible, now);

  // Chip counts answer "how many would I see", so they ignore the topic filter itself.
  const withoutTopic = filterWire(wire.items, { ...effective, topic: null }, mineSet, themeOf);
  const topicCounts = Object.fromEntries(
    WIRE_TOPICS.map((topic) => [topic.id, withoutTopic.filter((item) => item.topics.includes(topic.id)).length]),
  ) as Record<WireTopic, number>;
  const mineCount = mineSet ? filterWire(wire.items, { ...effective, mine: true }, mineSet, themeOf).length : null;

  // The model labels, plus a tone from the headline's own words for the last two days' stories it has not read, so
  // a stock's news can be said to lean even when the labeller is behind (lib/wire-headline-tone.ts; kept apart).
  const labels = withHeadlineTones(wire.items, wire.labels, { sinceMs: anchor - 48 * 3_600_000, names });
  // A ticker or a theme reads as one time-ordered stream; everything else is read by stock.
  const streamView = Boolean(effective.ticker || effective.theme);
  const grouped = streamView ? [] : groupByCompany(matched, { sinceMs: since, quotes: wire.quotes, mine: mineSet, labels });
  // The most talked about stocks are about the whole market, so they only lead the unfiltered wire.
  const reading =
    streamView || hasNarrowing(effective)
      ? null
      : readTheWire(
          {
            items: wire.items,
            quotes: wire.quotes,
            labels,
            newestAt: wire.freshness.newestAt,
            labelledBy: modelLabel(wire.labelsMeta.model),
            labelledAt: wire.labelsMeta.updatedAt,
          },
          { nowMs: now, filters: effective, buzzLimit: 14, themeLimit: 5 },
        );
  // "My stocks" keeps stories that name a followed company; a roundup naming others must not put them under "Your companies".
  // Under "Most talked about", the feed goes on with the next companies rather than starting the same tickers over
  // (judges, ship 53): a stock ranked above is one tap away from its own stories. Followed stocks stay, so "your
  // companies" never loses one, and they keep their whole card.
  const shownAbove = reading?.buzz.flatMap((row) => (row.lead ? [row.lead] : [])) ?? [];
  const rankedAbove = new Set(reading?.buzz.map((row) => row.ticker) ?? []);
  const candidates = effective.mine ? grouped.filter((group) => group.mine) : grouped;
  const next = candidates.filter((group) => group.mine || !rankedAbove.has(group.ticker));
  // On a quiet day every company may already be ranked above; the feed then keeps them rather than saying none.
  // A card with no headline worth showing (every story bait, or none that fits 15 words) is left out first, counts
  // included, so the cards picked for prices below are exactly the ones the feed shows.
  // One stock, one tone on the page (council, Nov 12): a company also ranked in Most talked about takes that row's tone
  // and story count, so its card and its row say the same words and sit in the same column.
  const rankedTone = new Map((reading?.buzz ?? []).map((row) => [row.ticker, { tones: row.tones, count: row.count }]));
  // What happened to each stock today in one plain line (lib/wire-story.ts), in place of a picked headline, while the
  // story it leads with is still in this window. A card with a line needs no headline that fits. A followed stock
  // ranked above says the same line in both places: under "Your companies" a headline instead read worse ("Apple and 4
  // more stocks get analyst attention"), and that section is the owner's own view of their stocks.
  const index = storyIndex(wire.items, since, anchor + 1);
  const lineOf = (ticker: string, pct?: number | null) => storyLineFor(wire.storyLines, ticker, index, pct);
  const companies = withoutShown(next.length ? next : candidates, shownAbove)
    .map((group) => ({ ...group, line: lineOf(group.ticker) }))
    .filter((group) => group.line || hasCardHeadline(group))
    .map((group) => {
      const ranked = rankedTone.get(group.ticker);
      return ranked ? { ...group, ...ranked } : group;
    });
  // Each "more" step shows another page of companies; the URL's row limit caps how many steps there are.
  const step = Math.max(1, Math.round(effective.limit / WIRE_PAGE_SIZE));
  const shownCompanies = COMPANY_PAGE * step;
  const canShowMore = effective.limit < WIRE_MAX_ROWS;
  // One stock's lean over the last day, counted from the market's headlines as its row on the unfiltered page is, so the
  // two say the same. The ticker's own read is capped and unordered, so it can miss today's stories: only a fallback.
  const ticker = effective.ticker;
  const tickerMarket = ticker ? sentenceCased(storiesNaming(loaded.marketItems, ticker, since, anchor + 1)) : [];
  const tickerLabels = withHeadlineTones(tickerMarket, labels, { names });
  const tickerStories = (items: typeof wire.items) =>
    ticker ? storiesBetween(items, tickerLabels, since, anchor + 1).filter((item) => item.tickers.includes(ticker)) : [];
  const marketDay = tickerStories(tickerMarket);
  const tickerDay = marketDay.length ? marketDay : tickerStories(wire.items);
  // Its price and move as the cards show them: the latest quote with its day, else the snapshot's move alone.
  const snapshot = ticker ? wire.quotes[ticker] : undefined;
  const tickerQuote = ticker ? withLivePrices([{ ticker, name: snapshot?.name ?? ticker, pct: snapshot?.pct ?? null }], tickerLive, now)[0] : undefined;
  // Today's price and move on every card and row shown (owner rule 4), from each stock's latest quote, the one the stock
  // page reads, not the wire's snapshot, which can still hold yesterday's move. One batch read, bounded; only the cards
  // the feed shows (your companies, then this page of the rest) and the ranked rows.
  // The same cut CompanyFeed makes: your companies whole, then this page of the rest.
  const visibleCompanies = effective.mine
    ? companies.slice(0, shownCompanies)
    : [...companies.filter((group) => group.mine), ...companies.filter((group) => !group.mine).slice(0, shownCompanies)];
  const pricedTickers = [...visibleCompanies, ...(reading?.buzz ?? [])].map((row) => row.ticker);
  const live = streamView ? new Map() : await loadLivePrices(pricedTickers);
  // Checked again against the live move: a line written before the stock turned the other way is hidden, and so is a
  // card left with neither a line nor a headline that agrees with that move.
  const pricedCompanies = withLivePrices(companies, live)
    .map((group) => (group.line ? { ...group, line: lineOf(group.ticker, group.pct) } : group))
    .filter((group) => group.line || hasCardHeadline(group));
  const buzz = reading ? withLivePrices(reading.buzz, live).map((row) => ({ ...row, line: lineOf(row.ticker, row.pct) })) : [];

  return (
    <AppPage>
      <MarketingSchema
        path="/news"
        name="US Stock Market News Today"
        description={DESCRIPTION}
        breadcrumbLabel="US Stock Market News"
      />
      <PageHead
        title="News"
        className="[&>div]:gap-y-3"
        actions={<WireSearch filters={effective} />}
      />

      {wire.origin !== "none" && wire.freshness.state === "stale" ? (
        <p className="mb-5 border-y border-oa-border px-2 py-3 text-[14px] leading-5 text-oa-fg sm:px-0">
          This feed is paused. The newest headline is from {fmtStampET(wire.freshness.newestAt)}.
        </p>
      ) : null}

      {/* Stocks first (owner rule 7): the most talked about stocks, each with its top story, then every company's
          headlines in its own card below. No separate list of stories by theme: it showed the same headlines again,
          away from their stocks. */}
      {buzz.length ? <TalkedAbout rows={buzz} filters={effective} className="mb-8" /> : null}

      {/* No account needed: the morning email, for a signed-out reader (a signed-in one already gets it). */}
      {session || wire.items.length === 0 ? null : <EmailCapture source="news" className="mb-8" />}

      <WireFilterBar filters={effective} topicCounts={topicCounts} mineCount={mineCount} signedIn={Boolean(session)} />

      {effective.theme && !effective.ticker ? (
        <h2 className="mb-2 text-[20px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg sm:text-[22px]">
          {effective.theme} <span className="oa-mono tabular-nums text-[14px] font-normal tracking-normal text-oa-muted-fg">{matched.length} stories</span>
        </h2>
      ) : null}

      {effective.ticker ? (
        <TickerStrip
          ticker={effective.ticker}
          quote={tickerQuote}
          count={wire.items.length}
          tones={countTones(tickerDay, tickerLabels, (item) => Boolean(labelFor(tickerLabels, item, effective.ticker ?? "")))}
          toneStories={tickerDay.filter((item) => tickerLabels[item.id]?.scope !== "other").length}
          filters={effective}
        />
      ) : null}

      {streamView ? (
        <WireStream days={days} quotes={wire.quotes} filters={effective} shown={visible.length} total={matched.length} />
      ) : (
        <CompanyFeed groups={pricedCompanies} filters={effective} shown={shownCompanies} canShowMore={canShowMore} signedIn={Boolean(session)} />
      )}
    </AppPage>
  );
}
