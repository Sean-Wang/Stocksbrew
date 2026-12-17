import { dayWords } from "@/lib/day-words";
import { shortDay } from "@/lib/read-format";
import type { ResultSummary } from "@/lib/results/types";

const TONE = { up: "text-signal-bullish", down: "text-signal-bearish", flat: "text-oa-fg" } as const;

/** "Today", "Yesterday", "Monday" within the week, "Nov 3" before: the report day in words (owner rule 4). */
export function resultLineDay(reportDate: string, today: string): string {
  const words = dayWords(reportDate, today) || shortDay(reportDate);
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/** A fact's two halves: the result ("Beat by 18%") and the move after it ("up 25% today", or "" without one). */
export function resultParts(fact: string): { lead: string; rest: string } {
  const cut = fact.indexOf(", ");
  return cut > 0 ? { lead: fact.slice(0, cut), rest: fact.slice(cut + 2) } : { lead: fact, rest: "" };
}

/** `primary` leads its cell; `quiet` sits under a figure that already leads it, so it takes no colour. */
const WEIGHT = {
  normal: { size: "text-[12.5px]", lead: "font-medium" },
  primary: { size: "text-[14px]", lead: "font-semibold" },
  quiet: { size: "text-[12.5px]", lead: "" },
} as const;

/** One line for a stock that just reported: "Yesterday: Beat by 18%, up 25% today". The full read is on the stock page. */
export function ResultLine({
  result,
  today,
  className = "",
  weight = "normal",
  resultOnly = false,
}: {
  result: ResultSummary;
  today: string;
  className?: string;
  weight?: keyof typeof WEIGHT;
  /** Just "Beat by 18%": the report's day and its move already stand right beside the line. */
  resultOnly?: boolean;
}) {
  const { lead, rest } = resultParts(result.fact);
  const quiet = weight === "quiet";
  return (
    <span className={`block ${WEIGHT[weight].size} leading-5 ${className}`} title={result.sentence}>
      {resultOnly ? null : <span className="oa-mono tabular-nums text-oa-muted-fg">{resultLineDay(result.reportDate, today)}: </span>}
      {/* The result takes its colour; the move after it keeps the ink, so "beat, down 14%" never reads all green. */}
      <span className={`${WEIGHT[weight].lead} ${quiet ? "text-oa-muted-fg" : TONE[result.tone]}`}>{lead}</span>
      {rest && !resultOnly ? <span className={quiet ? "text-oa-muted-fg" : "text-oa-fg"}>, {rest}</span> : null}
    </span>
  );
}
