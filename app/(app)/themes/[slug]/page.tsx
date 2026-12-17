import type { Metadata } from "next";
import { notFound } from "next/navigation";

import { AppPage, Delta, NUM, PageHead, Panel, StatStrip, type StatItem } from "@/components/oa/kit";
import { OverlayChart, type OverlayRange } from "@/components/screener/overlay-chart";
import { Panel as Section } from "@/components/backtest/results";
import { BookHead, BookLine, bookScales } from "@/components/themes-book/book";
import { ThemeActions } from "@/components/basket-agent/theme-actions";
import { limitFor } from "@/lib/entitlements";
import { canSeeLevels, getViewer } from "@/lib/entitlements-server";
import { INVESTMENT_THEMES } from "@/lib/investment-themes";
import { withoutZones } from "@/lib/screener-shared";
import { BASKET_BENCHMARK, BASKET_WINDOWS, getBasket, getBasketChart, type BasketLine } from "@/lib/screener-themes";
import { ogImage } from "@/lib/og/url";
import { thesisHolds } from "@/lib/theme-book-lines";
import Link from "next/link";

// Reads the viewer (cookies) and live prices, so it is rendered per request like the old theme page.
export const dynamic = "force-dynamic";

type Props = { params: { slug: string } };

const BASE = "https://www.stocksbrew.online";

/** The strip's other figures: a step smaller and in plain ink beside this year's. */
const QUIET_STAT = "!text-oa-fg text-[16px] font-medium";

export function generateStaticParams() {
  return INVESTMENT_THEMES.map((theme) => ({ slug: theme.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const basket = await getBasket(params.slug);
  if (!basket) return {};
  const title = `${basket.name}: idea basket of ${basket.size} stocks`;
  const shareImage = ogImage(["theme", basket.slug], `${basket.name}: the stocks in the basket and how it has done against the S&P 500`, { daily: true });
  return {
    title,
    description: basket.description,
    alternates: { canonical: `/themes/${basket.slug}` },
    openGraph: { title: `${title} · stocksbrew`, description: basket.description, url: `${BASE}/themes/${basket.slug}`, images: [shareImage] },
    twitter: { card: "summary_large_image", title: `${title} · stocksbrew`, description: basket.description, images: [shareImage] },
  };
}

export default async function ThemeBookPage({ params }: Props) {
  const [basket, viewer] = await Promise.all([getBasket(params.slug), getViewer()]);
  if (!basket) notFound();

  // The call is open to everyone; price zones only on stocks this viewer covers.
  const gate = (line: BasketLine): BasketLine =>
    line.row && !canSeeLevels(viewer, line.ticker) ? { ...line, row: withoutZones(line.row) } : line;
  const lines = basket.lines.map(gate);
  const alsoWatching = basket.alsoWatching.map(gate);
  const tickers = lines.map((line) => line.ticker);
  // The book and the names also watched share one scale, so every YTD bar compares.
  const scales = bookScales([...lines, ...alsoWatching]);

  const chart = await getBasketChart(tickers).catch(() => null);
  const ranges: OverlayRange[] = (chart?.ranges ?? []).map((range) => ({
    key: range.key,
    label: range.label,
    startDate: range.startDate,
    endDate: range.endDate,
    note: range.excluded.length > 0 ? `${range.members} of ${tickers.length} lines; ${range.excluded.join(", ")} had no price at the start` : null,
    lines: [
      { id: "basket", label: "Basket", color: "var(--oa-primary)", points: range.basket, pct: range.basketPct },
      ...(range.benchmark ? [{ id: "bench", label: `S&P 500 (${BASKET_BENCHMARK})`, color: "var(--oa-muted-fg)", dashed: true, points: range.benchmark, pct: range.benchmarkPct }] : []),
    ],
  }));
  const year = chart?.ranges.find((range) => range.key === "1Y") ?? chart?.ranges[chart.ranges.length - 1] ?? null;

  const stats: StatItem[] = BASKET_WINDOWS.map((window) => {
    const value = basket.perf[window.id];
    const bench = basket.benchmark[window.id];
    // This year is the figure the baskets are ranked on, so it alone keeps the strip's big size and its colour.
    const lead = window.id === "ret_ytd";
    return {
      label: window.label === "YTD" ? "This year" : window.label === "1M" ? "1 month" : window.label === "3M" ? "3 months" : "1 year",
      value: value ? <Delta value={value.pct} digits={1} className={lead ? "" : QUIET_STAT} /> : <span className="text-oa-muted-fg">n/a</span>,
      sub: value && bench !== null ? `S&P 500 ${bench >= 0 ? "+" : "−"}${Math.abs(bench).toFixed(1)}%` : undefined,
    };
  });
  if (year?.basketDrawdown !== null && year?.basketDrawdown !== undefined) {
    stats.push({
      label: "Worst fall",
      value: <Delta value={year.basketDrawdown} digits={1} className={QUIET_STAT} />,
      sub: year.benchmarkDrawdown !== null ? `${year.label}, S&P 500 −${Math.abs(year.benchmarkDrawdown).toFixed(1)}%` : `over ${year.label}`,
    });
  }

  const calls = { Add: 0, Hold: 0, Trim: 0 };
  for (const line of lines) if (line.row?.call) calls[line.row.call] += 1;
  // The call words people see (owner rule 8), only the ones that have stocks: "7 buy more · 3 keep".
  const callTally = [
    calls.Add ? `${calls.Add} buy more` : null,
    calls.Hold ? `${calls.Hold} keep` : null,
    calls.Trim ? `${calls.Trim} sell some` : null,
  ]
    .filter(Boolean)
    .join(" · ");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Article",
    headline: `${basket.name}: idea basket`,
    description: basket.description,
    url: `${BASE}/themes/${basket.slug}`,
    about: lines.map((line) => ({ "@type": "Corporation", name: line.company, tickerSymbol: line.ticker })),
    publisher: { "@type": "Organization", name: "stocksbrew", url: BASE },
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Idea baskets", item: `${BASE}/themes` },
      { "@type": "ListItem", position: 2, name: basket.name, item: `${BASE}/themes/${basket.slug}` },
    ],
  };

  return (
    <AppPage>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
      <PageHead
        crumb={
          <Link prefetch={false} href="/themes" className="hover:underline">
            Idea baskets
          </Link>
        }
        title={basket.name}
        actions={
          <div className="max-sm:hidden">
            <ThemeActions theme={basket.slug} symbols={tickers} compareLimit={limitFor("compare", viewer.plan)} />
          </div>
        }
      />

      {/* The numbers lead: returns, then the chart, full width. The thesis sits right above the book it explains. */}
      <div className="flex min-w-0 flex-col gap-5">
        <StatStrip stats={stats} />
        <Panel flush label="The basket against the S&P 500" right={<span>Hypothetical</span>}>
          <OverlayChart ranges={ranges} initialRange="1Y" emptyText="Not enough price history to draw this basket." />
        </Panel>
        <p className="px-2 text-[12.5px] leading-5 text-oa-muted-fg sm:px-0">Hypothetical equal-weight basket, picked with hindsight.</p>
      </div>
      <div className="mt-4 sm:hidden">
        <ThemeActions theme={basket.slug} symbols={tickers} compareLimit={limitFor("compare", viewer.plan)} />
      </div>

      <Section open className="mt-8" title="The thesis">
        {/* No "The idea" cell: it said the title again (judge89). What has to hold and what it leans on share the width. */}
        <dl className="grid gap-x-10 gap-y-5 px-2 sm:px-0 md:grid-cols-2">
          <div className="min-w-0">
            <dt className="oa-caption">What has to hold</dt>
            <dd className="mt-1 text-pretty text-[16px] leading-6 text-oa-fg">{thesisHolds(basket.slug, basket.holds)}</dd>
          </div>
          <div className="min-w-0">
            <dt className="oa-caption">Leans on</dt>
            <dd className="mt-1.5 flex flex-wrap gap-1.5">
              {basket.roles.map((role) => (
                <span key={role} className="rounded-md bg-oa-secondary px-2 py-0.5 text-[12.5px] leading-5 text-oa-fg">
                  {role}
                </span>
              ))}
            </dd>
          </div>
        </dl>
      </Section>

      <Section
        open
        id="book"
        className="mt-10"
        title="The book"
        aside={callTally ? <span className={NUM}>Our call: {callTally}</span> : undefined}
      >
        <BookHead />
        <ol>
          {lines.map((line, index) => (
            <BookLine key={line.ticker} line={line} index={index} scales={scales} />
          ))}
        </ol>
      </Section>

      {alsoWatching.length > 0 ? (
        <Section open className="mt-10" title="Also watching" aside="Not in the basket">
          <BookHead />
          <ol>
            {alsoWatching.map((line, index) => (
              <BookLine key={line.ticker} line={line} index={index} scales={scales} />
            ))}
          </ol>
        </Section>
      ) : null}

      {basket.resources.length > 0 ? (
        <Section open className="mt-10" title="Sources and further reading">
          <ul className="flex flex-col gap-1.5 px-2 sm:px-0">
            {basket.resources.map((resource) => (
              <li key={resource.href}>
                <a href={resource.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-8 items-center text-[14px] text-oa-primary hover:underline">
                  {resource.label}
                </a>
              </li>
            ))}
          </ul>
        </Section>
      ) : null}
    </AppPage>
  );
}
