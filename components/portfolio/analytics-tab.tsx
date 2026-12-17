import Link from "next/link";

import { pct } from "@/components/portfolio/analysis/parts";
import { StockLogo } from "@/components/stock-logo";
import type { HealthProps } from "@/lib/radar-next-data";
import type { Portfolio } from "@/lib/portfolio-shared";

/** A holding gets its own piece of the strip from this share of the money; at most this many do. The rest share one. */
const PIECE_MIN = 4;
const PIECES_MAX = 8;

type Piece = { key: string; ticker: string | null; weight: number; count: number };

/** The strip's pieces, biggest first, then everything smaller as one. */
function piecesOf(lines: ReadonlyArray<{ label: string; weight: number }>): Piece[] {
  // A lone small holding keeps its name rather than become "1 other".
  const cut = lines.filter((line) => line.weight >= PIECE_MIN).slice(0, PIECES_MAX).length;
  const own = lines.length - cut === 1 ? lines.length : cut;
  const rest = lines.slice(own);
  const pieces: Piece[] = lines.slice(0, own).map((line) => ({ key: line.label, ticker: line.label, weight: line.weight, count: 1 }));
  if (rest.length > 0) pieces.push({ key: "rest", ticker: null, weight: rest.reduce((sum, line) => sum + line.weight, 0), count: rest.length });
  return pieces;
}

/**
 * Under the holdings on My stocks: how the money is split, drawn as one strip cut to each holding's share, three figures
 * on it, and the way into the full analysis (/portfolio/xray). Nothing here repeats that page.
 * `health` is still passed by the view; the old score read it fed is gone.
 */
export function AnalyticsTab({
  portfolio,
  example,
}: {
  portfolio: Portfolio;
  health?: HealthProps | null;
  example: boolean;
}) {
  const { analytics, totals } = portfolio;
  if (totals.holdings === 0 || analytics.basis === null) return null;
  const link = (
    <Link
      href="/portfolio/xray"
      prefetch={false}
      className="oa-btn-outline inline-flex h-10 shrink-0 items-center rounded-lg px-3.5 text-[13.5px] font-medium outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)] sm:h-9"
    >
      See the analysis
    </Link>
  );
  // Equal weights are made up, so they get no figures: only the way to the page that can still say something.
  if (analytics.basis === "count") return <div className="px-2 sm:px-0">{link}</div>;
  const lines = analytics.byPosition;
  const largest = lines[0];
  const top5 = lines.slice(0, 5).reduce((sum, line) => sum + line.weight, 0);
  const spread = analytics.effectivePositions;
  const pieces = piecesOf(lines);
  const figures = [
    largest ? { label: `Largest, ${largest.label}`, figure: pct(largest.weight) } : null,
    lines.length > 1 ? { label: `Top ${Math.min(5, lines.length)} together`, figure: pct(top5) } : null,
    spread !== null && lines.length > 1 ? { label: "Equal bets it spreads like", figure: spread >= 9.95 ? String(Math.round(spread)) : spread.toFixed(1) } : null,
  ].filter((entry): entry is { label: string; figure: string } => entry !== null);
  return (
    <section aria-labelledby="money-split-title" className="border-t border-oa-border px-2 pt-5 sm:px-0 sm:pt-6">
      <div className="flex items-center justify-between gap-4">
        <h2 id="money-split-title" className="text-[18px] font-semibold leading-6 tracking-[-0.03em] text-oa-fg sm:text-[19px]">
          {example ? "How the money is split" : "How your money is split"}
        </h2>
        {link}
      </div>
      <ul aria-label="Share of the money by holding" className="mt-4 flex h-16 gap-1 overflow-hidden rounded-xl">
        {pieces.map((piece, index) => {
          const words = piece.ticker ?? `${piece.count} others`;
          // The ink thins from the biggest share down, so the order reads without a legend.
          const ink = piece.ticker ? Math.max(6, 24 - index * 3) : 5;
          return (
            <li
              key={piece.key}
              title={`${words}: ${pct(piece.weight)}`}
              // A stock's piece is never narrower than its logo, so none is a blank slab on a phone.
              className={`flex flex-col justify-center overflow-hidden px-2 text-oa-fg sm:px-3 ${piece.ticker ? "min-w-[22px]" : "min-w-0"}`}
              style={{ flex: `${Math.max(piece.weight, 0.5)} 1 0%`, background: `color-mix(in srgb, var(--oa-fg) ${ink}%, var(--oa-page))` }}
            >
              <span className="sr-only">
                {words} {pct(piece.weight)}
              </span>
              {/* A piece says its name only where the name fits whole: on a phone that takes near a third of the bar. */}
              <span aria-hidden="true" className={`flex-col ${piece.weight >= 30 ? "flex" : piece.weight >= 10 ? "hidden sm:flex" : "hidden"}`}>
                <span className="flex items-center gap-1.5 whitespace-nowrap text-[13.5px] font-semibold leading-5">
                  {piece.ticker ? <StockLogo ticker={piece.ticker} size={18} /> : null}
                  {words}
                </span>
                <span className="text-[13.5px] leading-5 tabular-nums">{pct(piece.weight)}</span>
              </span>
              {piece.ticker && piece.weight < 30 ? (
                <span aria-hidden="true" className={`-mx-2 flex justify-center sm:-mx-3 ${piece.weight >= 10 ? "sm:hidden" : ""}`}>
                  <StockLogo ticker={piece.ticker} size={18} />
                </span>
              ) : null}
            </li>
          );
        })}
      </ul>
      <dl className="mt-5 grid grid-cols-1 gap-y-3 min-[420px]:grid-cols-3">
        {figures.map((entry) => (
          <div
            key={entry.label}
            className="flex min-w-0 items-baseline justify-between gap-3 border-oa-border min-[420px]:flex-col min-[420px]:justify-start min-[420px]:gap-0.5 min-[420px]:border-l min-[420px]:pl-4 min-[420px]:first:border-l-0 min-[420px]:first:pl-0"
          >
            <dt className="text-[13px] leading-5 text-oa-muted-fg">{entry.label}</dt>
            <dd className="oa-figure text-[26px] leading-8 text-oa-fg sm:text-[30px] sm:leading-9">{entry.figure}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
