import Link from "next/link";
import type * as React from "react";

import { Empty, FOCUS, Ticker } from "@/components/oa/kit";
import { SECTION_TITLE } from "@/components/markets/open-panel";
import { HeadlineLine, RowTone } from "@/components/wire/news-read";
import { NEWS_TICKER, StockNews, sharedPriceDay } from "@/components/wire/stock-news";
import { ToneColumns } from "@/components/wire/tone-columns";
import { COMPANY_PAGE, type CompanyGroup } from "@/lib/wire-companies";
import { cardHeadline, splitByTone, totalOf } from "@/lib/wire-read";
import { WIRE_PAGE_SIZE, wireHref, type WireFilters } from "@/lib/wire-shared";

/**
 * The wire read by company, stock first (owner rule 7). One open block per company in the news: who it is and how the
 * stock is moving, how its news leans (said once per card, never as a mark on every headline), and the few
 * headlines worth opening as the evidence, whole and in sentence case. The whole card opens all its stories.
 * This is the page's one feed: each section splits its cards into good news on the left and mixed or bad on the right
 * (components/wire/tone-columns.tsx), about four a column in view and the rest behind one "Show N more", never a box
 * scrolling inside (owner, Nov 12). Past what is loaded, the same button becomes "More companies".
 */

/** `day`: the quote's day, unless the group heading already says it. */
function CompanyCard({ group, day, filters }: { group: CompanyGroup; day?: string | null; filters: WireFilters }) {
  // What happened today in one plain line (lib/wire-story.ts) when there is one; else one headline, at most 15 words
  // (owner rule 8). The card itself opens the rest.
  const lead = group.line ? null : cardHeadline(group.items, group.name ?? "", group.pct);
  return (
    // The whole card opens the company's stories; the stock and each headline keep their own links above it.
    // No "see more" arrow repeated on every card (owner, Nov 11).
    <article className="relative -mx-2 flex min-w-0 flex-col rounded-lg px-2 py-3 transition-colors hover:bg-oa-accent">
      {/* The same layout as its row in Most talked about. A card with no tone read sits in "No read yet", where its group
          header says so once, so it gets no tone line. No footer count: the card itself opens the rest. */}
      <StockNews
        className="flex-1"
        stock={<Ticker symbol={group.ticker} name={group.name} size={22} atOnce className={`relative z-10 ${NEWS_TICKER}`} />}
        tone={totalOf(group.tones) > 0 ? <RowTone counts={group.tones} stories={group.count} /> : null}
        quote={{ price: group.price, pct: group.pct, day }}
      >
        {group.line ? (
          <p className="text-pretty text-[15px] leading-[21px] text-oa-fg">{group.line}</p>
        ) : lead ? (
          <HeadlineLine item={lead} companyName={group.name ?? ""} className="relative z-10" />
        ) : null}
      </StockNews>
      <Link
        href={wireHref({ ...filters, limit: WIRE_PAGE_SIZE }, { ticker: group.ticker, theme: null })}
        prefetch={false}
        aria-label={`All ${group.count} ${group.count === 1 ? "story" : "stories"} about ${group.name || group.ticker}`}
        className="absolute inset-0 z-0 rounded-[inherit] outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_50%,transparent)]"
      />
    </article>
  );
}

/** The filters a fold belongs to: everything but the page size, which "More companies" grows within the same feed. */
function foldKey(filters: WireFilters): string {
  return JSON.stringify({ ...filters, limit: null });
}

/** One section's company cards, good news left and mixed or bad right, folded per column. */
function CompanyColumns({
  groups,
  filters,
  label,
  startOpen = false,
  more = null,
}: {
  groups: CompanyGroup[];
  filters: WireFilters;
  label: string;
  startOpen?: boolean;
  more?: React.ReactNode;
}) {
  // Good, mixed or bad, and not read yet; a section where no card has any tone read is one list (ToneColumns).
  const { good, bad, unread } = splitByTone(groups);
  const priceDay = sharedPriceDay({ good, bad, unread });
  const card = (group: CompanyGroup) => (
    <li key={group.ticker}>
      <CompanyCard group={group} day={priceDay ? null : group.priceDay} filters={filters} />
    </li>
  );
  return (
    <ToneColumns
      // A new filter is a new feed: it starts folded again, whatever the last one was left at.
      key={foldKey(filters)}
      good={good.map(card)}
      bad={bad.map(card)}
      unread={unread.map(card)}
      cut={4}
      variant="cards"
      label={label}
      priceDay={priceDay}
      startOpen={startOpen}
      more={more}
    />
  );
}

export function CompanyFeed({
  groups,
  filters,
  shown,
  canShowMore,
  signedIn,
}: {
  /** Companies with a line or a headline to show (`hasCardHeadline`), already filtered by the page before it picked their prices. */
  groups: CompanyGroup[];
  filters: WireFilters;
  /** How many company cards to show before "more companies". */
  shown: number;
  /** False once the URL is at its largest page, so the link never reloads the same page. */
  canShowMore: boolean;
  signedIn: boolean;
}) {
  if (!groups.length) {
    return (
      <Empty title="No companies in the news yet">
        {filters.topic || filters.q || filters.mine ? "Nothing matches these filters today." : "Headlines naming a company show up here as they land."}
      </Empty>
    );
  }
  const mine = filters.mine ? [] : groups.filter((group) => group.mine);
  const rest = (filters.mine ? groups : groups.filter((group) => !group.mine)).slice(0, shown);
  const total = filters.mine ? groups.length : groups.length - mine.length;
  const restLabel = filters.mine ? "Your companies" : "In the news today";
  return (
    <div className="mx-2 flex flex-col gap-8 sm:mx-0">
      {mine.length ? (
        <section>
          <h2 className={`mb-3 border-t border-oa-border pt-4 ${SECTION_TITLE}`}>Your companies</h2>
          <CompanyColumns groups={mine} filters={filters} label="Your companies" />
        </section>
      ) : null}
      {rest.length ? (
        <section>
          {/* Signed out the section has no visible title; screen readers still get one over its two tone headers. */}
          <h2 className={mine.length || signedIn ? `mb-3 border-t border-oa-border pt-4 ${SECTION_TITLE}` : "sr-only"}>{restLabel}</h2>
          <CompanyColumns
            groups={rest}
            filters={filters}
            label={restLabel}
            // A later page of the feed opens unfolded: the reader already asked for more.
            startOpen={shown > COMPANY_PAGE}
            more={
              canShowMore && total > rest.length ? (
                <Link
                  href={wireHref(filters, { limit: filters.limit + WIRE_PAGE_SIZE })}
                  prefetch={false}
                  scroll={false}
                  className={`mt-2 flex h-9 items-center justify-center rounded-lg text-[13px] font-medium text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg ${FOCUS}`}
                >
                  More companies ({total - rest.length})
                </Link>
              ) : null
            }
          />
        </section>
      ) : null}
    </div>
  );
}
