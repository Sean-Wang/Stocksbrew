import { Bar, SkeletonFrame } from "@/components/oa/kit/skeleton";

/** Today's shape: the title, the market band, then the portfolio and its moves beside the stocks' tiles. */
export default function Loading() {
  return (
    <SkeletonFrame width="dash" label="Loading your briefing">
      <div className="flex flex-col gap-6 px-2 sm:px-0">
        <div>
          <Bar className="h-8 w-32" />
          <Bar className="mt-2 h-4 w-64 max-w-full" />
        </div>
        <div className="grid grid-cols-2 gap-5 border-y border-oa-border py-4 lg:grid-cols-4">
          {[0, 1, 2, 3].map((index) => (
            <div key={index}>
              <Bar className="h-3.5 w-24" />
              <Bar className="mt-2 h-6 w-20" />
            </div>
          ))}
        </div>
        <div className="grid grid-cols-1 gap-y-7 xl:grid-cols-[minmax(0,1.95fr)_minmax(19rem,1fr)]">
          <div className="xl:pr-9">
            <Bar className="h-4 w-28" />
            <Bar className="mt-2 h-11 w-44" />
            <Bar className="mt-6 h-[216px] w-full" />
            {[0, 1, 2].map((index) => (
              <Bar key={index} className="mt-5 h-10 w-full" />
            ))}
          </div>
          <div className="border-oa-border xl:border-l xl:pl-9">
            <Bar className="h-6 w-28" />
            <div className="mt-3 grid grid-cols-2 gap-1 sm:grid-cols-4 xl:grid-cols-2">
              {[0, 1, 2, 3, 4, 5, 6, 7].map((index) => (
                <Bar key={index} className="h-[70px] w-full" />
              ))}
            </div>
          </div>
        </div>
      </div>
    </SkeletonFrame>
  );
}
