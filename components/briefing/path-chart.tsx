import * as React from "react";

import { toneOf, toneText } from "@/components/oa/kit/cells";
import type { PathPoint } from "@/lib/briefing-face";

import { shortDay, signedPct } from "./format";

/**
 * The portfolio against the S&P 500 over the sessions on file, as two lines from the same close. The lines are an SVG
 * that stretches to the column; the axis and the days are text beside it, so they keep their size at every width.
 * Server-rendered.
 */

const STEPS = [0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50, 100];

/** Round gridlines (percent) that hold every value and the zero both lines start from. At most five or six. */
export function pathTicks(values: readonly number[]): { ticks: number[]; digits: number } {
  const low = Math.min(0, ...values);
  const high = Math.max(0, ...values);
  const span = Math.max(high - low, 0.3);
  const step = STEPS.find((size) => span / size <= 4) ?? Math.ceil(span / 4 / 100) * 100;
  const from = Math.floor(low / step + 1e-9);
  const to = Math.max(Math.ceil(high / step - 1e-9), from + 1);
  const ticks = Array.from({ length: to - from + 1 }, (_, index) => Number(((from + index) * step).toFixed(2)) || 0);
  return { ticks, digits: step < 1 ? 1 : 0 };
}

export type PathTone = "up" | "down" | "flat";

/** The tone of a figure as it prints, to two decimals: a move that prints 0.00% is neither. */
export function pathTone(pct: number): PathTone {
  return Math.abs(pct) < 0.005 ? "flat" : pct > 0 ? "up" : "down";
}

const LINE: Record<PathTone, string> = { up: "var(--oa-line-up)", down: "var(--oa-line-down)", flat: "var(--oa-fg)" };
const MARKET = "var(--oa-muted-fg)";

export function PathChart({ points, name, live }: { points: PathPoint[]; name: string; live: boolean }) {
  if (points.length < 2) return null;
  const { ticks, digits } = pathTicks(points.flatMap((point) => [point.you, point.market]));
  const low = ticks[0]!;
  const high = ticks[ticks.length - 1]!;
  const last = points[points.length - 1]!;
  const x = (index: number) => (index / (points.length - 1)) * 100;
  const y = (value: number) => ((high - value) / (high - low)) * 100;
  const path = (key: "you" | "market") => points.map((point, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(2)} ${y(point[key]).toFixed(2)}`).join(" ");
  const color = LINE[pathTone(last.you)];
  const days = points.length - 1;
  return (
    <figure className="m-0 min-w-0">
      <div
        role="img"
        aria-label={`Past ${days} trading days: ${name} ${signedPct(last.you)}, the S&P 500 ${signedPct(last.market)}`}
        className="relative mt-5 h-[168px] sm:h-[216px]"
      >
        <div className="absolute inset-y-0 left-0 right-12">
          {ticks.map((tick) => (
            <span key={tick} aria-hidden="true" className={`absolute inset-x-0 border-t ${tick === 0 ? "border-oa-border-strong" : "border-dashed border-oa-border"}`} style={{ top: `${y(tick)}%` }} />
          ))}
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" fill="none">
            <defs>
              <linearGradient id="today-path-fill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.2} />
                <stop offset="1" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <path d={`${path("you")} L100 100 L0 100 Z`} fill="url(#today-path-fill)" />
            <path d={path("market")} stroke={MARKET} strokeWidth={1.75} strokeDasharray="4 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            <path d={path("you")} stroke={color} strokeWidth={2.25} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span
            aria-hidden="true"
            className="absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ left: "100%", top: `${y(last.you)}%`, background: color, boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 22%, transparent)` }}
          />
        </div>
        {ticks.map((tick) => (
          <span key={tick} aria-hidden="true" className="absolute right-0 -translate-y-1/2 text-[12px] leading-4 tabular-nums text-oa-muted-fg" style={{ top: `${y(tick)}%` }}>
            {tick < 0 ? "−" : ""}
            {Math.abs(tick).toFixed(digits)}%
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="relative mr-12 mt-3 h-4 text-[12px] leading-4 tabular-nums text-oa-muted-fg">
        {points.map((point, index) => (
          <span
            key={point.day}
            // Six dates fit a phone only every other one; the last always shows.
            className={`absolute top-0 whitespace-nowrap ${index === 0 ? "" : index === days ? "-translate-x-full" : "-translate-x-1/2"} ${index !== 0 && index !== days && index % 2 === 1 ? "max-sm:hidden" : ""} ${index === days - 1 ? "max-sm:hidden" : ""}`}
            style={{ left: `${x(index)}%` }}
          >
            {index === days && live ? "Today" : shortDay(point.day)}
          </span>
        ))}
      </div>
      <figcaption className="mt-3 flex flex-wrap gap-x-5 gap-y-1 text-[13px] leading-5 text-oa-fg">
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="size-2 rounded-full" style={{ background: color }} />
          {name} <span className={`font-medium tabular-nums ${toneText(toneOf(last.you))}`}>{signedPct(last.you)}</span>
        </span>
        <span className="inline-flex items-center gap-2">
          <span aria-hidden="true" className="w-3.5 border-t-2 border-dashed" style={{ borderColor: MARKET }} />
          S&amp;P 500 <span className="font-medium tabular-nums">{signedPct(last.market)}</span>
        </span>
      </figcaption>
    </figure>
  );
}
