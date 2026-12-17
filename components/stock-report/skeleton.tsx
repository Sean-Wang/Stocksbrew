"use client";

// A client component only so its markup is not sent twice: as a server component every stock page carried
// this whole skeleton again in its React data, even when it never showed. It has no state.

/**
 * Loading state for the stock report. It mirrors the real layout (the name, the tabs, the quote and chart with what
 * changed under it, the call and the facts beside them) so nothing jumps when the data arrives.
 */

function Bone({ className = "" }: { className?: string }) {
  return <span className={`block animate-pulse rounded-md bg-oa-secondary ${className}`} />;
}

export function StockReportSkeleton() {
  return (
    <div className="mx-auto w-full max-w-[86.875rem] px-4 pb-10 pt-5 sm:px-6 lg:px-9 lg:pt-7" aria-busy="true" aria-label="Loading stock">
      <div className="flex items-center gap-3.5">
        <Bone className="size-10 shrink-0 rounded-[11px] lg:size-[50px]" />
        <div className="flex flex-col gap-2">
          <Bone className="h-7 w-40" />
          <Bone className="h-3.5 w-32" />
        </div>
      </div>
      <div className="mt-4 flex h-11 items-center gap-[26px] overflow-hidden border-b border-oa-border lg:mt-5">
        {Array.from({ length: 6 }).map((_, index) => (
          <Bone key={index} className="h-4 w-16 shrink-0" />
        ))}
      </div>
      <div className="mt-5 grid grid-cols-1 lg:mt-[26px] lg:grid-cols-[minmax(0,1.95fr)_minmax(290px,1fr)]">
        <div className="min-w-0 lg:pr-11">
          <Bone className="h-11 w-44" />
          <Bone className="mt-2 h-4 w-56" />
          <Bone className="mt-6 h-[210px] w-full sm:h-[300px]" />
          <div className="mt-6 border-t border-oa-border pt-5">
            <Bone className="h-5 w-32" />
            <StockChangedSkeleton />
          </div>
        </div>
        <div className="mt-6 flex min-w-0 flex-col gap-3 border-t border-oa-border pt-5 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <Bone className="h-7 w-full" />
          <Bone className="h-4 w-full" />
          <Bone className="h-4 w-3/4" />
          <div className="mt-6 grid grid-cols-2 gap-5 border-t border-oa-border pt-5">
            {Array.from({ length: 4 }).map((_, index) => (
              <Bone key={index} className="h-14 w-24" />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

/** What changed while its reads finish: the day on the left, a story beside it (changed-timeline.tsx). */
export function StockChangedSkeleton() {
  return (
    <div className="flex min-w-0 flex-col" aria-busy="true" aria-label="Loading what changed">
      {Array.from({ length: 4 }).map((_, index) => (
        <div key={index} className="grid gap-x-[13px] gap-y-1.5 border-b border-oa-border py-4 last:border-b-0 sm:grid-cols-[88px_minmax(0,1fr)]">
          <Bone className="h-4 w-16" />
          <Bone className="h-5 w-4/5" />
        </div>
      ))}
    </div>
  );
}

/** The overview's lower section while its reads finish. */
export function StockBelowSkeleton() {
  return (
    <div className="mt-6 border-t border-oa-border pt-5" aria-busy="true" aria-label="Loading the report">
      <Bone className="h-5 w-40" />
      <Bone className="mt-5 h-40 w-full" />
    </div>
  );
}
