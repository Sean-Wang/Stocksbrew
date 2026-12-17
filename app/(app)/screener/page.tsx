import type { Metadata } from "next";
import Link from "next/link";
import * as React from "react";

import { LockCard, ProMark } from "@/components/oa/gate";
import {
  AppPage,
  Chips,
  Delta,
  Empty,
  NUM,
  PageHead,
  SourceLine,
  Segmented,
  StatStrip,
  fmtCompact,
  fmtStampET,
} from "@/components/oa/kit";
import { Panel } from "@/components/markets/open-panel";
import { DataTable, type DataColumn, type DataRow } from "@/components/oa/kit/data-table";
import { ColumnPicker, FilterBar, type SectorOption } from "@/components/screener/filter-bar";
import { Menu, MenuLabel } from "@/components/screener/menu";
import { MyScreens, SaveScreen } from "@/components/screener/save-screen";
import { HeatLegend, SectorHeatGrid, SectorMap } from "@/components/screener/sector-map";
import { shortSectorName } from "@/components/markets/sector-heatmap";
import { SectorIcon } from "@/components/oa/sector-icon";
import { SelectAllCheck, SelectionBar, SelectionProvider } from "@/components/screener/selection";
import { ScreenerResults, type ResultRow } from "@/components/screener/results";
import { StockDirectory, type DirectoryGroup } from "@/components/screener/stock-directory";
import { CONTROL, PLAIN, PLAIN_ACTIVE } from "@/components/screener/controls";
import { Unknown } from "@/components/screener/shared";
import { can, limitFor } from "@/lib/entitlements";
import { canSeeLevels, getViewer } from "@/lib/entitlements-server";
import { getScreenerSnapshot } from "@/lib/screener";
import { loadSectorDay } from "@/lib/sector-day";
import { sectorDayStamp, withLiveDayMoves, withSectorFundDays } from "@/lib/sector-day-shared";
import { dayLabelFor } from "@/lib/session-label";
import { readSavedScreens, type SavedScreen } from "@/lib/screener-saved";
import { SAY_PARAM, readSaid, withSaid } from "@/lib/screener-plain";
import {
  CALL_COLUMN_IDS,
  ZONE_COLUMN_IDS,
  CAP_TIERS,
  DEFAULT_SORT,
  FIELD_BY_ID,
  SECTOR_PERIODS,
  TEXT_COLUMNS,
  applyFilters,
  availablePresets,
  countActiveFilters,
  describeRange,
  hasCallFilters,
  parseView,
  sectorSlug,
  sectorStats,
  sortHref,
  sortRows,
  viewHref,
  viewToQuery,
  withoutZones,
  EMPTY_FILTERS,
  ZONES,
  type CapTier,
  type ScreenPreset,
  type ScreenerRow,
  type ScreenerView,
  type SectorStat,
} from "@/lib/screener-shared";
import { StockLogo } from "@/components/stock-logo";
import { alsoClassesLabel, oneRowPerCompany } from "@/lib/share-class";
import { getUserDoc } from "@/lib/watchlist";
import { ogImage } from "@/lib/og/url";
import { shortCompanyName } from "@/lib/plain-copy";
import { AppLink } from "@/components/oa/app-link";

type SearchParams = Record<string, string | string[] | undefined>;

const BASE = "https://www.stocksbrew.online";
const PAGE_ROWS = 50;
/** With no screen chosen, the page opens on a short named list: the biggest companies. The rest is one tap away. */
const FIRST_LIST = 20;

export async function generateMetadata({ searchParams }: { searchParams: SearchParams }): Promise<Metadata> {
  const view = parseView(searchParams);
  const snapshot = await getScreenerSnapshot().catch(() => null);
  const presets = availablePresets(snapshot?.meta.coverage);
  const preset = view.preset ? presets.find((item) => item.slug === view.preset) ?? null : null;
  const custom = !preset && countActiveFilters(view.filters) > 0;
  const oneSector = custom && countActiveFilters(view.filters) === 1 && view.filters.sectors.length === 1;
  // A sector view is a page of its own only for a sector we actually cover. Any
  // other ?sector= value would otherwise make an indexable "Foo Stocks" page.
  // When the snapshot cannot be read we cannot tell, so the view keeps its own
  // canonical rather than being dropped from the index on a bad read.
  const sectorStat = oneSector && snapshot
    ? sectorStats(snapshot.rows).find((stat) => stat.slug === view.filters.sectors[0]) ?? null
    : null;
  const unknownSector = oneSector && snapshot !== null && sectorStat === null;

  let title = "Stock Screener: Filter US Stocks by Valuation, Growth and Price Action";
  let description =
    "Screen US stocks by sector, size, valuation, growth, margins, dividends, analyst targets, volatility and distance from the 52-week range. Every screen is a link you can share.";
  let canonical = "/screener";
  if (view.tab === "sectors") {
    title = "Stock Market Map by Sector: Each Sector's Biggest Movers";
    description = "The biggest movers in each sector, sized and coloured by how far they moved. Pick a sector to screen it.";
    canonical = "/screener?tab=sectors";
  } else if (preset) {
    title = `${preset.name}: stock screen`;
    description = preset.description;
    canonical = `/screener?preset=${preset.slug}`;
  } else if (oneSector && !unknownSector) {
    const name = sectorStat?.name ?? view.filters.sectors[0]!.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
    title = `${name} Stocks: Screen by Valuation, Growth and Price Action`;
    description = `Screen US ${name.toLowerCase()} stocks by valuation, growth, margins, analyst targets and price action.`;
    canonical = `/screener?sector=${view.filters.sectors[0]}`;
  }
  const shareImage = ogImage(["page", "screener"], "The US stock screener: today's read of the market", { daily: true });
  return {
    title,
    description,
    alternates: { canonical },
    // A hand-built filter combination is somebody's working state, not a page to index.
    robots: (custom && !oneSector) || unknownSector ? { index: false, follow: true } : undefined,
    openGraph: { title: `${title} · stocksbrew`, description, url: `${BASE}${canonical}`, images: [shareImage] },
    twitter: { card: "summary_large_image", title: `${title} · stocksbrew`, description, images: [shareImage] },
  };
}

function SortLabel({
  view,
  id,
  numeric,
  locked = false,
  said = null,
  children,
}: {
  view: ScreenerView;
  id: string;
  numeric: boolean;
  locked?: boolean;
  /** The sentence the screen came from, kept on the link so re-sorting does not empty the box. */
  said?: string | null;
  children: React.ReactNode;
}) {
  const active = view.sort.id === id && !locked;
  // Sorting the market by our call is the same list as filtering by it, so it follows the same rule.
  if (locked) return <span className="tracking-[inherit]">{children}</span>;
  return (
    <Link
      href={withSaid(sortHref(view, id, numeric), said)}
      scroll={false}
      prefetch={false}
      aria-label={`Sort by this column${active ? (view.sort.dir === "desc" ? ", now highest first" : ", now lowest first") : ""}`}
      className={`inline-flex items-center gap-1 rounded tracking-[inherit] outline-none hover:text-oa-fg focus-visible:underline ${active ? "text-oa-fg" : ""}`}
    >
      {children}
      {/* Only the sorted column carries an arrow: a hidden arrow on every column cost the table its last column at 1280. */}
      {active ? (
        <span aria-hidden="true" className="text-oa-primary">
          {view.sort.dir === "asc" ? "↑" : "↓"}
        </span>
      ) : null}
    </Link>
  );
}

/** What every result row carries whatever the columns: the stock, the phone row's fixed figures, and the P/E window its mark is judged against. */
const BASE_FIELDS = ["symbol", "name", "spark", "price", "day_pct", "call", "pe_hist_from", "pe_hist_to"] as const;
const EARNINGS_FIELDS = ["earnings_date", "earnings_time", "earnings_in_days"] as const;

function columnMeta(id: string): { short: string; hint: string; numeric: boolean; sortable: boolean } {
  const field = FIELD_BY_ID.get(id);
  if (field) return { short: field.short, hint: field.label, numeric: true, sortable: true };
  const text = TEXT_COLUMNS.find((column) => column.id === id);
  return { short: text?.short ?? id, hint: text?.label ?? id, numeric: id === "spark", sortable: true };
}

/** One of the ready-made lists in the toolbar's second row: its name and how many stocks it finds today. */
function ListLink({ href, name, count, active, title }: { href: string; name: string; count: number | null; active: boolean; title?: string }) {
  return (
    <AppLink href={href} title={title} aria-current={active ? "true" : undefined} className={`${PLAIN} ${active ? PLAIN_ACTIVE : ""}`}>
      {name}
      {count != null ? <span className={`${NUM} text-[12.5px] font-normal text-oa-muted-fg`}>{count}</span> : null}
    </AppLink>
  );
}

/** The same screen as a menu line, with the sentence that says what it looks for. */
function PresetLine({ preset, count, active, locked }: { preset: ScreenPreset; count: number; active: boolean; locked: boolean }) {
  return (
    <Link prefetch={false}
      href={`/screener?preset=${preset.slug}`}
      aria-current={active ? "true" : undefined}
      className={`block px-3 py-2 outline-none hover:bg-oa-accent focus-visible:bg-oa-accent ${active ? "bg-oa-secondary" : ""}`}
    >
      <span className="flex items-center justify-between gap-3">
        <span className="min-w-0 text-[14px] font-medium leading-5 text-oa-fg">{preset.name}</span>
        {locked ? <ProMark /> : <span className={`${NUM} shrink-0 text-[12.5px] text-oa-muted-fg`}>{count}</span>}
      </span>
      <span className="mt-0.5 block text-[12.5px] leading-[18px] text-oa-muted-fg">{preset.description}</span>
    </Link>
  );
}

function describeScreen(view: ScreenerView, sectors: SectorOption[]): string[] {
  const { filters } = view;
  const parts: string[] = [];
  if (filters.q) parts.push(`“${filters.q}”`);
  if (filters.sectors.length) parts.push(filters.sectors.map((slug) => sectors.find((sector) => sector.slug === slug)?.name ?? slug).join(" or "));
  if (filters.caps.length) parts.push(`${filters.caps.map((id) => CAP_TIERS.find((tier) => tier.id === id)?.label ?? id).join(" or ")} cap`);
  if (filters.calls.length) parts.push(`Our call ${filters.calls.join(" or ")}`);
  if (filters.zones.length) parts.push(filters.zones.map((id) => ZONES.find((zone) => zone.id === id)?.label ?? id).join(" or "));
  for (const [id, range] of Object.entries(filters.ranges)) {
    const field = FIELD_BY_ID.get(id);
    if (field) parts.push(describeRange(field, range));
  }
  return parts;
}

/** One sector's figures over its screen. The day's move is the strip's one colour; the longer returns stay in ink. */
function SectorStrip({ stat, dayLabel }: { stat: SectorStat; dayLabel: string }) {
  return (
    <StatStrip
      className="mb-4"
      stats={[
        { label: stat.name, value: `${stat.count}`, sub: "stocks" },
        { label: "Market value", value: fmtCompact(stat.marketCap, "$") },
        { label: dayLabel, value: <Delta value={stat.change.day_pct} />, sub: stat.advancing === null ? undefined : `${stat.advancing.toFixed(0)}% of names up` },
        { label: "1 month", value: <Delta value={stat.change.ret_1m} className="!text-oa-fg" /> },
        { label: "This year", value: <Delta value={stat.change.ret_ytd} className="!text-oa-fg" /> },
      ]}
    />
  );
}

export default async function ScreenerPage({ searchParams }: { searchParams: SearchParams }) {
  const [snapshot, viewer] = await Promise.all([getScreenerSnapshot().catch(() => null), getViewer()]);

  if (!snapshot) {
    return (
      <AppPage>
        <PageHead label="Explore" title="Stock screener" />
        <Panel>
          <Empty title="The screener is unavailable right now">Try again in a few minutes.</Empty>
        </Panel>
      </AppPage>
    );
  }

  const { meta } = snapshot;
  const plan = viewer.plan;
  const presets = availablePresets(meta.coverage);
  const view = parseView(searchParams, presets);
  const activePreset = view.preset ? presets.find((preset) => preset.slug === view.preset) ?? null : null;
  const hasScreen = activePreset !== null || countActiveFilters(view.filters) > 0;
  // The words a screen was typed as ("cheap chip stocks growing 20%+"), when it came from the box.
  const said = view.tab === "screen" ? readSaid(searchParams[SAY_PARAM]) : null;

  // The call is open to everyone. Price zones belong to covered stocks (every stock on Pro),
  // so strip them before anything else touches the rows: no filter or sort can leak them.
  const rows = snapshot.rows.map((row) => (canSeeLevels(viewer, row.symbol) ? row : withoutZones(row)));
  // Listing the whole market by our call or zones is Pro: filtering on them, and sorting by them.
  const canCallFilters = can("screener_call_filters", plan);
  const lockedByCall = hasCallFilters(view.filters) && !canCallFilters;
  const sort = CALL_COLUMN_IDS.has(view.sort.id) && !canCallFilters ? DEFAULT_SORT : view.sort;

  const sectorOptions: SectorOption[] = sectorStats(rows)
    .map((stat) => ({ slug: stat.slug, name: stat.name, count: stat.count }))
    .sort((a, b) => a.name.localeCompare(b.name));
  const capCounts: Partial<Record<CapTier, number>> = {};
  for (const row of rows) if (row.cap_tier) capCounts[row.cap_tier] = (capCounts[row.cap_tier] ?? 0) + 1;
  const availableFields = Object.entries(meta.coverage ?? {})
    .filter(([id, count]) => FIELD_BY_ID.has(id) && count >= 20)
    .map(([id]) => id);

  // A sector's day is its sector fund's move and the stocks' day moves are their live quotes, the same figures Market
  // today shows (lib/sector-day-shared.ts); read only where the page shows a sector's day.
  const onlySectorSlug = view.tab !== "sectors" && view.filters.sectors.length === 1 ? view.filters.sectors[0]! : null;
  const sectorDay = view.tab === "sectors" || onlySectorSlug ? await loadSectorDay() : null;
  const dayRows = sectorDay ? withLiveDayMoves(rows, sectorDay.live) : rows;
  const dayStamp = sectorDay ? sectorDayStamp(sectorDay.funds, dayRows) : meta.generated_at;
  // "Today" only over today's session; else the day the figures are from ("Yesterday", "Friday").
  const dayLabel = dayLabelFor(dayStamp, "Today");
  const upLabel = dayLabelFor(dayStamp, "Up today", Date.now(), (label) => `Up ${label.words === "yesterday" ? "yesterday" : `on ${label.words}`}`);
  const asOf = fmtStampET(view.tab === "sectors" && view.period === "day_pct" ? dayStamp ?? meta.generated_at : meta.generated_at);
  const tabs = [
    { id: "screen", label: "Screen", href: viewHref({ ...view, tab: "screen" }), count: meta.row_count },
    { id: "sectors", label: "Sectors", href: viewHref({ ...view, tab: "sectors" }), count: sectorOptions.length },
  ];

  // The lede and the as-of time are printed in full in the page note; the title row carries the view switch.
  const head = (
    <PageHead
      title={view.tab === "sectors" ? "Stock sectors" : "Find stocks"}
      meta={<SourceLine asOf={asOf} />}
      // Sectors: the as-of time on the title row, no "About this page" at the foot (owner rule 8).
      note={view.tab !== "sectors"}
      inline
      // A phone's title row has no room beside the view switch for the time (it ran into the title).
      // The title keeps its own width there, so a switch that does not fit goes under it instead of over it.
      className={`max-sm:[&_.oa-head-compact]:hidden max-sm:[&>div]:gap-x-2 max-sm:[&>div>div:first-child]:basis-auto ${view.tab === "sectors" ? "" : "[&_.oa-head-lede]:hidden"}`}
      // Below 410px "Stock sectors" and the switch only share a row without the switch's counts.
      actions={<Segmented items={tabs} current={view.tab} label="Screener view" className="max-[409px]:[&_a>span]:hidden" />}
    />
  );

  /* ── Sectors tab ─────────────────────────────────────────────────────── */
  if (view.tab === "sectors") {
    const stats = sectorDay ? withSectorFundDays(sectorStats(dayRows, view.period), sectorDay.funds) : sectorStats(rows, view.period);
    const sectorHref = (slug: string) => viewHref({ ...view, tab: "screen", preset: null, filters: { ...EMPTY_FILTERS, sectors: [slug] }, sort: DEFAULT_SORT });
    const periodLabelOf = (id: string, label: string) => (id === "day_pct" ? dayLabel : label);
    const periodLabel = periodLabelOf(view.period, SECTOR_PERIODS.find((item) => item.id === view.period)?.label ?? "Today");
    // The period picked above the map is the table's lead: the one column of returns in colour and weight. It is on
    // screen at every width, and where there is room for only so many, a period nobody picked makes way for it.
    const periodMove = (key: string, id: typeof view.period, value: number | null | undefined) =>
      id === view.period ? (
        <span key={key} className="font-semibold">
          <Delta value={value} />
        </span>
      ) : (
        <Delta key={key} value={value} className="!text-oa-muted-fg" />
      );
    const sectorColumns: DataColumn[] = [
      { id: "sector", label: "Sector" },
      // Stocks and 1W only on very wide screens: at 1280 all ten columns ran past the card and cut off Worst.
      { id: "count", label: "Stocks", align: "right", wideOnly: true },
      { id: "cap", label: "Mkt value", align: "right", hideOnMobile: true },
      {
        id: "day",
        // The narrowest phones have no room for "Wednesday" beside "Communication"; the chips above name the day.
        label: (
          <>
            <span className="min-[360px]:hidden">Day</span>
            <span className="max-[359px]:hidden">{dayLabel}</span>
          </>
        ),
        align: "right",
        hideOnMobile: view.period === "ret_ytd",
      },
      { id: "week", label: "1W", align: "right", wideOnly: view.period !== "ret_1w" },
      { id: "month", label: "1M", align: "right", wideOnly: view.period === "ret_1w" },
      { id: "ytd", label: "YTD", align: "right", hideOnMobile: view.period !== "ret_ytd" },
      { id: "adv", label: upLabel, align: "right", hideOnMobile: true, hint: `Share of the sector's stocks that are ${upLabel.charAt(0).toLowerCase()}${upLabel.slice(1)}` },
      { id: "best", label: "Best", hideOnMobile: true, sortable: false },
      { id: "worst", label: "Worst", hideOnMobile: true, sortable: false },
    ];
    const sectorRows: DataRow[] = stats.map((stat) => {
      // A long name is its short one on a phone ("Communication"), so the picked period fits on screen.
      const short = stat.name.length > 14 ? shortSectorName(stat.name) : stat.name;
      return {
        key: stat.slug,
        href: sectorHref(stat.slug),
        sort: [stat.name, stat.count, stat.marketCap, stat.change.day_pct ?? null, stat.change.ret_1w ?? null, stat.change.ret_1m ?? null, stat.change.ret_ytd ?? null, stat.advancing, null, null],
        cells: [
          <Link prefetch={false} key="s" href={sectorHref(stat.slug)} className="inline-flex items-center gap-2 font-medium text-oa-fg hover:underline">
            <SectorIcon id={stat.name} size={15} />
            {short === stat.name ? (
              stat.name
            ) : (
              <>
                <span className="sm:hidden">{short}</span>
                <span className="hidden sm:inline">{stat.name}</span>
              </>
            )}
          </Link>,
          <span key="c" className={NUM}>{stat.count}</span>,
          <span key="m" className={NUM}>{fmtCompact(stat.marketCap, "$")}</span>,
          periodMove("d", "day_pct", stat.change.day_pct),
          periodMove("w", "ret_1w", stat.change.ret_1w),
          periodMove("mo", "ret_1m", stat.change.ret_1m),
          periodMove("y", "ret_ytd", stat.change.ret_ytd),
          stat.advancing === null ? <Unknown key="a" /> : <span key="a" className={NUM}>{stat.advancing.toFixed(0)}%</span>,
          stat.best ? (
            <span key="b" className="inline-flex items-center gap-2">
              <Link prefetch={false} href={`/stock/${stat.best.symbol}`} className={`${NUM} inline-flex items-center gap-1.5 text-[13px] font-medium text-oa-fg hover:underline`}>
                <StockLogo ticker={stat.best.symbol} size={16} />
                {stat.best.symbol}
              </Link>
              <Delta value={stat.best.pct} digits={1} className="text-[13px] !text-oa-muted-fg" />
            </span>
          ) : null,
          stat.worst ? (
            <span key="wo" className="inline-flex items-center gap-2">
              <Link prefetch={false} href={`/stock/${stat.worst.symbol}`} className={`${NUM} inline-flex items-center gap-1.5 text-[13px] font-medium text-oa-fg hover:underline`}>
                <StockLogo ticker={stat.worst.symbol} size={16} />
                {stat.worst.symbol}
              </Link>
              <Delta value={stat.worst.pct} digits={1} className="text-[13px] !text-oa-muted-fg" />
            </span>
          ) : null,
        ],
      };
    });

    return (
      <AppPage>
        {head}
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
          <Chips
            current={view.period}
            items={SECTOR_PERIODS.map((item) => ({ id: item.id, label: periodLabelOf(item.id, item.label), href: viewHref({ ...view, period: item.id }) }))}
          />
          <HeatLegend period={view.period} label={periodLabel} />
        </div>
        <div className="mb-8 min-w-0">
          <div className="hidden lg:block">
            <SectorMap
              rows={dayRows}
              stats={stats}
              period={view.period}
              sectorHref={sectorHref}
              allHref={viewHref({ ...view, tab: "screen", preset: null, filters: EMPTY_FILTERS, sort: DEFAULT_SORT })}
            />
          </div>
          {/* Below 1024px the stock map's tiles would be too small for their words: the sector map instead. */}
          <div className="lg:hidden">
            <SectorHeatGrid stats={stats} period={view.period} sectorHref={sectorHref} />
          </div>
        </div>
        <Panel
          flush
          label="Sectors"
          right={<span className="hidden sm:inline">Weighted by market value. Best and worst: {periodLabel.toLowerCase()}</span>}
        >
          {/* The table's own 16px end padding sits on its last column, hidden on a phone: this makes it up, or the panel's
              clipped edge cuts the last figure. */}
          <div className="max-sm:pr-2">
            <DataTable columns={sectorColumns} rows={sectorRows} initialSort={{ id: "cap", dir: "desc" }} stickyHeader={false} />
          </div>
        </Panel>
      </AppPage>
    );
  }

  /* ── Screen tab ──────────────────────────────────────────────────────── */
  const matched = lockedByCall ? [] : sortRows(applyFilters(rows, view.filters), sort);
  // Rows are rendered on the server, so the page carries only the rows it shows.
  const requested = Number(Array.isArray(searchParams.n) ? searchParams.n[0] : searchParams.n);
  const firstList = !hasScreen && sort.id === DEFAULT_SORT.id && sort.dir === DEFAULT_SORT.dir && !Number.isFinite(requested);
  const shownCount = Number.isFinite(requested) ? Math.min(Math.max(PAGE_ROWS, Math.floor(requested)), 1000) : firstList ? FIRST_LIST : PAGE_ROWS;
  // One row per company: GOOGL and GOOG are one Alphabet row that names the other class. Counts stay per ticker.
  // The short list names twenty companies, so a folded share class (GOOG under GOOGL) does not leave it at nineteen.
  let take = shownCount;
  if (firstList) {
    while (take < matched.length && oneRowPerCompany(matched.slice(0, take), (row) => row.symbol).rows.length < FIRST_LIST) take += 1;
  }
  const page = matched.slice(0, take);
  // A search shows every class it matched, so someone who typed GOOG sees GOOG.
  const { rows: shown, also: otherClasses } = view.filters.q
    ? { rows: page, also: new Map<string, string[]>() }
    : oneRowPerCompany(page, (row) => row.symbol);
  const remaining = matched.length - page.length;
  const moreHref = (count: number) => {
    const href = withSaid(viewHref(view), said);
    return `${href}${href.includes("?") ? "&" : "?"}n=${count}`;
  };
  const presetCounts = new Map(presets.map((preset) => [preset.slug, applyFilters(snapshot.rows, { ...EMPTY_FILTERS, ...preset.filters }).length]));

  let saved: SavedScreen[] = [];
  if (viewer.uid) {
    const doc = await getUserDoc(viewer.uid).catch(() => null);
    saved = readSavedScreens((doc as { saved_screens?: unknown } | null)?.saved_screens);
  }
  const savedLimit = limitFor("saved_screens", plan);
  const currentQuery = hasScreen ? viewToQuery(view) : "";
  const description = describeScreen(view, sectorOptions);
  const onlySectorStats = onlySectorSlug ? sectorStats(dayRows).find((stat) => stat.slug === onlySectorSlug) ?? null : null;
  const onlySector = onlySectorStats && sectorDay ? withSectorFundDays([onlySectorStats], sectorDay.funds)[0]! : onlySectorStats;

  const columns: DataColumn[] = [
    { id: "_select", label: <SelectAllCheck symbols={shown.map((row) => row.symbol)} />, sortable: false },
    { id: "symbol", label: <SortLabel said={said} view={{ ...view, sort }} id="symbol" numeric={false}>Stock</SortLabel>, sortable: false },
    ...view.columns.map((id): DataColumn => {
      const info = columnMeta(id);
      const callColumn = CALL_COLUMN_IDS.has(id);
      return {
        id,
        align: info.numeric || FIELD_BY_ID.has(id) ? "right" : "left",
        hint: info.hint,
        sortable: false,
        label: (
          <span className="inline-flex items-center gap-1.5">
            <SortLabel said={said} view={{ ...view, sort }} id={id} numeric={info.numeric} locked={callColumn && !canCallFilters}>
              {info.short}
            </SortLabel>
            {ZONE_COLUMN_IDS.has(id) && plan !== "pro" ? <ProMark /> : null}
          </span>
        ),
      };
    }),
  ];
  const screensMenu = (label: string, align: "left" | "right") => (
    <Menu label={label} align={align} width="w-[22rem]" plain>
      <div className="pb-1.5">
        {saved.length > 0 ? (
          <div className="border-b border-oa-border px-3 py-2.5">
            <MyScreens screens={saved} currentQuery={currentQuery} />
          </div>
        ) : null}
        <MenuLabel>Ready-made</MenuLabel>
        {presets.map((preset) => (
          <PresetLine
            key={preset.slug}
            preset={preset}
            count={presetCounts.get(preset.slug) ?? 0}
            active={activePreset?.slug === preset.slug}
            locked={Boolean(preset.pro) && !canCallFilters}
          />
        ))}
      </div>
    </Menu>
  );

  // Phone: a list, not a squeezed table. Ticker and name, price over the day's change, our call.
  const PHONE_FIXED = new Set(["symbol", "price", "day_pct", "call", "spark"]);
  const phoneExtra = PHONE_FIXED.has(sort.id) ? null : sort.id;
  const phoneHead = (
    <div className="oa-caption flex h-9 items-center gap-2 border-b border-oa-border px-3">
      <span className="min-w-0 flex-1">
        <SortLabel said={said} view={{ ...view, sort }} id="symbol" numeric={false}>Stock</SortLabel>
        {/* The figure beside each ticker is the sorted one: name it once here, not on every row. */}
        {phoneExtra ? <span className="normal-case tracking-normal"> · {columnMeta(phoneExtra).short}</span> : null}
      </span>
      <span className="w-11 text-center normal-case tracking-normal max-[359px]:hidden">3 mo</span>
      <span className="flex items-center gap-2">
        {/* In the order each row stacks them: sorted by the day, its move sits over the price. */}
        {(sort.id === "day_pct" ? ["day_pct", "price"] : ["price", "day_pct"]).map((id) => (
          <SortLabel key={id} said={said} view={{ ...view, sort }} id={id} numeric>{id === "price" ? "Price" : "Day"}</SortLabel>
        ))}
      </span>
      <span className="w-[4.75rem] text-right">Our call</span>
    </div>
  );
  // Each shown row cut to what its cells print: the results table draws the cells on the client (ScreenerResults).
  const printed = new Set<string>([...BASE_FIELDS, ...view.columns, ...(phoneExtra ? [phoneExtra] : [])]);
  if (printed.has("earnings_date")) for (const id of EARNINGS_FIELDS) printed.add(id);
  const resultRows: ResultRow[] = shown.map((row) => {
    const out: Record<string, unknown> = { short: shortCompanyName(row.name) };
    for (const id of printed) {
      const value = (row as Record<string, unknown>)[id];
      if (value !== undefined && value !== null) out[id] = value;
    }
    const also = alsoClassesLabel(otherClasses, row.symbol);
    if (also) out.also = also;
    return out as ResultRow;
  });

  const showDirectory = !hasScreen;
  // The A to Z directory as one string per sector: the client list renders the links (see StockDirectory).
  const stockLines = (list: readonly ScreenerRow[]) =>
    list.map((row) => `${row.symbol}\t${(row.name ?? "").replace(/\s+/g, " ").trim()}`).join("\n");
  const unsectored = showDirectory ? rows.filter((row) => !row.sector) : [];
  const directory: DirectoryGroup[] = showDirectory
    ? [
        ...sectorOptions.map((sector) => ({
          slug: sector.slug,
          name: sector.name,
          linked: true,
          stocks: stockLines(rows.filter((row) => sectorSlug(row.sector) === sector.slug)),
        })),
        ...(unsectored.length ? [{ slug: "other", name: "Not classified", linked: false, stocks: stockLines(unsectored) }] : []),
      ]
    : [];

  // The toolbar's second row: the lists a screen can start from, then how many stocks the table holds.
  const quickPresets = presets.filter((preset) => !preset.pro || canCallFilters).slice(0, 3);
  const activeElsewhere = activePreset && !quickPresets.some((preset) => preset.slug === activePreset.slug) ? activePreset : null;
  const listRow = (
    <div className="flex min-w-0 items-center gap-1">
      <span className="max-lg:hidden">{screensMenu(`All ${presets.length + saved.length + 1} lists`, "left")}</span>
      <span className="lg:hidden">{screensMenu("Lists", "left")}</span>
      {/* Names that do not fit scroll sideways inside the row; every one of them is in the menu too. */}
      <nav aria-label="Stock lists" className="flex min-w-0 items-center gap-1 overflow-x-auto scrollbar-hide max-lg:hidden">
        <ListLink href="/screener" name="Biggest companies" count={null} active={firstList} />
        {[...(activeElsewhere ? [activeElsewhere] : []), ...quickPresets].map((preset) => (
          <ListLink
            key={preset.slug}
            href={`/screener?preset=${preset.slug}`}
            name={preset.name}
            title={preset.description}
            count={presetCounts.get(preset.slug) ?? 0}
            active={activePreset?.slug === preset.slug}
          />
        ))}
        <MyScreens screens={saved} currentQuery={currentQuery} className="!flex-nowrap" />
      </nav>
      {lockedByCall ? null : (
        // With the CSV button beside Save, the narrowest phones have no room left for the count.
        <p className={`ml-auto min-w-0 shrink-0 truncate pl-2 text-[13px] leading-5 text-oa-muted-fg ${can("export_data", plan) ? "max-[359px]:hidden" : ""}`}>
          <span className={`${NUM} font-semibold text-oa-fg`}>{(firstList ? shown.length : matched.length).toLocaleString("en-US")}</span>
          {hasScreen || firstList ? <span className={NUM}> of {(firstList ? matched.length : meta.row_count).toLocaleString("en-US")}</span> : " stocks"}
        </p>
      )}
    </div>
  );
  const tableControls = (
    <>
      {/* Phones show a fixed list (price, day, our call), so columns are a desktop control. */}
      <span className="max-sm:hidden">
        <ColumnPicker view={view} availableFields={availableFields} zonesEverywhere={plan === "pro"} said={said} />
      </span>
      <SaveScreen
        query={currentQuery}
        canSave={can("saved_screens", plan)}
        plan={plan}
        limit={savedLimit}
        count={saved.length}
        trialEligible={viewer.trialEligible}
        suggestedName={activePreset?.name ?? said?.slice(0, 60) ?? description.slice(0, 2).join(", ").slice(0, 60)}
      />
      {can("export_data", plan) ? (
        <a
          href={`/api/screener/export${currentQuery ? `?${currentQuery}` : ""}`}
          data-track="screener_exported"
          data-track-format="csv"
          aria-label="Export CSV"
          className={`${CONTROL} max-sm:h-10`}
          download
        >
          CSV
        </a>
      ) : null}
    </>
  );
  // One line at most on what the table holds: the list's own sentence, or the filters in words.
  // A typed screen shows its parts as the "Understood" chips instead.
  const screenLine = lockedByCall ? null : activePreset ? activePreset.description : !said && description.length > 0 ? description.join(" · ") : null;

  return (
    <AppPage>
      {head}
      {!hasScreen ? (
        <DirectorySchema
          total={meta.row_count}
          rows={[...snapshot.rows].sort((a, b) => (b.market_cap ?? 0) - (a.market_cap ?? 0)).slice(0, 150)}
        />
      ) : null}

      {onlySector ? <SectorStrip stat={onlySector} dayLabel={dayLabel} /> : null}

      <SelectionProvider resetKey={currentQuery}>
        <section aria-label="Stocks" className="min-w-0">
          <div className="mb-3 px-2 sm:px-0">
            <FilterBar
              view={view}
              sectors={sectorOptions}
              availableFields={availableFields}
              capCounts={capCounts}
              plan={plan}
              canCallFilters={canCallFilters}
              trialEligible={viewer.trialEligible}
              said={said}
              right={tableControls}
              lists={listRow}
            />
            {screenLine ? <p className="mt-2 max-w-[90ch] text-pretty text-[13px] leading-5 text-oa-muted-fg">{screenLine}</p> : null}
          </div>

          {lockedByCall ? (
            <div className="border-t border-oa-border px-2 py-4 sm:px-0">
              <LockCard feature="screener_call_filters" plan={plan} trialEligible={viewer.trialEligible} />
              <p className="mt-3 text-[13.5px] leading-5 text-oa-muted-fg">
                This screen filters on our call or price zones.{" "}
                <Link prefetch={false} href="/screener" className="text-oa-primary underline underline-offset-2">
                  Start a screen without them
                </Link>
                .
              </p>
            </div>
          ) : matched.length === 0 ? (
            <Empty title="Nothing matches this screen right now">
              {description.length > 0 ? `No covered stock fits ${description.join(", ")}. ` : ""}
              Loosen a range or remove a filter.
            </Empty>
          ) : (
            <>
              <ScreenerResults rows={resultRows} columns={columns} columnIds={view.columns} sortId={sort.id} phoneHead={phoneHead} phoneExtra={phoneExtra} />
              {firstList && remaining > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-oa-border px-4 py-3 text-[14px]">
                  <span className="text-oa-muted-fg">The {shown.length} biggest companies we follow, by company value.</span>
                  {/* The full list pages in fifties from here, so the first tap does not render all 781 rows at once. */}
                  <Link href={moreHref(PAGE_ROWS)} scroll={false} prefetch={false} className="font-medium text-oa-fg underline decoration-oa-border underline-offset-2 hover:decoration-oa-fg">
                    See all {matched.length.toLocaleString("en-US")} stocks
                  </Link>
                </div>
              ) : remaining > 0 ? (
                <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-1 border-t border-oa-border px-4 py-2.5 text-[13px]">
                  <span className={`${NUM} text-oa-muted-fg`}>
                    Showing {page.length} of {matched.length.toLocaleString("en-US")}
                  </span>
                  <Link href={moreHref(page.length + PAGE_ROWS)} scroll={false} prefetch={false} className="font-medium text-oa-fg underline decoration-oa-border underline-offset-2 hover:decoration-oa-fg">
                    Show {Math.min(PAGE_ROWS, remaining)} more
                  </Link>
                  {remaining > PAGE_ROWS ? (
                    <Link href={moreHref(matched.length)} scroll={false} prefetch={false} className="text-oa-muted-fg underline decoration-oa-border underline-offset-2 hover:text-oa-fg">
                      Show all
                    </Link>
                  ) : null}
                </div>
              ) : null}
              <SelectionBar order={shown.map((row) => row.symbol)} compareLimit={limitFor("compare", plan)} />
              <p className="border-t border-oa-border px-2 pt-2.5 text-[13px] leading-5 text-oa-muted-fg sm:px-0">
                Our call is what we&apos;d do with each stock today. This is research, not advice.
              </p>
            </>
          )}
        </section>
      </SelectionProvider>

      {showDirectory ? (
        <details className="mt-8 border-y border-oa-border">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-2 py-3 text-[16px] font-semibold tracking-[-0.02em] sm:px-0 text-oa-fg outline-none hover:bg-oa-accent focus-visible:bg-oa-accent [&::-webkit-details-marker]:hidden">
            All stocks, A to Z by sector
            <span className={`${NUM} text-[13px] font-normal tracking-normal text-oa-muted-fg`}>{meta.row_count} stocks</span>
          </summary>
          <StockDirectory groups={directory} />
        </details>
      ) : null}
    </AppPage>
  );
}

/** Carries over the old /stocks directory's structured data: the covered universe as an item list. */
function DirectorySchema({ rows, total }: { rows: readonly ScreenerRow[]; total: number }) {
  const collection = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    name: "US stock screener",
    description: "Screen and browse the US stocks covered by stocksbrew.",
    url: `${BASE}/screener`,
    mainEntity: {
      "@type": "ItemList",
      numberOfItems: total,
      itemListElement: rows.map((row, index) => ({
        "@type": "ListItem",
        position: index + 1,
        name: `${row.name ?? row.symbol} (${row.symbol})`,
        url: `${BASE}/stock/${row.symbol}`,
      })),
    },
  };
  const breadcrumb = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "Home", item: BASE },
      { "@type": "ListItem", position: 2, name: "Screener", item: `${BASE}/screener` },
    ],
  };
  return (
    <>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(collection) }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumb) }} />
    </>
  );
}
