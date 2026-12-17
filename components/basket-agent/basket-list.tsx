import Link from "next/link";

import { StockLogo } from "@/components/stock-logo";
import type { BasketAgent, BasketRun } from "@/lib/basket-agent/model";
import { dayWords } from "@/lib/day-words";

import { NUM } from "./parts";

const LINK = "oa-btn-outline inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[13.5px] font-medium transition-colors sm:h-8";

/** What the latest check found, as one figure: "1 broken", "2 weaker", "all hold". */
function figureOf(
  run: BasketRun | null,
): { text: string; tone: string } | null {
  if (!run) return null;
  if (run.decision === "could_not_check")
    return { text: "couldn't check", tone: "text-oa-muted-fg" };
  const broken = run.statuses.filter(
    (status) => status.verdict === "broken" || status.verdict === "played_out",
  ).length;
  const weaker = run.statuses.filter(
    (status) => status.verdict === "weaker",
  ).length;
  if (broken > 0)
    return { text: `${broken} to drop`, tone: "text-signal-bearish" };
  if (run.changes.length > 0)
    return { text: `${run.changes.length} to add`, tone: "text-oa-fg" };
  if (weaker > 0) return { text: `${weaker} weaker`, tone: "text-oa-fg" };
  return { text: "all hold", tone: "text-oa-muted-fg" };
}

/**
 * The person's idea baskets on /agents: one row per basket (its first logos, the name, how many companies, and on the
 * right what the latest check found), the row itself the link. When every check that worked is from the same day the
 * heading says it once; otherwise each row says its own under the name. A check that failed is never "checked": its row
 * says when it was tried. One "Watch an idea" in the header.
 */
export function BasketList({
  runs,
  baskets: all,
  today,
  overPlan = new Set<string>(),
  nextCheck = null,
}: {
  baskets: BasketAgent[];
  runs: BasketRun[];
  today: string;
  /** Switched on, but past the plan's room: the nightly run leaves them out. */
  overPlan?: ReadonlySet<string>;
  /** When the next check runs, in words ("Monday"), for a basket not checked yet. */
  nextCheck?: string | null;
}) {
  // A thesis over holdings is listed with the theses (components/thesis-monitor/thesis-list.tsx), not here.
  const baskets = all.filter((basket) => basket.source.kind !== "holdings");
  const latest = new Map<string, BasketRun>();
  for (const run of runs)
    if (!latest.has(run.basket_id)) latest.set(run.basket_id, run);
  const paused = (basket: BasketAgent) => (!basket.enabled ? "Paused" : overPlan.has(basket.id) ? "Paused by your plan" : null);
  /** The day of a basket's latest check, when that check worked. */
  const checkedDay = (run: BasketRun | null | undefined) => (run && run.decision !== "could_not_check" && dayWords(run.day, today) ? run.day : null);
  const days = baskets.flatMap((basket) => (paused(basket) ? [] : checkedDay(latest.get(basket.id)) ?? []));
  const sharedDay = days.length > 1 && days.every((day) => day === days[0]) ? days[0]! : null;
  return (
    <section
      aria-labelledby="idea-baskets"
      className="mt-10 min-w-0"
    >
      <div className="flex items-center justify-between gap-3 px-2 pb-3 sm:px-0">
        <h2
          id="idea-baskets"
          className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]"
        >
          Idea baskets
          {baskets.length > 0 ? (
            <span className={`${NUM} text-[14px] font-medium tracking-normal text-oa-muted-fg`}>
              {baskets.length}
            </span>
          ) : null}
          {sharedDay ? <span className="text-[13px] font-normal tracking-normal text-oa-muted-fg">Checked {dayWords(sharedDay, today)}</span> : null}
        </h2>
        <Link prefetch={false} href="/agents/baskets/new" className={LINK}>
          Watch an idea
        </Link>
      </div>
      {baskets.length === 0 ? (
        <p className="border-t border-oa-border px-2 pt-3 text-[14.5px] leading-[21px] text-oa-muted-fg sm:px-0">
          Turn an idea into a basket your agent checks every market day.
        </p>
      ) : (
        <ul className="divide-y divide-oa-border border-y border-oa-border">
          {baskets.map((basket) => {
            const run = latest.get(basket.id) ?? null;
            const figure = figureOf(run);
            const checked = checkedDay(run);
            const tried = run?.decision === "could_not_check" ? dayWords(run.ran_at, today) || dayWords(run.day, today) : "";
            const ranNote = checked ? (sharedDay ? null : `checked ${dayWords(checked, today)}`) : tried ? `tried ${tried}` : null;
            const note = paused(basket) ?? (run ? ranNote : nextCheck ? `checks ${nextCheck}` : "not checked yet");
            return (
              <li
                key={basket.id}
                className="relative flex min-w-0 items-start gap-3 px-2 py-3 transition-colors hover:bg-oa-accent sm:items-center"
              >
                {/* Two logos on a phone, four from sm. */}
                <span className="flex shrink-0 -space-x-1.5 max-sm:[&>*:nth-child(n+3)]:hidden">
                  {basket.lines.slice(0, 4).map((line) => (
                    <StockLogo
                      key={line.ticker}
                      ticker={line.ticker}
                      size={22}
                    />
                  ))}
                </span>
                <span className="min-w-0 flex-1 leading-5">
                  <Link
                    prefetch={false}
                    href={`/agents/baskets/${encodeURIComponent(basket.id)}`}
                    className="block break-words text-[15px] font-semibold tracking-[-0.01em] text-oa-fg after:absolute after:inset-0 sm:truncate"
                  >
                    {basket.name}
                  </Link>
                  <span
                    className={`${NUM} block text-[12.5px] text-oa-muted-fg`}
                  >
                    {basket.lines.length}{" "}
                    {basket.lines.length === 1 ? "company" : "companies"}
                    {note ? ` · ${note}` : null}
                  </span>
                </span>
                {figure ? <span className={`${NUM} max-w-[5.5rem] shrink-0 text-right text-[15px] font-semibold leading-5 sm:max-w-none ${figure.tone}`}>{figure.text.charAt(0).toUpperCase() + figure.text.slice(1)}</span> : null}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
