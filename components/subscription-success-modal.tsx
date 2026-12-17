"use client";

import { AnimatedIcon } from "@/components/animated-icon";

import { useEffect, useMemo, useState } from "react";
import { trackCheckoutReturned } from "@/lib/product-analytics";
import { ProWelcomePanel } from "@/components/pro-welcome-panel";

type Props = {
  open: boolean;
  subscriptionId?: string;
};

export function SubscriptionSuccessModal({ open, subscriptionId }: Props) {
  const [visible, setVisible] = useState(false);
  const storageKey = useMemo(
    () => `tikrr_subscribe_success_seen:${subscriptionId ?? "latest"}`,
    [subscriptionId],
  );

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    try {
      if (sessionStorage.getItem(storageKey) === "1") {
        setVisible(false);
        return;
      }
      sessionStorage.setItem(storageKey, "1");
    } catch {
      // Session storage may be unavailable; still show the modal once.
    }
    trackCheckoutReturned({
      subscription_id: subscriptionId ?? null,
      source: "success_modal",
    });
    setVisible(true);
  }, [open, storageKey, subscriptionId]);

  useEffect(() => {
    if (!visible) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [visible]);

  if (!visible) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Welcome to Pro" className="oa-app fixed inset-0 z-[80] flex items-center justify-center overflow-y-auto bg-black/40 px-4 py-8 dark:bg-black/65">
      <div className="relative my-auto w-full max-w-[680px] rounded-xl border border-oa-border-strong bg-oa-card p-6 md:p-7 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.4)]">
        <button
          type="button"
          onClick={() => setVisible(false)}
          className="absolute right-4 top-4 inline-flex size-9 items-center justify-center rounded-lg text-oa-muted-fg outline-none transition-colors hover:bg-oa-accent hover:text-oa-fg focus-visible:ring-2 focus-visible:ring-oa-ring"
          aria-label="Close welcome modal"
        >
          <AnimatedIcon name="close" size={18} className="text-[18px]" />
        </button>
        <ProWelcomePanel variant="modal" onDismiss={() => setVisible(false)} />
      </div>
    </div>
  );
}
