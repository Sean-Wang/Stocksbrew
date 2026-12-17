"use client";

import * as React from "react";

import { OaButton } from "@/components/oa/button";
import { useUser } from "@/lib/auth-context";
import { startDodoCheckout } from "@/lib/dodo-checkout-client";
import { trackCheckoutClicked, trackCheckoutFailed } from "@/lib/product-analytics";
import { signInWithGoogle } from "@/lib/sign-in";
import Link from "next/link";

export type PricingPeriod = "monthly" | "yearly";

/** "17" from the yearly note "... 17% less than paying monthly.", or null. */
function yearlySaving(note: string | undefined): string | null {
  return /(\d+)% less/.exec(note ?? "")?.[1] ?? null;
}

export type PlanPrice = {
  period: PricingPeriod;
  /** "$19" */
  price: string;
  /** "a month" */
  per: string;
  /** "Works out to $15.83 a month, 17% less than paying monthly." */
  note?: string;
};

const OUTLINE_LINK =
  "oa-btn-outline flex h-11 w-full items-center justify-center rounded-lg text-[15px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

function Points({ items }: { items: string[] }) {
  return (
    <ul className="mt-7 space-y-3 text-[15px] leading-[22px] text-oa-fg">
      {items.map((item) => (
        <li key={item} className="flex gap-2.5">
          <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="mt-[3px] size-4 shrink-0 text-oa-muted-fg">
            <path d="m3 8.5 3.2 3L13 4.5" />
          </svg>
          <span className="text-pretty">{item}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * The plan choice, one frame with a line between the two plans (stacked on a
 * phone): what each costs, the few things that come with it, and one button. Exactly one filled button: Pro's. The
 * yearly switch sits on the Pro side, since only Pro has a price to switch.
 */
export function PlanCards({
  plan,
  market,
  prices,
  trialEligible,
  freePoints,
  proPoints,
}: {
  plan: "anon" | "free" | "pro";
  market: "US" | "IN";
  prices: PlanPrice[];
  /** Only promise a free trial to someone who can get one. */
  trialEligible: boolean;
  freePoints: string[];
  proPoints: string[];
}) {
  const { user } = useUser();
  const [period, setPeriod] = React.useState<PricingPeriod>(prices[0]?.period ?? "monthly");
  const [busy, setBusy] = React.useState<"free" | "pro" | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const active = prices.find((price) => price.period === period) ?? prices[0];

  async function startFree() {
    setError(null);
    setBusy("free");
    try {
      if (!user) await signInWithGoogle({ surface: "subscribe_pricing" });
      window.location.href = "/portfolio";
    } catch {
      // the sign-in sheet reports its own errors
    } finally {
      setBusy(null);
    }
  }

  async function startPro() {
    if (!active) return;
    setError(null);
    setBusy("pro");
    trackCheckoutClicked({ period: active.period, market, signedIn: Boolean(user), surface: "pricing" });
    try {
      if (!user) await signInWithGoogle({ surface: "subscribe_pricing" });
      const url = await startDodoCheckout(active.period, market);
      window.location.assign(url);
    } catch (err) {
      const message = err instanceof Error ? err.message : "Something went wrong";
      setError(message);
      trackCheckoutFailed({ reason: message, surface: "pricing" });
    } finally {
      setBusy(null);
    }
  }

  const trial = trialEligible && market === "US";
  const terms = trial ? `Then ${active?.price} ${active?.per} unless you cancel. Card needed.` : "Cancel anytime.";
  const periodSwitch =
    plan !== "pro" && prices.length > 1 ? (
      <div role="radiogroup" aria-label="Billing period" className="inline-flex rounded-lg border border-oa-border bg-oa-side p-0.5">
        {prices.map((price) => (
          <button
            key={price.period}
            type="button"
            role="radio"
            aria-checked={price.period === period}
            onClick={() => setPeriod(price.period)}
            className={`h-8 rounded-md px-2.5 text-[13.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] ${
              price.period === period ? "bg-oa-raised text-oa-fg" : "text-oa-muted-fg hover:text-oa-fg"
            }`}
          >
            {price.period === "monthly" ? (
              "Monthly"
            ) : (
              <>
                Yearly
                {yearlySaving(price.note) ? <span className="ml-1 text-oa-primary">save {yearlySaving(price.note)}%</span> : null}
              </>
            )}
          </button>
        ))}
      </div>
    ) : null;

  const card = "flex min-w-0 flex-col p-6 sm:p-9";
  return (
    <div className="grid grid-cols-1 overflow-hidden rounded-xl border border-oa-border bg-oa-card md:grid-cols-2">
      <section className={card} aria-labelledby="plan-free">
        <div className="flex min-h-9 items-center justify-between gap-2">
          <h2 id="plan-free" className="text-[20px] font-semibold leading-7 tracking-[-0.025em] text-oa-fg">
            Free
          </h2>
          {plan === "free" ? <span className="text-[13px] text-oa-muted-fg">Your plan</span> : null}
        </div>
        <p className="mt-2 flex items-baseline gap-2">
          <span className="oa-figure text-[56px] leading-[64px] text-oa-fg sm:text-[64px] sm:leading-[72px]">{market === "IN" ? "₹0" : "$0"}</span>
          <span className="text-[14px] text-oa-muted-fg">forever</span>
        </p>
        <Points items={freePoints} />
        <div className="mt-auto pt-8">
          {plan === "anon" ? (
            <OaButton variant="outline" className="h-11 w-full text-[15px]" loading={busy === "free"} onClick={() => void startFree()}>
              Start free
            </OaButton>
          ) : (
            <Link prefetch={false} href="/portfolio" className={OUTLINE_LINK}>
              Open your stocks
            </Link>
          )}
          <p className="mt-2 text-[13px] leading-[18px] text-oa-muted-fg">No card needed.</p>
        </div>
      </section>

      <section className={`${card} border-t border-oa-border md:border-l md:border-t-0`} aria-labelledby="plan-pro">
        <div className="flex min-h-9 flex-wrap items-center justify-between gap-2">
          <h2 id="plan-pro" className="text-[20px] font-semibold leading-7 tracking-[-0.025em] text-oa-fg">
            Pro
          </h2>
          {plan === "pro" ? <span className="text-[13px] text-oa-muted-fg">Your plan</span> : periodSwitch}
        </div>
        <p className="mt-2 flex items-baseline gap-2">
          <span className="oa-figure text-[56px] leading-[64px] text-oa-fg sm:text-[64px] sm:leading-[72px]">{active?.price}</span>
          <span className="text-[14px] text-oa-muted-fg">{active?.per}</span>
        </p>
        <Points items={proPoints} />
        <div className="mt-auto pt-8">
          {plan === "pro" ? (
            <Link prefetch={false} href="/profile" className={OUTLINE_LINK}>
              Manage your plan
            </Link>
          ) : (
            <OaButton className="h-11 w-full text-[15px]" loading={busy === "pro"} onClick={() => void startPro()}>
              {trial ? "Try Pro free for 3 days" : "Get Pro"}
            </OaButton>
          )}
          {plan !== "pro" ? <p className="mt-2 text-pretty text-[13px] leading-[18px] text-oa-muted-fg">{terms}</p> : null}
          {error ? (
            <p role="alert" className="mt-2 text-[14px] text-signal-bearish">
              {error}
            </p>
          ) : null}
        </div>
      </section>
    </div>
  );
}
