"use client";

import * as React from "react";

/** Tiles on show before the toggle: four rows of two in the side column, two rows of four across a tablet. */
export const HEAT_SHOWN = 8;

/**
 * The holdings' tiles: two across beside the chart and on a phone, four across between. The tiles come rendered from
 * the server; past the first eight they fold behind one button, hidden with CSS so the first paint is already folded.
 */
export function HeatGrid({ count, label, beside, children }: { count: number; label: string; beside: boolean; children: React.ReactNode }) {
  const [open, setOpen] = React.useState(false);
  const id = React.useId();
  const more = count - HEAT_SHOWN;
  return (
    <>
      <ul
        id={id}
        aria-label={label}
        // An odd last tile takes the row in two columns, so the map has no missing corner.
        className={`grid grid-cols-2 gap-1 overflow-hidden rounded-xl sm:grid-cols-4 max-sm:[&>li:last-child:nth-child(odd)]:col-span-2 ${
          beside ? "xl:grid-cols-2 xl:[&>li:last-child:nth-child(odd)]:col-span-2" : ""
        } ${more > 0 && !open ? "[&>li:nth-child(n+9)]:hidden" : ""}`}
      >
        {children}
      </ul>
      {more > 0 ? (
        <button
          type="button"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
          className="mt-2 flex h-10 w-full items-center justify-center rounded-lg text-[13px] font-medium text-oa-muted-fg outline-none transition-colors hover:bg-oa-accent hover:text-oa-fg focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] sm:h-9"
        >
          {open ? "Show fewer" : `Show ${more} more`}
        </button>
      ) : null}
    </>
  );
}
