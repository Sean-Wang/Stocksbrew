/**
 * Our call as the stock report draws it: the word on a quiet tint, with an arrow for a change and none for Keep. The
 * word carries the meaning, so the colour is never the only signal. Server and client safe.
 */
export function CallPill({ word, size = "md", className = "" }: { word: string; /** "lg" where the call is the card's one big thing. */ size?: "md" | "lg"; className?: string }) {
  const tone = /^buy/i.test(word) ? "up" : /^sell/i.test(word) ? "down" : "flat";
  const fill = tone === "up" ? "bg-oa-up-tint text-signal-bullish" : tone === "down" ? "bg-oa-down-tint text-signal-bearish" : "bg-oa-secondary text-oa-fg";
  return (
    <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[7px] px-[9px] py-[5px] font-semibold tracking-[-0.01em] ${size === "lg" ? "text-[18px] leading-6" : "text-[14px] leading-[19px]"} ${fill} ${className}`}>
      {tone === "flat" ? null : (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[15px]">
          <path d={tone === "up" ? "M5 18 18 5M6 5h12v12" : "M5 6l13 13M18 7v12H6"} />
        </svg>
      )}
      {word}
    </span>
  );
}
