import type { ReactNode } from "react";

import { RangeBar } from "@/components/oa/kit";

import { NUM } from "./primitives";

/**
 * The stock's key facts beside the chart, unboxed: a small label, the figure (a step under
 * the price and the call, which lead the page), and what it is set against (the
 * sector's P/E, the market's 1.0×). The day's and the year's range follow as two thin bars with where the price sits,
 * in words. Server and client safe.
 */

export type KeyFact = { label: string; value: ReactNode; meaning?: ReactNode; title?: string };
export type KeyRange = { label: string; low: number; high: number; value: number | null; format: (n: number) => string };

/** Where the price sits in a range, in words: "near the high", "near the low", "9% below the high". */
export function rangeWords(low: number, high: number, value: number | null, span: "day" | "year"): string | null {
  if (value == null || !Number.isFinite(value) || !(high > low)) return null;
  const at = (value - low) / (high - low);
  const fromHigh = ((high - value) / high) * 100;
  if (at >= 0.85) return span === "day" ? "near the day's high" : "near its high for the year";
  if (at <= 0.15) return span === "day" ? "near the day's low" : "near its low for the year";
  // A narrow day: under half a percent off the high would round to "0% below".
  if (fromHigh < 0.5) return span === "day" ? "near the day's high" : "near its high for the year";
  return `${Math.round(fromHigh)}% below the ${span === "day" ? "day's" : "year's"} high`;
}

export function KeyFactTiles({ facts, ranges }: { facts: KeyFact[]; ranges: Array<KeyRange & { span: "day" | "year" }> }) {
  if (!facts.length && !ranges.length) return null;
  return (
    <>
      {facts.length ? (
        <dl className="mt-4 grid grid-cols-2 gap-x-3.5 gap-y-[18px] sm:max-lg:grid-cols-4">
          {facts.map((fact) => (
            <div key={fact.label} title={fact.title} className="min-w-0">
              <dt className="text-[13px] leading-[19px] text-oa-muted-fg">{fact.label}</dt>
              <dd className={`${NUM} mt-0.5 text-[18px] font-medium leading-[26px] tracking-[-0.03em] text-oa-fg`}>{fact.value}</dd>
              {fact.meaning ? <dd className="text-pretty text-[13px] leading-[18px] text-oa-muted-fg">{fact.meaning}</dd> : null}
            </div>
          ))}
        </dl>
      ) : null}
      {ranges.length ? (
        <dl className="mt-5 grid grid-cols-1 gap-x-8 gap-y-4 sm:max-lg:grid-cols-2">
          {ranges.map((range) => (
            <div key={range.label} className="min-w-0">
              <div className="flex items-baseline justify-between gap-3 text-[13px] leading-[18px]">
                <dt className="text-oa-muted-fg">{range.label}</dt>
                <dd className="text-right text-oa-fg">{rangeWords(range.low, range.high, range.value, range.span)}</dd>
              </div>
              <dd className="mt-2">
                <RangeBar low={range.low} high={range.high} value={range.value} format={range.format} className="w-full [&>span:first-child]:bg-oa-secondary" />
              </dd>
            </div>
          ))}
        </dl>
      ) : null}
    </>
  );
}
