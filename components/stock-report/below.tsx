import { todayET } from "@/lib/calendar-shared";
import { capitalize, weekdayName } from "@/lib/day-words";
import { wholeSentences } from "@/lib/plain-copy";
import type { StockTimelineItem } from "@/lib/stock-timeline";

import { caseWireHeadlines } from "@/lib/wire-casing";

import { topicOptions } from "@/lib/filing-changes/lines";
import type { FilingChangesView } from "@/lib/filing-changes/store";
import { topicChips } from "@/lib/filing-changes/topics";

import { ChangedTimeline } from "./changed-timeline";
import { timelineOf } from "./timeline-weeks";
import { reportedOnly } from "./earnings-history";
import { daysBetween, fin, fmtDate, perShare, relativeDays, shortFact } from "./format";
import { HEADING, SECTION_LABELS, type SectionId } from "./primitives";
import { ReportSections } from "./report-sections";
import { NO_EXTRAS, toSectionData } from "./section-data";
import { sectionAvailability } from "./sections";
import type { ReportData, ReportExtras } from "./types";
import type { StockSignals } from "@/lib/stock-signals";

/** The report's tabs, in the order of SECTION_LABELS. The overview is always one: it is the page itself. */
function railOf(data: ReportData, available: Record<SectionId, boolean>) {
  return (Object.keys(SECTION_LABELS) as SectionId[])
    .filter((id) => id === "overview" || available[id])
    .map((id) => ({
      id,
      label: SECTION_LABELS[id],
      // Who owns it: its names and amounts are Pro (sections.tsx strips them on the server for everyone else).
      locked: id === "ownership" && data.gate.plan !== "pro" && !data.gate.example,
    }));
}

/** The tabs the top of the page can already promise, before the lower half has loaded (report.tsx). */
export function firstTabs(data: ReportData) {
  return railOf(data, sectionAvailability(toSectionData(data, NO_EXTRAS)));
}

/**
 * The sections behind the tabs (section-tabs.tsx). They stream in under the top of the page once the reads only they
 * need (rivals, ownership, technicals) are in, and the strip takes the final list of tabs from here.
 */
export function StockReportBelow({ data, extras, signals = null }: { data: ReportData; extras: ReportExtras; signals?: StockSignals | null }) {
  const sectionData = toSectionData(data, extras);
  const available = sectionAvailability(sectionData);
  // Only what the tabs draw goes to the browser: each signal by id and the per-tab counts, not the tally's inputs.
  const tabSignals = signals ? { byId: signals.byId, tabs: signals.tabs } : null;
  return <ReportSections sections={railOf(data, available)} overview={available.overview} data={sectionData} signals={tabSignals} />;
}

/**
 * A story's second line: its first plain sentence, when it is short, stands on its own and says more than the headline
 * does. Never for a news row: an outlet's excerpt is often its next story, not this one.
 */
const DETAIL_WORDS = 24;
const LEANS_ON_BEFORE = /^(?:both|they|their|these|those|this|that|it|its|he|she|his|her|also|but|and|however|meanwhile)\b/i;
function detailLine(kind: StockTimelineItem["kind"], title: string, detail: string | null | undefined): string | undefined {
  if (kind === "news" || kind === "discussion") return undefined;
  const line = reportedOnly(wholeSentences(detail, 1));
  if (!line || LEANS_ON_BEFORE.test(line) || line.split(/\s+/).length > DETAIL_WORDS) return undefined;
  const words = (text: string) => new Set(text.toLowerCase().match(/[a-z0-9$%.]{4,}/g) ?? []);
  const said = words(title);
  const own = [...words(line)];
  const fresh = own.filter((word) => !said.has(word)).length;
  return own.length && fresh / own.length >= 0.5 ? line : undefined;
}

/**
 * What changed, by day, newest first. The newest annual or quarterly report's risk changes are one story on the day it
 * was filed ("Annual report added 7 new risks: AI, Calpine deal, supply chain").
 */
export function StockChangedPanel({ data, extras, filing = null }: { data: ReportData; extras: ReportExtras; filing?: FilingChangesView | null }) {
  const { stock, nowIso } = data;
  const today = todayET(Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now());
  // Headlines and move titles in sentence case, through the wire's shared casing (owner rule 8: no Scraped Title Case).
  // Every row goes into the grouping (./timeline-weeks.ts), so an older week's call change is never cut before it runs;
  // only the kept stories go to the browser.
  const filingRow = filingItem(filing);
  const cased = caseTimeline([...extras.timeline.items, ...(filingRow ? [filingRow] : [])], stock.ticker, stock.name);
  const { days: kept, more } = timelineOf(cased, today);
  const days = kept.map((day) => ({
    ...day,
    items: day.items.map(({ detail, ...item }) => {
      // A long headline is said by its main clause when it has a whole one; otherwise it stays whole, never cut.
      const title = item.title.split(/\s+/).length > 15 ? shortFact(item.title) || item.title : item.title;
      const line = detailLine(item.kind, title, detail);
      return { ...item, title, ...(line ? { detail: line } : {}) };
    }),
  }));
  return <ChangedTimeline days={days} ticker={stock.ticker} more={more} newsHref={data.market === "US" ? `/news?ticker=${encodeURIComponent(stock.ticker)}` : null} />;
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** What is on the calendar for the stock: the next report and the next ex-dividend date. Nothing scheduled, no block. */
export function StockComingUp({ data, extras, className = "" }: { data: ReportData; extras: ReportExtras; className?: string }) {
  const { stock, nowIso, currency } = data;
  const today = todayET(Number.isFinite(Date.parse(nowIso)) ? Date.parse(nowIso) : Date.now());
  const upcoming = extras.timeline.upcoming;
  if (!upcoming.length) return null;
  const next = data.earnings.next;
  return (
    <section aria-labelledby="coming-up" className={className}>
      <h2 id="coming-up" className={HEADING}>
        Coming up
      </h2>
      <ul className="mt-4 flex flex-col gap-4">
        {upcoming.map((event) => {
          const days = daysBetween(today, event.date);
          const when = [weekdayName(event.date), days != null && days >= 0 ? capitalize(relativeDays(days)) : null].filter(Boolean).join(" · ");
          const time = event.kind === "earnings" ? (next?.time === "bmo" ? "Before the open" : next?.time === "amc" ? "After the close" : null) : null;
          const estimate = event.kind === "earnings" && fin(next?.eps_estimate) ? `${perShare(next.eps_estimate, currency)} a share expected` : null;
          const note = [time, estimate].filter(Boolean).join(" · ");
          return (
            <li key={event.id} className="flex items-start gap-[13px]">
              <span aria-hidden="true" className="w-[45px] shrink-0 overflow-hidden rounded-[10px] border border-oa-border text-center">
                <span className="block bg-oa-bg py-0.5 text-[11px] font-semibold uppercase leading-4 text-oa-primary">{MONTHS[Number(event.date.slice(5, 7)) - 1]}</span>
                <span className="oa-mono block pb-1 pt-0.5 text-[19px] font-semibold leading-6 tracking-[-0.02em] text-oa-fg">{Number(event.date.slice(8, 10))}</span>
              </span>
              <span className="min-w-0 pt-0.5">
                <span className="block text-[15px] font-semibold leading-[22px] tracking-[-0.018em] text-oa-fg">
                  {event.kind === "earnings" ? "Earnings report" : "Ex-dividend date"}
                  <span className="sr-only">, {fmtDate(event.date, false)}</span>
                </span>
                <span className="block text-[13px] leading-[19px] text-oa-muted-fg">{when}</span>
                {note ? <span className="block text-[13px] leading-[19px] text-oa-muted-fg">{note}</span> : null}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/** The newest filing's risk changes as one timeline row, when it added or dropped any. */
function filingItem(view: FilingChangesView | null): StockTimelineItem | null {
  if (!view) return null;
  const shown = view.shown;
  const added = shown.added.length + (shown.repeated?.length ?? 0);
  const dropped = shown.dropped.length;
  if (!added && !dropped) return null;
  const options = topicOptions(view.company);
  const topics = topicChips([...shown.added, ...(shown.repeated ?? [])], options);
  const serious = topics.some((chip) => chip.serious);
  const report = /^10-K/i.test(shown.filing.form) ? "Annual report" : /^10-Q/i.test(shown.filing.form) ? "Quarterly report" : `${shown.filing.form} filing`;
  const names = topics.slice(0, 3).map((chip) => chip.label).join(", ");
  const title = added
    ? `${report} added ${added} new ${added === 1 ? "risk" : "risks"}${names ? `: ${names}` : ""}`
    : `${report} dropped ${dropped} ${dropped === 1 ? "risk" : "risks"}`;
  return {
    id: `filing-${shown.filing.filed}`,
    kind: "filing",
    at: shown.filing.filed.slice(0, 10),
    precision: "day",
    title,
    source: "SEC EDGAR",
    sourceUrl: shown.filing.url,
    tone: serious ? "down" : "flat",
  };
}

/** News and move rows in sentence case (lib/wire-casing.ts), the stock's own name kept as written. */
function caseTimeline(items: StockTimelineItem[], ticker: string, name: string | null | undefined): StockTimelineItem[] {
  const cased = caseWireHeadlines(
    items.map((item) => ({ ...item, tickers: [ticker] })),
    { [ticker]: name },
    { shown: (item) => item.kind === "news" || item.kind === "move" },
  );
  return cased.map(({ tickers: _tickers, ...item }) => item);
}
