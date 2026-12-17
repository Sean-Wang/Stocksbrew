import Link from "next/link";

import { StockLogo } from "@/components/stock-logo";
import type { BasketAgent, BasketRun } from "@/lib/basket-agent/model";
import { capitalize, dayWords } from "@/lib/day-words";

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
 * The person's idea baskets on /agents: one row per basket (its first logos, the name, how many companies, what the
 * latest check found, when it ran), the row itself the link. One "Watch an idea" in the header.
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
  return (
    <section
      aria-labelledby="idea-baskets"
      className="mt-10 min-w-0"
    >
      <div className="flex items-center justify-between gap-3 px-2 pb-3 sm:px-0">
        <h2
          id="idea-baskets"
          className="flex items-baseline gap-2 text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]"
        >
          Idea baskets
          {baskets.length > 0 ? (
            <span className={`${NUM} text-[14px] font-medium tracking-normal text-oa-muted-fg`}>
              {baskets.length}
            </span>
          ) : null}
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
            return (
              <li
                key={basket.id}
                className="relative flex min-w-0 items-center gap-3 px-2 py-3 transition-colors hover:bg-oa-accent"
              >
                <span className="flex shrink-0 -space-x-1.5">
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
                    className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-oa-fg after:absolute after:inset-0"
                  >
                    {basket.name}
                  </Link>
                  <span
                    className={`${NUM} block text-[12.5px] text-oa-muted-fg`}
                  >
                    {basket.lines.length}{" "}
                    {basket.lines.length === 1 ? "company" : "companies"}
                    {figure ? (
                      <>
                        {" · "}
                        <span className={figure.tone}>{figure.text}</span>
                      </>
                    ) : null}
                  </span>
                </span>
                <span className="shrink-0 text-right text-[12.5px] leading-5 text-oa-muted-fg">
                  {!basket.enabled
                    ? "Paused"
                    : overPlan.has(basket.id)
                      ? "Paused by your plan"
                      : run
                        ? capitalize(dayWords(run.day, today))
                        : nextCheck
                          ? `Checks ${nextCheck}`
                          : null}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
