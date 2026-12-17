import { Bar } from "@/components/oa/kit/skeleton";

/** The inbox while it loads, in the final layout: the filter row, then a day's rows beside their date. */
export function InboxSkeleton() {
  return (
    <div aria-busy="true" aria-label="Loading your inbox" className="min-w-0">
      <div className="flex items-center gap-1 overflow-hidden pb-3">
        {["w-14", "w-20", "w-24", "w-16"].map((width, index) => (
          <Bar key={index} className={`h-9 shrink-0 rounded-lg sm:h-8 ${width}`} />
        ))}
      </div>
      <div className="grid gap-x-6 border-t border-oa-border pt-3 sm:grid-cols-[7rem_minmax(0,1fr)] sm:pt-0">
        <Bar className="ml-2 h-3.5 w-14 sm:ml-0 sm:mt-4" />
        <ul className="min-w-0 divide-y divide-oa-border">
          {Array.from({ length: 8 }, (_, row) => (
            <li key={row} className="flex items-start gap-3 py-3 pl-5 pr-2">
              <Bar className="size-7 shrink-0 rounded-md" />
              <div className="min-w-0 flex-1">
                <Bar className={`h-3.5 ${row % 3 === 0 ? "w-11/12" : row % 3 === 1 ? "w-4/5" : "w-2/3"}`} />
                <Bar className="mt-2 h-3 w-40 max-w-[60%]" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
