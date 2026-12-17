import type { Metadata } from "next";

import { JsonLd, breadcrumbLd } from "@/components/docs/json-ld";
import { closeWords } from "@/lib/benchmark-day";
import { AppPage, Delta, NUM, PageHead, SourceLine, fmtCompact, fmtDay } from "@/components/oa/kit";
import { Panel } from "@/components/markets/open-panel";
import { shortSectorName } from "@/components/markets/sector-heatmap";
import { DataTable, type DataColumn, type DataRow } from "@/components/oa/kit/data-table";
import { SectorIcon } from "@/components/oa/sector-icon";
import { ogImage } from "@/lib/og/url";
import { sectorStats } from "@/lib/screener-shared";
import { callCounts } from "@/lib/sector-insights";
import { sectorHref } from "@/lib/seo/families";
import { getCoverage, sectorGroups } from "@/lib/seo/family-data";
import Link from "next/link";

/** Every sector we cover and how they moved. Each row opens /sectors/[slug]. */

/** The strongest move a column's tints run to; past 40% of the colour the ink on it would lose contrast. */
function strongest(values: ReadonlyArray<number | null | undefined>): number {
  return Math.max(1, ...values.map((value) => (typeof value === "number" && Number.isFinite(value) ? Math.abs(value) : 0)));
}

/**
 * A return on a tint as deep as the move is big, on one scale per column, so the table reads as a heat map. The day
 * (`lead`) is a size up from the longer returns beside it. Narrower on a phone, so both returns fit beside the name.
 */
function ReturnCell({ value, max, lead = false }: { value: number | null | undefined; max: number; lead?: boolean }) {
  const known = typeof value === "number" && Number.isFinite(value);
  const share = known ? Math.min(1, Math.abs(value) / max) : 0;
  const tint = !known || value === 0 ? undefined : `color-mix(in srgb, var(--signal-${value > 0 ? "bullish" : "bearish"}) ${Math.round(8 + share * 30)}%, transparent)`;
  return (
    <span className="inline-flex h-7 min-w-[3.875rem] items-center justify-end rounded-md px-1.5 sm:min-w-[4.5rem] sm:px-2" style={tint ? { background: tint } : undefined}>
      <Delta value={value} digits={1} className={`!text-oa-fg ${lead ? "text-[16px] font-semibold" : "text-[13px]"}`} />
    </span>
  );
}

/** A share of the sector's stocks (rising, our Buy more call). */
function ShareCell({ pct }: { pct: number | null }) {
  return <span className={`${NUM} text-[13px] text-oa-muted-fg`}>{pct === null ? "n/a" : `${pct}%`}</span>;
}

export const revalidate = 900;

const BASE = "https://www.stocksbrew.online";
const TITLE = "Stock Market Sectors: Performance by Sector Today, This Month and This Year";

export async function generateMetadata(): Promise<Metadata> {
  const coverage = await getCoverage();
  const count = sectorGroups(coverage).length;
  const description = `The ${count} sectors of the US stocks we cover, ranked by market value: the latest session, the last month and this year against the S&P 500, the share of stocks rising and our calls in each.`;
  const shareImage = ogImage(["page", "screener"], "US stock sectors", { daily: true });
  return {
    title: TITLE,
    description,
    alternates: { canonical: "/sectors" },
    openGraph: { title: `${TITLE} · stocksbrew`, description, url: `${BASE}/sectors`, images: [shareImage] },
    twitter: { card: "summary_large_image", title: `${TITLE} · stocksbrew`, description, images: [shareImage] },
  };
}

export default async function SectorsPage() {
  const coverage = await getCoverage();
  const stats = sectorStats(coverage.rows);
  const groups = new Map(sectorGroups(coverage).map((group) => [group.slug, group]));

  const columns: DataColumn[] = [
    { id: "sector", label: "Sector" },
    { id: "count", label: "Stocks", align: "right", hideOnMobile: true },
    { id: "day", label: "Day", align: "right" },
    { id: "m1", label: "1 month", align: "right", hideOnMobile: true },
    {
      id: "ytd",
      // The narrowest phones have no room for the words beside "Communication".
      label: (
        <>
          <span className="min-[360px]:hidden">YTD</span>
          <span className="max-[359px]:hidden">This year</span>
        </>
      ),
      align: "right",
    },
    { id: "adv", label: "Rising", align: "right", hideOnMobile: true, hint: "Share of the sector's stocks that rose in the latest session" },
    { id: "add", label: "Buy more", align: "right", hideOnMobile: true, hint: "Share of the sector's stocks where our call is Buy more" },
    { id: "cap", label: "Market value", align: "right", hideOnMobile: true },
  ];
  // One scale per column, so each column's tints compare.
  const scale = {
    day: strongest(stats.map((stat) => stat.change.day_pct)),
    m1: strongest(stats.map((stat) => stat.change.ret_1m)),
    ytd: strongest(stats.map((stat) => stat.change.ret_ytd)),
  };
  // The same two shares over every stock, said once in the title row for the Rising and Buy more columns.
  const everyRow = [...groups.values()].flatMap((group) => group.rows);
  const dayKnown = everyRow.filter((row) => typeof row.day_pct === "number" && Number.isFinite(row.day_pct));
  const risingAll = dayKnown.length ? Math.round((dayKnown.filter((row) => (row.day_pct as number) > 0).length / dayKnown.length) * 100) : null;
  const callsAll = callCounts(everyRow);
  const buyMoreAll = callsAll.total ? Math.round((callsAll.Add / callsAll.total) * 100) : null;
  const rows: DataRow[] = stats.map((stat) => {
    const calls = callCounts(groups.get(stat.slug)?.rows ?? []);
    // A long name is its short one on a phone ("Communication"), so the year's figure fits on screen.
    const short = stat.name.length > 14 ? shortSectorName(stat.name) : stat.name;
    const addShare = calls.total ? Math.round((calls.Add / calls.total) * 100) : null;
    return {
      key: stat.slug,
      href: sectorHref(stat.slug),
      cells: [
        <Link prefetch={false} key="s" href={sectorHref(stat.slug)} className="inline-flex items-center gap-2 font-medium text-oa-fg hover:underline">
          <SectorIcon id={stat.name} size={16} />
          {short === stat.name ? (
            stat.name
          ) : (
            <>
              <span className="sm:hidden">{short}</span>
              <span className="hidden sm:inline">{stat.name}</span>
            </>
          )}
        </Link>,
        <span key="n" className={`${NUM} text-[13px] text-oa-muted-fg`}>{stat.count}</span>,
        <ReturnCell key="d" value={stat.change.day_pct} max={scale.day} lead />,
        <ReturnCell key="m" value={stat.change.ret_1m} max={scale.m1} />,
        <ReturnCell key="y" value={stat.change.ret_ytd} max={scale.ytd} />,
        <ShareCell key="a" pct={stat.advancing === null ? null : Math.round(stat.advancing)} />,
        <ShareCell key="c" pct={addShare} />,
        <span key="v" className={`${NUM} text-[13px] text-oa-muted-fg`}>{fmtCompact(stat.marketCap, "$")}</span>,
      ],
      sort: [stat.name, stat.count, stat.change.day_pct ?? null, stat.change.ret_1m ?? null, stat.change.ret_ytd ?? null, stat.advancing, addShare, stat.marketCap],
    };
  });

  return (
    <AppPage>
      <JsonLd data={breadcrumbLd([{ name: "Sectors", path: "/sectors" }])} />
      <PageHead
        crumb={<Link prefetch={false} href="/screener">Screener</Link>}
        title="Stock market sectors"
        meta={<SourceLine source="Prices and company data" asOf={coverage.priceDay ? closeWords(coverage.priceDay, fmtDay(coverage.priceDay, true)) : undefined} />}
        actions={
          <span className="flex items-center gap-4">
            {risingAll !== null ? (
              <span className={`${NUM} text-[13px] text-oa-muted-fg max-sm:hidden`}>
                {risingAll}% of all stocks rose{buyMoreAll !== null ? `, ${buyMoreAll}% are Buy more` : ""}
              </span>
            ) : null}
            <Link prefetch={false} href="/heatmap" className="text-[13px] font-medium text-oa-primary hover:underline">
              Heat map
            </Link>
          </span>
        }
        note={false}
      />
      {/* Eleven sectors is a short list: every row shows, with no inner scroll box (judge89). */}
      <Panel flush>
        {/* The table's own 16px end padding sits on its last column, hidden on a phone: this makes it up, or the panel's
            clipped edge cuts the last figure. */}
        <div className="max-sm:pr-2.5">
          <DataTable columns={columns} rows={rows} initialSort={{ id: "cap", dir: "desc" }} stickyHeader={false} compact maxRows={0} />
        </div>
      </Panel>
    </AppPage>
  );
}
