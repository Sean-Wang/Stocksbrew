import type { Metadata } from "next";
import type { ReactNode } from "react";

import { AppPage, Delta, Empty, NUM, PageHead } from "@/components/oa/kit";
import { BASKET_BENCHMARK, BASKET_WINDOWS, getBaskets, type Basket, type BasketWindow } from "@/lib/screener-themes";
import { ogImage } from "@/lib/og/url";
import Link from "next/link";

import { SignedBar, barDomain } from "@/components/oa/kit/tone";
import { StockLogo } from "@/components/stock-logo";

// Prices behind the basket returns move during the day; never freeze this page at build time.
export const revalidate = 300;

export function generateMetadata(): Metadata {
  const shareImage = ogImage(["page", "themes"], "Idea baskets with a reason for every stock", { daily: true });
  return {
    title: "Investment Themes as Stock Baskets: AI, Defense, Energy and More",
    description:
      "Ten investment themes, each written as a thesis with the companies that carry it, what each one does in the idea and what would break it. Performance is a hypothetical equal-weight basket.",
    alternates: { canonical: "/themes" },
    openGraph: {
      title: "Investment Themes as Stock Baskets · stocksbrew",
      description: "Investment themes as baskets of stocks, with the reasoning for every line.",
      url: "https://www.stocksbrew.online/themes",
      images: [shareImage],
    },
    twitter: { card: "summary_large_image", images: [shareImage] },
  };
}

/** One grid for the head row, the S&P 500 row and every basket, so the numbers line up in columns. */
// The idea column is capped so the leading names, with their logos, take the room (owner, Nov 12: "reduce first column width and add logos").
// This year's column is the wide one: it holds the only bar. The other windows are a figure each.
const ROW = "lg:grid lg:grid-cols-[1.75rem_11rem_minmax(0,1fr)_repeat(2,3.75rem)_10rem_3.75rem] lg:items-center lg:gap-x-4 xl:grid-cols-[1.75rem_minmax(14rem,18rem)_minmax(12rem,1fr)_repeat(2,4rem)_minmax(11rem,16rem)_4rem]";
const LEAD_WINDOW: BasketWindow = "ret_ytd";

/** This year's return is the ranking, so it alone is big and coloured; the other windows are plain figures beside it. */
function Pct({ value, lead = false }: { value: number | null | undefined; lead?: boolean }) {
  if (value == null) return <span className="text-[14px] text-oa-muted-fg">n/a</span>;
  return <Delta value={value} digits={1} className={lead ? "text-[17px] font-semibold tracking-[-0.02em]" : "!text-oa-muted-fg text-[14px]"} />;
}

/**
 * This year's return as a bar under its figure, every basket and the S&P 500 on one scale with one zero line, and a
 * tick where the S&P 500 stands, so each basket reads against it at a glance (owner VISUALS CHECK).
 */
function YearBar({ value, domain, spy, className = "" }: { value: number | null | undefined; domain: [number, number]; spy: number | null; className?: string }) {
  return <SignedBar value={value} domain={domain} mark={spy} strongZero className={`h-1.5 ${className}`} />;
}

/** The S&P 500 tick's key, said once over the bars (council, sweep 87: the black mark needed a name). */
function SpyKey() {
  return (
    <span className="inline-flex items-center gap-1.5 normal-case tracking-normal">
      <span aria-hidden="true" className="inline-block h-3 w-0.5 rounded-full bg-oa-fg" />
      S&amp;P 500
    </span>
  );
}

/** Wide screens: the year's bar with its figure beside it, so the figure sits on one line with the other windows'. */
function YearCell({ bar, children }: { bar: ReactNode; children: ReactNode }) {
  return (
    <span className="hidden items-center gap-3 lg:flex">
      <span className="min-w-0 flex-1">{bar}</span>
      <span className="min-w-[4.25rem] shrink-0 whitespace-nowrap text-right">{children}</span>
    </span>
  );
}

function BasketRow({ basket, index, domain, spy }: { basket: Basket; index: number; domain: [number, number]; spy: number | null }) {
  const priced = basket.perf.ret_1m?.priced ?? 0;
  const partial = priced > 0 && priced < basket.size;
  return (
    <li className="border-b border-oa-border last:border-b-0">
      <Link prefetch={false} href={`/themes/${basket.slug}`} className={`block px-2 py-3.5 outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent ${ROW}`}>
        <span className={`${NUM} hidden text-[12.5px] text-oa-muted-fg lg:block`}>{index + 1}</span>
        <span className="block min-w-0">
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-[16px] font-semibold leading-6 tracking-[-0.02em] text-oa-fg">{basket.name}</span>
            {/* Phone: this year's return is the number that leads the row, with its bar against the S&P 500. */}
            <span className="flex w-20 shrink-0 flex-col items-end gap-1 lg:hidden">
              <Pct value={basket.perf[LEAD_WINDOW]?.pct} lead />
              <YearBar value={basket.perf[LEAD_WINDOW]?.pct} domain={domain} spy={spy} className="w-full" />
            </span>
          </span>
          <span className="line-clamp-2 max-w-[70ch] text-[13.5px] leading-5 text-oa-muted-fg lg:line-clamp-1" title={basket.thesis}>{basket.thesis}</span>
          {/* Phone: the leading names with their logos (owner VISUALS CHECK), three at most, then how many more. */}
          <span className={`${NUM} mt-1 flex min-w-0 items-center gap-x-2.5 overflow-hidden text-[12.5px] leading-[18px] text-oa-muted-fg lg:hidden`}>
            {basket.lead.slice(0, 3).map((item) => (
              <span key={item.ticker} className="flex shrink-0 items-center gap-1 text-oa-fg">
                <StockLogo ticker={item.ticker} size={16} circle />
                {item.ticker}
              </span>
            ))}
            {basket.size > 3 ? <span className="shrink-0">+{basket.size - 3}</span> : null}
            {partial ? <span className="truncate">{`${priced} of ${basket.size} priced`}</span> : null}
          </span>
          {/* Phone: the other windows as plain figures on one line; only this year keeps its bar there (owner, Dec 3 and 17). */}
          <span className={`${NUM} mt-1.5 grid max-w-[22rem] grid-cols-3 gap-x-4 text-[12.5px] leading-[18px] text-oa-muted-fg lg:hidden`}>
            {BASKET_WINDOWS.filter((window) => window.id !== LEAD_WINDOW).map((window) => (
              <span key={window.id} className="whitespace-nowrap">
                {window.label} <Pct value={basket.perf[window.id]?.pct} />
              </span>
            ))}
          </span>
        </span>
        {/* One line tall and wrapping: whatever does not fit drops to the hidden second line whole, so no ticker is ever cut
            mid-letter. One name on small desktops, two from xl, three from 2xl, each with its own count of the rest. */}
        <span className={`${NUM} hidden h-5 min-w-0 flex-wrap content-start items-center gap-x-3 overflow-hidden text-[13px] leading-5 text-oa-muted-fg lg:flex`}>
          {basket.lead.slice(0, 3).map((item, i) => (
            <span key={item.ticker} className={`h-5 shrink-0 items-center gap-1.5 whitespace-nowrap text-oa-fg ${["flex", "hidden xl:flex", "hidden 2xl:flex"][i]}`}>
              <StockLogo ticker={item.ticker} size={18} circle eager />
              {item.ticker}
            </span>
          ))}
          {basket.size > 1 ? <span className="shrink-0 xl:hidden">+{basket.size - 1}</span> : null}
          {basket.size > 2 ? <span className="hidden shrink-0 xl:inline 2xl:hidden">+{basket.size - 2}</span> : null}
          {basket.size > 3 ? <span className="hidden shrink-0 2xl:inline">+{basket.size - 3}</span> : null}
          {partial ? <span className="shrink-0">{`${priced}/${basket.size} priced`}</span> : null}
        </span>
        {BASKET_WINDOWS.map((window) =>
          window.id === LEAD_WINDOW ? (
            <YearCell key={window.id} bar={<YearBar value={basket.perf[window.id]?.pct} domain={domain} spy={spy} />}>
              <Pct value={basket.perf[window.id]?.pct} lead />
            </YearCell>
          ) : (
            <span key={window.id} className="hidden whitespace-nowrap text-right lg:block">
              <Pct value={basket.perf[window.id]?.pct} />
            </span>
          ),
        )}
      </Link>
    </li>
  );
}

export default async function ThemesPage() {
  const { baskets } = await getBaskets();
  // Best this year first: the list is a ranking, and the S&P 500 row above it is the yardstick.
  const ranked = [...baskets].sort((a, b) => (b.perf[LEAD_WINDOW]?.pct ?? -Infinity) - (a.perf[LEAD_WINDOW]?.pct ?? -Infinity));
  const benchmark = baskets[0]?.benchmark ?? null;
  const lines = baskets.reduce((sum, basket) => sum + basket.size, 0);
  // One scale for every basket's year and the S&P 500's, so the bars read as one chart down the column.
  const spy = benchmark?.[LEAD_WINDOW] ?? null;
  const domain = barDomain([...baskets.map((basket) => basket.perf[LEAD_WINDOW]?.pct), spy]);

  const itemList = {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name: "Idea baskets",
    itemListElement: ranked.map((basket, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: basket.name,
      url: `https://www.stocksbrew.online/themes/${basket.slug}`,
    })),
  };

  return (
    <AppPage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(itemList) }} />
      <PageHead title="Idea baskets" />

      <section aria-label="Idea baskets, best this year first" className="min-w-0 border-y border-oa-border">
        {baskets.length === 0 ? (
          <Empty title="No baskets yet">Try again in a few minutes.</Empty>
        ) : (
          <>
            <div className={`oa-caption hidden h-10 border-b border-oa-border px-2 ${ROW}`}>
              <span />
              <span>
                {baskets.length} ideas, {lines} lines
              </span>
              <span className="hidden lg:block">Leading names</span>
              {BASKET_WINDOWS.map((window) =>
                window.id === LEAD_WINDOW ? (
                  // The tick's key sits over the bars it explains.
                  <span key={window.id} className="flex items-center justify-between gap-2 whitespace-nowrap">
                    {spy !== null ? <SpyKey /> : <span />}
                    <span className="text-oa-fg">{window.label} ↓</span>
                  </span>
                ) : (
                  <span key={window.id} className="text-right">
                    {window.label}
                  </span>
                ),
              )}
            </div>
            <p className="oa-caption flex items-center justify-between gap-3 border-b border-oa-border px-2 py-2.5 lg:hidden">
              <span>{baskets.length} ideas, best this year first</span>
              {spy !== null ? <SpyKey /> : null}
            </p>
            {benchmark ? (
              <div className={`border-b border-oa-border px-2 py-3 text-[14px] text-oa-muted-fg ${ROW}`}>
                <span className="hidden lg:block" />
                <span className="flex items-center justify-between gap-3">
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <StockLogo ticker={BASKET_BENCHMARK} size={18} circle eager />
                    S&amp;P 500 ({BASKET_BENCHMARK}), for scale
                  </span>
                  <span className="flex w-20 shrink-0 flex-col items-end gap-1 lg:hidden">
                    <Pct value={benchmark[LEAD_WINDOW]} />
                    <SignedBar value={spy} domain={domain} color="var(--oa-muted-fg)" strongZero className="h-1.5 w-full" />
                  </span>
                </span>
                <span className="hidden lg:block" />
                {BASKET_WINDOWS.map((window) =>
                  window.id === LEAD_WINDOW ? (
                    <YearCell key={window.id} bar={<SignedBar value={spy} domain={domain} color="var(--oa-muted-fg)" strongZero className="h-1.5" />}>
                      <Pct value={spy} />
                    </YearCell>
                  ) : (
                    <span key={window.id} className="hidden whitespace-nowrap text-right lg:block">
                      <Pct value={benchmark[window.id]} />
                    </span>
                  ),
                )}
              </div>
            ) : null}
            <ol>
              {ranked.map((basket, index) => (
                <BasketRow key={basket.slug} basket={basket} index={index} domain={domain} spy={spy} />
              ))}
            </ol>
          </>
        )}
      </section>
      {/* No footnote and no "About this page" (owner rule 8: no mechanics copy); the site footer says past returns
          promise nothing. */}
    </AppPage>
  );
}
