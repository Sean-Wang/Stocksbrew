import * as React from "react";

import { Reveal } from "@/components/reveal";
import { AppLink } from "@/components/oa/app-link";

/** Layout and type constants shared by every landing section. */
export const FRAME = "mx-auto w-full max-w-[76rem] px-4 sm:px-6";
export const H2 =
  "text-balance font-semibold tracking-[-0.042em] text-oa-fg text-[32px] leading-[1.08] sm:text-[46px] sm:leading-[1.04]";
export const LEDE = "text-pretty mt-3 max-w-xl text-base leading-7 text-oa-muted-fg";
export const LABEL = "oa-caption";
/** Hover for a whole row that is a link: the kit's quiet wash, nothing that moves. */
export const ROW_HOVER = "transition-colors duration-150 hover:bg-oa-accent motion-reduce:transition-none";

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

/** "2026-11-05" -> "Nov 5". Parsed by hand so the server timezone cannot shift the day. */
export function fmtDay(iso: string | null | undefined): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso ?? "");
  if (!match) return "";
  const month = MONTHS[Number(match[2]) - 1];
  return month ? `${month} ${Number(match[3])}` : "";
}

export function fmtPct(pct: number): string {
  const sign = pct >= 0 ? "+" : "−";
  return `${sign}${Math.abs(pct).toFixed(2)}%`;
}

export function fmtPrice(price: number): string {
  return `$${price.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtMoneyShort(n: number): string {
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(n % 1_000_000 === 0 ? 0 : 1)}M`;
  if (n >= 1_000) return `$${Math.round(n / 1_000)}K`;
  return `$${Math.round(n)}`;
}

/** Disclosure filings report a bracket, never an exact amount. */
export function fmtAmountRange(low: number | null, high: number | null): string {
  if (low != null && high != null) return `${fmtMoneyShort(low)} to ${fmtMoneyShort(high)}`;
  if (low != null) return `${fmtMoneyShort(low)}+`;
  return "Amount not disclosed";
}

export function ChangeText({ pct, className = "" }: { pct: number; className?: string }) {
  return <span className={`tabular-nums ${pct >= 0 ? "text-signal-bullish" : "text-signal-bearish"} ${className}`}>{fmtPct(pct)}</span>;
}

/** A printed move's colour, from its own sign ("+2.4%"); a move that prints as zero has none. */
export function moveTone(move: string): string {
  if (!/[1-9]/.test(move)) return "text-oa-muted-fg";
  return /^[−-]/.test(move) ? "text-signal-bearish" : "text-signal-bullish";
}

/**
 * A stock's quote where something else is the point (the agent's finding, our call): the price in ink with its smaller
 * move beside it in green or red, and the day under them because it dates both.
 */
export function QuietQuote({ price, move, day, title, className = "" }: { price: number; move?: string | null; day?: React.ReactNode; title?: string; className?: string }) {
  return (
    <span className={`flex min-w-0 flex-col tabular-nums ${className}`} title={title}>
      <span className="flex items-baseline gap-1.5 whitespace-nowrap leading-5">
        <span className="text-[14px] font-medium text-oa-fg">{fmtPrice(price)}</span>
        {move ? (
          <span className={`text-[13px] ${moveTone(move)}`}>
            <span className="sr-only">Day&apos;s move </span>
            {move}
          </span>
        ) : null}
      </span>
      {day ? <span className="truncate text-[13px] leading-[18px] text-oa-muted-fg">{day}</span> : null}
    </span>
  );
}

export function toneClass(tone: "up" | "down" | "flat"): string {
  if (tone === "up") return "text-signal-bullish";
  if (tone === "down") return "text-signal-bearish";
  return "text-oa-muted-fg";
}

/**
 * Section heading on the page's left edge, its link on the right of the same line from md (under it on a phone), the way
 * the app heads a page. The title may carry a muted second half (<Muted>followed all the way through.</Muted>). No line
 * under the title (owner rule 8): `lede` stays for the rare section that says something its content does not.
 */
export function SectionHead({
  title,
  lede,
  href,
  hrefLabel,
}: {
  title: React.ReactNode;
  lede?: React.ReactNode;
  href?: string;
  hrefLabel?: string;
}) {
  return (
    <Reveal>
      <div className="mb-8 flex flex-col gap-5 sm:mb-12 md:flex-row md:items-end md:justify-between md:gap-10">
        <div className="min-w-0 max-w-3xl">
          <h2 className={H2}>{title}</h2>
          {lede ? <p className={LEDE}>{lede}</p> : null}
        </div>
        {href && hrefLabel ? (
          <AppLink
            href={href}
            className="oa-btn-outline inline-flex h-10 w-fit shrink-0 items-center rounded-lg px-4 text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]"
          >
            {/* No arrow: every section head carries one of these, and the same "→" on each read as repeated decoration (owner rule 1). */}
            {hrefLabel}
          </AppLink>
        ) : null}
      </div>
    </Reveal>
  );
}

/** A band's vertical rhythm: room for each section to read on its own, without a heading eating a third of the screen. */
export const BAND_PAD = "py-14 sm:py-24";

/** The muted second half of a two-tone heading, on its own line from sm so a heading never splits mid-phrase. */
export function Muted({ children }: { children: React.ReactNode }) {
  return <span className="text-oa-muted-fg sm:block">{children}</span>;
}

const BAND_TONE = {
  page: "",
  /** Night's tokens on this band in both themes. --oa-fg is worked out on the document, so it is set again here. */
  charcoal: "dark bg-oa-page text-oa-fg [--oa-fg:var(--ink)]",
} as const;

/**
 * One full-width band of the page: a hairline on top (none on the first) and the content in the frame. `charcoal` is
 * the page's one dark band in Studio; in Night it is the same colour as the rest.
 */
export function Band({
  children,
  first = false,
  tone = "page",
  className = "",
  id,
}: {
  children: React.ReactNode;
  first?: boolean;
  tone?: keyof typeof BAND_TONE;
  className?: string;
  id?: string;
}) {
  return (
    <section id={id} className={`scroll-mt-14 ${BAND_TONE[tone]} ${first ? "" : "border-t border-oa-border"}`}>
      <div className={`${FRAME} ${className}`}>{children}</div>
    </section>
  );
}

/** A full-bleed row inside a card inset: label block on the left, value block on the right. */
export function RowLink({
  href,
  label,
  value,
  external = false,
}: {
  href: string;
  label: React.ReactNode;
  value?: React.ReactNode;
  external?: boolean;
}) {
  return (
    <AppLink
      href={href}
      {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
      className="grid grid-cols-[minmax(0,1fr)_auto] gap-3 px-3.5 py-3 text-[15px] leading-6 outline-none transition-colors hover:bg-oa-accent focus-visible:bg-oa-accent"
    >
      <span className="flex min-w-0 flex-col gap-0.5">{label}</span>
      {value !== undefined ? (
        <span className="flex flex-col items-end justify-start gap-0.5 whitespace-nowrap tabular-nums text-oa-muted-fg">
          {value}
        </span>
      ) : null}
    </AppLink>
  );
}

export function EmptyRow({ children }: { children: React.ReactNode }) {
  return <p className="px-3.5 py-3 text-[15px] leading-6 text-oa-muted-fg">{children}</p>;
}

/** Two letters for people who have no logo. */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  const first = parts[0]?.[0] ?? "";
  const last = parts.length > 1 ? parts[parts.length - 1]?.[0] ?? "" : "";
  return `${first}${last}`.toUpperCase();
}
