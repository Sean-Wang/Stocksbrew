import type { Metadata } from "next";

import { OaLanding } from "@/components/oa/oa-landing";
import { HERO_HEADLINE, HERO_SUBHEAD } from "@/lib/brand-copy";
import { OG_HOME_ALT, ogImage, shareMetadata } from "@/lib/og/url";

export function generateMetadata(): Metadata {
  return {
    alternates: {
      canonical: "/",
      types: { "application/rss+xml": "/feed.xml" },
    },
    // The share card asks "Buy more, keep, or sell some?" and answers for a real stock; the title under it says the rest.
    ...shareMetadata({
      title: `stocksbrew: ${HERO_HEADLINE.charAt(0).toLowerCase()}${HERO_HEADLINE.slice(1)}`,
      description: HERO_SUBHEAD,
      path: "/",
      image: ogImage([], OG_HOME_ALT, { daily: true }),
    }),
  };
}

export default function HomePage() {
  return <OaLanding />;
}
