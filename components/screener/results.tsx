"use client";

import Link from "next/link";
import * as React from "react";

import { Sparkline } from "@/components/oa/kit/cells";
import { DataTable, type DataColumn, type DataRow } from "@/components/oa/kit/data-table";
import { ShowMore } from "@/components/oa/kit/more";
import { SectorIcon } from "@/components/oa/sector-icon";
import { RowCheck } from "@/components/screener/selection";
import { CallTag, EarningsDate, FieldValue, Unknown, ZoneTag, fieldHasMark } from "@/components/screener/shared";
import { StockLogo } from "@/components/stock-logo";
import { FIELD_BY_ID, ZONE_COLUMN_IDS, isFiniteNumber, type ScreenerRow } from "@/lib/screener-shared";

/**
 * The screener's results: the desktop table and the phone list, drawn here
 * from plain rows. The page used to render every cell on the server, which
 * shipped each row three times (table HTML, phone HTML, and both element trees
 * in the RSC payload); now the payload carries each row's figures once.
 */

/** A screener row cut down to what the shown columns print. `short` is the company name as rows print it. */
export type ResultRow = Partial<ScreenerRow> & { symbol: string; short: string; also?: string };

/**
 * A signed move, the only kind of figure FieldValue prints in green or red. Judged figures (growth, the worst fall,
 * upside) carry a mark instead, and the distance to our zones has no good end, so both stay in ink.
 */
function isMove(id: string): boolean {
  const field = FIELD_BY_ID.get(id);
  if (!field || field.call || fieldHasMark(id)) return false;
  return field.unit === "signed_pct" || field.unit === "count_change";
}

/**
 * The one column of moves in colour. None when our call is in the row: the call is its colour, and a green move beside
 * a red call is two answers (owner, Dec 17). Without the call it is the sorted move when its column is shown, else the
 * day's.
 */
export function colouredMove(columnIds: readonly string[], sortId: string): string | null {
  if (columnIds.includes("call")) return null;
  return columnIds.includes(sortId) && isMove(sortId) ? sortId : "day_pct";
}

/** One table cell for a column. `quiet` prints a signed move in plain ink; its sign still says which way. */
export function cellFor(id: string, row: Partial<ScreenerRow>, quiet = false): React.ReactNode {
  switch (id) {
    case "sector":
      return row.sector ? (
        <span className="inline-flex items-center gap-1.5 text-oa-muted-fg">
          <SectorIcon id={row.sector} size={14} />
          {row.sector}
        </span>
      ) : (
        <Unknown />
      );
    case "industry":
      return row.industry ? <span className="block max-w-[12rem] truncate text-oa-muted-fg">{row.industry}</span> : <Unknown />;
    case "spark":
      return row.spark && row.spark.length > 1 ? <Sparkline values={row.spark} width={72} height={22} tone="flat" className="inline-block align-middle" /> : <Unknown />;
    case "earnings_date":
      return <EarningsDate row={row as ScreenerRow} />;
    case "analyst_label":
      return row.analyst_label ? <span className="text-oa-fg">{row.analyst_label}</span> : <Unknown />;
    case "call":
      return row.call ? <CallTag call={row.call} /> : null;
    case "zone":
      return row.zone ? <ZoneTag zone={row.zone} /> : null;
    default: {
      const value = (row as Record<string, unknown>)[id];
      if (ZONE_COLUMN_IDS.has(id) && !isFiniteNumber(value)) return null;
      return <FieldValue id={id} value={value} row={row as ScreenerRow} className={quiet && isMove(id) ? "!text-oa-fg" : ""} />;
    }
  }
}

/** Logo, ticker and short name: the kit's Ticker, drawn from words the page worked out. */
function StockCell({ row }: { row: ResultRow }) {
  const label = row.short && row.short.toUpperCase() !== row.symbol.toUpperCase() ? row.short : "";
  return (
    <div className="sm:max-w-[11.5rem] xl:max-w-[13rem]">
      <Link href={`/stock/${encodeURIComponent(row.symbol)}`} prefetch={false} className="oa-tk max-w-full">
        <StockLogo ticker={row.symbol} size={20} />
        <span className="oa-mono oa-tk-sym">{row.symbol}</span>
        {label ? (
          <span title={row.short} className="oa-tk-name">
            {label}
          </span>
        ) : null}
      </Link>
      {row.also ? <span className="oa-mono tabular-nums ml-7 block text-[12px] leading-4 text-oa-muted-fg">{row.also}</span> : null}
    </div>
  );
}

/** Phone: a list, not a squeezed table. Ticker and name, price over the day's change, our call (the row's one colour). The sorted figure leads. */
function PhoneRow({ row, extra, sortId }: { row: ResultRow; extra: string | null; sortId: string }) {
  const price = <FieldValue id="price" value={row.price} className={sortId === "price" ? "font-semibold" : ""} />;
  const byDay = sortId === "day_pct";
  const day = <FieldValue id="day_pct" value={row.day_pct} className={byDay ? "font-semibold !text-oa-fg" : "!text-oa-muted-fg"} />;
  return (
    // Phone row styles are .sp-* in app/globals.css.
    <li className="sp-row">
      {/* No tick boxes on a phone: a row is one tap to the stock; comparing lives on the stock page. */}
      <Link prefetch={false} href={`/stock/${encodeURIComponent(row.symbol)}`} className="sp-link">
        <StockLogo ticker={row.symbol} size={28} />
        <span className="min-w-0 flex-1">
          {/* The sorted-by figure sits beside the ticker, so the name keeps the second line to itself. */}
          <span className="sp-top flex-wrap">
            <span className="oa-mono sp-sym">{row.symbol}</span>
            {extra ? <span className={FIELD_BY_ID.has(extra) ? "shrink-0 text-[14px] font-semibold text-oa-fg" : "sp-extra"}>{cellFor(extra, row, true)}</span> : null}
          </span>
          {/* One line, cut with an ellipsis if it must (owner, Nov 11); the full name is on hover. */}
          <span className="sp-sub">
            {/* The name keeps its room; "also GOOG" is the part that gets cut when space runs out. */}
            <span className="sp-name" title={row.name ?? undefined}>
              {row.short}
            </span>
            {row.also ? <span className="oa-mono tabular-nums min-w-0 truncate">· {row.also}</span> : null}
          </span>
        </span>
        {row.spark && row.spark.length > 1 ? (
          <Sparkline values={row.spark} width={44} height={20} tone="flat" className="max-[359px]:hidden" />
        ) : (
          <span aria-hidden="true" className="w-11 shrink-0 max-[359px]:hidden" />
        )}
        <span className="sp-num">
          {byDay ? day : price}
          {byDay ? price : day}
        </span>
        <span className="sp-call">{row.call ? <CallTag call={row.call} /> : null}</span>
      </Link>
    </li>
  );
}

/** Twenty is a screen's worth on a phone; the rest of the page is one tap away, not a long scroll. */
const PHONE_FIRST = 20;

export function ScreenerResults({
  rows,
  columns,
  columnIds,
  sortId,
  phoneHead,
  phoneExtra,
}: {
  rows: ResultRow[];
  /** The table's header cells (sort links, Pro marks) as the page drew them; the first two are the tick box and Stock. */
  columns: DataColumn[];
  /** The value columns after Stock, in order. */
  columnIds: string[];
  /** The column the table is in order of: its figures are in bold, in the table and on a phone. */
  sortId: string;
  /** The phone list's header row, with its sort links. */
  phoneHead: React.ReactNode;
  /** The sorted-by field a phone row shows beside its ticker, when it is not already in the row. */
  phoneExtra: string | null;
}) {
  const coloured = colouredMove(columnIds, sortId);
  const tableRows: DataRow[] = rows.map((row) => ({
    key: row.symbol,
    href: `/stock/${encodeURIComponent(row.symbol)}`,
    cells: [
      <RowCheck key="_select" symbol={row.symbol} />,
      <StockCell key="symbol" row={row} />,
      ...columnIds.map((id) => {
        const cell = cellFor(id, row, id !== coloured);
        return id === sortId && FIELD_BY_ID.has(id) ? (
          <span key={id} className="font-semibold">
            {cell}
          </span>
        ) : (
          <React.Fragment key={id}>{cell}</React.Fragment>
        );
      }),
    ],
  }));
  return (
    <>
      {/* Wider than its frame by one cell's padding and clipped, so the first column starts where the toolbar does. */}
      <div className="hidden overflow-hidden border-t border-oa-border sm:block">
        <div className="-mx-4 [&_th]:!bg-oa-page">
        {/* The screener is for scanning: about 14 rows before it scrolls inside (owner, Nov 11), header pinned. */}
        <DataTable columns={columns} rows={tableRows} compact maxRows={14} />
        </div>
      </div>
      <div className="-mx-1 border-t border-oa-border sm:hidden">
        {phoneHead}
        <ul>
          {rows.slice(0, PHONE_FIRST).map((row) => (
            <PhoneRow key={row.symbol} row={row} extra={phoneExtra} sortId={sortId} />
          ))}
        </ul>
        {rows.length > PHONE_FIRST ? (
          <ShowMore label={`Show ${rows.length - PHONE_FIRST} more stocks`} className="pb-3 [&>button]:mx-3 [&>button]:w-[calc(100%-1.5rem)]">
            <ul className="border-t border-oa-border">
              {rows.slice(PHONE_FIRST).map((row) => (
                <PhoneRow key={row.symbol} row={row} extra={phoneExtra} sortId={sortId} />
              ))}
            </ul>
          </ShowMore>
        ) : null}
      </div>
    </>
  );
}
