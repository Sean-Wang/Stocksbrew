"use client";

import * as React from "react";

import { AppLink } from "@/components/oa/app-link";
import { StockLogo } from "@/components/stock-logo";

export type ListCard = { slug: string; href: string; title: string; group: string; count: number; symbols: string[] };

/**
 * The best-lists hub as one open grid of equal cells (owner, Nov 30: "too much text"): a short title, three overlapping
 * logos and how many stocks are on the list. Nothing else; the rule and the numbers are on the list's own page.
 * Chips filter by group. The page is server-rendered with every card, so search engines see them all.
 */
export function ListGrid({ cards, groups }: { cards: ListCard[]; groups: string[] }) {
  const [group, setGroup] = React.useState<string | null>(null);
  const shown = group ? cards.filter((card) => card.group === group) : cards;
  const chip = (active: boolean) =>
    `h-10 rounded-lg px-3 text-[14px] transition-colors sm:h-9 ${
      active ? "bg-oa-secondary font-semibold text-oa-fg" : "text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg"
    }`;
  return (
    <div className="flex flex-col gap-5">
      <div role="group" aria-label="Filter lists" className="flex flex-wrap gap-1 px-2 sm:px-0">
        <button type="button" aria-pressed={group === null} onClick={() => setGroup(null)} className={chip(group === null)}>
          All
        </button>
        {groups.map((name) => (
          <button key={name} type="button" aria-pressed={group === name} onClick={() => setGroup(name)} className={chip(group === name)}>
            {name}
          </button>
        ))}
      </div>
      <ul className="mx-2 grid grid-cols-1 gap-x-8 border-t border-oa-border sm:mx-0 sm:grid-cols-2 lg:grid-cols-4">
        {shown.map((card) => (
          <li key={card.slug} className="border-b border-oa-border">
            <AppLink
              href={card.href}
              className="group flex h-full flex-col justify-between gap-3 rounded-lg py-4 outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]"
            >
              <span className="text-[15px] font-semibold leading-5 text-oa-fg group-hover:underline">{card.title}</span>
              <span className="flex items-center justify-between gap-3">
                <span className="flex -space-x-1.5">
                  {card.symbols.slice(0, 3).map((symbol) => (
                    <span key={symbol} className="rounded-full ring-2 ring-oa-page">
                      <StockLogo ticker={symbol} size={24} />
                    </span>
                  ))}
                </span>
                <span className="oa-mono text-[13px] text-oa-muted-fg">{card.count}</span>
              </span>
            </AppLink>
          </li>
        ))}
      </ul>
    </div>
  );
}
