"use client";

import Link from "next/link";
import * as React from "react";

import { KindIcon } from "@/components/oa/nav-icon";

export type BriefingDay = { day: string; label: string; href: string };

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

/**
 * The saved briefings behind one button. Closes on Escape (focus back on the button), a click outside, tabbing out and
 * picking a day. On a phone the button is its icon.
 */
export function EarlierBriefings({ days, current }: { days: BriefingDay[]; current: string }) {
  const [open, setOpen] = React.useState(false);
  const root = React.useRef<HTMLDivElement>(null);
  const button = React.useRef<HTMLButtonElement>(null);
  const id = React.useId();

  React.useEffect(() => {
    if (!open) return;
    const onPointer = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setOpen(false);
      button.current?.focus();
    };
    document.addEventListener("pointerdown", onPointer);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div
      ref={root}
      className="relative shrink-0"
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (next && !root.current?.contains(next)) setOpen(false);
      }}
    >
      <button
        ref={button}
        type="button"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen((value) => !value)}
        className={`oa-btn-outline inline-flex h-10 items-center gap-2 rounded-lg px-3 text-[13.5px] font-medium transition-colors sm:h-9 ${FOCUS}`}
      >
        <KindIcon name="calendar" className="size-4" />
        <span className="max-sm:sr-only">Earlier briefings</span>
      </button>
      <nav
        id={id}
        aria-label="Briefings by day"
        hidden={!open}
        className="absolute right-0 top-full z-30 mt-1.5 w-52 rounded-xl border border-oa-border bg-oa-raised p-1.5 shadow-[0_12px_32px_-12px_rgba(0,0,0,0.35)]"
      >
        <ul className="flex flex-col">
          {days.map((entry) => {
            const active = entry.day === current;
            return (
              <li key={entry.day}>
                <Link
                  prefetch={false}
                  href={entry.href}
                  aria-current={active ? "page" : undefined}
                  onClick={() => setOpen(false)}
                  className={`flex h-10 items-center rounded-lg px-3 text-[14px] transition-colors sm:h-9 ${FOCUS} ${active ? "bg-oa-secondary font-semibold text-oa-fg" : "text-oa-fg hover:bg-oa-accent"}`}
                >
                  {entry.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
    </div>
  );
}
