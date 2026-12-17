import type * as React from "react";

/**
 * The open section of the research pages: a hairline, a heading, then the content straight on the page. It takes the
 * same props as the kit's boxed Panel, so a page swaps one for the other without changing what is inside.
 */
export const SECTION_TITLE = "text-[20px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg sm:text-[22px]";

/**
 * Rows and tables inside keep their own 16px padding; the body is wider than the section by that much and clipped, so
 * their first words line up with the heading and their hairlines end with the section's.
 */
export function FlushBody({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={`min-w-0 overflow-hidden ${className}`}>
      {/* A table head sits on the page, not on a card, so it takes the page's colour in Night too. */}
      <div className="-mx-4 [&_th]:!bg-oa-page">{children}</div>
    </div>
  );
}

export function Panel({
  label,
  right,
  children,
  flush = false,
  fill = false,
  className = "",
  id,
}: {
  label?: React.ReactNode;
  right?: React.ReactNode;
  children: React.ReactNode;
  /** The content brings its own row padding. */
  flush?: boolean;
  /** Stretch to the height of the row it sits in. Give the last child `mt-auto` to pin it to the bottom. */
  fill?: boolean;
  className?: string;
  id?: string;
}) {
  return (
    <section
      id={id}
      className={`mx-2 min-w-0 scroll-mt-[calc(var(--oa-bar-h,52px)+1rem)] border-t border-oa-border pt-4 text-oa-fg sm:mx-0 ${fill ? "flex h-full flex-col" : ""} ${className}`}
    >
      {label || right ? (
        <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
          {label ? <h2 className={`min-w-0 ${SECTION_TITLE}`}>{label}</h2> : <span />}
          {right ? <div className="flex min-w-0 items-center gap-2 text-[13px] leading-5 text-oa-muted-fg">{right}</div> : null}
        </div>
      ) : null}
      {flush ? (
        fill ? (
          <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
            <div className="-mx-4 flex min-h-0 flex-1 flex-col [&_th]:!bg-oa-page">{children}</div>
          </div>
        ) : (
          <FlushBody>{children}</FlushBody>
        )
      ) : (
        <div className={fill ? "flex min-h-0 flex-1 flex-col" : ""}>{children}</div>
      )}
    </section>
  );
}

const COLS = {
  2: "md:grid-cols-2",
  3: "md:grid-cols-2 xl:grid-cols-3",
  4: "sm:grid-cols-2 xl:grid-cols-4",
} as const;

/** Open sections side by side: the gap does what the boxes did, so it is wider than between cards. */
export function CardGrid({
  cols = 2,
  children,
  className = "",
  as: Tag = "div",
}: {
  cols?: keyof typeof COLS;
  children: React.ReactNode;
  className?: string;
  as?: "div" | "ul" | "ol";
}) {
  return <Tag className={`oa-card-grid grid grid-cols-1 gap-x-8 gap-y-7 ${COLS[cols]} ${className}`}>{children}</Tag>;
}

function Bar({ className }: { className: string }) {
  return <div className={`animate-pulse rounded bg-oa-accent motion-reduce:animate-none ${className}`} />;
}

/** The open section before its data arrives. */
export function PanelGhost({ rows, lines = 1, className = "" }: { rows: number; lines?: 1 | 2 | 3; className?: string }) {
  return (
    <div className={`mx-2 min-w-0 border-t border-oa-border pt-4 sm:mx-0 ${className}`}>
      <div className="mb-2 flex h-7 items-center">
        <Bar className="h-4 w-36" />
      </div>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className={`border-b border-oa-border last:border-b-0 ${lines === 1 ? "py-3" : lines === 2 ? "py-2.5" : "py-4"}`}>
          <div className="flex items-center gap-4">
            <Bar className="h-3.5 w-1/3" />
            <Bar className="ml-auto h-3 w-16" />
            <Bar className="h-3 w-12" />
          </div>
          {lines >= 2 ? <Bar className={`h-3 w-3/5 ${lines === 3 ? "mt-3.5" : "mt-2"}`} /> : null}
          {lines === 3 ? <Bar className="mt-3 h-3 w-4/5" /> : null}
        </div>
      ))}
    </div>
  );
}
