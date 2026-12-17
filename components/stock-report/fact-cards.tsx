import { Fragment } from "react";
import type { EvidenceBar, EvidenceLine } from "@/lib/call-evidence";
import { TONE_COLOR } from "./primitives";

/**
 * What the call rests on, as open rows under it: one big figure in its tone, then what it is and the number it is set
 * against ("sales over four quarters", "Fiscal 2025 +24%"). The rows come from the evidence's structured fields
 * (lib/call-evidence.ts `EvidenceCard`), never from its sentences; the source is the row's hover title (owner rule 4).
 */

/** "Forecast $3.90", "Last close $238.10 · High $376.35". A value that is the row's big figure is not said again. */
function Versus({ pair, figure }: { pair: readonly [EvidenceBar, EvidenceBar]; figure: string }) {
  const said = pair.filter((bar) => bar.display !== figure);
  if (!said.length) return null;
  return (
    <span className="block text-[13px] leading-[18px] text-oa-muted-fg">
      {said.map((bar, index) => (
        <Fragment key={bar.label}>
          {index ? " · " : null}
          {`${bar.label} `}
          <span className="oa-mono">{bar.display}</span>
        </Fragment>
      ))}
    </span>
  );
}

export function FactCards({ lines, label }: { lines: ReadonlyArray<EvidenceLine>; label: string }) {
  // Every line built by lib/call-evidence.ts has its card; anything without one is left out, never shown as a sentence.
  const cards = lines.filter((line) => Boolean(line.card));
  if (!cards.length) return null;
  return (
    <ul role="list" aria-label={label} className="mt-4 grid gap-x-8 gap-y-3.5 sm:max-lg:grid-cols-2">
      {cards.map((line) => {
        const card = line.card;
        return (
          // The full sentence stays readable to a screen reader.
          <li key={line.id} title={line.source} aria-label={line.text} className="min-w-0">
            <div aria-hidden="true" className="grid grid-cols-[5.25rem_minmax(0,1fr)] items-start gap-x-3">
              <span className="oa-mono text-[19px] font-semibold leading-[22px] tracking-[-0.035em]" style={{ color: card.tone ? TONE_COLOR[card.tone] : "var(--oa-fg)" }}>
                {card.figure}
              </span>
              <span className="min-w-0">
                <span className="block text-pretty text-[14px] leading-[20px] text-oa-fg">{card.label}</span>
                {card.line ? <span className="block text-pretty text-[13px] leading-[18px] text-oa-muted-fg">{card.line}</span> : null}
                {card.compare ? <Versus pair={card.compare} figure={card.figure} /> : null}
              </span>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
