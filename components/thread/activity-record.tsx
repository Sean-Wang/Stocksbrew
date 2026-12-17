"use client";

import Link from "next/link";
import * as React from "react";

import { StockLogo } from "@/components/stock-logo";
import { PROPOSAL_ANSWERED_EVENT, type ProposalAnsweredDetail } from "@/lib/proposals-event";
import { namesTicker, RECORD_LINES, type RecordDay, type RecordItem } from "@/lib/thread/record";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_50%,transparent)]";
const TONE = { up: "text-signal-bullish", down: "text-signal-bearish", flat: "text-oa-fg" } as const;
const TAG_TONE: Record<string, string> = {
  Done: "bg-oa-up-tint text-signal-bullish",
  Dismissed: "bg-oa-secondary text-oa-muted-fg",
};

/** The agent's own lines (the day's move) carry its mark; a stock's line its logo. */
function Lead({ item }: { item: RecordItem }) {
  // Several stocks on one line: the first few logos, overlapped.
  if (item.tickers && item.tickers.length > 1) {
    return (
      <span className="flex shrink-0 -space-x-1.5">
        {item.tickers.slice(0, 3).map((ticker) => (
          <span key={ticker} className="rounded-full ring-2 ring-oa-page">
            <StockLogo ticker={ticker} size={22} circle />
          </span>
        ))}
      </span>
    );
  }
  if (item.ticker) return <StockLogo ticker={item.ticker} size={22} />;
  return (
    <span aria-hidden="true" className="flex size-[22px] shrink-0 items-center justify-center rounded-full bg-oa-fg text-oa-page">
      <svg width="11" height="11" viewBox="0 0 56 56" fill="none">
        <path d="M38 10C26.5 10 17.4 14.8 15.6 23.3C14.1 30.1 16.8 35.8 22.2 38.2" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
        <path d="M27.3 22.4C31.2 18.2 36.9 20.8 39 26.2C42.8 36.1 35.5 45.2 24.3 46C21 46.2 18 46 14.8 45.5" stroke="currentColor" strokeWidth="8" strokeLinecap="round" />
      </svg>
    </span>
  );
}

const MOVE_VERB = /\b(?:rose|fell|jumped|dropped|gained|slid|climbed|sank|rallied|tumbled|surged|plunged|soared|slumped|moved)\b/i;
const NOT_PRICE = /\b(?:revenue|sales|earnings|profit|income|EPS|margin|guidance|stake|dividend)\b/i;

/** The line is about the share price moving ("NVDA fell, about twice a normal day"), not a result or a holding change. */
function isPriceMove(text: string): boolean {
  return MOVE_VERB.test(text) && !NOT_PRICE.test(text);
}

/** "$166.04": a share price, with cents. */
function sharePrice(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function Row({ item, price = null }: { item: RecordItem; price?: number | null }) {
  const quiet = item.kind === "quiet";
  // A stock's move gets the stock's price now beside it (owner rule 4); a line that already shows the price does not,
  // and neither does a figure that is not the share price's move ("revenue of $211M, up 55%").
  // An after-hours or pre-market line carries its own price: the regular price beside it would read as that print's.
  const outside = item.figure?.label === "after hours" || item.figure?.label === "pre-market";
  const priceNow = item.ticker && item.figure && item.figure.label !== "price now" && !outside && price !== null && isPriceMove(item.text) ? price : null;
  const body = (
    <>
      <Lead item={item} />
      <span className={`min-w-0 flex-1 text-pretty text-[14.5px] leading-[22px] ${quiet ? "text-oa-muted-fg" : "text-oa-fg"}`}>
        {item.ticker && !namesTicker(item.text, item.ticker) ? <span className="oa-mono mr-1.5 font-semibold">{item.ticker}</span> : null}
        {item.text}
      </span>
      {item.tag ? (
        <span className={`shrink-0 rounded-md px-2 py-0.5 text-[12px] font-medium ${TAG_TONE[item.tag] ?? "bg-oa-secondary text-oa-muted-fg"}`}>{item.tag}</span>
      ) : item.figure ? (
        // The move leads and the price sits under it, smaller and quiet; a line whose figure is a price stays plain.
        <span className="oa-mono shrink-0 text-right tabular-nums">
          <span className={`block leading-[22px] ${item.figure.label === "price now" ? "text-[14px] font-medium" : "text-[17px] font-semibold tracking-[-0.01em]"} ${TONE[item.figure.tone]}`}>{item.figure.value}</span>
          {priceNow !== null ? (
            <span className="block text-[12.5px] leading-[18px] text-oa-muted-fg" title="Price now">
              {sharePrice(priceNow)}
            </span>
          ) : null}
        </span>
      ) : null}
    </>
  );
  const row = "flex min-w-0 items-start gap-3 rounded-lg px-2 py-3";
  return (
    <li>
      {item.href ? (
        <Link href={item.href} prefetch={false} className={`${row} transition-colors hover:bg-oa-accent ${FOCUS}`}>
          {body}
        </Link>
      ) : (
        <div className={row}>{body}</div>
      )}
    </li>
  );
}

/** The stored days with the lines answered on this page put first under today (a line already stored is not doubled). */
function withAnswered(days: RecordDay[], answered: RecordItem[], today: string): RecordDay[] {
  const stored = new Set(days.flatMap((day) => day.items.map((item) => item.id)));
  const fresh = answered.filter((item) => !stored.has(item.id));
  if (fresh.length === 0) return days;
  const first = days[0];
  if (first && first.day === today) return [{ ...first, items: [...fresh, ...first.items] }, ...days.slice(1)];
  return [{ day: today, label: "Today", items: fresh }, ...days];
}

/**
 * What the agent did, newest day first: one line per proposal answered and per note, under a quiet day label. The
 * first RECORD_LINES lines show; the rest wait behind one "Show N more" (no inner scroll, owner rules 4 and 5).
 */
export function ActivityRecord({
  days: stored,
  today,
  empty = null,
  prices = {},
}: {
  days: RecordDay[];
  today: string;
  empty?: string | null;
  /** Each stock's latest price, for the current price beside a stock's move. */
  prices?: Readonly<Record<string, number>>;
}) {
  const [all, setAll] = React.useState(false);
  const headingId = React.useId();
  // A proposal answered on this page shows here at once, under today, until the page's refresh brings the stored line.
  const [answered, setAnswered] = React.useState<RecordItem[]>([]);
  React.useEffect(() => {
    const onAnswered = (event: Event) => {
      const item = (event as CustomEvent<ProposalAnsweredDetail>).detail?.item;
      if (item) setAnswered((current) => [item, ...current.filter((entry) => entry.id !== item.id)]);
    };
    window.addEventListener(PROPOSAL_ANSWERED_EVENT, onAnswered);
    return () => window.removeEventListener(PROPOSAL_ANSWERED_EVENT, onAnswered);
  }, []);
  const days = React.useMemo(() => withAnswered(stored, answered, today), [stored, answered, today]);
  const total = days.reduce((sum, day) => sum + day.items.length, 0);
  // Nothing to list yet: one plain line under the heading when the page asks for it (`empty`), else nothing.
  if (total === 0) {
    if (!empty) return null;
    return (
      <section aria-labelledby={headingId} className="min-w-0">
        <h2 id={headingId} className="px-2 pb-3 text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px] sm:px-0">
          What I did
        </h2>
        <p className="border-t border-oa-border px-2 pt-3 text-pretty text-[14px] leading-5 text-oa-muted-fg">{empty}</p>
      </section>
    );
  }
  let left = all ? Number.POSITIVE_INFINITY : RECORD_LINES;
  const shown = days
    .map((day) => {
      const items = day.items.slice(0, Math.max(0, left));
      left -= items.length;
      return { ...day, items };
    })
    .filter((day) => day.items.length > 0);
  const hidden = total - shown.reduce((sum, day) => sum + day.items.length, 0);
  return (
    <section aria-labelledby={headingId} className="min-w-0">
      <h2 id={headingId} className="px-2 pb-3 text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px] sm:px-0">
        What I did
      </h2>
      {/* The date column runs down the left from a small tablet up, and sits over its lines on a phone. */}
      <div>
        {shown.map((day) => (
          <div key={day.day} className="grid gap-x-6 border-t border-oa-border pt-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:pt-0">
            <p className="px-2 text-[13px] font-medium leading-5 text-oa-muted-fg sm:sticky sm:top-[calc(var(--oa-bar-h,0px)+0.75rem)] sm:self-start sm:px-0 sm:py-3">{day.label}</p>
            <ul className="min-w-0 divide-y divide-oa-border">
              {day.items.map((item) => (
                <Row key={item.id} item={item} price={item.ticker ? prices[item.ticker] ?? null : null} />
              ))}
            </ul>
          </div>
        ))}
        {hidden > 0 || all ? (
          <button
            type="button"
            aria-expanded={all}
            onClick={() => setAll((value) => !value)}
            className={`block min-h-11 w-full border-t border-oa-border px-2 py-3 text-left text-[14px] font-medium text-oa-primary hover:underline sm:px-0 ${FOCUS}`}
          >
            {all ? "Show less" : `Show ${hidden} more`}
          </button>
        ) : null}
      </div>
    </section>
  );
}
