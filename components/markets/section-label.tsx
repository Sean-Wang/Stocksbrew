import type * as React from "react";

/** A markets section's heading, a step above the titles of the lists in it, with an optional note on the right. No hooks: server or client. */
export function SectionLabel({ children, aside }: { children: React.ReactNode; aside?: React.ReactNode }) {
  return (
    <div className="mt-6 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5 px-2 sm:mt-8 sm:px-0">
      <h2 className="text-balance text-[20px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg sm:text-[22px]">{children}</h2>
      {aside ? <span className="text-[13px] text-oa-muted-fg">{aside}</span> : null}
    </div>
  );
}
