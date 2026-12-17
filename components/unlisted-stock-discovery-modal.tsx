"use client";

import { AnimatedIcon } from "@/components/animated-icon";
import { useEffect, useState } from "react";

const FILLED =
  "inline-flex h-10 w-full items-center justify-center rounded-lg bg-oa-action text-[14px] font-medium text-oa-action-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-oa-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--oa-card)]";
/** While the email form above holds the dialog's one filled button, or the request is still going out. */
const QUIET =
  "oa-btn-outline inline-flex h-10 w-full items-center justify-center rounded-lg text-[14px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-oa-ring";

type Props = {
  ticker: string;
  onDismiss: () => void;
};

export function UnlistedStockDiscoveryModal({ ticker, onDismiss }: Props) {
  const [status, setStatus] = useState<"idle" | "loading" | "done" | "error">("idle");
  const [email, setEmail] = useState("");
  const [emailSaved, setEmailSaved] = useState(false);
  const [emailSaving, setEmailSaving] = useState(false);

  useEffect(() => {
    setStatus("loading");
    fetch("/api/stock-request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: ticker }),
    })
      .then(async (r) => {
        if (!r.ok) return setStatus("error");
        setStatus("done");
        const data = await r.json().catch(() => ({}));
        setEmailSaved(Boolean(data.emailAttached));
      })
      .catch(() => setStatus("error"));
  }, [ticker]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") onDismiss();
    }
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onDismiss]);

  async function saveEmail() {
    setEmailSaving(true);
    const response = await fetch("/api/stock-request", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ query: ticker, email }),
    }).catch(() => null);
    setEmailSaving(false);
    if (response?.ok) setEmailSaved(true);
  }

  return (
    <div role="dialog" aria-modal="true" aria-labelledby="unlisted-stock-title" className="oa-app fixed inset-0 z-[70] flex items-center justify-center px-4">
      <button
        type="button"
        aria-label="Close"
        onClick={onDismiss}
        className="absolute inset-0 cursor-default bg-black/40 dark:bg-black/65"
      />

      <div className="relative w-full max-w-[400px] rounded-xl border border-oa-border-strong bg-oa-card p-6 shadow-[0_24px_64px_-20px_rgba(0,0,0,0.4)] flex flex-col gap-5">
        <div className="flex items-center justify-center">
          {status === "done" ? (
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-oa-secondary">
              <AnimatedIcon name="radar" size={24} className="text-oa-primary" aria-hidden />
            </span>
          ) : status === "error" ? (
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-oa-down-tint">
              <AnimatedIcon name="error" size={24} className="text-signal-bearish" aria-hidden />
            </span>
          ) : (
            <span className="inline-flex size-12 items-center justify-center rounded-xl bg-oa-secondary">
              <AnimatedIcon name="progress_activity" size={24} className="animate-spin text-oa-muted-fg" aria-hidden />
            </span>
          )}
        </div>

        <div className="flex flex-col gap-2 text-center">
          <p id="unlisted-stock-title" className="text-[19px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg">
            <span>{ticker}</span> isn&apos;t in our library yet
          </p>
          <p className="text-[14px] leading-[21px] text-oa-muted-fg">
            We haven&apos;t been tracking this name with full price and AI coverage. Because you opened this page,
            we&apos;ve queued it for research.
          </p>
          {status === "done" && !emailSaved && (
            <form onSubmit={(event) => { event.preventDefault(); void saveEmail(); }} className="mt-2 flex gap-2">
              <input
                type="email"
                required
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                placeholder="you@example.com"
                aria-label="Email for stock request updates"
                className="h-10 min-w-0 flex-1 rounded-lg border border-oa-border-strong bg-oa-page px-3 text-[14px] text-oa-fg outline-none transition-colors placeholder:text-oa-muted-fg focus:border-oa-fg"
              />
              <button type="submit" disabled={emailSaving} className="inline-flex h-10 shrink-0 items-center justify-center whitespace-nowrap rounded-lg bg-oa-action px-4 text-[14px] font-medium text-oa-action-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-2 focus-visible:ring-oa-ring focus-visible:ring-offset-2 focus-visible:ring-offset-[var(--oa-card)] disabled:opacity-50">
                {emailSaving ? "Saving" : "Email me"}
              </button>
            </form>
          )}
          {emailSaved && <p className="text-[13px] font-medium text-signal-bullish">We’ll email you when it’s ready.</p>}
          {status === "error" && (
            <p className="text-[13px] leading-5 text-signal-bearish">
              Couldn&apos;t save the queue signal. You can still read any Reddit context we have below.
            </p>
          )}
          {status === "loading" && (
            <p className="text-[13px] text-oa-muted-fg">Saving your visit…</p>
          )}
        </div>

        {status !== "loading" ? (
          <button
            type="button"
            onClick={onDismiss}
            className={status === "done" && !emailSaved ? QUIET : FILLED}
          >
            Got it
          </button>
        ) : (
          <button
            type="button"
            onClick={onDismiss}
            className={QUIET}
          >
            Continue to page
          </button>
        )}
      </div>
    </div>
  );
}
