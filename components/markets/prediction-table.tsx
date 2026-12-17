"use client";

import { TableBox } from "@/components/oa/kit/table-box";
import * as React from "react";

import { ProbabilityBar, topicLabel, toneText } from "@/components/markets/widgets";
import {
  formatCompactNumber,
  formatCompactUsd,
  formatDay,
  formatProbability,
  formatProbabilityChange,
  predictionHref,
  type PredictionMarket,
  type PredictionOutcome,
} from "@/lib/markets-shared";
import Link from "next/link";

type SortKey = "order" | "probability" | "change" | "closes";

function leader(market: PredictionMarket): PredictionOutcome {
  if (market.kind === "binary") return market.outcomes[0];
  return [...market.outcomes].sort((a, b) => b.probability - a.probability)[0];
}

/** Volume over the last day in the venue's own unit: dollars on Polymarket, contracts on Kalshi. */
function dayVolume(market: PredictionMarket): string | null {
  if (market.volume_24h === null || market.volume_24h <= 0) return null;
  return market.volume_unit === "usd" ? formatCompactUsd(market.volume_24h) : `${formatCompactNumber(market.volume_24h)} ct`;
}

function sortValue(market: PredictionMarket, key: SortKey): number | null {
  if (key === "order") return market.order;
  if (key === "probability") return leader(market).probability;
  if (key === "change") {
    const change = leader(market).change_24h;
    return change === null ? null : Math.abs(change);
  }
  const closes = Date.parse(market.close_time ?? "");
  return Number.isNaN(closes) ? null : closes;
}

const SORTS: Array<{ key: Exclude<SortKey, "order">; label: string }> = [
  { key: "probability", label: "Odds" },
  { key: "change", label: "24h change" },
  { key: "closes", label: "Closes" },
];

/**
 * Every open prediction market we cover, sortable, with a topic filter. A phone gets two columns, the market and its
 * odds with the leading outcome under them; the other figures go on a quiet line under the question, and the sort
 * buttons sit above the table because their columns are not there to carry them.
 */
export function PredictionTable({ markets }: { markets: PredictionMarket[] }) {
  const [sort, setSort] = React.useState<{ key: SortKey; desc: boolean }>({ key: "order", desc: false });
  const [topic, setTopic] = React.useState("all");

  const topics = React.useMemo(() => [...new Set(markets.map((market) => market.topic))], [markets]);
  const rows = React.useMemo(() => {
    const filtered = topic === "all" ? markets : markets.filter((market) => market.topic === topic);
    return [...filtered].sort((a, b) => {
      const left = sortValue(a, sort.key);
      const right = sortValue(b, sort.key);
      if (left === null && right === null) return a.order - b.order;
      if (left === null) return 1;
      if (right === null) return -1;
      return (sort.desc ? right - left : left - right) || a.order - b.order;
    });
  }, [markets, topic, sort]);

  function toggle(key: SortKey) {
    setSort((current) => (current.key === key ? { key, desc: !current.desc } : { key, desc: key !== "closes" }));
  }

  function header(key: SortKey, label: string, title: string, className = "") {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={`h-9 border-b border-oa-border bg-oa-page p-0 font-normal ${className}`}>
        <button
          type="button"
          title={title}
          onClick={() => toggle(key)}
          className={`oa-mono inline-flex h-9 w-full max-sm:hidden cursor-pointer items-center justify-end gap-1 whitespace-nowrap px-2.5 text-[13px] font-medium outline-none transition-colors hover:text-oa-fg focus-visible:text-oa-fg ${
            active ? "text-oa-fg" : "text-oa-muted-fg"
          }`}
        >
          {label}
          <span aria-hidden="true" className={`text-[11px] ${active ? "opacity-100" : "opacity-0"}`}>
            {sort.desc ? "▼" : "▲"}
          </span>
        </button>
        <span className="block px-2 text-right text-[13px] font-medium text-oa-muted-fg sm:hidden">{label}</span>
      </th>
    );
  }

  if (markets.length === 0) {
    return (
      <div className="mx-2 border-y border-oa-border py-8 text-[14px] text-oa-muted-fg sm:mx-0">
        No open prediction markets to show right now.
      </div>
    );
  }

  const plain = "h-9 border-b border-oa-border bg-oa-page px-2.5 text-[13px] font-medium text-oa-muted-fg";

  return (
    <div className="flex flex-col gap-3">
      {topics.length > 1 ? (
        <div role="group" aria-label="Filter by topic" className="oa-scroll-fade -mx-2 flex gap-1 overflow-x-auto px-2 pr-8 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 [&::-webkit-scrollbar]:hidden">
          {["all", ...topics].map((item) => {
            const on = topic === item;
            return (
              <button
                key={item}
                type="button"
                aria-pressed={on}
                onClick={() => setTopic(item)}
                className={`h-10 shrink-0 cursor-pointer rounded-lg px-3 text-[14px] outline-none sm:h-8 transition-colors focus-visible:ring-2 focus-visible:ring-oa-ring ${
                  on ? "bg-oa-secondary font-semibold text-oa-fg" : "text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg"
                }`}
              >
                {topicLabel(item)}
              </button>
            );
          })}
        </div>
      ) : null}
      <div role="group" aria-label="Sort markets" className="flex items-center gap-1 px-2 sm:hidden">
        <span aria-hidden="true" className="mr-1 text-[13px] text-oa-muted-fg">
          Sort
        </span>
        {SORTS.map(({ key, label }) => {
          const active = sort.key === key;
          return (
            <button
              key={key}
              type="button"
              aria-pressed={active}
              aria-label={active ? `${label}, ${sort.desc ? "descending" : "ascending"}` : label}
              onClick={() => toggle(key)}
              className={`inline-flex h-10 cursor-pointer items-center gap-1 whitespace-nowrap rounded-lg px-2.5 text-[13px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oa-ring ${
                active ? "bg-oa-secondary text-oa-fg" : "text-oa-muted-fg hover:text-oa-fg"
              }`}
            >
              {label}
              {active ? (
                <span aria-hidden="true" className="text-[11px]">
                  {sort.desc ? "▼" : "▲"}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <div className="border-y border-oa-border">
        <TableBox rows={12} rowRem={3.5} head="bg-oa-page">
          <table className="w-full border-collapse text-[14px] max-sm:table-fixed sm:min-w-[760px]">
            <thead>
              <tr>
                <th scope="col" className={`${plain} pl-2 text-left`}>
                  Market
                </th>
                <th scope="col" className={`${plain} text-left max-sm:hidden`}>
                  Leading outcome
                </th>
                {header("probability", "Odds", "Probability of the leading outcome", "max-sm:w-28")}
                {header("change", "24h", "Change in the leading outcome's probability over a day, largest first", "max-sm:hidden")}
                <th scope="col" className={`${plain} text-right max-sm:hidden`} title="Traded in the last day, in the venue's own unit">
                  Vol 24h
                </th>
                {header("closes", "Closes", "When trading closes", "pr-1 max-sm:hidden")}
              </tr>
            </thead>
            <tbody>
              {rows.map((market) => {
                const top = leader(market);
                const change = formatProbabilityChange(top.change_24h);
                const tone = !change ? "flat" : (top.change_24h ?? 0) > 0 ? "up" : "down";
                const volume = dayVolume(market);
                const closes = formatDay(market.close_time, true);
                return (
                  <tr key={market.id} className="group border-b border-oa-border last:border-b-0 hover:bg-oa-bg">
                    <th scope="row" className="p-0 text-left font-normal max-sm:align-top sm:max-w-[20rem]">
                      <Link prefetch={false} href={predictionHref(market)} className="flex min-h-[52px] flex-col justify-center px-2 py-2 outline-none max-sm:py-3 focus-visible:bg-oa-accent">
                        <span className="text-pretty text-[14px] font-semibold leading-[18px] text-oa-fg max-sm:break-words max-sm:text-[15px] max-sm:leading-5">{market.question}</span>
                        <span className="text-[12.5px] leading-4 text-oa-muted-fg">
                          {topicLabel(market.topic)} · {market.source_name}
                        </span>
                        {change || volume || closes ? (
                          <span className="mt-1 flex flex-wrap gap-x-2.5 text-[13px] leading-[18px] tabular-nums text-oa-muted-fg sm:hidden">
                            {change ? <span className="whitespace-nowrap">{change} 24h</span> : null}
                            {volume ? <span className="whitespace-nowrap">{volume} vol</span> : null}
                            {closes ? <span className="whitespace-nowrap">Closes {closes}</span> : null}
                          </span>
                        ) : null}
                      </Link>
                    </th>
                    <td className="w-[13rem] px-2.5 max-sm:hidden">
                      <span className="flex flex-col gap-1">
                        <span className="truncate text-[14px] leading-4 text-oa-fg" title={top.label}>
                          {top.label}
                        </span>
                        <ProbabilityBar probability={top.probability} lead />
                      </span>
                    </td>
                    <td className="text-right max-sm:p-0 max-sm:align-top sm:px-2.5">
                      <span className="oa-mono whitespace-nowrap text-[17px] font-semibold tabular-nums text-oa-fg max-sm:hidden">{formatProbability(top.probability)}</span>
                      {/* The same link as the question, so a tap on the odds works; the keyboard stops once per row. */}
                      <Link prefetch={false} href={predictionHref(market)} tabIndex={-1} className="flex flex-col gap-0.5 px-2 py-3 outline-none sm:hidden">
                        <span className="oa-mono whitespace-nowrap text-[20px] font-semibold leading-5 tabular-nums text-oa-fg">{formatProbability(top.probability)}</span>
                        <span className="break-words text-[13px] leading-[17px] text-oa-fg">{top.label}</span>
                      </Link>
                    </td>
                    <td className={`oa-mono whitespace-nowrap px-2.5 text-right text-[13px] tabular-nums max-sm:hidden ${toneText(tone)}`}>{change ?? <span title="No change, or not reported">·</span>}</td>
                    <td className="oa-mono whitespace-nowrap px-2.5 text-right text-[13px] tabular-nums text-oa-muted-fg max-sm:hidden">{volume ?? "·"}</td>
                    <td className="oa-mono whitespace-nowrap px-3.5 text-right text-[13px] tabular-nums text-oa-muted-fg max-sm:hidden">{closes || "·"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableBox>
      </div>
      <p className="px-2 text-[12.5px] leading-[18px] text-oa-muted-fg sm:px-0">
        Volume is in each venue&apos;s own unit: US dollars on Polymarket, contracts (ct) on Kalshi. The two are not comparable, so volume does not sort.
      </p>
    </div>
  );
}
