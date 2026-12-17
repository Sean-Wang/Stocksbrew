import { Suspense } from "react";

import { AppChromeShell } from "@/components/oa/app-chrome-shell";
import { OaProfileButton } from "@/components/oa/oa-profile-button";
import { SidebarWatchlist } from "@/components/oa/sidebar-watchlist";
import { StartFreeButton } from "@/components/oa/start-free-button";
import { getLandingUserContext } from "@/components/landing-data";
import Link from "next/link";

/**
 * The app's chrome: a slim top bar (search, inbox, Ask) with the sidebar beside it at lg and up; below lg the strip
 * of the current place's pages under the bar, and a bottom tab bar. Pricing, docs, about, security, legal and the blog get the marketing
 * top bar instead of the sidebar (AppChromeShell picks by route). It is rendered once, by app/(app)/layout.tsx (and by the 404 page, which sits outside it), and stays mounted
 * while pages change underneath it, so a click never redraws the navigation.
 *
 * Nothing here waits for the session except the account corners, which stream in behind a placeholder of the same
 * size, and the watchlist under the sidebar's links, which simply appears.
 */

function CornerGhost({ wide }: { wide: boolean }) {
  return (
    <>
      <div className="size-8 animate-pulse rounded-full bg-oa-secondary motion-reduce:animate-none" />
      {wide ? <div className="h-3 w-20 animate-pulse rounded bg-oa-secondary motion-reduce:animate-none" /> : null}
    </>
  );
}

async function SidebarAccount() {
  const user = await getLandingUserContext();
  // The view's one Start free (judges, ship 39): pages and their example banners carry none, and a lock says what it
  // opens instead ("Read the full report"), so this one is filled.
  if (!user.signedIn) return <StartFreeButton surface="header" size="sm" label="Start free" className="min-w-0 flex-1" />;
  return (
    <>
      <OaProfileButton />
      <Link prefetch={false} href="/profile" className="min-w-0 truncate rounded text-[14px] font-semibold text-oa-fg">
        Account
      </Link>
      {user.isSubscribed ? (
        <span className="text-[13px] text-oa-muted-fg">Pro</span>
      ) : (
        <Link prefetch={false} href="/pricing" className="shrink-0 rounded text-[13px] font-medium text-oa-primary hover:underline">
          Go Pro
        </Link>
      )}
    </>
  );
}

async function TopBarAccount() {
  const user = await getLandingUserContext();
  // An outline here: Ask beside it is the bar's one filled button. (On a wide screen the sidebar's stays filled.)
  // data-signed-out: app-shell.css sizes it to match Ask, and on a narrow phone gives it the bell's room.
  if (user.signedIn) return <OaProfileButton />;
  return (
    <span data-signed-out="" className="inline-flex">
      <StartFreeButton surface="header" size="sm" variant="outline" label="Start free" />
    </span>
  );
}

/** The marketing bar's corner: open the app when signed in, start free (as an outline) when not. */
export async function MarketingAccount() {
  const user = await getLandingUserContext();
  if (!user.signedIn) return <StartFreeButton surface="header" size="sm" variant="outline" label="Start free" />;
  return (
    <>
      <Link prefetch={false} href="/briefing" className="hidden rounded-md px-2 py-1.5 text-[15px] font-medium text-oa-fg hover:bg-oa-accent sm:inline-flex">
        Open the app
      </Link>
      <OaProfileButton />
    </>
  );
}

export function AppChrome() {
  // The markup lives in a client component so the RSC payload carries one reference instead of the whole chrome
  // (components/oa/app-chrome-shell.tsx); only the account corners, which wait for the session, are rendered here.
  return (
    <AppChromeShell
      sidebarAccount={
        <Suspense fallback={<CornerGhost wide />}>
          <SidebarAccount />
        </Suspense>
      }
      watchlist={
        <Suspense fallback={null}>
          <SidebarWatchlist />
        </Suspense>
      }
      topBarAccount={
        <Suspense fallback={<CornerGhost wide={false} />}>
          <TopBarAccount />
        </Suspense>
      }
      marketingAccount={
        <Suspense fallback={<CornerGhost wide={false} />}>
          <MarketingAccount />
        </Suspense>
      }
    />
  );
}
