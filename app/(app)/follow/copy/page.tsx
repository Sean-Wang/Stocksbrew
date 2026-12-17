import type { Metadata } from "next";
import Link from "next/link";

import { BestCard, HubAnswer, PlainRankTable, kindTally } from "@/components/copy-trades/hub";
import { UnrankedList } from "@/components/copy-trades/parts";
import { JsonLd, breadcrumbLd } from "@/components/docs/json-ld";
import { CardGrid, Panel } from "@/components/markets/open-panel";
import { AppPage, Empty, ShowMore } from "@/components/oa/kit";
import { COPY_FRAMING, COPY_HUB_PATH, copyHref, getCopyHub, rankRows, type CopyHub, type CopyHubRow } from "@/lib/copy-trades";
import { congressNoun, fmtDate } from "@/lib/follow-shared";
import { copyHubMetadata } from "@/lib/seo/copy-seo";

/**
 * The ranked hub: every fund and member of Congress we follow, copied with one
 * stated rule from the public disclosure dates, ranked by how far ahead of
 * (or behind) the S&P 500 the copy ran each year. Free for everyone.
 */

export const revalidate = 3600;

const BASE = "https://www.stocksbrew.online";
/** Rows of each ranking shown before "show the other N"; the rest are in the page, folded. */
const SHOWN = 10;
/** The fold button sits inside a flush panel: give it the panel's gutter. */
const FOLD = "[&>button]:mx-4 [&>button]:mb-3 [&>button]:w-[calc(100%-2rem)]";
export async function generateMetadata(): Promise<Metadata> {
  return copyHubMetadata();
}

/** One group shown under the ranking but not in it: records that ended, or are too short. */
function NotRanked({ title, rows, who }: { title: string; rows: CopyHubRow[]; who: string }) {
  if (rows.length === 0) return null;
  return (
    <div className="border-t border-oa-border">
      <p className="px-4 pb-2 pt-3 text-[14px] font-medium text-oa-fg">{title}</p>
      <PlainRankTable rows={rows} numbered={false} who={who} />
    </div>
  );
}

function KindPanel({ hub, kind }: { hub: CopyHub; kind: "fund" | "congress" }) {
  const { ranked, ended, short, untested } = rankRows(hub.rows, kind);
  const { label } = kindTally(hub, kind);
  const who = kind === "fund" ? "Fund" : "Member";
  return (
    <Panel flush label={label} right={<span className="oa-mono">{ranked.length} ranked</span>}>
      <p className="border-b border-oa-border px-4 pb-3 text-pretty text-[13px] leading-[19px] text-oa-muted-fg">
        Best first, by how much more the copy made each year than the S&amp;P 500 over the same dates. Tap a {kind === "fund" ? "fund" : "member"} for the full results.
      </p>
      {ranked.length > 0 ? (
        <PlainRankTable rows={ranked.slice(0, SHOWN)} who={who} />
      ) : (
        <Empty title="Nobody to rank yet">None has two years of record we could copy.</Empty>
      )}
      {ranked.length > SHOWN ? (
        <div className="border-t border-oa-border">
          <ShowMore always label={`Show the other ${ranked.length - SHOWN} ${kind === "fund" ? "funds" : "members"}`} className={FOLD}>
            <PlainRankTable rows={ranked.slice(SHOWN)} offset={SHOWN} head={false} who={who} />
          </ShowMore>
        </div>
      ) : null}
      {ended.length + short.length + untested.length > 0 ? (
        <div className="border-t border-oa-border">
          <ShowMore
            always
            label={`Who isn't ranked, and why (${[
              ended.length ? `${ended.length} ended` : "",
              short.length ? `${short.length} too short` : "",
              untested.length ? `${untested.length} not tested` : "",
            ]
              .filter(Boolean)
              .join(", ")})`}
            less="Hide who isn't ranked"
            className={FOLD}
          >
            <NotRanked title="Record ended more than three months ago" rows={ended} who={who} />
            <NotRanked title="Less than two years of record" rows={short} who={who} />
            {untested.length > 0 ? (
              <div className="border-t border-oa-border">
                <p className="px-4 pb-1 pt-3 text-[14px] font-medium text-oa-fg">Too little to copy</p>
                <UnrankedList rows={untested} />
              </div>
            ) : null}
          </ShowMore>
        </div>
      ) : null}
    </Panel>
  );
}

/** One ItemList per ranking: funds and members are ranked separately, so each keeps its own positions. */
function rankingLd(name: string, rows: CopyHubRow[]): Record<string, unknown> {
  return {
    "@context": "https://schema.org",
    "@type": "ItemList",
    name,
    itemListOrder: "https://schema.org/ItemListOrderDescending",
    numberOfItems: rows.length,
    itemListElement: rows.slice(0, 50).map((row, index) => ({
      "@type": "ListItem",
      position: index + 1,
      name: row.name,
      url: `${BASE}${copyHref(row.slug)}`,
    })),
  };
}

export default async function CopyHubPage() {
  const hub = await getCopyHub().catch(() => null);
  const tallies = hub ? [kindTally(hub, "fund"), kindTally(hub, "congress")] : [];
  const bestFund = tallies[0]?.ranked[0] ?? null;
  const bestMember = tallies[1]?.ranked[0] ?? null;
  const fundRanking = hub ? rankRows(hub.rows, "fund").ranked : [];
  const memberRanking = hub ? rankRows(hub.rows, "congress").ranked : [];
  return (
    <AppPage>
      <JsonLd
        data={[
          breadcrumbLd([
            { name: "Follow", path: "/follow" },
            { name: "Whose moves were worth copying?", path: COPY_HUB_PATH },
          ]),
          ...(fundRanking.length ? [rankingLd("13F funds whose moves were worth copying", fundRanking)] : []),
          ...(memberRanking.length ? [rankingLd(`${congressNoun(memberRanking).replace(/^./, (c) => c.toUpperCase())} whose trades were worth copying`, memberRanking)] : []),
        ]}
      />
      <header className="mb-6 px-2 sm:px-0">
        <nav aria-label="You are here" className="mb-1 text-[13px] leading-5 text-oa-muted-fg [&_a:hover]:text-oa-fg [&_a]:underline [&_a]:decoration-oa-border [&_a]:underline-offset-2">
          <Link href="/follow" prefetch={false}>Follow</Link>
        </nav>
        <h1 className="text-balance text-[26px] font-semibold leading-8 tracking-[-0.045em] text-oa-fg sm:text-[34px] sm:leading-10">Whose moves were worth copying?</h1>
        {hub ? (
          <>
            <p className="mt-1 max-w-3xl text-pretty text-[15px] leading-[22px] text-oa-fg">
              Each buy copied the day after it went public, against holding the S&amp;P 500.
            </p>
            <p className="mt-1 text-pretty text-[13px] leading-5 text-oa-muted-fg">
              {COPY_FRAMING} Prices to {fmtDate(hub.price_as_of)}.
            </p>
          </>
        ) : null}
      </header>

      {hub ? (
        <>
          <HubAnswer hub={hub} tallies={tallies} />
          {bestFund || bestMember ? (
            <CardGrid cols={2} className="mt-8">
              {bestFund ? <BestCard title="The fund that did best" row={bestFund} /> : null}
              {bestMember ? <BestCard title="The member of Congress who did best" row={bestMember} /> : null}
            </CardGrid>
          ) : null}
          {bestFund && bestMember ? (
            <p className="mt-4 px-2 text-pretty text-[13px] leading-5 text-oa-muted-fg sm:px-0">
              Members&apos; records are shorter than the funds&apos;, and a short record&apos;s yearly figure swings more, so compare each with the S&amp;P 500 rather than with each other.
            </p>
          ) : null}
          <div className="mt-8 space-y-9">
            <KindPanel hub={hub} kind="fund" />
            <KindPanel hub={hub} kind="congress" />
          </div>
        </>
      ) : (
        <div className="mx-2 border-y border-oa-border sm:mx-0">
          <Empty title="The copy tests are not ready">We have not run them yet. The funds and members are on the Follow page.</Empty>
        </div>
      )}
    </AppPage>
  );
}
