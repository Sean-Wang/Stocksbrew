import { Bar } from "@/components/oa/kit/skeleton";

/**
 * /agent's shape while it loads, one column as the page is: a neutral block for "Needs you" (there may be none), the
 * record's first lines under their day, and the reply box. Nothing shifts sideways when the content arrives.
 */
export function ThreadSkeleton() {
  return (
    <div aria-hidden="true" className="flex min-w-0 flex-col gap-8">
      {/* A neutral block where "Needs you" or the agent's status lands: there may be no proposals to show. */}
      <Bar className="h-14 w-full rounded-lg" />
      <div>
        <Bar className="mb-4 ml-2 h-5 w-24 sm:ml-0" />
        <div className="grid gap-x-6 border-t border-oa-border pt-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:pt-0">
          <Bar className="ml-2 h-3.5 w-14 sm:ml-0 sm:mt-4" />
          <div className="divide-y divide-oa-border">
            {[0, 1, 2, 3, 4].map((row) => (
              <div key={row} className="flex items-center gap-3 px-2 py-3">
                <Bar className="size-[22px] rounded-full" />
                <Bar className="h-3.5 flex-1" />
              </div>
            ))}
          </div>
        </div>
      </div>
      <Bar className="h-[54px] w-full rounded-[14px]" />
    </div>
  );
}
