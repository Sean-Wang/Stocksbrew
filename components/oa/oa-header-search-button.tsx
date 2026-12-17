"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { captureEvent } from "@/lib/posthog";
import { cancelSearchNoResults, trackSearchNoResults, trackSearchPerformed } from "@/lib/product-analytics";
import type { SearchEntry } from "@/lib/search";
import { StockLogo } from "@/components/stock-logo";
import { FundTag } from "@/components/fund-page/fund-tag";
import { getClientSearchIndex, prefetchSearchIndex } from "@/lib/search-index-client";
import { scoreSearchEntry } from "@/lib/ticker-search-utils";

const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

function SearchGlyph({ className }: { className: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true" className={`shrink-0 ${className}`}>
      <circle cx="10.5" cy="10.5" r="7.5" />
      <path d="m21 21-5-5" />
    </svg>
  );
}

// Opens only when a search finds nothing; loaded then, so its animation library stays out of every page.
const StockRequestModal = dynamic(() => import("@/components/stock-request-modal").then((mod) => mod.StockRequestModal), { ssr: false });

/** Stock search. "row" is the desktop bar's trigger and owns Cmd/Ctrl+K; "icon" is the phone and marketing bars'. */
export function OaHeaderSearchButton({ trigger = "icon" }: { trigger?: "icon" | "row" } = {}) {
  const router = useRouter();
  const [searchIndex, setSearchIndex] = useState<SearchEntry[]>(() => getClientSearchIndex("US"));
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  // "Broadcom", not "Broadcom Inc.": the word lists behind it (lib/plain-copy.ts, 60 KB) come with the index, not the page.
  const [cleanName, setCleanName] = useState<(name: string) => string>(() => (name: string) => name);
  const [requestQuery, setRequestQuery] = useState<string | null>(null);
  const [shortcut, setShortcut] = useState("⌘ K");
  const listId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return searchIndex
      .map((entry) => ({ entry, score: scoreSearchEntry(entry, q) }))
      .filter((x) => x.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, 6)
      .map((x) => x.entry);
  }, [query, searchIndex]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query]);

  // The index loads on first intent (hover, focus or opening search), not with the page:
  // most visits never search. Both mounted triggers share one request (lib/search-index-client).
  const loadIndex = useCallback(() => {
    import("@/lib/plain-copy").then((mod) => setCleanName(() => mod.shortCompanyName)).catch(() => undefined); // keep the index's own names
    if (searchIndex.length > 0) return;
    prefetchSearchIndex("US")
      .then((entries) => {
        if (entries.length > 0) setSearchIndex(entries);
      })
      .catch(() => undefined); // keep empty index; raw submits still navigate
  }, [searchIndex.length]);

  useEffect(() => {
    if (open) loadIndex();
  }, [open, loadIndex]);

  useEffect(() => {
    if (open) {
      inputRef.current?.focus();
    } else {
      setQuery("");
    }
  }, [open]);

  // The page behind stays still while search is open. The lock sits on <html>: the app's other dialogs lock <body>, so
  // closing search never lets go of theirs, whichever closes first.
  useEffect(() => {
    if (!open) return;
    const html = document.documentElement;
    const before = html.style.overflow;
    html.style.overflow = "hidden";
    return () => {
      html.style.overflow = before;
    };
  }, [open]);

  // The server cannot know the keyboard, so it prints the Mac key and other machines correct it.
  useEffect(() => {
    if (trigger === "row" && !/Mac|iPhone|iPad/.test(navigator.platform)) setShortcut("Ctrl K");
  }, [trigger]);

  const close = useCallback(() => {
    setOpen(false);
    triggerRef.current?.focus();
  }, []);

  useEffect(() => {
    // Cmd/Ctrl+K opens search from anywhere. Only the desktop bar's row listens, so
    // two mounted triggers never open two dialogs.
    if (trigger !== "row") return;
    function onShortcut(e: KeyboardEvent) {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        if (window.matchMedia("(min-width: 1024px)").matches) {
          e.preventDefault();
          setOpen(true);
        }
      }
    }
    document.addEventListener("keydown", onShortcut);
    return () => document.removeEventListener("keydown", onShortcut);
  }, [trigger]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") {
        close();
        return;
      }
      if (e.key !== "Tab") return;
      // Keep Tab inside the dialog while it is open.
      const stops = dialogRef.current?.querySelectorAll<HTMLElement>("input, button:not([tabindex='-1'])");
      if (!stops || stops.length === 0) return;
      const first = stops[0];
      const last = stops[stops.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    if (open) {
      document.addEventListener("keydown", onKey);
      return () => document.removeEventListener("keydown", onKey);
    }
  }, [open, close]);

  // Queries that match nothing, once typing pauses: which stocks people want that we lack.
  useEffect(() => {
    if (query.trim() && searchIndex.length > 0 && results.length === 0) trackSearchNoResults("header", query);
    else cancelSearchNoResults("header");
  }, [query, results.length, searchIndex.length]);

  function go(ticker: string, instrumentId: string | null) {
    cancelSearchNoResults("header");
    trackSearchPerformed({ surface: "header", query: query || ticker, results_count: results.length, found: instrumentId !== null, ticker });
    captureEvent("stock_search_selected", {
      ticker,
      instrument_id: instrumentId,
      market: "US",
      source: "oa_header_search",
    });
    setOpen(false);
    setQuery("");
    inputRef.current?.blur();
    router.push(`/stock/${encodeURIComponent(ticker)}`);
  }

  function submit() {
    const picked = results[activeIndex];
    if (picked) {
      go(picked.ticker, picked.instrument_id);
      return;
    }
    const ticker = query.trim().toUpperCase();
    if (!ticker) {
      inputRef.current?.focus();
      return;
    }
    go(ticker, null);
  }

  const typed = query.trim().toUpperCase();
  const optionId = (index: number) => `${listId}-${index}`;

  return (
    <>
      {trigger === "row" ? (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          onPointerEnter={loadIndex}
          onFocus={loadIndex}
          aria-haspopup="dialog"
          className={`-ml-2.5 flex h-9 min-w-[15rem] items-center gap-3 rounded-lg px-2.5 text-left text-[14px] text-oa-muted-fg transition-colors hover:bg-oa-accent hover:text-oa-fg ${FOCUS}`}
        >
          <SearchGlyph className="size-[18px]" />
          <span>Search stocks</span>
          <kbd aria-hidden="true" className="rounded-[5px] border border-oa-border px-1.5 font-[inherit] text-[11px] leading-[17px]">
            {shortcut}
          </kbd>
        </button>
      ) : (
        <button
          ref={triggerRef}
          type="button"
          onClick={() => setOpen(true)}
          onPointerEnter={loadIndex}
          onFocus={loadIndex}
          aria-label="Search stocks"
          aria-haspopup="dialog"
          className={`inline-flex h-9 w-9 items-center justify-center rounded-lg text-oa-muted-fg transition-colors hover:bg-oa-accent hover:text-oa-fg ${FOCUS}`}
        >
          <SearchGlyph className="size-[19px]" />
        </button>
      )}

      {/* Drawn at the end of the page: the bar is blurred, and a blurred box would hold the dialog inside itself. */}
      {open
        ? createPortal(
            <div className="oa-app fixed inset-0 z-[60] flex items-start justify-center px-3 pt-3 sm:px-4 sm:pt-[12vh]">
              <div aria-hidden="true" className="absolute inset-0 bg-black/30 dark:bg-black/60" onClick={close} />
              <div
                ref={dialogRef}
                role="dialog"
                aria-modal="true"
                aria-label="Search stocks"
                className="relative w-full max-w-[36rem] overflow-hidden rounded-xl border border-oa-border bg-oa-card shadow-[0_24px_64px_-20px_rgba(0,0,0,0.4)]"
              >
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    submit();
                  }}
                  className="flex h-14 items-center gap-3 pl-4 pr-2.5"
                >
                  <SearchGlyph className="size-[19px] text-oa-muted-fg" />
                  <input
                    ref={inputRef}
                    type="text"
                    role="combobox"
                    aria-label="Ticker or company"
                    aria-expanded={results.length > 0}
                    aria-controls={results.length > 0 ? listId : undefined}
                    aria-activedescendant={results.length > 0 ? optionId(activeIndex) : undefined}
                    aria-autocomplete="list"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "ArrowDown") {
                        e.preventDefault();
                        if (results.length > 0) setActiveIndex((i) => (i + 1) % results.length);
                      } else if (e.key === "ArrowUp") {
                        e.preventDefault();
                        if (results.length > 0) setActiveIndex((i) => (i - 1 + results.length) % results.length);
                      }
                    }}
                    placeholder="Ticker or company"
                    autoComplete="off"
                    spellCheck={false}
                    style={{ outline: "none" }}
                    className="h-full min-w-0 flex-1 bg-transparent text-[16px] text-oa-fg placeholder:text-oa-muted-fg"
                  />
                  <button type="button" onClick={close} className={`h-8 rounded-lg px-2.5 text-[13px] font-medium text-oa-muted-fg hover:bg-oa-accent hover:text-oa-fg ${FOCUS}`}>
                    Close
                  </button>
                </form>

                {!typed ? null : results.length > 0 ? (
                  <ul id={listId} role="listbox" aria-label="Stocks" className="max-h-[min(26rem,60dvh)] overflow-y-auto overscroll-contain border-t border-oa-border p-1.5">
                    {results.map((r, i) => (
                      <li
                        key={r.instrument_id}
                        id={optionId(i)}
                        role="option"
                        aria-selected={i === activeIndex}
                        onClick={() => go(r.ticker, r.instrument_id)}
                        onMouseMove={() => setActiveIndex(i)}
                        className={`flex min-h-[46px] cursor-pointer items-center gap-3 rounded-lg px-2.5 text-[14px] ${i === activeIndex ? "bg-oa-accent" : ""}`}
                      >
                        {/* No price or move: the index does not say when they were read, so they can disagree with the news. */}
                        <StockLogo ticker={r.ticker} size={26} market={r.instrument_id.startsWith("IN_") ? "IN" : "US"} />
                        <span className="min-w-14 shrink-0 font-semibold text-oa-fg">{r.ticker}</span>
                        <span title={r.name} className="min-w-0 flex-1 truncate text-oa-muted-fg">
                          {r.name.toUpperCase() === r.ticker ? "" : cleanName(r.name) || r.name}
                        </span>
                        {r.fund ? <FundTag /> : null}
                      </li>
                    ))}
                  </ul>
                ) : searchIndex.length > 0 ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-oa-border px-4 py-3.5">
                    <p role="status" className="text-[14px] text-oa-muted-fg">
                      No match for <span className="font-semibold text-oa-fg">{typed}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        captureEvent("stock_request_clicked", { query: typed, source: "oa_header_search" });
                        setOpen(false);
                        setRequestQuery(typed);
                      }}
                      className={`h-8 rounded-lg border border-oa-border px-3 text-[13px] font-medium text-oa-fg hover:bg-oa-accent ${FOCUS}`}
                    >
                      Request {typed}
                    </button>
                  </div>
                ) : (
                  // The stock list is still on its way (or did not load): Enter already opens the ticker, so say so.
                  <div className="border-t border-oa-border p-1.5">
                    <button type="button" onClick={submit} className={`flex min-h-[46px] w-full items-center gap-3 rounded-lg bg-oa-accent px-2.5 text-left text-[14px] text-oa-muted-fg ${FOCUS}`}>
                      <span>
                        Open <span className="font-semibold text-oa-fg">{typed}</span>
                      </span>
                    </button>
                  </div>
                )}
              </div>
            </div>,
            document.body,
          )
        : null}

      {requestQuery
        ? createPortal(
            <div className="oa-app">
              <StockRequestModal query={requestQuery} onClose={() => setRequestQuery(null)} />
            </div>,
            document.body,
          )
        : null}
    </>
  );
}
