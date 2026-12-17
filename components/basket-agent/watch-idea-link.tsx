import Link from "next/link";

import { watchIdeaHref } from "@/lib/basket-agent/model";

/** The primary button's look, on a link (a button inside a link is not valid HTML). */
const PRIMARY =
  "inline-flex h-8 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg bg-oa-action px-3 text-sm font-medium text-oa-action-fg outline-none transition-opacity hover:opacity-90 focus-visible:ring-[3px] focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_50%,transparent)]";

/**
 * "Watch this idea": opens the basket editor with this theme's companies and reasons, or with an idea and its
 * companies from an Ask answer, to replay and switch on as an agent (lib/basket-agent). One per page. `onClick` runs
 * before the editor opens (Ask hands the answer's reasons over in this tab's storage).
 */
export function WatchIdeaLink({
  theme,
  href,
  onClick,
  label = "Watch this idea",
  className = "",
}: {
  theme?: string;
  /** A ready address into the editor (watchIdeaHref), instead of a theme. */
  href?: string;
  onClick?: () => void;
  label?: string;
  className?: string;
}) {
  return (
    <Link
      prefetch={false}
      href={href ?? watchIdeaHref({ theme: theme ?? "" })}
      onClick={onClick}
      className={`${PRIMARY} ${className}`}
    >
      {label}
    </Link>
  );
}
