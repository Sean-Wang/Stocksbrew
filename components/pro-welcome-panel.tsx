import Link from "next/link";
import { PRO_VALUE_PILLARS, PRO_WELCOME_STEPS } from "@/lib/subscribe-benefits";

type Props = {
  variant?: "page" | "modal";
  onDismiss?: () => void;
};

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

const PRIMARY_LINK = `inline-flex h-10 items-center justify-center whitespace-nowrap rounded-lg bg-oa-action px-4 text-[14px] font-medium text-oa-action-fg transition-opacity hover:opacity-90 ${FOCUS}`;

const SECONDARY_LINK = `oa-btn-outline inline-flex h-10 cursor-pointer items-center justify-center whitespace-nowrap rounded-lg px-4 text-[14px] font-medium transition-colors ${FOCUS}`;

const TITLE = "text-balance text-[22px] font-semibold leading-7 tracking-[-0.035em] text-oa-fg sm:text-[25px] sm:leading-8";

/** What a new subscriber sees: what is open now (the modal), or where to start (the page). */
export function ProWelcomePanel({ variant = "page", onDismiss }: Props) {
  if (variant === "modal") {
    return (
      <div>
        {/* Room on the right for the dialog's close button. */}
        <h2 className={`pr-10 ${TITLE}`}>You&apos;re on Pro.</h2>
        <p className="mt-1 text-[14px] leading-5 text-oa-muted-fg">These are open to you now.</p>

        <ul className="mt-5 divide-y divide-oa-border border-y border-oa-border">
          {PRO_VALUE_PILLARS.map((item) => (
            <li key={item.id} className="py-3 text-[14px] font-medium leading-5 text-oa-fg">
              {item.shortTitle}
            </li>
          ))}
        </ul>

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          {onDismiss ? (
            <button type="button" onClick={onDismiss} className={SECONDARY_LINK}>
              Close
            </button>
          ) : null}
          <Link href="/portfolio" className={PRIMARY_LINK}>
            Build my Watchlist
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-[560px]">
      <h2 className={TITLE}>You&apos;re on Pro.</h2>

      <ol className="mt-5 divide-y divide-oa-border border-y border-oa-border">
        {PRO_WELCOME_STEPS.map((step) => (
          <li key={step.title}>
            <Link href={step.href} className={`block rounded-lg py-3.5 no-underline transition-colors hover:bg-oa-accent ${FOCUS}`}>
              <span className="block text-[14px] font-medium leading-5 text-oa-fg">{step.title}</span>
              <span className="mt-0.5 block text-pretty text-[14px] leading-5 text-oa-muted-fg">{step.body}</span>
            </Link>
          </li>
        ))}
      </ol>

      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <Link href="/portfolio" className={PRIMARY_LINK}>
          Build my Watchlist
        </Link>
        <Link href="/" className={SECONDARY_LINK}>
          Browse stocks
        </Link>
      </div>
    </div>
  );
}
