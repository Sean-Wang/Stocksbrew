import * as React from "react";

import { OaSiteHeader } from "@/components/oa/oa-site-header";
import { uiFont } from "@/components/oa/font";
import { AppLink } from "@/components/oa/app-link";

/** The app shell every markets page sits in: site chrome, paper background, the standard frame. */
export function MarketsPageFrame({ children }: { children: React.ReactNode }) {
  return (
    <main className={`oa-landing ${uiFont.variable} min-w-0 flex-grow overflow-x-clip`}>
      <OaSiteHeader />
      <div className="oa-page-frame mx-auto flex w-full max-w-[84rem] flex-col gap-5 px-2 pb-24 pt-3 sm:px-6 sm:pt-4 lg:pb-10 lg:pt-6">{children}</div>
    </main>
  );
}

/** "Markets / ETFs / SPY" */
export function Crumbs({ items }: { items: Array<{ label: string; href?: string }> }) {
  return (
    <nav aria-label="Breadcrumb" className="flex flex-wrap items-center gap-1.5 text-[13px] leading-4 text-oa-muted-fg">
      {items.map((item, index) => (
        <React.Fragment key={item.label}>
          {index > 0 ? <span aria-hidden="true">/</span> : null}
          {item.href ? (
            <AppLink href={item.href} className="rounded outline-none hover:text-oa-fg hover:underline focus-visible:text-oa-fg focus-visible:underline">
              {item.label}
            </AppLink>
          ) : (
            <span aria-current="page" className="text-oa-fg first-letter:uppercase">
              {item.label}
            </span>
          )}
        </React.Fragment>
      ))}
    </nav>
  );
}

type StatProps = { label: string; value: React.ReactNode; sub?: React.ReactNode; title?: string };

function hasValue(value: React.ReactNode): boolean {
  return value !== null && value !== undefined && value !== "";
}

/** A labelled figure in a stat grid. Renders nothing when the value is unknown. */
export function Stat({ label, value, sub, title }: StatProps) {
  if (!hasValue(value)) return null;
  return (
    <div
      className="flex min-w-0 grow basis-1/2 flex-col gap-0.5 px-4 py-3.5 shadow-[1px_0_0_0_var(--oa-border),0_1px_0_0_var(--oa-border)] sm:basis-1/3 lg:basis-[calc(100%/var(--stat-cols))]"
      title={title}
    >
      <dt className="oa-caption truncate">{label}</dt>
      <dd className="truncate text-[18px] font-semibold leading-6 tracking-[-0.03em] tabular-nums text-oa-fg">{value}</dd>
      {sub ? <dd className="truncate text-[12.5px] leading-4 text-oa-muted-fg">{sub}</dd> : null}
    </div>
  );
}

/**
 * Stats in rows that always fill. Unknown stats render nothing, so the grid
 * counts the ones that will show and splits them into even rows of up to six;
 * a short last row stretches across instead of leaving empty boxes.
 */
export function StatGrid({ children }: { children: React.ReactNode }) {
  const shown = React.Children.toArray(children).filter(
    (child) => React.isValidElement(child) && hasValue((child.props as StatProps).value),
  ).length;
  if (shown === 0) return null;
  const cols = Math.ceil(shown / Math.ceil(shown / 6));
  return (
    // Straight on the page between two hairlines; the grid is wider than its frame by one cell's padding on the left, so
    // the first label lines up with the text above it.
    <div className="overflow-hidden border-y border-oa-border">
      <dl className="-ml-2 flex flex-wrap sm:-ml-4" style={{ "--stat-cols": cols } as React.CSSProperties}>
        {children}
      </dl>
    </div>
  );
}

// Lives in its own module so client trees (overview-client.tsx) can use it without this file's site header.
export { SectionLabel } from "@/components/markets/section-label";
