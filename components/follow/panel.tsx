import * as React from "react";

import { ReturnCell } from "@/components/follow/bits";
import { Panel as OpenPanel } from "@/components/markets/open-panel";
import {
  PERF_WINDOWS,
  excess,
  fmtMonthYear,
  type PerfCard,
} from "@/lib/follow-shared";

/** The open section every Follow page uses: a hairline, a heading, then rows that bring their own padding. */
export function Panel({
  title,
  right,
  children,
  className = "",
  id,
}: {
  title: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  id?: string;
}) {
  return (
    <OpenPanel id={id} label={title} right={right} className={className} flush>
      {children}
    </OpenPanel>
  );
}

/** One number with its label, for the strip under a page title. */
export function Stat({
  label,
  value,
  hint,
  lead = false,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  /** The strip's one main figure; the others step down a size beside it, on the same line. */
  lead?: boolean;
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="text-[13px] leading-5 text-oa-muted-fg">
        {label}
      </p>
      <p className={`oa-mono tabular-nums mt-0.5 truncate leading-8 text-oa-fg ${lead ? "text-[26px] font-semibold tracking-[-0.045em]" : "text-[17px] font-medium tracking-[-0.02em]"}`}>
        {value}
      </p>
      {hint ? (
        <p className="truncate text-[12.5px] leading-[18px] text-oa-muted-fg">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

/** The six windows of a record, each with the gap to the S&P 500. The whole record leads; the shorter windows are quiet. */
export function PerfTiles({ card }: { card: PerfCard }) {
  const leadKey = card.fund.r_since != null ? "r_since" : "r_1y";
  return (
    <div className="grid grid-cols-3 border-b border-oa-border sm:grid-cols-6">
      {PERF_WINDOWS.map((window, index) => (
        <div
          key={window.key}
          className={`px-4 py-2.5 ${index % 3 !== 0 ? "border-l border-oa-border" : ""} ${index >= 3 ? "border-t border-oa-border sm:border-t-0" : ""} ${index === 3 ? "sm:border-l" : ""}`}
        >
          <p
            className="text-[13px] leading-5 text-oa-muted-fg"
            title={window.long}
          >
            {window.key === "r_since"
              ? `Since ${fmtMonthYear(card.start_date)}`
              : window.long}
          </p>
          <div className="mt-1">
            <ReturnCell
              value={card.fund[window.key]}
              versus={excess(card, window.key)}
              drawdown={window.key === "max_drawdown"}
              align="left"
              rank={window.key === leadKey ? "lead" : "quiet"}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
