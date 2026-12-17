"use client";

type Props = {
  open: boolean;
  title: string;
  subtitle?: string;
  status?: "loading" | "success" | "error";
};

const MARK: Record<NonNullable<Props["status"]>, string> = {
  loading: "bg-oa-secondary text-oa-fg",
  success: "bg-oa-up-tint text-signal-bullish",
  error: "bg-oa-down-tint text-signal-bearish",
};

export function RadarAsyncModal({ open, title, subtitle, status = "loading" }: Props) {
  if (!open) return null;
  return (
    <div className="oa-app fixed inset-0 z-[120] flex items-center justify-center bg-black/40 dark:bg-black/65">
      <div role="status" className="w-[min(92vw,420px)] rounded-xl border border-oa-border-strong bg-oa-card px-5 py-5 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.4)]">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className={`inline-flex size-9 shrink-0 items-center justify-center rounded-lg ${MARK[status]}`}>
            {status === "loading" ? (
              <span className="size-4 animate-spin rounded-full border-2 border-current border-t-transparent" />
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" className="size-[18px]">
                <path d={status === "success" ? "m5 13 4 4L19 7" : "M12 6v7M12 17.5h.01"} />
              </svg>
            )}
          </span>
          <div className="flex min-w-0 flex-col">
            <p className="text-[15px] font-semibold leading-5 text-oa-fg">{title}</p>
            <p className="text-[13px] leading-5 text-oa-muted-fg">
              {subtitle || (status === "error" ? "Could not apply this update." : status === "success" ? "Update applied." : "Saving your Watchlist and refreshing the research...")}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
