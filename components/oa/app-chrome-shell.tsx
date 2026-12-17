"use client";

import type * as React from "react";
import Link from "next/link";

import { AskPanelButton, AskPanelHost } from "@/components/ask/ask-panel-host";
import "@/components/oa/app-shell.css";
import { InboxBell } from "@/components/inbox/inbox-bell";
import { IntentLink } from "@/components/oa/intent-link";
import { MarketingBar } from "@/components/oa/marketing-bar";
import { MobileNav } from "@/components/oa/mobile-nav";
import { MORE_LINKS, isMarketingPath } from "@/components/oa/nav-items";
import { OaHeaderSearchButton } from "@/components/oa/oa-header-search-button";
import { ThemeToggle } from "@/components/theme-toggle";
import { PlaceStrip } from "@/components/oa/place-nav";
import { SidebarNav } from "@/components/oa/sidebar-nav";
import { StocksbrewLogo } from "@/components/stocksbrew-logo";
import { usePublicPathname } from "@/lib/use-public-pathname";

/**
 * The chrome's markup, as one client component. It is still rendered on the
 * server (every link is in the first HTML), but the page's RSC payload only
 * carries a reference to this module, the three account corners and the watchlist, instead
 * of the whole sidebar, top bar and marketing bar a second time. The corners
 * and the watchlist stay server components (they read the session) and come in as slots.
 *
 * Pricing, docs, about, security, legal and the blog get the marketing top bar
 * instead of the sidebar, picked by route here, so a click from /docs to
 * /briefing swaps the chrome without a reload.
 */
export function AppChromeShell({
  sidebarAccount,
  watchlist,
  topBarAccount,
  marketingAccount,
}: {
  sidebarAccount: React.ReactNode;
  watchlist: React.ReactNode;
  topBarAccount: React.ReactNode;
  marketingAccount: React.ReactNode;
}) {
  const pathname = usePublicPathname() ?? "/";
  return (
    <>
      {isMarketingPath(pathname) ? (
        <MarketingBar account={marketingAccount} />
      ) : (
        <>
          <aside className="oa-sidebar fixed inset-y-0 left-0 z-40 hidden flex-col border-r border-oa-border lg:flex">
            <div className="flex h-[68px] shrink-0 items-center px-[18px] pt-1">
              <Link prefetch={false} href="/" className="rounded text-oa-fg">
                <StocksbrewLogo markSize={29} className="-ml-0.5" wordmarkClassName="text-[20px] font-semibold tracking-[-0.05em]" />
              </Link>
            </div>
            <SidebarNav watchlist={watchlist} />
            <div className="shrink-0 px-3 pb-3 pt-2">
              <ul className="flex gap-x-3 px-3 pb-2 text-[12.5px] leading-5">
                {MORE_LINKS.map((item) => (
                  <li key={item.href}>
                    <IntentLink href={item.href} className="rounded text-oa-muted-fg transition-colors hover:text-oa-fg">
                      {item.label}
                    </IntentLink>
                  </li>
                ))}
              </ul>
              <div className="flex h-11 items-center gap-2.5 pl-2">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">{sidebarAccount}</div>
                <ThemeToggle />
              </div>
            </div>
          </aside>

          {/* One bar for every width, so there is one Ask slot. Under 390px the wordmark goes (screen readers still hear
              it), so search, Ask, the bell and the account always fit whole on the smallest phones. */}
          <header className="oa-appbar sticky top-0 z-40 flex shrink-0 items-center justify-between gap-2 border-b border-oa-border px-4 backdrop-blur-xl max-[379px]:px-3 lg:px-7 xl:px-9">
            <Link prefetch={false} href="/" className="shrink-0 rounded text-oa-fg lg:hidden">
              <StocksbrewLogo markSize={25} className="-ml-0.5 !gap-1" wordmarkClassName="text-[17px] font-semibold tracking-[-0.045em] max-[389px]:sr-only" />
            </Link>
            <div className="hidden lg:block">
              <OaHeaderSearchButton trigger="row" />
            </div>
            <div className="flex min-w-0 items-center gap-1.5 lg:gap-4">
              {/* Under 430px it pushes the account off the edge; phones that narrow get it in the footer. */}
              <ThemeToggle className="max-[429px]:hidden lg:hidden" />
              <div className="lg:hidden">
                <OaHeaderSearchButton />
              </div>
              {/* The inbox: a plain bell on first paint; the unread count is fetched once the page is idle. */}
              <div className="oa-appbar-inbox lg:hidden">
                <InboxBell variant="topbar" />
              </div>
              <div className="oa-appbar-bell hidden lg:block">
                <InboxBell variant="sidebar" />
              </div>
              {/* ASK SLOT: the one place for the app's Ask button, at every width (components/ask/ask-panel-host.tsx).
                  Empty on /ask and the agent thread, whose own box is Ask. */}
              <div id="studio-ask-slot" className="flex shrink-0 items-center empty:hidden">
                <AskPanelButton />
              </div>
              <div className="flex shrink-0 items-center lg:hidden">{topBarAccount}</div>
            </div>
          </header>
          <PlaceStrip />
        </>
      )}
      <MobileNav />
      {/* Ask beside any page: only the button and a click catcher load with the page; the panel loads on first open. */}
      <AskPanelHost />
    </>
  );
}
