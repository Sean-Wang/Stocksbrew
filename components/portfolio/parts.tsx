import { callWord } from "@/lib/stock-chart";
import { CALL_PLAIN } from "@/lib/plain-copy";
import * as React from "react";
import { capitalize, dayWords } from "@/lib/day-words";

import { callFill } from "@/components/oa/kit/cells";
import { ToneGlyph } from "@/components/oa/kit/tone";
import { reportSoon } from "@/lib/portfolio-attention";

import {
  fmtDay,
  fmtSignedPct,
  type EarningsDate,
  type PortfolioPosition,
  type Tone,
} from "@/lib/portfolio-shared";

/** Small pieces every Portfolio tab draws. No state, safe on either side. */

export const CARD = "oa-surface overflow-hidden border border-oa-border bg-oa-card";
export const TH = "oa-caption h-10 whitespace-nowrap bg-oa-card px-2 py-0";
export const TD = "whitespace-nowrap px-2 py-0 align-middle";
export const NUM = "oa-mono tabular-nums";
export const FOCUS =
  "outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_50%,transparent)]";

export function Dash() {
  return (
    <span aria-label="not available" className="text-oa-muted-fg/60">
      –
    </span>
  );
}

/** From the figure as it is printed: one that prints as zero is neither good nor bad. */
export function signTone(value: number, digits = 2): string {
  const shown = Number(value.toFixed(digits));
  return shown === 0 ? "text-oa-muted-fg" : shown > 0 ? "text-signal-bullish" : "text-signal-bearish";
}

export function Pct({ value, digits = 2, className = "" }: { value: number | null; digits?: number; className?: string }) {
  if (value === null) return <Dash />;
  return <span className={`${NUM} ${signTone(value, digits)} ${className}`}>{fmtSignedPct(value, digits)}</span>;
}

/** The call in the words the rest of the app uses: "Buy more", "Keep", "Sell some". */
function plainCall(stance: string): string {
  const call = callWord(stance);
  return call ? CALL_PLAIN[call] : stance;
}

/**
 * Our call and the one price that goes with it: "Buy more" and "Below $180". Green to buy more, red to sell some, plain
 * for Keep (owner, Dec 17); a border in that colour marks the calls whose price is inside their zone now.
 */
export function CallCell({ position }: { position: Pick<PortfolioPosition, "stance" | "zone" | "needsAttention"> }) {
  if (!position.stance) return <Dash />;
  return (
    <span className="inline-flex items-center gap-2">
      <span
        className={`inline-flex h-6 items-center rounded-md border px-2 text-[12px] font-medium whitespace-nowrap ${
          position.needsAttention ? callFill(callWord(position.stance)).replace("border-transparent", "border-current") : callFill(callWord(position.stance))
        }`}
        title={position.needsAttention ? "The price is inside this call's zone now" : undefined}
      >
        {plainCall(position.stance)}
      </span>
      {position.zone ? (
        <span className={`${NUM} whitespace-nowrap text-[12px] text-oa-muted-fg`}>{position.zone.label}</span>
      ) : null}
    </span>
  );
}

const TIME_LABEL: Record<NonNullable<EarningsDate["time"]>, string> = {
  bmo: "before open",
  amc: "after close",
  during: "",
};

export function EarningsCell({ next, today }: { next: EarningsDate | null; today: string }) {
  if (!next) return <Dash />;
  const days = Math.round((Date.parse(`${next.date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  // The same line the tables use to lift a row to the top (lib/portfolio-attention.ts).
  const soon = reportSoon(next, today);
  const time = next.time ? TIME_LABEL[next.time] : "";
  // Within the week the day in words alone ("Today", "Tuesday"), owner rule 4; further out the date and how far.
  const words = days >= 0 && days <= 6 ? capitalize(dayWords(next.date, today)) : "";
  return (
    <span className={`${NUM} text-[12px] ${soon ? "text-oa-primary" : "text-oa-fg"}`} title={[fmtDay(next.date), time ? `reports ${time}` : ""].filter(Boolean).join(", ")}>
      {words || (
        <>
          {fmtDay(next.date)}
          <span className="ml-1 text-[11px] text-oa-muted-fg">in {days} days</span>
        </>
      )}
    </span>
  );
}

export function Stat({
  label,
  value,
  note,
  title,
  mark,
}: {
  label: string;
  value: React.ReactNode;
  note?: React.ReactNode;
  title?: string;
  /** Good or bad, from `markFor` in lib/tone. Neutral gets no mark: a gray one beside a number reads as a minus sign. */
  mark?: "up" | "down";
}) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 bg-oa-card px-3 py-2.5" title={title}>
      <span className="oa-caption">{label}</span>
      <span className={`${NUM} flex items-center gap-1.5 text-[18px] font-semibold leading-6 text-oa-fg`}>
        {value}
        {mark ? <ToneGlyph tone={mark} /> : null}
      </span>
      {note ? <span className="text-[11.5px] leading-4 text-oa-muted-fg">{note}</span> : null}
    </div>
  );
}

export function SectionTitle({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 px-4 pb-2 pt-3">
      <h2 className="oa-label">{children}</h2>
      {aside ? <div className="text-[13px] tabular-nums text-oa-muted-fg">{aside}</div> : null}
    </div>
  );
}

export function EmptyNote({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <div className="px-4 py-8 text-center">
      <p className="text-[14px] font-medium text-oa-fg">{title}</p>
      {children ? <div className="mx-auto mt-1 max-w-md text-[13px] leading-5 text-oa-muted-fg">{children}</div> : null}
    </div>
  );
}
