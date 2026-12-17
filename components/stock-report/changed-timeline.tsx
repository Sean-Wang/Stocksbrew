"use client";

import * as React from "react";

import { AppLink } from "@/components/oa/app-link";
import type { StockTimelineItem } from "@/lib/stock-timeline";

import { Missing, Tag, TONE_COLOR, ToneGlyph } from "./primitives";
import { hashTarget } from "./hash";
import { FILING_ANCHOR, headlineMark, type TimelineDay } from "./timeline-weeks";

/** Stories on screen before "Show more". */
const FIRST_ITEMS = 8;

/** A headline that reads good or bad shows it on its own figure, green or red, or with the small ▲ or ▼ (`headlineMark`). */
function Headline({ item }: { item: StockTimelineItem }) {
  const mark = headlineMark(item.title, item.tone);
  if (!mark) return <>{item.title}</>;
  const tone = item.tone === "up" ? "up" : "down";
  if (mark === "glyph") {
    return (
      <>
        <ToneGlyph tone={tone} className="mr-1.5 -translate-y-px align-middle" />
        {item.title}
      </>
    );
  }
  return (
    <>
      {item.title.slice(0, mark.start)}
      <span style={{ color: TONE_COLOR[tone] }}>{item.title.slice(mark.start, mark.end)}</span>
      {item.title.slice(mark.end)}
      <span className="sr-only">{tone === "up" ? " (good)" : " (bad)"}</span>
    </>
  );
}

function Story({ item, id }: { item: StockTimelineItem; id?: string }) {
  const body = (
    <>
      <span className="block text-pretty text-[15px] font-semibold leading-[1.43] tracking-[-0.018em] text-oa-fg group-hover/story:underline group-hover/story:decoration-oa-border group-hover/story:underline-offset-4">
        <Headline item={item} />
        {item.locked ? (
          <span className="ml-1.5 inline-flex -translate-y-px align-middle">
            <Tag tone="primary">Pro</Tag>
          </span>
        ) : null}
      </span>
      {item.detail ? <span className="mt-1 block text-pretty text-[14px] leading-[1.45] text-oa-muted-fg">{item.detail}</span> : null}
    </>
  );
  const link = "group/story block rounded-sm outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";
  return (
    <li id={id} className="scroll-mt-28">
      {item.href ? (
        <AppLink href={item.href} className={link}>
          {body}
        </AppLink>
      ) : item.sourceUrl ? (
        <a href={item.sourceUrl} target="_blank" rel="noopener noreferrer" title={item.source ? `From ${item.source}` : undefined} className={link}>
          {body}
        </a>
      ) : (
        body
      )}
    </li>
  );
}

/**
 * "What changed" as an open list by day, newest first: the day on the left, its stories beside it, a hairline between
 * days (on a phone the day sits over its stories). The first eight show; the rest open in place, and `more` says how
 * many smaller stories of the same three weeks are not listed, with the way to them.
 *
 * Links from the filing alerts (#filing-changes) land on the newest filing's own line, the one that carries the id. When
 * that line is under "Show more" the list opens itself, and the tabs scroll to it once it is there (section-tabs.tsx).
 */
export function ChangedTimeline({ days, ticker, more = 0, newsHref = null }: { days: TimelineDay[]; ticker: string; more?: number; newsHref?: string | null }) {
  const [open, setOpen] = React.useState(false);
  const order = days.flatMap((day) => day.items);
  const filingAt = order.findIndex((item) => item.kind === "filing");
  const filingId = order[filingAt]?.id ?? null;
  const filingHidden = filingAt >= FIRST_ITEMS;
  React.useEffect(() => {
    if (!filingHidden) return;
    const reveal = () => {
      if (hashTarget(window.location.hash) === FILING_ANCHOR) setOpen(true);
    };
    reveal();
    window.addEventListener("hashchange", reveal);
    return () => window.removeEventListener("hashchange", reveal);
  }, [filingHidden]);
  // An alert older than the list has no line of its own: its link lands on the top of What changed instead.
  const anchor = filingId ? null : <span id={FILING_ANCHOR} className="block scroll-mt-28" />;
  if (!days.length) {
    return (
      <>
        {anchor}
        <Missing className="pt-3">Nothing new on {ticker} yet.</Missing>
      </>
    );
  }
  const total = days.reduce((sum, day) => sum + day.items.length, 0);
  let room = open ? total : FIRST_ITEMS;
  const shown = days.flatMap((day) => {
    const items = day.items.slice(0, Math.max(0, room));
    room -= items.length;
    return items.length ? [{ ...day, items }] : [];
  });
  return (
    <>
      {anchor}
      <ol aria-label={`What changed on ${ticker}, newest first`}>
        {shown.map((day) => (
          <li key={day.key} className="grid gap-x-[13px] gap-y-1 border-b border-oa-border py-4 last:border-b-0 sm:grid-cols-[88px_minmax(0,1fr)]">
            <p className="text-[13px] leading-[21px] text-oa-muted-fg">{day.label}</p>
            <ul className="flex min-w-0 flex-col gap-3.5">
              {day.items.map((item) => (
                <Story key={item.id} item={item} id={item.id === filingId ? FILING_ANCHOR : undefined} />
              ))}
            </ul>
          </li>
        ))}
      </ol>
      {total > FIRST_ITEMS ? (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="mt-1 inline-flex min-h-9 items-center text-[13px] font-medium text-oa-primary outline-none hover:underline focus-visible:underline"
        >
          {open ? "Show less" : `Show ${total - FIRST_ITEMS} more`}
        </button>
      ) : null}
      {/* Only once the whole list is on screen, so the two counts are never read as one. */}
      {more > 0 && (open || total <= FIRST_ITEMS) ? (
        <p className="mt-1 text-[13px] leading-5 text-oa-muted-fg">
          {more} smaller {more === 1 ? "story" : "stories"} not listed.{" "}
          {newsHref ? (
            <AppLink href={newsHref} className="font-medium text-oa-primary outline-none hover:underline focus-visible:underline">
              See the news
            </AppLink>
          ) : null}
        </p>
      ) : null}
    </>
  );
}
