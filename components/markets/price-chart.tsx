"use client";

import * as React from "react";

import {
  CHART_RANGES,
  signalTone,
  formatChange,
  formatDay,
  formatLevel,
  seriesChange,
  sliceSeries,
  type ChangeMode,
  type ChartRange,
  type MarketSeries,
} from "@/lib/markets-shared";

const HEIGHT = 280;

function toneColor(tone: "up" | "down" | "flat"): string {
  if (tone === "up") return "var(--oa-line-up)";
  if (tone === "down") return "var(--oa-line-down)";
  return "var(--oa-muted-fg)";
}

/** The text's own green and red: the line's brighter pair is for drawing, not for words. */
function toneClass(tone: "up" | "down" | "flat"): string {
  return tone === "up" ? "text-signal-bullish" : tone === "down" ? "text-signal-bearish" : "text-oa-muted-fg";
}

/**
 * Daily closes as an inline SVG line with a range switch. Move over the chart
 * (or drag on a phone) to read any day. Axis labels are HTML so they stay
 * sharp while the plot stretches.
 */
export function PriceChart({
  series,
  unit,
  mode,
  stored,
  riseIsBad = false,
}: {
  series: MarketSeries | null;
  unit: string;
  mode: ChangeMode;
  /**
   * The stored change for a range, when the data job computed one. The job
   * sees history from before the first point drawn here, so its figure is
   * the one to show; the chart falls back to first-to-last of what it draws.
   */
  stored?: Partial<Record<ChartRange, number | null>>;
  /** A yield or the VIX: its rise is red, the line's too. */
  riseIsBad?: boolean;
}) {
  const [range, setRange] = React.useState<ChartRange>("1Y");
  const [hover, setHover] = React.useState<number | null>(null);
  const plotRef = React.useRef<HTMLDivElement>(null);
  const fillId = `fill-${React.useId().replace(/:/g, "")}`;

  const view = React.useMemo(() => (series ? sliceSeries(series, range) : { dates: [], values: [] }), [series, range]);
  const count = view.values.length;

  React.useEffect(() => setHover(null), [range]);

  if (!series || series.values.length < 2) {
    return (
      <div className="mx-2 border-y border-oa-border py-12 text-center sm:mx-0 text-[14px] text-oa-muted-fg">
        No price history for this asset yet.
      </div>
    );
  }

  const low = Math.min(...view.values);
  const high = Math.max(...view.values);
  const span = high - low || Math.abs(high) * 0.01 || 1;
  const min = low - span * 0.08;
  const max = high + span * 0.08;
  const x = (index: number) => (count > 1 ? (index / (count - 1)) * 100 : 50);
  const y = (value: number) => (1 - (value - min) / (max - min)) * 100;
  const line = view.values.map((value, index) => `${index === 0 ? "M" : "L"}${x(index).toFixed(2)},${y(value).toFixed(2)}`).join(" ");
  const area = `${line} L100,100 L0,100 Z`;

  const change = stored?.[range] ?? seriesChange(view.values, mode);
  const toneFor = (value: number | null) => signalTone(riseIsBad && value !== null ? -value : value, mode);
  const tone = toneFor(change);
  const color = toneColor(tone);
  const active = hover !== null && hover < count ? hover : null;
  const shownIndex = active ?? count - 1;
  const hoverChange = active !== null ? seriesChange([view.values[0], view.values[active]], mode) : change;
  const ticks = [high, (high + low) / 2, low];

  function locate(clientX: number) {
    const box = plotRef.current?.getBoundingClientRect();
    if (!box || box.width === 0 || count < 2) return;
    const ratio = Math.min(1, Math.max(0, (clientX - box.left) / box.width));
    setHover(Math.round(ratio * (count - 1)));
  }

  const rangeLabel = CHART_RANGES.find((item) => item.id === range)?.label ?? "";

  return (
    <div className="mx-2 border-b border-oa-border pb-4 sm:mx-0">
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 pb-2">
        <p className="text-[13px] leading-5 tabular-nums text-oa-muted-fg" aria-live="polite">
          <span className="font-semibold text-oa-fg">{formatLevel(view.values[shownIndex], unit)}</span>
          {" · "}
          {formatDay(view.dates[shownIndex], true)}
          {hoverChange !== null ? (
            <>
              {" · "}
              <span className={toneClass(toneFor(hoverChange))}>{formatChange(hoverChange, mode)}</span>
              {active !== null ? ` since ${formatDay(view.dates[0])}` : ` over ${rangeLabel}`}
            </>
          ) : null}
        </p>
        <div role="group" aria-label="Chart range" className="flex gap-0.5 max-sm:w-full max-sm:justify-between">
          {CHART_RANGES.map((item) => {
            const on = item.id === range;
            return (
              <button
                key={item.id}
                type="button"
                aria-pressed={on}
                title={item.label}
                onClick={() => setRange(item.id)}
                className={`h-10 min-w-11 cursor-pointer rounded-lg px-2.5 text-[13px] font-medium tabular-nums outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oa-ring sm:h-8 sm:min-w-10 ${
                  on ? "bg-oa-secondary font-semibold text-oa-fg" : "text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg"
                }`}
              >
                {item.id}
              </button>
            );
          })}
        </div>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-2 pt-2">
        <div
          ref={plotRef}
          className="relative touch-pan-y select-none"
          style={{ height: HEIGHT }}
          onPointerMove={(event) => locate(event.clientX)}
          onPointerDown={(event) => locate(event.clientX)}
          onPointerLeave={() => setHover(null)}
          role="img"
          aria-label={`Daily closes over ${rangeLabel}, from ${formatLevel(view.values[0], unit)} to ${formatLevel(view.values[count - 1], unit)}`}
        >
          <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full" fill="none">
            {ticks.map((tick) => (
              <line key={tick} x1={0} x2={100} y1={y(tick)} y2={y(tick)} stroke="var(--oa-border)" strokeWidth={1} strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            ))}
            <defs>
              <linearGradient id={fillId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.18} />
                <stop offset="1" stopColor={color} stopOpacity={0.01} />
              </linearGradient>
            </defs>
            <path d={area} fill={`url(#${fillId})`} />
            <path d={line} stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          {active !== null ? (
            <>
              <span aria-hidden="true" className="pointer-events-none absolute inset-y-0 w-px bg-oa-fg/30" style={{ left: `${x(active)}%` }} />
              <span
                aria-hidden="true"
                className="pointer-events-none absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full border border-oa-page"
                style={{ left: `${x(active)}%`, top: `${y(view.values[active])}%`, background: color }}
              />
            </>
          ) : (
            <span
              aria-hidden="true"
              className="pointer-events-none absolute size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full shadow-[0_0_0_4px_color-mix(in_srgb,var(--dot)_22%,transparent)]"
              style={{ left: "100%", top: `${y(view.values[count - 1])}%`, background: color, "--dot": color } as React.CSSProperties}
            />
          )}
        </div>
        <div className="relative ml-2 w-[4.5rem]" style={{ height: HEIGHT }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="oa-mono absolute left-0 -translate-y-1/2 whitespace-nowrap text-[12.5px] leading-none tabular-nums text-oa-muted-fg"
              style={{ top: `${y(tick)}%` }}
            >
              {formatLevel(tick, unit)}
            </span>
          ))}
        </div>
        <div className="oa-mono mt-1.5 flex justify-between text-[12.5px] tabular-nums text-oa-muted-fg">
          <span>{formatDay(view.dates[0], true)}</span>
          {count > 2 ? <span className="max-sm:hidden">{formatDay(view.dates[Math.floor(count / 2)], true)}</span> : null}
          <span>{formatDay(view.dates[count - 1], true)}</span>
        </div>
        <div />
      </div>
    </div>
  );
}
