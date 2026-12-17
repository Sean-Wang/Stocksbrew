"use client";

import { useEffect } from "react";
import { createPortal } from "react-dom";
import Link from "next/link";

import { ProCtaLink } from "@/components/pro-cta";
import { FREE_RADAR_TRACK_LIMIT } from "@/lib/pro-features";
import { captureEvent } from "@/lib/posthog";

export function RadarFreeLimitModal({
  open,
  onClose,
  limit = FREE_RADAR_TRACK_LIMIT,
}: {
  open: boolean;
  onClose: () => void;
  limit?: number;
}) {
  useEffect(() => {
    if (!open) return;
    captureEvent("radar_free_limit_modal_shown", { limit });
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose, limit]);

  if (!open) return null;

  const modal = (
    <div
      className="oa-app fixed inset-0 z-[220] flex items-center justify-center px-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="radar-free-limit-title"
    >
      <button
        type="button"
        aria-label="Close"
        onClick={onClose}
        className="absolute inset-0 cursor-default bg-black/40 dark:bg-black/65"
      />
      <div className="relative z-[1] w-full max-w-[440px] rounded-xl border border-oa-border-strong bg-oa-card p-6 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.4)]">
        <div className="flex flex-col gap-2">
          <h2 id="radar-free-limit-title" className="text-[22px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg">
            You&apos;ve hit the free Watchlist limit
          </h2>
          <p className="text-[14px] leading-[21px] text-oa-muted-fg">
            Free follows up to {limit} stocks and swaps one a week. Remove one to make room, or go Pro and follow every stock you own.
          </p>
        </div>

        <ul className="mt-4 space-y-2 border-t border-oa-border pt-4 text-[14px] leading-5 text-oa-fg">
          {[
            "Unlimited stocks in Watchlist",
            "Our call on each one, every day",
            "Whole-book diagnosis and alerts",
          ].map((item) => (
            <li key={item} className="flex items-start gap-2.5">
              <svg viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-signal-bullish">
                <path d="m5 10.5 3.2 3L15 6.5" />
              </svg>
              <span>{item}</span>
            </li>
          ))}
        </ul>

        <div className="mt-6 flex flex-col gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={onClose}
            className="oa-btn-outline inline-flex h-10 items-center justify-center rounded-lg px-4 text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oa-ring"
          >
            Not now
          </button>
          <ProCtaLink
            href="/subscribe?from=radar_limit"
            size="sm"
            showStar
            className="h-[40px] px-5"
            onClick={() => captureEvent("radar_free_limit_upgrade_clicked", { limit })}
          >
            Get Pro
          </ProCtaLink>
        </div>

        <p className="mt-4 text-center text-[13px] leading-5 text-oa-muted-fg">
          Or{" "}
          <Link href="/portfolio" className="font-medium text-oa-primary underline-offset-2 hover:underline">
            manage your Watchlist
          </Link>{" "}
          to remove a stock first.
        </p>
      </div>
    </div>
  );

  return createPortal(modal, document.body);
}
