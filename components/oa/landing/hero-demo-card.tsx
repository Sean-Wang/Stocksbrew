"use client";

import Link from "next/link";
import { useEffect, useId, useRef, useState } from "react";

import { NavIcon } from "@/components/oa/nav-icon";
import { SIDEBAR_EXPLORE, SIDEBAR_PLACES, type NavItem } from "@/components/oa/nav-items";
import { StockLogo } from "@/components/stock-logo";
import { StocksbrewLogo } from "@/components/stocksbrew-logo";
import { periodChange, sparkGeometry, type HeroDemoStock, type QuoteNote } from "@/lib/landing-hero-demo";
import { CALL_PLAIN } from "@/lib/plain-copy";

import { CallPill } from "./call-pill";

/**
 * The demo itself (components/oa/landing/hero-demo.tsx loads it): the app's own stock report, drawn as a window under
 * the centred hero. From lg the app's sidebar sits on the left with Research lit, and its watchlist is how you flip
 * between today's stand-outs; below lg the same stocks are a row of tabs. Every stock's data is already here, so a
 * flip is instant.
 */

export type DemoFact = { label: string; value: string };

export type DemoStock = HeroDemoStock & {
  /** The time the chart covers: "3 months to Dec 16", or "Nov 20 to Dec 16" for a shorter history. */
  span: string;
  /** Five evenly spaced days under the chart ("Sep 16"), the last one the line's own last day. */
  marks: string[];
  /** The report's key facts we hold for it, in pairs; empty when there are fewer than two. */
  facts: DemoFact[];
};

const HEADING = "text-[18px] font-semibold leading-6 tracking-[-0.035em] text-oa-fg";
const FOCUS = "outline-none focus-visible:ring-2 focus-visible:ring-[color-mix(in_srgb,var(--oa-ring)_60%,transparent)]";

function signedPct(pct: number, digits = 2): string {
  const shown = Number(pct.toFixed(digits));
  return `${shown > 0 ? "+" : shown < 0 ? "−" : ""}${Math.abs(shown).toFixed(digits)}%`;
}

const tone = (pct: number | null) => (pct == null || Math.abs(pct) < 0.005 ? "text-oa-muted-fg" : pct > 0 ? "text-signal-bullish" : "text-signal-bearish");

function fmtPrice(value: number): string {
  return `$${value.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function fmtWhole(value: number): string {
  return `$${value >= 100 ? Math.round(value).toLocaleString("en-US") : value.toFixed(2)}`;
}

/** Round prices inside the chart's own range, three to five of them. */
function axisTicks(low: number, high: number): number[] {
  const raw = (high - low) / 4;
  if (!(raw > 0)) return [];
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const norm = raw / magnitude;
  const step = (norm > 5 ? 10 : norm > 2.5 ? 5 : norm > 2 ? 2.5 : norm > 1 ? 2 : 1) * magnitude;
  const ticks: number[] = [];
  for (let value = Math.ceil(low / step) * step; value <= high + step * 1e-6; value += step) ticks.push(Number(value.toPrecision(10)));
  return ticks;
}

/** An axis price without needless cents: "$350", "$12.50". */
function axisPrice(value: number): string {
  return `$${Number.isInteger(value) ? value.toLocaleString("en-US") : value.toFixed(2)}`;
}

/**
 * The closes as the report draws them: dashed gridlines with their prices on the right, the line over a
 * soft fill, a dot on the last price and, when it is near, the call's own level as a longer dashed line.
 */
function DemoChart({ ticker, closes, span, marks, level, change }: { ticker: string; closes: number[]; span: string; marks: string[]; level: number | null; change: number | null }) {
  const fill = `demo-fill-${useId().replace(/:/g, "")}`;
  const { points, levelY } = sparkGeometry(closes, level);
  if (!points) return null;
  // The same scale sparkGeometry draws on: the closes, stretched to the level when it is shown.
  const shown = levelY != null && level != null ? [...closes, level] : closes;
  const low = Math.min(...shown);
  const high = Math.max(...shown);
  const at = (value: number) => ((37 - ((value - low) / (high - low || 1)) * 34) / 40) * 100;
  const last = closes[closes.length - 1]!;
  const color = change == null || change >= 0 ? "var(--oa-line-up)" : "var(--oa-line-down)";
  // A gridline that would sit under the level's own label or line gives way to it.
  const ticks = axisTicks(low, high).filter((tick) => level == null || levelY == null || Math.abs(at(tick) - at(level)) > 9);
  return (
    <figure className="m-0 min-w-0">
      <div
        role="img"
        aria-label={`${ticker}, ${span}: from ${fmtPrice(closes[0]!)} to ${fmtPrice(last)}, between ${fmtPrice(Math.min(...closes))} and ${fmtPrice(Math.max(...closes))}`}
        className="relative h-[180px] sm:h-[220px] lg:h-[248px]"
      >
        <div className="absolute inset-y-0 left-0 right-12">
          {ticks.map((tick) => (
            <span key={tick} aria-hidden="true" className="absolute inset-x-0 border-t border-dashed border-oa-border" style={{ top: `${at(tick)}%` }} />
          ))}
          <svg viewBox="0 0 100 40" preserveAspectRatio="none" aria-hidden="true" className="absolute inset-0 size-full overflow-visible" fill="none">
            <defs>
              <linearGradient id={fill} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor={color} stopOpacity={0.2} />
                <stop offset="1" stopColor={color} stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <polygon points={`0,40 ${points} 100,40`} fill={`url(#${fill})`} />
            {levelY != null ? <line x1="0" x2="100" y1={levelY} y2={levelY} stroke="var(--oa-muted-fg)" strokeWidth="1.25" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" /> : null}
            <polyline points={points} stroke={color} strokeWidth="2.25" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
          </svg>
          <span
            aria-hidden="true"
            className="absolute left-full size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full"
            style={{ top: `${at(last)}%`, background: color, boxShadow: `0 0 0 4px color-mix(in srgb, ${color} 22%, transparent)` }}
          />
        </div>
        {ticks.map((tick) => (
          <span key={tick} aria-hidden="true" className="oa-type-fixed absolute right-0 -translate-y-1/2 text-[12px] leading-4 tabular-nums text-oa-muted-fg" style={{ top: `${at(tick)}%` }}>
            {axisPrice(tick)}
          </span>
        ))}
        {levelY != null && level != null ? (
          <span aria-hidden="true" className="oa-type-fixed absolute right-0 -translate-y-1/2 bg-oa-page text-[12px] font-semibold leading-4 tabular-nums text-oa-fg" style={{ top: `${at(level)}%` }}>
            {fmtWhole(level)}
          </span>
        ) : null}
      </div>
      {marks.length ? (
        <div aria-hidden="true" className="oa-type-fixed mr-12 mt-3 flex justify-between text-[12px] leading-4 tabular-nums text-oa-muted-fg">
          {marks.map((mark, index) => (
            <span key={`${index}-${mark}`} className={index % 2 ? "max-[430px]:hidden" : undefined}>
              {mark}
            </span>
          ))}
        </div>
      ) : null}
    </figure>
  );
}

/**
 * The stocks to flip between. `row` is a line of tabs (below lg), `rail` is the app sidebar's watchlist (from lg);
 * CSS shows one of them, and the hidden one is out of the tab order with it.
 */
function StockTabs({ stocks, index, onPick, panelId, shape }: { stocks: DemoStock[]; index: number; onPick: (index: number) => void; panelId: string; shape: "row" | "rail" }) {
  const refs = useRef<Array<HTMLButtonElement | null>>([]);
  const rail = shape === "rail";
  const go = (next: number) => {
    const wrapped = (next + stocks.length) % stocks.length;
    onPick(wrapped);
    refs.current[wrapped]?.focus();
  };
  return (
    <div
      role="tablist"
      aria-label="Stocks"
      aria-orientation={rail ? "vertical" : "horizontal"}
      className={rail ? "flex flex-col gap-0.5" : `grid gap-1.5 ${stocks.length === 2 ? "grid-cols-2" : "grid-cols-3"} sm:flex`}
    >
      {stocks.map((item, i) => {
        const selected = i === index;
        return (
          <button
            key={item.ticker}
            ref={(node) => {
              refs.current[i] = node;
            }}
            type="button"
            role="tab"
            aria-selected={selected}
            aria-controls={panelId}
            tabIndex={selected ? 0 : -1}
            onClick={() => onPick(i)}
            onKeyDown={(event) => {
              const step = event.key === (rail ? "ArrowDown" : "ArrowRight") ? 1 : event.key === (rail ? "ArrowUp" : "ArrowLeft") ? -1 : 0;
              const next = step ? i + step : event.key === "Home" ? 0 : event.key === "End" ? stocks.length - 1 : null;
              if (next === null) return;
              event.preventDefault();
              go(next);
            }}
            className={`${FOCUS} min-w-0 rounded-lg transition-colors ${
              rail
                ? `flex h-9 items-center gap-2.5 px-2.5 text-left ${selected ? "bg-oa-raised shadow-[0_0_0_1px_var(--oa-border)]" : "hover:bg-oa-accent"}`
                : `inline-flex h-10 items-center justify-center gap-1.5 px-2 ${selected ? "bg-oa-secondary" : "hover:bg-oa-accent"}`
            }`}
          >
            <StockLogo ticker={item.ticker} size={22} eager />
            <span className="oa-mono truncate text-[13px] font-semibold text-oa-fg">{item.ticker}</span>
            {/* In the row, not on the open tab: its move is said under the price (owner rule 1). The sidebar lists them all, as the app's does. */}
            {item.dayPct != null && (rail || !selected) ? (
              <span className={`oa-mono text-[12px] font-medium tabular-nums ${rail ? "ml-auto" : "hidden min-[430px]:inline"} ${tone(item.dayPct)}`}>{signedPct(item.dayPct)}</span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

export function HeroDemoCard({ stocks, notes }: { stocks: DemoStock[]; notes: QuoteNote[] }) {
  const [index, setIndex] = useState(0);
  // The dot stops by itself once the first of the prices is no longer live, for a page left open.
  const liveFor = Math.min(...notes.filter((note) => note.liveMs > 0).map((note) => note.liveMs));
  const [expired, setExpired] = useState(false);
  useEffect(() => {
    setExpired(false);
    if (!Number.isFinite(liveFor)) return;
    const timer = window.setTimeout(() => setExpired(true), liveFor);
    return () => window.clearTimeout(timer);
  }, [liveFor]);
  const panelId = `${useId()}-panel`;
  const stock = stocks[index] ?? stocks[0];
  if (!stock) return null;

  const top = stocks.reduce((most, item) => Math.max(most, Math.abs(item.dayPct ?? 0)), 0);
  const note = notes[index] ?? notes[0];
  const stamp = note?.stamp ?? "";
  const live = !expired && (note?.liveMs ?? 0) > 0;
  // "Stood out" only when something did; a quiet day still shows the stocks, without the claim.
  // "Today" only when the price is from today's session: before the bell it is still yesterday's.
  const today = note?.isToday ?? false;
  const title = top >= 1.5 ? (today ? "What stood out today" : "What stood out") : today ? "Our calls today" : "Our calls";
  // The move's own day: "Today", "Yesterday", "Monday".
  const moveDay = note?.day ?? "";
  const change = periodChange(stock.closes);
  const several = stocks.length > 1;
  const charted = stock.closes.length > 1;
  const href = `/stock/${encodeURIComponent(stock.ticker)}`;

  return (
    <figure className="w-full">
      <WindowFrame watch={several ? <StockTabs shape="rail" stocks={stocks} index={index} onPick={setIndex} panelId={panelId} /> : null}>
        {/* The window's top bar: what this screen is and when its prices are from. Below lg the stock tabs sit under it. */}
        <div className="flex flex-col gap-2.5 border-b border-oa-border px-4 py-3 sm:px-6 lg:h-14 lg:flex-row lg:items-center lg:px-8 lg:py-0">
          <div className="flex min-w-0 flex-1 items-center justify-between gap-3">
            <p className="flex min-w-0 items-center gap-2 text-[14px] font-medium text-oa-fg">
              <span className="relative flex size-2 shrink-0" aria-hidden="true">
                {live ? <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-oa-line-up opacity-60 motion-reduce:hidden" /> : null}
                <span className={`relative inline-flex size-2 rounded-full ${live ? "bg-oa-line-up" : "bg-oa-border-strong"}`} />
              </span>
              {title}
            </p>
            {stamp ? <p className="shrink-0 text-[13px] tabular-nums text-oa-muted-fg">{stamp}</p> : null}
          </div>
          {several ? (
            <div className="lg:hidden">
              <StockTabs shape="row" stocks={stocks} index={index} onPick={setIndex} panelId={panelId} />
            </div>
          ) : null}
        </div>

        <div
          role={several ? "tabpanel" : undefined}
          id={panelId}
          aria-label={several ? `${stock.name}, ${stock.ticker}` : undefined}
          // A phone reads down: the stock, its price and chart, the call, the button. From sm the button moves up beside
          // the name, and from lg the call and the facts sit beside the chart.
          className="grid gap-x-10 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:p-6 lg:grid-cols-[minmax(0,1fr)_17.5rem] lg:gap-x-0 lg:px-8 lg:py-7"
        >
          <Link prefetch={false} href={href} className={`${FOCUS} flex w-fit min-w-0 max-w-full items-center gap-3.5 rounded-lg`}>
            <StockLogo ticker={stock.ticker} size={48} eager />
            <span className="min-w-0">
              <span className="line-clamp-2 block text-balance text-[24px] font-semibold leading-7 tracking-[-0.045em] text-oa-fg sm:text-[28px] sm:leading-8">{stock.name}</span>
              <span className="oa-mono block text-[13px] leading-5 text-oa-muted-fg">{stock.ticker}</span>
            </span>
          </Link>

          <div className={`mt-5 min-w-0 border-t border-oa-border pt-5 sm:col-span-2 lg:mt-6 lg:pt-6 ${charted ? "lg:col-span-1 lg:pr-9" : "lg:col-span-1"}`}>
            {/* The price leads and the day's move follows it. The chart's own change sits apart over the chart's end, in
                neutral ink: the line already carries its colour, and two coloured moves side by side read as one muddle. */}
            <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
              <div className="min-w-0">
                <p className="oa-figure text-[38px] leading-[1.12] text-oa-fg sm:text-[44px]">{fmtPrice(stock.price)}</p>
                {stock.dayPct != null ? (
                  <p className="mt-1 text-[16px] leading-6">
                    <span className={`font-semibold tabular-nums ${tone(stock.dayPct)}`}>{signedPct(stock.dayPct)}</span>
                    {moveDay ? <span className="text-[14px] text-oa-muted-fg"> {moveDay}</span> : null}
                  </p>
                ) : null}
              </div>
              {change != null && charted ? (
                <p className="ml-auto text-right text-[13px] leading-[18px] text-oa-muted-fg">
                  <span className="block font-medium tabular-nums text-oa-fg">{signedPct(change)}</span> {stock.span}
                </p>
              ) : null}
            </div>
            {charted ? (
              <div className="mt-4">
                <DemoChart ticker={stock.ticker} closes={stock.closes} span={stock.span} marks={stock.marks} level={stock.level?.price ?? null} change={change} />
              </div>
            ) : null}
          </div>

          <div className="mt-6 min-w-0 border-t border-oa-border pt-5 sm:col-span-2 lg:col-span-1 lg:pt-6">
            <div className="h-full lg:border-l lg:border-oa-border lg:pl-8">
              <div className="flex items-center justify-between gap-3">
                <h2 className={HEADING}>Our call</h2>
                <CallPill word={CALL_PLAIN[stock.call]} />
              </div>
              {/* The reason's lines are kept for every stock, so flipping never makes the window jump. */}
              <p className="mt-3 line-clamp-4 min-h-[48px] text-pretty text-[15px] leading-6 text-oa-fg lg:min-h-[72px]">{stock.why}</p>
              <p className="mt-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[14px] leading-5">
                {stock.level ? (
                  <span className="text-oa-muted-fg">
                    {stock.level.label} <span className="font-medium tabular-nums text-oa-fg">{fmtWhole(stock.level.price)}</span>
                  </span>
                ) : null}
                <Link prefetch={false} href={href} className="rounded-sm font-medium text-oa-primary outline-none hover:underline focus-visible:underline">
                  Our full view
                </Link>
              </p>
              {stock.facts.length ? (
                <div className="mt-5 border-t border-oa-border pt-5">
                  <h2 className={HEADING}>Key facts</h2>
                  <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-4 sm:max-lg:grid-cols-4">
                    {stock.facts.map((fact) => (
                      <div key={fact.label} className="min-w-0">
                        <dt className="text-[13px] leading-[19px] text-oa-muted-fg">{fact.label}</dt>
                        <dd className="oa-figure mt-0.5 text-[18px] leading-[1.4] text-oa-fg">{fact.value}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              ) : null}
            </div>
          </div>

          <Link
            prefetch={false}
            href={`/agents?watch=${encodeURIComponent(stock.ticker)}`}
            data-track="landing_cta_clicked"
            data-track-surface="hero_watch"
            className={`${FOCUS} mt-6 inline-flex h-11 items-center justify-center rounded-lg bg-oa-action px-5 text-[15px] font-medium text-oa-action-fg transition-opacity hover:opacity-90 sm:col-start-2 sm:row-start-1 sm:mt-0 sm:self-center sm:justify-self-end`}
          >
            Watch {stock.ticker} for me
          </Link>
        </div>
      </WindowFrame>
    </figure>
  );
}

function SideRow({ item, lit = false }: { item: NavItem; lit?: boolean }) {
  return (
    <span
      className={`flex h-[34px] items-center gap-2.5 rounded-lg px-2.5 text-[13.5px] ${lit ? "bg-oa-raised font-semibold text-oa-fg shadow-[0_0_0_1px_var(--oa-border)]" : "text-oa-muted-fg"}`}
    >
      <NavIcon name={item.icon} className={`size-[17px] shrink-0 ${lit ? "text-oa-primary" : ""}`} />
      {item.label}
    </span>
  );
}

/**
 * The app window around the demo: one hairline frame and, from lg, the app's sidebar, drawn from the real places
 * (components/oa/nav-items.ts) with Research lit, since the screen is a stock's report. The places are a picture of
 * the app, so they are hidden from screen readers and not clickable; the header above has the real links. The
 * watchlist under them (`watch`) is real: it flips the stock.
 */
export function WindowFrame({ watch = null, children }: { watch?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex overflow-hidden rounded-2xl border border-oa-border-strong bg-oa-page text-left shadow-[0_32px_80px_-48px_rgba(20,25,30,0.45)] dark:shadow-none">
      <div className="hidden w-[13.25rem] shrink-0 flex-col border-r border-oa-border bg-oa-side p-3 lg:flex">
        <div aria-hidden="true" className="flex flex-col gap-0.5">
          <span className="mb-2 flex h-10 items-center px-2.5">
            <StocksbrewLogo markSize={19} wordmarkClassName="text-[15.5px] font-semibold tracking-[-0.035em]" />
          </span>
          {SIDEBAR_PLACES.map((place) => (
            <SideRow key={place.href} item={place} lit={place.label === "Research"} />
          ))}
          <span className="px-2.5 pb-1 pt-4 text-[12.5px] font-medium leading-5 text-oa-muted-fg">Explore</span>
          {SIDEBAR_EXPLORE.map((place) => (
            <SideRow key={place.href} item={place} />
          ))}
        </div>
        {watch ? (
          <div className="mt-4">
            <p className="select-none px-2.5 pb-1 text-[12.5px] font-medium leading-5 text-oa-muted-fg">Watchlist</p>
            {watch}
          </div>
        ) : null}
      </div>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}
