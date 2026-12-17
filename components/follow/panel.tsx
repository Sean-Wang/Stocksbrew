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
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
}) {
  return (
    <div className="min-w-0 px-4 py-3">
      <p className="text-[13px] leading-5 text-oa-muted-fg">
        {label}
      </p>
      <p className="oa-mono tabular-nums mt-0.5 truncate text-[22px] font-semibold leading-8 tracking-[-0.035em] text-oa-fg">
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

/** The six windows of a record, each with the gap to the S&P 500. */
export function PerfTiles({ card }: { card: PerfCard }) {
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
            />
          </div>
        </div>
      ))}
    </div>
  );
}
