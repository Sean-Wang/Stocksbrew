"use client";

import type * as React from "react";

import { IntentLink } from "@/components/oa/intent-link";
import { NavIcon } from "@/components/oa/nav-icon";
import { SIDEBAR_EXPLORE, SIDEBAR_PLACES, sidebarState, type NavItem, type NavPlace, type SidebarState } from "@/components/oa/nav-items";
import { usePremarketOpen } from "@/components/oa/use-premarket-open";
import { usePublicPathname } from "@/lib/use-public-pathname";

function NavRow({ item, pathname, state }: { item: NavItem | NavPlace; pathname: string; state: SidebarState }) {
  const lit = state.lit === item.href;
  const open = lit && state.children.length > 0;
  return (
    <li>
      <IntentLink
        href={item.href}
        title={"blurb" in item ? item.blurb : undefined}
        // With its pages listed below, the page itself carries aria-current="page"; this row is only the way there.
        aria-current={lit ? (pathname === item.href && !open ? "page" : "location") : undefined}
        data-lit={lit || undefined}
        className="oa-side-row"
      >
        <NavIcon name={item.icon} className="size-[18px]" />
        <span className="truncate">{item.label}</span>
      </IntentLink>
      {open ? (
        <ul className="mb-2 ml-[21px] mt-1.5 flex flex-col gap-px border-l border-oa-border">
          {state.children.map((sub, index) => {
            const heading = sub.group && sub.group !== state.children[index - 1]?.group ? sub.group : null;
            const current = sub.href === state.section?.href;
            return (
              <li key={sub.href}>
                {/* A group label, not a link (owner, Nov 11: "feels like I can click them"). */}
                {heading ? <p className="select-none pb-1 pl-3 pt-3.5 text-[12px] font-medium leading-4 text-oa-muted-fg">{heading}</p> : null}
                <IntentLink href={sub.href} aria-current={current ? (pathname === sub.href ? "page" : "location") : undefined} className="oa-side-sub">
                  <span className="truncate">{sub.label}</span>
                </IntentLink>
              </li>
            );
          })}
        </ul>
      ) : null}
    </li>
  );
}

/**
 * The sidebar's links: the places, the Explore pages, then the person's own stocks. Exactly one row is lit, and a
 * place lists its pages only while you are on one of them (nav-items.ts sidebarState).
 */
export function SidebarNav({ watchlist }: { watchlist?: React.ReactNode }) {
  const pathname = usePublicPathname() ?? "/";
  const state = sidebarState(pathname, usePremarketOpen());
  return (
    <div className="oa-sidebar-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-4 pt-2">
      <nav aria-label="Site">
        <ul className="flex flex-col gap-[3px]">
          {SIDEBAR_PLACES.map((item) => (
            <NavRow key={item.href} item={item} pathname={pathname} state={state} />
          ))}
        </ul>
        <p className="select-none pb-2 pl-3 pt-5 text-[12.5px] font-medium leading-5 text-oa-muted-fg">Explore</p>
        <ul className="flex flex-col gap-[3px]">
          {SIDEBAR_EXPLORE.map((item) => (
            <NavRow key={item.href} item={item} pathname={pathname} state={state} />
          ))}
        </ul>
      </nav>
      {watchlist}
    </div>
  );
}
