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

/** Every open prediction market we cover, sortable, with a topic filter. */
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

  function header(key: SortKey, label: string, title: string, className = "") {
    const active = sort.key === key;
    return (
      <th scope="col" aria-sort={active ? (sort.desc ? "descending" : "ascending") : "none"} className={`h-9 border-b border-oa-border bg-oa-page p-0 font-normal ${className}`}>
        <button
          type="button"
          title={title}
          onClick={() => setSort((current) => (current.key === key ? { key, desc: !current.desc } : { key, desc: key !== "closes" }))}
          className={`oa-mono inline-flex h-9 w-full cursor-pointer items-center justify-end gap-1 whitespace-nowrap px-2.5 text-[13px] font-medium outline-none transition-colors hover:text-oa-fg focus-visible:text-oa-fg ${
            active ? "text-oa-fg" : "text-oa-muted-fg"
          }`}
        >
          {label}
          <span aria-hidden="true" className={`text-[11px] ${active ? "opacity-100" : "opacity-0"}`}>
            {sort.desc ? "▼" : "▲"}
          </span>
        </button>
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
      <div className="border-y border-oa-border">
        <TableBox rows={12} rowRem={3.5} head="bg-oa-page">
          <table className="w-full min-w-[760px] border-collapse text-[14px]">
            <thead>
              <tr>
                <th scope="col" className={`${plain} pl-2 text-left`}>
                  Market
                </th>
                <th scope="col" className={`${plain} text-left`}>
                  Leading outcome
                </th>
                {header("probability", "Odds", "Probability of the leading outcome")}
                {header("change", "24h", "Change in the leading outcome's probability over a day, largest first")}
                <th scope="col" className={`${plain} text-right`} title="Traded in the last day, in the venue's own unit">
                  Vol 24h
                </th>
                {header("closes", "Closes", "When trading closes", "pr-1")}
              </tr>
            </thead>
            <tbody>
              {rows.map((market) => {
                const top = leader(market);
                const change = formatProbabilityChange(top.change_24h);
                const tone = !change ? "flat" : (top.change_24h ?? 0) > 0 ? "up" : "down";
                return (
                  <tr key={market.id} className="group border-b border-oa-border last:border-b-0 hover:bg-oa-bg">
                    <th scope="row" className="max-w-[20rem] p-0 text-left font-normal">
                      <Link prefetch={false} href={predictionHref(market)} className="flex min-h-[52px] flex-col justify-center px-2 py-2 outline-none focus-visible:bg-oa-accent">
                        <span className="text-pretty text-[14px] font-semibold leading-[18px] text-oa-fg">{market.question}</span>
                        <span className="text-[12.5px] leading-4 text-oa-muted-fg">
                          {topicLabel(market.topic)} · {market.source_name}
                        </span>
                      </Link>
                    </th>
                    <td className="w-[13rem] px-2.5">
                      <span className="flex flex-col gap-1">
                        <span className="truncate text-[14px] leading-4 text-oa-fg" title={top.label}>
                          {top.label}
                        </span>
                        <ProbabilityBar probability={top.probability} lead />
                      </span>
                    </td>
                    <td className="oa-mono whitespace-nowrap px-2.5 text-right font-semibold tabular-nums text-oa-fg">{formatProbability(top.probability)}</td>
                    <td className={`oa-mono whitespace-nowrap px-2.5 text-right tabular-nums ${toneText(tone)}`}>{change ?? <span title="No change, or not reported">·</span>}</td>
                    <td className="oa-mono whitespace-nowrap px-2.5 text-right tabular-nums text-oa-muted-fg">{dayVolume(market) ?? "·"}</td>
                    <td className="oa-mono whitespace-nowrap px-3.5 text-right tabular-nums text-oa-muted-fg">{formatDay(market.close_time, true) || "·"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </TableBox>
      </div>
      <p className="px-2 text-[12.5px] leading-[18px] text-oa-muted-fg sm:px-0">
        Volume is in each venue&apos;s own unit: US dollars on Polymarket, contracts (ct) on Kalshi. The two are not comparable, so the column does not sort.
      </p>
    </div>
  );
}
