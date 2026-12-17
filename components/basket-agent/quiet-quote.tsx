/**
 * A stock's price with its move under it, for cards whose point is something else (a verdict, a line, a proposal, a
 * test's return). Both are in neutral ink, as on the news rows (components/wire/stock-news.tsx): the card's one colour
 * belongs to what it is about (owner, Dec 17). No hooks and no kit imports, so server and client cards can both use it.
 */
export function QuietQuote({
  price,
  pct,
  priceNote,
  moveNote,
  title,
}: {
  price: number;
  /** The day's move, in percent. */
  pct: number | null;
  /** A word after the price ("now", beside a past decision). */
  priceNote?: string;
  /** A word after the move ("today"), where the card also shows another percentage. */
  moveNote?: string;
  title?: string;
}) {
  const flat = pct !== null && Math.abs(pct) < 0.05;
  return (
    <span title={title} className="oa-mono block shrink-0 text-right tabular-nums">
      <span className="block whitespace-nowrap text-[14px] font-medium leading-5 text-oa-fg">
        {`$${price.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`}
        {priceNote ? <span className="ml-1 text-[12.5px] font-normal text-oa-muted-fg">{priceNote}</span> : null}
      </span>
      {pct !== null ? (
        <span className="block whitespace-nowrap text-[12.5px] leading-[18px] text-oa-muted-fg">
          {flat ? "0.0%" : `${pct > 0 ? "+" : "−"}${Math.abs(pct).toFixed(1)}%`}
          {moveNote ? ` ${moveNote}` : null}
        </span>
      ) : null}
    </span>
  );
}
