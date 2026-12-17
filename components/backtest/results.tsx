import { SignedBar, ToneGlyph, barDomain } from "@/components/oa/kit/tone";
import { TableBox } from "@/components/oa/kit/table-box";
import { barGeometry } from "@/components/stock-report/fact-bars";
import type { Caveat, CurveStats, YearRow } from "@/lib/backtest/types";
import { beatYearsSentence, swingSentence } from "@/lib/backtest-insights";
import { markFor } from "@/lib/tone";

import { SERIES_VARS, longDay, plainPct, signedPct, toneOf } from "./format";

/** The label every backtested number sits under. */
export function BacktestedBadge({ start, end, className = "" }: { start: string; end: string; className?: string }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-md bg-oa-secondary px-2 py-0.5 text-[12px] font-medium text-oa-fg ${className}`}
    >
      <span aria-hidden="true" className="size-1.5 rounded-full bg-oa-primary" />
      Backtested, not traded
      <span className="oa-mono font-normal text-oa-muted-fg">
        {longDay(start)} to {longDay(end)}
      </span>
    </span>
  );
}

/**
 * The lead of a backtest: the return as the one hero number, the gap to the
 * comparison and the worst fall beside it, then the curve (children).
 */
export function ResultLead({
  perYear,
  years,
  ret,
  benchRet,
  benchmarkLabel,
  worstFall,
  start,
  end,
  aside,
  children,
}: {
  perYear: boolean;
  years: string;
  ret: number | null;
  benchRet: number | null;
  /** Short name of the comparison, e.g. "S&P 500" or "SPY". */
  benchmarkLabel: string;
  worstFall: number | null;
  start: string;
  end: string;
  /** Extra line under the period, e.g. a link back to the form on a phone. */
  aside?: React.ReactNode;
  children: React.ReactNode;
}) {
  const gap = ret != null && benchRet != null ? ret - benchRet : null;
  const gapText = gap === null ? "–" : `${gap > 0 ? "+" : gap < 0 ? "−" : ""}${Math.abs(gap * 100).toFixed(1)} pts`;
  return (
    <section className="min-w-0">
      {/* Open on the page: the return is the one big figure, what it is held against reads as text beside it. */}
      <div className="grid grid-cols-2 gap-x-6 gap-y-4 px-2 pb-4 sm:grid-cols-[auto_auto_auto_minmax(0,1fr)] sm:items-end sm:gap-x-10 sm:px-0">
        <div className="max-sm:col-span-2">
          <p className="oa-caption">{perYear ? "Return per year" : `Return over ${years}`}</p>
          <p className={`oa-figure mt-1 text-[38px] leading-[42px] sm:text-[44px] sm:leading-[48px] ${toneOf(ret)}`}>{signedPct(ret)}</p>
        </div>
        <div>
          <p className="oa-caption">
            vs {benchmarkLabel}
            {benchRet == null ? null : (
              <>
                , <span className="oa-mono tabular-nums">{signedPct(benchRet)}</span>
              </>
            )}
          </p>
          <p className={`oa-figure mt-1 text-[20px] leading-7 ${toneOf(gap)}`}>{gapText}</p>
        </div>
        <div>
          <p className="oa-caption">Worst fall</p>
          <p className="oa-figure mt-1 flex items-center gap-1.5 text-[20px] leading-7 text-oa-fg">
            {signedPct(worstFall)}
            <Mark tone={fallMark(worstFall)} />
          </p>
        </div>
        <div className="col-span-2 text-[12.5px] leading-[18px] text-oa-muted-fg sm:col-span-1 sm:pb-1 sm:text-right">
          <p>
            <span className="font-medium text-oa-fg">Backtested, not traded</span>
            <br />
            <span className="oa-mono tabular-nums">
              {longDay(start)} to {longDay(end)}
            </span>
          </p>
          {aside}
        </div>
      </div>
      {children}
    </section>
  );
}

/** Good or bad beside a figure that is not a signed change. Neutral gets nothing: a gray mark beside a number reads as a minus. */
function Mark({ tone }: { tone: "up" | "down" | "flat" | null | undefined }) {
  return tone === "up" || tone === "down" ? <ToneGlyph tone={tone} /> : null;
}

/** The worst fall arrives as a fraction (−0.32); the shared thresholds are in percent and judge its size. */
function fallMark(fall: number | null | undefined) {
  return markFor("drawdown", fall == null ? null : fall * 100);
}

function Cell({
  label,
  value,
  sub,
  tone,
  mark,
  lead = false,
}: {
  label: string;
  /** The strip's one big figure; the rest are a step smaller. */
  lead?: boolean;
  value: string;
  /** What it is held against, in words and a figure: "SPY 14.2%". */
  sub?: string;
  tone?: string;
  mark?: "up" | "down" | "flat" | null;
}) {
  return (
    <div className="min-w-0 bg-oa-page px-3 py-3.5">
      <p className="oa-caption text-pretty">{label}</p>
      <p className={`oa-figure mt-1 flex items-center gap-1.5 ${lead ? "text-[26px] leading-8" : "text-[18px] leading-6"} ${tone ?? "text-oa-fg"}`}>
        <span className="min-w-0 truncate">{value}</span>
        <Mark tone={mark} />
      </p>
      {sub ? <p className="oa-mono mt-0.5 text-pretty text-[12.5px] leading-[18px] tabular-nums text-oa-muted-fg">{sub}</p> : null}
    </div>
  );
}

/** Headline figures in one ruled strip, each with the benchmark's own figure in words under it. */
export function StatGrid({
  strategy,
  benchmark,
  benchmarkLabel,
  worstYear,
  bestYear,
  hitRate,
  turnover,
  headline = true,
  columns,
}: {
  /** The grid's column classes from `sm` up, when the default is too many for the column it sits in. */
  columns?: string;
  strategy: CurveStats;
  benchmark: CurveStats;
  benchmarkLabel: string;
  worstYear: YearRow | null;
  bestYear: YearRow | null;
  hitRate: { beat: number; years: number; complete_years_only: boolean };
  turnover: number | null;
  /** false when the page already shows return and worst fall as its lead numbers. */
  headline?: boolean;
}) {
  const against = (text: string) => `${benchmarkLabel} ${text}`;
  // One takeaway under the figures, at most 15 words (owner rule 8): the years it beat the index, else its return for
  // its swing, as a sentence rather than "0 of 4" or "0.35".
  const takeaway =
    [beatYearsSentence(hitRate, benchmarkLabel), swingSentence(strategy.sharpe, benchmark.sharpe, benchmarkLabel)].find(
      (line): line is string => Boolean(line) && line!.split(/\s+/).filter(Boolean).length <= 15,
    ) ?? null;
  const perYear = strategy.annualized_return !== null;
  const ret: [number | null | undefined, number | null | undefined] = perYear
    ? [strategy.annualized_return, benchmark.annualized_return ?? benchmark.total_return]
    : [strategy.total_return, benchmark.total_return];
  return (
    <div
      className={`grid grid-cols-2 gap-px border-y border-oa-border bg-oa-border ${
        columns ?? (headline ? "sm:grid-cols-3" : "lg:grid-cols-4")
      }`}
    >
      {headline ? (
        <>
          <Cell lead label="Return per year" value={signedPct(ret[0])} tone={toneOf(ret[0])} sub={against(signedPct(ret[1]))} />
          <Cell
            label="Worst fall"
            value={signedPct(strategy.max_drawdown)}
            mark={fallMark(strategy.max_drawdown)}
            sub={against(signedPct(benchmark.max_drawdown))}
          />
        </>
      ) : null}
      {/* Plain words for volatility (owner rule 8): how far it typically swings in a year. */}
      <Cell label="Typical yearly swing" value={plainPct(strategy.volatility)} sub={against(plainPct(benchmark.volatility))} />
      <Cell
        label={worstYear ? `Worst year, ${worstYear.year}` : "Worst year"}
        value={worstYear ? signedPct(worstYear.strategy) : "–"}
        tone={worstYear ? toneOf(worstYear.strategy) : undefined}
        sub={worstYear ? against(signedPct(worstYear.benchmark)) : undefined}
      />
      <Cell
        label={bestYear ? `Best year, ${bestYear.year}` : "Best year"}
        value={bestYear ? signedPct(bestYear.strategy) : "–"}
        tone={bestYear ? toneOf(bestYear.strategy) : undefined}
        sub={bestYear ? against(signedPct(bestYear.benchmark)) : undefined}
      />
      <Cell
        label="Mix traded a year"
        value={turnover === null ? "–" : plainPct(turnover, 0)}
        sub={turnover === null ? "needs a full year" : "sold and rebought"}
      />
      {takeaway ? (
        <p className="col-span-full bg-oa-page px-3 py-3 text-pretty text-[14px] leading-5 text-oa-fg">{takeaway}</p>
      ) : null}
    </div>
  );
}

/** "−23%", "0", "+26%": a whole-number end of the year bars' shared scale (returns arrive as fractions). */
function scaleEnd(value: number): string {
  const rounded = Math.round(value * 100);
  return rounded === 0 ? "0" : `${rounded > 0 ? "+" : "−"}${Math.abs(rounded)}%`;
}

/**
 * The year bars' one scale, said over their column (judges, sweep 87): the lowest year at the left, zero where the
 * zero line runs down the rows, the highest at the right, so a loss reads as a loss and the rows compare.
 */
function ScaleHead({ domain }: { domain: [number, number] }) {
  const [low, high] = domain;
  // Nothing to say when both ends round to the same figure ("0 … 0" over a flat test).
  if (!(high > low) || scaleEnd(low) === scaleEnd(high)) return null;
  const zero = barGeometry([low, high]).zero;
  // The zero label only where it does not sit on top of an end's own label.
  // The bar column is narrow in the rail and on a phone (about 90-110px), where an end label takes over a third of it.
  const showZero = low < 0 && high > 0 && zero > 38 && zero < 62;
  return (
    <span aria-hidden="true" className="oa-mono relative block h-4 text-[10.5px] font-normal leading-4 tabular-nums text-oa-muted-fg">
      <span className="absolute left-0">{scaleEnd(low)}</span>
      {showZero ? (
        <span className="absolute -translate-x-1/2" style={{ left: `${zero}%` }}>
          0
        </span>
      ) : null}
      <span className="absolute right-0">{scaleEnd(high)}</span>
    </span>
  );
}

export function YearTable({
  years,
  benchmarkLabel,
  strategyLabel = "Strategy",
  gap = true,
  fill = false,
}: {
  years: YearRow[];
  benchmarkLabel: string;
  strategyLabel?: string;
  /** The gap column; a narrow rail leaves it out, since the bars beside each year show it. */
  gap?: boolean;
  /**
   * From `lg` up, take the height of the box it sits in: the rows spread out to fill it, or scroll inside it when they
   * are more than fit (a rail beside a taller column, owner rule 4). Below `lg` it is about eight rows tall.
   */
  fill?: boolean;
}) {
  // One bar a year on one scale with one zero line down the column: copper for the mix, and a gray tick where the
  // comparison ended, the same colours as the chart. The marks on the column names say which is which.
  const rows = [...years].reverse();
  const domain = barDomain(rows.flatMap((row) => [row.strategy, row.benchmark]));
  const table = (
      <table className={`${SERIES_VARS} w-full min-w-[19rem] border-collapse text-[13px] ${fill ? "lg:h-full" : ""}`}>
        <thead>
          <tr className="border-b border-oa-border text-left">
            <th className="oa-caption px-3.5 py-2">Year</th>
            <th className="oa-caption px-2 py-2 text-right">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="size-2 rounded-full bg-[var(--series-a)]" />
                {strategyLabel}
              </span>
            </th>
            <th className="oa-caption px-2 py-2 text-right">
              <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span aria-hidden="true" className="h-3 w-0.5 rounded-full bg-[var(--series-b)]" />
                {benchmarkLabel}
              </span>
            </th>
            {/* The same side padding as the bars' cells, so the scale's ends sit over the bars' ends. */}
            <th className={`w-[34%] px-2 py-2 ${gap ? "max-sm:pr-3.5" : "pr-3.5"}`}>
              <span className="sr-only">Both on one scale</span>
              <ScaleHead domain={domain} />
            </th>
            {/* No gap column on a phone: the bars say it, and the room goes to them so the scale's ends fit. */}
            {gap ? <th className="oa-caption px-3.5 py-2 text-right max-sm:hidden">Gap</th> : null}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const diff = row.strategy - row.benchmark;
            return (
              <tr key={row.year} className="h-10 border-b border-oa-border last:border-0 hover:bg-oa-accent">
                <td className="oa-mono whitespace-nowrap px-3.5 tabular-nums text-oa-fg">
                  {row.year}
                  {row.complete ? null : <span className="ml-1.5 text-[11px] text-oa-muted-fg">part</span>}
                </td>
                <td className={`oa-mono px-2 text-right tabular-nums ${toneOf(row.strategy)}`}>{signedPct(row.strategy)}</td>
                <td className="oa-mono px-2 text-right tabular-nums text-oa-muted-fg">{signedPct(row.benchmark)}</td>
                <td className={`px-2 ${gap ? "max-sm:pr-3.5" : "pr-3.5"}`}>
                  <SignedBar value={row.strategy} domain={domain} color="var(--series-a)" mark={row.benchmark} markColor="var(--series-b)" className="!h-1.5" />
                </td>
                {gap ? <td className={`oa-mono px-3.5 text-right tabular-nums max-sm:hidden ${toneOf(diff)}`}>{signedPct(diff)}</td> : null}
              </tr>
            );
          })}
        </tbody>
      </table>
  );
  if (!fill) return <TableBox rowRem={2.5}>{table}</TableBox>;
  return (
    <div className="isolate min-h-0 flex-1 overflow-auto scrollbar-hide max-lg:max-h-[22.5rem] [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-20 [&_thead_th]:bg-oa-card">
      {table}
    </div>
  );
}

/** The caveats, always open. Hiding them behind a click would defeat the point. */
export function CaveatList({ caveats }: { caveats: Caveat[] }) {
  if (caveats.length === 0) return null;
  return (
    <ol className="divide-y divide-oa-border">
      {caveats.map((caveat, index) => (
        <li key={caveat.id} className="grid grid-cols-[1.75rem_minmax(0,1fr)] gap-x-2 px-3.5 py-3">
          <span className="oa-mono pt-0.5 text-[12px] tabular-nums text-oa-muted-fg">{String(index + 1).padStart(2, "0")}</span>
          <div className="min-w-0">
            <p className="text-[14px] font-medium leading-5 text-oa-fg">{caveat.title}</p>
            <p className="mt-1 text-[13.5px] leading-[1.55] text-oa-muted-fg">{caveat.text}</p>
          </div>
        </li>
      ))}
    </ol>
  );
}

/**
 * A titled block of these pages. By default a flat card, its title sitting right on the content with no strip under
 * it. `open` drops the card: a section on the page under one thin rule, for the main column.
 */
export function Panel({
  title,
  aside,
  children,
  className = "",
  bodyClassName = "",
  id,
  style,
  open = false,
}: {
  title: React.ReactNode;
  aside?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
  bodyClassName?: string;
  id?: string;
  style?: React.CSSProperties;
  open?: boolean;
}) {
  return (
    <section
      id={id}
      style={style}
      className={`min-w-0 scroll-mt-[calc(var(--oa-bar-h,52px)+1rem)] ${open ? "border-t border-oa-border pt-4" : "oa-surface overflow-hidden border border-oa-border bg-oa-card"} ${className}`}
    >
      <header className={`flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5 ${open ? "px-2 pb-2 sm:px-0" : "min-h-[45px] px-3.5 pb-1.5 pt-2.5"}`}>
        <h2 className={open ? "text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]" : "oa-label"}>{title}</h2>
        {aside ? <div className="text-[12.5px] tabular-nums text-oa-muted-fg">{aside}</div> : null}
      </header>
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

/** The biases that flatter a result, in one short line. The order follows the caveat catalogue. */
const BIAS_ORDER = ["hindsight_picks", "survivorship", "partial_index", "estimated_size", "short_record", "late_start", "costs", "no_costs"];
const BIAS_IDS = new Set(BIAS_ORDER);

export function CaveatLine({ caveats, className = "" }: { caveats: Caveat[]; className?: string }) {
  const titles = caveats.filter((caveat) => BIAS_IDS.has(caveat.id)).map((caveat) => caveat.title.replace(/\.$/, ""));
  if (titles.length === 0) return null;
  const text = titles.map((title, index) => (index === 0 ? title : title.charAt(0).toLowerCase() + title.slice(1))).join("; ");
  return <p className={`text-[12.5px] leading-5 text-oa-muted-fg ${className}`}>Backtested, not traded. {text}.</p>;
}
