/**
 * Class strings shared by the screener's client controls. Kept apart from
 * `shared.tsx` because that file imports the page kit, which is server-only
 * (it pulls in the site header and its data loaders).
 */
export const CONTROL =
  "inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-oa-border-strong bg-transparent px-3 text-[13px] text-oa-fg outline-none transition-colors hover:bg-oa-accent focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

/** Something is set here, or its panel is open. */
export const CONTROL_ACTIVE = "!border-oa-fg font-medium";

/** The same control without its outline, for a row of quiet choices: the chosen one is filled. */
export const PLAIN =
  "inline-flex h-10 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 text-[13px] text-oa-muted-fg outline-none transition-colors hover:bg-oa-accent hover:text-oa-fg focus-visible:bg-oa-accent focus-visible:text-oa-fg sm:h-8";

export const PLAIN_ACTIVE = "bg-oa-secondary font-semibold !text-oa-fg";

/** Colours for up to four overlaid names. They hold their contrast on the white page and on the dark one. */
export const LINE_COLORS = ["var(--oa-primary)", "#3a8f96", "#8a63b8", "var(--oa-fg)"];
