import Link from "next/link";

import { FOCUS, NUM } from "@/components/oa/kit";
import { Panel } from "@/components/markets/open-panel";
import { StockLogo } from "@/components/stock-logo";
import { StockNews, sharedPriceDay } from "@/components/wire/stock-news";
import { ToneColumns } from "@/components/wire/tone-columns";
import { newsHeadline } from "@/lib/headline-short";
import { rowTone, splitByTone, toneWord, type StockBuzz, type ToneCounts } from "@/lib/wire-read";
import { WIRE_PAGE_SIZE, etDay, etTime, wireHref, type WireFilters, type WireItem } from "@/lib/wire-shared";

const ET_WEEKDAY = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" });

/** "3:06 AM" today, "Mon 11:26 PM" for an earlier New York day. */
export function when(iso: string): string {
  const time = etTime(iso);
  return etDay(iso) === etDay(Date.now()) ? time : `${ET_WEEKDAY.format(new Date(iso))} ${time}`;
}

/**
 * A source headline as a person would write it (owner rule 8), through the shared `newsHeadline`: no roundup prefix,
 * site name or bracketed ticker; Scraped Title Case goes to sentence case, and a mixed headline's stray capitals
 * ("Lisa Su just Delivered Fantastic news") are lowered, while names stay ("Jensen Huang", "Best Buy"); and at most ten
 * words, cut only at a clause boundary (lib/headline-short.ts).
 */
export function headlineWords(title: string, companyName = ""): string {
  // The News page keeps a headline's reason even past ten words (owner, Dec 19: "Intel stocks fall 4.31%" said nothing).
  return newsHeadline(title, { companyName, keepReasons: true });
}

/**
 * One headline: linked, whole (never cut off), in sentence case. Its source and time are the link's title, not a line
 * under it (owner rule 4). No tone mark on every line (owner rule 1): the card it sits in says the tone once.
 */
export function HeadlineLine({ item, companyName = "", className = "" }: { item: WireItem; companyName?: string; className?: string }) {
  const source = `${item.source || "Unknown source"}${item.sourceKind === "press_release" ? ", release" : ""} · ${when(item.publishedAt)}`;
  return (
    <a href={item.url} target="_blank" rel="noopener noreferrer" title={source} className={`group block rounded ${FOCUS} ${className}`}>
      <span className="block text-pretty text-[15px] leading-[21px] text-oa-fg group-hover:underline">{headlineWords(item.title, companyName)}</span>
      <span className="sr-only"> ({source})</span>
    </a>
  );
}

/** What a stock's news says today: its written line, else its top story as one line in sentence case, without a trailing full stop. */
export function buzzHighlight(row: Pick<StockBuzz, "lead" | "name" | "line">): string {
  // The written line about the day (lib/wire-story.ts) when there is one; else the top story's headline.
  if (row.line) return row.line;
  return row.lead ? headlineWords(row.lead.title, row.name ?? "").replace(/[.!]+$/, "") : "";
}

/**
 * A ranked row's tone ("75% negative", "62% neutral", "Mixed", "No clear lean"), coloured by side, with the counts for
 * screen readers. Every row says one (owner rule 3); where the stories cannot support a tone it says so plainly.
 */
export function RowTone({ counts, stories }: { counts: ToneCounts; stories: number }) {
  const word = rowTone(counts, stories);
  const label = `${counts.positive} positive, ${counts.negative} negative, ${counts.neutral} neutral of ${stories} ${stories === 1 ? "story" : "stories"}`;
  const colour = word.side === "positive" ? "text-signal-bullish" : word.side === "negative" ? "text-signal-bearish" : "text-oa-muted-fg";
  // A called tone carries weight as well as colour; "No clear lean" stays quiet.
  const weight = word.side === "positive" || word.side === "negative" ? "font-medium" : "";
  return (
    <span className={`${NUM} inline-flex items-center text-[12.5px] leading-[18px] ${weight}`} title={label}>
      <span className="sr-only">{label}</span>
      <span aria-hidden="true" className={`whitespace-nowrap ${colour}`}>
        {word.text}
      </span>
    </span>
  );
}

/**
 * The stocks with the most coverage right now, most first (owner, Nov 11: "where info about positive or negative talk
 * and highlight?"). Each row: rank, logo and ticker, the tone of its news under it (rowTone: "75% negative", "62% neutral", or
 * plainly "No clear lean"), the quote apart on the right, and its top story written out underneath (StockNews). No coverage bars (owner rule 5): the order already
 * says who is talked about most. Good news sits in the left column and mixed or bad in the right (owner, Nov 12),
 * each keeping its rank number, five a column in view and the rest behind one "Show N more".
 */
export function TalkedAbout({ rows, filters, className = "" }: { rows: StockBuzz[]; filters: WireFilters; className?: string }) {
  if (rows.length === 0) return null;
  // The tone column once any stock's news has a tone the labels support; then every row says one. With none (the
  // labeller behind), the same "No clear lean" on every row would say nothing many times (owner rule 1).
  const toned = rows.some((row) => toneWord(row.tones, row.count) !== null);
  const rank = new Map(rows.map((row, index) => [row.ticker, index + 1]));
  const split = splitByTone(rows);
  const priceDay = sharedPriceDay(split);
  const item = (row: StockBuzz, index: number) => {
    const place = rank.get(row.ticker) ?? 0;
    const highlight = buzzHighlight(row);
    return (
      // Each column is its own list, so the item carries its overall rank for screen readers too.
      <li key={row.ticker} value={place} className="hover:bg-oa-accent">
        <Link
          href={wireHref({ ...filters, limit: WIRE_PAGE_SIZE }, { ticker: row.ticker, theme: null })}
          prefetch={false}
          className={`flex items-start gap-x-3 px-4 py-2.5 ${FOCUS}`}
        >
          <span className={`${NUM} w-5 shrink-0 text-[12.5px] leading-6 text-oa-muted-fg`}>{place}</span>
          <StockNews
            className="flex-1"
            stock={
              <span className="flex min-w-0 items-center gap-2">
                <StockLogo ticker={row.ticker} size={22} eager={index < 5} atOnce />
                <span className={`${NUM} text-[16px] font-semibold text-oa-fg`}>{row.ticker}</span>
              </span>
            }
            tone={toned ? <RowTone counts={row.tones} stories={row.count} /> : null}
            quote={{ price: row.price, pct: row.pct, day: priceDay ? null : row.priceDay }}
          >
            {/* What happened, so the row says what the talk is about: the written line, else the top story whole. */}
            {highlight ? <span className="block text-pretty text-[15px] leading-[21px] text-oa-fg">{highlight}</span> : null}
          </StockNews>
        </Link>
      </li>
    );
  };
  return (
    <Panel flush label="Most talked about" className={className}>
      <ToneColumns
        good={split.good.map(item)}
        bad={split.bad.map(item)}
        unread={split.unread.map(item)}
        cut={5}
        variant="rows"
        label="Most talked about"
        priceDay={priceDay}
        ordered
      />
    </Panel>
  );
}
