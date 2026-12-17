import { Bar, PanelGhost } from "@/components/oa/kit/skeleton";

/**
 * The holdings view before its numbers arrive: the tab row, the totals
 * and the positions table, each the size of the real one so nothing moves
 * when it lands. Used by the route's loading state and by the page's own
 * Suspense boundaries.
 */
export function PortfolioGhost() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true" aria-label="Loading the portfolio">
      {/* My stocks' tabs come first, as on the page. */}
      <div className="-mx-2 flex h-[41px] items-center gap-6 overflow-hidden border-b border-oa-border px-4 sm:mx-0 sm:px-3">
        {[0, 1, 2, 3, 4].map((index) => (
          <Bar key={index} className="h-3.5 w-16 shrink-0" />
        ))}
      </div>
      <div className="flex flex-wrap items-end gap-x-10 gap-y-4 px-2 sm:px-0">
        <div>
          <Bar className="h-11 w-56" />
          <Bar className="mt-2 h-3.5 w-32" />
        </div>
        {[0, 1].map((index) => (
          <div key={index}>
            <Bar className="h-3.5 w-20" />
            <Bar className="mt-2 h-6 w-28" />
            <Bar className="mt-2 h-3.5 w-14" />
          </div>
        ))}
      </div>
      <PanelGhost rows={7} />
    </div>
  );
}
