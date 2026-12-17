import Link from "next/link";

import { getFreeToolByHref, getRelatedFreeTools, type HubLink } from "@/lib/free-tools-hub-data";

const H1 =
  "text-balance font-semibold tracking-[-0.045em] text-oa-fg text-[2.5rem] leading-[1.04] sm:text-[3.5rem] sm:leading-[1]";

export function FreeToolBreadcrumb({ title }: { title?: string }) {
  return (
    <nav aria-label="Breadcrumb" className="flex items-center gap-2">
      <Link href="/free-tools" className="text-[13px] font-medium text-oa-muted-fg transition-colors hover:text-oa-fg">
        Free tools
      </Link>
      {title ? (
        <>
          <span className="text-oa-muted-fg" aria-hidden>
            ›
          </span>
          <span className="text-[13px] font-medium text-oa-fg">{title}</span>
        </>
      ) : null}
    </nav>
  );
}

export function FreeToolHero({
  title,
  description,
}: {
  title: string;
  description: string;
  icon?: string;
  accent?: string;
  badge?: string;
}) {
  return (
    <header className="flex max-w-[640px] flex-col gap-4">
      <FreeToolBreadcrumb title={title} />
      <h1 className={`mt-2 ${H1}`}>{title}</h1>
      <p className="text-[15px] leading-relaxed text-oa-muted-fg sm:text-base">{description}</p>
      <div className="mt-2 flex flex-wrap gap-3">
        <Link
          href="/free-tools"
          className="oa-btn-outline inline-flex h-10 items-center rounded-lg px-4 text-[15px] font-medium transition-colors"
        >
          All tools
        </Link>
        <Link
          href="/portfolio"
          className="inline-flex h-10 items-center rounded-lg bg-oa-action px-4 text-[15px] font-medium text-oa-action-fg transition-opacity hover:opacity-90"
        >
          Open Watchlist
        </Link>
      </div>
    </header>
  );
}

function RelatedCard({ tool }: { tool: HubLink }) {
  return (
    <Link
      href={tool.href}
      className="group flex flex-col gap-1.5 border-t border-oa-border-strong pb-2 pt-5"
    >
      <span className="block text-[17px] font-semibold tracking-[-0.02em] text-oa-fg transition-colors group-hover:text-oa-primary">
        {tool.title}
      </span>
      <span className="block text-[14px] leading-5 text-oa-muted-fg">
        {tool.description}
      </span>
    </Link>
  );
}

export function FreeToolRelated({ currentHref }: { currentHref: string }) {
  const related = getRelatedFreeTools(currentHref, 3);
  if (related.length === 0) return null;

  return (
    <section aria-labelledby="related-tools">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="related-tools" className="text-[26px] font-semibold leading-8 tracking-[-0.035em] text-oa-fg">More free tools</h2>
          <p className="mt-1 text-sm text-oa-muted-fg">Keep exploring. Everything here stays free.</p>
        </div>
        <Link href="/free-tools" className="text-[13px] font-medium text-oa-primary underline-offset-4 hover:underline">
          View all ›
        </Link>
      </div>
      <div className="grid grid-cols-1 gap-x-8 gap-y-6 md:grid-cols-3">
        {related.map((tool) => (
          <RelatedCard key={tool.href} tool={tool} />
        ))}
      </div>
    </section>
  );
}

export function FreeToolPageFrame({
  toolHref,
  children,
  hero = "full",
}: {
  toolHref: string;
  children: React.ReactNode;
  hero?: "full" | "compact";
}) {
  const tool = getFreeToolByHref(toolHref);

  return (
    <div className="mx-auto flex min-w-0 w-full max-w-[76rem] flex-col gap-10 px-4 py-10 sm:px-6 sm:py-14">
      {hero === "full" && tool ? (
        <FreeToolHero title={tool.title} description={tool.description} />
      ) : (
        <FreeToolBreadcrumb title={tool?.title} />
      )}
      {children}
      <FreeToolRelated currentHref={toolHref} />
    </div>
  );
}
