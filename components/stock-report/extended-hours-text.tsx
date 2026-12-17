"use client";

import { useEffect, useState } from "react";

import { extendedDropAt, extendedMoveWords, extendedPct, extendedTime, sessionLabel, sessionWords, type ExtendedSession } from "@/lib/extended-quotes";

import { NUM } from "./primitives";

export type ExtendedLine = {
  session: ExtendedSession;
  /** "after the close", "after the close yesterday": the report this move reacts to, when there is one. */
  reported: string | null;
  /** A few words from the release, for the hover title only (the line keeps its word budget). */
  reason: string | null;
  price: number;
  changePct: number;
  asOf: string;
  /** False when `reported` already names the print's day. */
  timeWithDay: boolean;
  title: string;
};

function money(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/**
 * The line itself. It hides itself at the next regular open, so a page left open (or served from a cache) never keeps
 * an after-hours price into the session.
 */
export function ExtendedHoursText({ line }: { line: ExtendedLine }) {
  const [gone, setGone] = useState(false);
  useEffect(() => {
    const drop = extendedDropAt(line);
    if (drop === null) return;
    const wait = drop - Date.now();
    if (wait <= 0) {
      setGone(true);
      return;
    }
    // setTimeout caps at about 24.8 days; an extended quote never lives that long.
    const timer = window.setTimeout(() => setGone(true), Math.min(wait + 50, 2_000_000_000));
    return () => window.clearTimeout(timer);
  }, [line]);
  if (gone) return null;

  const time = extendedTime(line.asOf, Date.now(), line.timeWithDay);
  const title = line.reported && line.reason ? `Reported ${line.reported}: ${line.reason}. ${line.title}` : line.title;
  // In ink, never green or red: the one coloured move is above it (price-panel.tsx), and the sign or the word says which
  // way this one went.
  // Plain inline text, so a phone wraps it between words; the price and the time never break inside.
  return (
    <p className="mt-1 min-w-0 text-pretty text-[13px] leading-5 text-oa-muted-fg" title={title} data-extended-hours={line.session}>
      {line.reported ? (
        <>
          Reported {line.reported}; <span className="font-semibold text-oa-fg">{extendedMoveWords(line.changePct)}</span> {sessionWords(line.session)} at{" "}
          <span className={`${NUM} whitespace-nowrap text-oa-fg`}>{money(line.price)}</span>
        </>
      ) : (
        <>
          {sessionLabel(line.session)} <span className={`${NUM} whitespace-nowrap text-oa-fg`}>{money(line.price)}</span>{" "}
          <span className={`${NUM} whitespace-nowrap font-medium text-oa-fg`}>{extendedPct(line.changePct)}</span>
        </>
      )}
      {time ? (
        <span className={`${NUM} whitespace-nowrap`} suppressHydrationWarning>
          {" "}
          · {time}
        </span>
      ) : null}
    </p>
  );
}
