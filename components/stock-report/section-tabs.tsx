"use client";

import * as React from "react";

import { hashTarget } from "./hash";

/** `mark`: a quiet mark after the label, such as the lock on a tab whose detail this plan does not open. */
export type ReportTab = { id: string; label: string; mark?: React.ReactNode };

type TabsState = {
  active: string;
  /** The streamed lower half says which sections really have something; the strip starts from what the top knows. */
  setTabs: (tabs: ReportTab[]) => void;
};

const TabsContext = React.createContext<TabsState | null>(null);

/** The first tab: the page as it arrives (the chart, the call, what changed, the facts). */
const FIRST = "overview";
/** How long a link to a place that has not streamed in yet is waited for. */
const WAIT_MS = 15_000;
/** Room kept beside the chosen tab, so the strip's edge button never covers it. */
const EDGE = 44;

/** The tab on screen: the picked one, or the overview when the final list turns out not to have it. */
export function shownTab(ids: ReadonlyArray<string>, picked: string): string {
  return ids.includes(picked) ? picked : FIRST;
}

/** The tab a key moves to: the arrows step and wrap, Home and End go to the ends; null for any other key. */
export function tabForKey(ids: ReadonlyArray<string>, current: string, key: string): string | null {
  if (key === "Home") return ids[0] ?? null;
  if (key === "End") return ids[ids.length - 1] ?? null;
  const step = key === "ArrowRight" ? 1 : key === "ArrowLeft" ? -1 : 0;
  if (!step || !ids.length) return null;
  return ids[(ids.indexOf(current) + step + ids.length) % ids.length] ?? null;
}

/**
 * The stock page as tabs under the company's name. Overview is the page itself, sent as markup; the other sections are
 * drawn in the browser by `SectionPanels`, which sits in `rest`. The strip is on screen at once, from what the top of
 * the page already knows, and takes the final list when the lower half has streamed in.
 *
 * A link to a section's hash (#earnings) opens its tab; a link to a place on the overview (#call, #changed) opens the
 * overview first, so it always lands on something visible. A place still streaming in, or under a "Show more", is waited
 * for and scrolled to when it appears, unless the reader has started to move by then.
 */
export function ReportTabs({ tabs: initial, overview, rest }: { tabs: ReportTab[]; overview: React.ReactNode; rest: React.ReactNode }) {
  const [tabs, setTabs] = React.useState(initial);
  const [picked, setActive] = React.useState(FIRST);
  const root = React.useRef<HTMLDivElement>(null);
  const strip = React.useRef<HTMLDivElement>(null);
  // The hash already acted on: the tab list arriving late must not scroll someone who has moved on.
  const handled = React.useRef<string | null>(null);
  // Where to scroll once the tab it is in shows: a place on the page by id, or the top of the tabs (null).
  const [jump, setJump] = React.useState<{ id: string | null } | null>(null);
  // Which sides of the strip have more tabs, for the buttons at its ends.
  const [edges, setEdges] = React.useState({ left: false, right: false });
  const ids = tabs.map((tab) => tab.id);
  const key = ids.join(",");
  const active = shownTab(ids, picked);

  React.useEffect(() => {
    const known = key.split(",");
    let stopWaiting = () => {};

    /** Opens the tab or place the hash names; false when it is not on the page (yet). */
    const open = (name: string): boolean => {
      if (known.includes(name)) {
        setActive(name);
        setJump({ id: null });
        return true;
      }
      const target = document.getElementById(name);
      if (!target || !root.current?.contains(target)) return false;
      const panel = target.closest('[role="tabpanel"]')?.id.replace(/^tab-/, "");
      setActive(panel && known.includes(panel) ? panel : FIRST);
      setJump({ id: name });
      return true;
    };

    const waitFor = (name: string, hash: string) => {
      if (!root.current) return;
      const moved = () => {
        handled.current = hash;
        stopWaiting();
      };
      const signals = ["wheel", "touchmove", "pointerdown", "keydown"] as const;
      const observer = new MutationObserver(() => {
        if (!open(name)) return;
        handled.current = hash;
        stopWaiting();
      });
      const timer = window.setTimeout(() => stopWaiting(), WAIT_MS);
      stopWaiting = () => {
        observer.disconnect();
        window.clearTimeout(timer);
        signals.forEach((type) => window.removeEventListener(type, moved));
        stopWaiting = () => {};
      };
      observer.observe(root.current, { childList: true, subtree: true });
      signals.forEach((type) => window.addEventListener(type, moved, { passive: true }));
    };

    const fromHash = () => {
      stopWaiting();
      const hash = window.location.hash;
      const name = hashTarget(hash);
      if (!name) {
        // Back to the page without a hash is back to the overview; the browser puts the scroll back itself.
        handled.current = hash;
        setActive(FIRST);
        return;
      }
      if (open(name)) handled.current = hash;
      else waitFor(name, hash);
    };
    if (handled.current !== window.location.hash) fromHash();
    window.addEventListener("hashchange", fromHash);
    return () => {
      stopWaiting();
      window.removeEventListener("hashchange", fromHash);
    };
  }, [key]);

  // After the render that shows the tab, so a place in a hidden part has its position.
  React.useEffect(() => {
    if (!jump) return;
    const target = jump.id ? document.getElementById(jump.id) : root.current;
    target?.scrollIntoView({ block: "start" });
  }, [jump]);

  const measureEdges = React.useCallback(() => {
    const container = strip.current;
    if (!container) return;
    const left = container.scrollLeft > 4;
    const right = container.scrollLeft + container.clientWidth < container.scrollWidth - 4;
    setEdges((current) => (current.left === left && current.right === right ? current : { left, right }));
  }, []);
  React.useEffect(() => {
    measureEdges();
    if (!strip.current || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measureEdges);
    observer.observe(strip.current);
    return () => observer.disconnect();
  }, [key, measureEdges]);

  // Keep the chosen tab in view inside the strip without moving the page.
  React.useEffect(() => {
    const container = strip.current;
    const tab = container?.querySelector<HTMLElement>(`[data-tab="${active}"]`);
    if (!container || !tab) return;
    const left = tab.offsetLeft - EDGE;
    const right = tab.offsetLeft + tab.offsetWidth + EDGE;
    if (left < container.scrollLeft) container.scrollTo({ left, behavior: "smooth" });
    else if (right > container.scrollLeft + container.clientWidth) container.scrollTo({ left: right - container.clientWidth, behavior: "smooth" });
  }, [active]);

  const choose = (id: string) => {
    setActive(id);
    // Keep the router's history state: a null state here makes Back from the next page a no-op in the app router.
    window.history.replaceState(window.history.state, "", `#${id}`);
    handled.current = `#${id}`;
    // Only scroll back up when the page has moved past the strip; a tap near the top keeps it still.
    const bar = Number.parseFloat(getComputedStyle(root.current ?? document.body).scrollMarginTop) || 0;
    if ((root.current?.getBoundingClientRect().top ?? 0) < bar - 1) root.current?.scrollIntoView({ block: "start" });
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    // Alt and Cmd with an arrow are the browser's Back and Forward.
    if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    const next = tabForKey(ids, active, event.key);
    if (!next) return;
    event.preventDefault();
    choose(next);
    strip.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus({ preventScroll: true });
  };

  const state = React.useMemo(() => ({ active, setTabs }), [active]);

  return (
    <TabsContext.Provider value={state}>
      <div ref={root} className="scroll-mt-[var(--oa-bar-h,0px)]">
        <nav aria-label={"Report sections"} className="sticky top-[var(--oa-bar-h,0px)] z-20 border-b border-oa-border bg-oa-page">
          <div
            ref={strip}
            role="tablist"
            onKeyDown={onKeyDown}
            onScroll={measureEdges}
            // The buttons at the ends say there is more; the shared edge fade on top of them would only blur a tab's name.
            style={{ animation: "none", maskImage: "none", WebkitMaskImage: "none" }}
            className="relative -mb-px flex gap-[18px] overflow-x-auto [scrollbar-width:none] sm:gap-[26px] [&::-webkit-scrollbar]:hidden"
          >
            {tabs.map((tab) => {
              const current = tab.id === active;
              return (
                <a
                  key={tab.id}
                  href={`#${tab.id}`}
                  role="tab"
                  id={`tabname-${tab.id}`}
                  aria-selected={current}
                  aria-controls={`tab-${tab.id}`}
                  tabIndex={current ? 0 : -1}
                  data-tab={tab.id}
                  onClick={(event) => {
                    event.preventDefault();
                    choose(tab.id);
                  }}
                  className={`flex h-11 shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 text-[14px] outline-none transition-colors focus-visible:text-oa-primary ${
                    current ? "border-oa-fg font-semibold text-oa-fg dark:border-oa-primary" : "border-transparent font-normal text-oa-muted-fg hover:text-oa-fg"
                  }`}
                >
                  {tab.label}
                  {tab.mark ?? null}
                </a>
              );
            })}
          </div>
          <EdgeButton side="left" show={edges.left} strip={strip} />
          <EdgeButton side="right" show={edges.right} strip={strip} />
        </nav>
        <div id={`tab-${FIRST}`} role="tabpanel" aria-labelledby={`tabname-${FIRST}`} hidden={active !== FIRST}>
          {overview}
        </div>
        {rest}
      </div>
    </TabsContext.Provider>
  );
}

/**
 * An arrow over the end of the strip that has more tabs past it, so a cut-off name reads as "there is more", not as a
 * fault. For a pointer only: the arrow keys already walk the tabs.
 */
function EdgeButton({ side, show, strip }: { side: "left" | "right"; show: boolean; strip: React.RefObject<HTMLDivElement | null> }) {
  if (!show) return null;
  const left = side === "left";
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-hidden="true"
      onClick={() => strip.current?.scrollBy({ left: (left ? -0.7 : 0.7) * strip.current.clientWidth, behavior: "smooth" })}
      className={`absolute inset-y-0 grid w-11 items-center text-oa-fg ${left ? "left-0 justify-items-start" : "right-0 justify-items-end"}`}
      style={{ background: `linear-gradient(to ${left ? "left" : "right"}, transparent, var(--oa-page) 45%)` }}
    >
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="size-[18px]">
        <path d={left ? "m15 5-7 7 7 7" : "m9 5 7 7-7 7"} />
      </svg>
    </button>
  );
}

/** Shown only while the overview is the open tab: the parts of it that sit under the streamed sections. */
export function OverviewOnly({ children }: { children: React.ReactNode }) {
  const state = React.useContext(TabsContext);
  return <div hidden={state ? state.active !== FIRST : false}>{children}</div>;
}

/**
 * The sections behind the tabs. Only the overview's own section is in the page as sent. The rest are drawn here, from
 * data the page already holds: the one picked at once, and the others one by one while the browser is idle, so each is
 * in the page (hidden) soon after load and a tap shows it with no wait. Sending them all as markup was most of every
 * stock page's weight.
 */
export function SectionPanels({ tabs, sections, renderPanel }: { tabs: ReportTab[]; sections: string[]; renderPanel: (id: string) => React.ReactNode }) {
  const state = React.useContext(TabsContext);
  const active = state?.active ?? FIRST;
  const setTabs = state?.setTabs;
  const [drawn, setDrawn] = React.useState<ReadonlySet<string>>(() => new Set([FIRST]));
  const key = sections.join(",");
  const names = tabs.map((tab) => tab.id).join(",");

  React.useEffect(() => {
    setTabs?.(tabs);
    // The list is the same for the life of the page; `names` is what can differ from the strip's first guess.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [names, setTabs]);

  // The chosen tab is drawn on the render that shows it (below), then kept.
  React.useEffect(() => {
    setDrawn((current) => (current.has(active) ? current : new Set(current).add(active)));
  }, [active]);

  // The others, one per idle moment, so drawing them never holds up a tap or a scroll.
  const missing = sections.some((id) => !drawn.has(id));
  React.useEffect(() => {
    if (!missing) return;
    const known = key.split(",");
    const drawOne = () =>
      setDrawn((current) => {
        const id = known.find((candidate) => !current.has(candidate));
        return id ? new Set(current).add(id) : current;
      });
    if (typeof window.requestIdleCallback === "function") {
      const handle = window.requestIdleCallback(drawOne, { timeout: 4000 });
      return () => window.cancelIdleCallback(handle);
    }
    const handle = window.setTimeout(drawOne, 400);
    return () => window.clearTimeout(handle);
  }, [drawn, missing, key]);

  return (
    <>
      {sections.map((id) => (
        <div
          key={id}
          // The overview's panel is the top of the page (ReportTabs); its deeper section follows it under the same tab.
          {...(id === FIRST ? {} : { id: `tab-${id}`, role: "tabpanel", "aria-labelledby": `tabname-${id}` })}
          hidden={id !== active}
          className={id === FIRST ? "mt-6 border-t border-oa-border pt-5" : "pt-6"}
        >
          {drawn.has(id) || id === active ? renderPanel(id) : null}
        </div>
      ))}
    </>
  );
}
