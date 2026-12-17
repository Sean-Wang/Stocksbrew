import Link from "next/link";

import { NUM } from "@/components/basket-agent/parts";
import { StockLogo } from "@/components/stock-logo";
import type { BasketAgent } from "@/lib/basket-agent/model";
import { dayWords } from "@/lib/day-words";
import { STATUS_WORDS, thesisHref, type ThesisState } from "@/lib/thesis-monitor/model";

import { CountBar, STATUS_TEXT } from "./parts";

const LINK = "oa-btn-outline inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-[13.5px] font-medium transition-colors sm:h-8";

/**
 * The person's theses on /agents, under their own heading: one row per thesis (its first logos, the name, and on the
 * right where it stands with how many lines hold under it), the row itself the link. On a phone the standing goes under
 * the name, so "Waiting for figures" never squeezes it. When every thesis was last checked
 * on the same day the heading says it once; otherwise each row says its own under the name. One "Write a thesis" in the header.
 */
export function ThesisList({
  theses,
  states,
  today,
  overPlan = new Set<string>(),
}: {
  /** Baskets that carry a thesis: over holdings, or an idea basket with lines. */
  theses: BasketAgent[];
  states: Readonly<Record<string, ThesisState | undefined>>;
  today: string;
  overPlan?: ReadonlySet<string>;
}) {
  const paused = (basket: BasketAgent) => (!basket.enabled ? "Paused" : overPlan.has(basket.id) ? "Paused by your plan" : null);
  const days = theses.flatMap((basket) => (paused(basket) ? [] : states[basket.id]?.day ?? []));
  const sharedDay = days.length > 1 && days.every((day) => day === days[0]) ? days[0]! : null;
  return (
    <section aria-labelledby="theses" className="mt-10 min-w-0">
      <div className="flex items-center justify-between gap-3 px-2 pb-3 sm:px-0">
        <h2 id="theses" className="flex min-w-0 flex-wrap items-baseline gap-x-2 text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]">
          Theses
          {theses.length > 0 ? <span className={`${NUM} text-[14px] font-medium tracking-normal text-oa-muted-fg`}>{theses.length}</span> : null}
          {sharedDay ? <span className="text-[13px] font-normal tracking-normal text-oa-muted-fg">Checked {dayWords(sharedDay, today)}</span> : null}
        </h2>
        <Link prefetch={false} href="/agents/theses/new" className={LINK}>
          Write a thesis
        </Link>
      </div>
      {theses.length === 0 ? (
        <p className="border-t border-oa-border px-2 pt-3 text-[14.5px] leading-[21px] text-oa-muted-fg sm:px-0">Say what you believe about your holdings, and give each one a line to hold.</p>
      ) : (
        <ul className="divide-y divide-oa-border border-y border-oa-border">
          {theses.map((basket) => {
            const state = states[basket.id] ?? null;
            const tickers = basket.thesis?.lines.map((line) => line.ticker) ?? [];
            return (
              <li key={basket.id} className="relative flex min-w-0 items-start gap-3 px-2 py-3 transition-colors hover:bg-oa-accent sm:items-center">
                {/* Two logos on a phone, four from sm. */}
                <span className="flex shrink-0 -space-x-1.5 max-sm:[&>*:nth-child(n+3)]:hidden">
                  {tickers.slice(0, 4).map((ticker) => (
                    <StockLogo key={ticker} ticker={ticker} size={22} />
                  ))}
                </span>
                <div className="flex min-w-0 flex-1 flex-col gap-y-0.5 sm:flex-row sm:items-center sm:gap-x-3">
                  <span className="min-w-0 leading-5 sm:flex-1">
                    <Link prefetch={false} href={thesisHref(basket.id)} className="block truncate text-[15px] font-semibold tracking-[-0.01em] text-oa-fg after:absolute after:inset-0">
                      {basket.name}
                    </Link>
                    <span className={`${NUM} block text-[12.5px] text-oa-muted-fg`}>
                      {[
                        `${tickers.length} ${tickers.length === 1 ? "company" : "companies"}`,
                        paused(basket) ?? (!state ? "not checked yet" : sharedDay ? null : `checked ${dayWords(state.day, today)}`),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                  </span>
                  {state ? (
                    <>
                      <CountBar counts={state.counts} className="hidden w-28 shrink-0 sm:flex" />
                      <span className="flex flex-wrap items-baseline gap-x-2 whitespace-nowrap sm:block sm:w-[8.5rem] sm:shrink-0 sm:text-right">
                        <span className={`block text-[15px] font-semibold leading-5 ${STATUS_TEXT[state.status]}`}>{STATUS_WORDS[state.status]}</span>
                        <span className={`${NUM} block text-[12.5px] leading-[18px] text-oa-muted-fg`}>
                          {state.counts.holds} of {state.counts.lines} lines hold
                        </span>
                      </span>
                    </>
                  ) : null}
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
