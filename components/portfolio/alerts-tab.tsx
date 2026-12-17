"use client";

import { CALL_PLAIN } from "@/lib/plain-copy";
import { callWord } from "@/lib/stock-chart";
import Link from "next/link";
import { useState } from "react";

import { callText } from "@/components/oa/kit/cells";
import { MarkSlot } from "@/components/oa/kit/tone";
import { CARD, EmptyNote, FOCUS, NUM, Pct, SectionTitle } from "@/components/portfolio/parts";
import { PreferenceToggle } from "@/components/preference-toggle";
import { StockLogo } from "@/components/stock-logo";
import { WholeRows } from "@/components/wire/whole-rows";
import { groupAlerts } from "@/lib/alert-distance";
import { createStockAlert, deleteStockAlert } from "@/lib/create-alert";
import { limitFor, lockCopy } from "@/lib/entitlements";
import { dayWords, daysFromToday } from "@/lib/day-words";
import { fmtDay, fmtMoney, type PortfolioPosition } from "@/lib/portfolio-shared";

export type PortfolioAlert = {
  id: string;
  ticker: string;
  instrument_id: string;
  kind: string;
  condition: "above" | "below" | null;
  target_price: number | null;
  created_at: string | null;
  note: string | null;
  /** The alert is kept but does not fire (lib/stock-alerts.ts syncAlertPauses). */
  paused?: boolean;
  /** Why: its stock left the person's list, or it came back with every Free price-alert slot taken. */
  pausedReason?: "removed" | "plan_limit";
};

/** Which alerts the server sent, and whether each is paused: a change means a fresher server render. */
export function alertsSignature(alerts: readonly PortfolioAlert[]): string {
  return alerts.map((alert) => `${alert.id}:${alert.paused ? alert.pausedReason ?? "p" : ""}`).join(",");
}

/** What a paused alert says instead of its distance. */
function pausedWords(alert: PortfolioAlert): string {
  return alert.pausedReason === "plan_limit" ? `paused: ${lockCopy("price_alerts").title}` : "paused, not in your stocks";
}

export type PortfolioSignal = { ticker: string; title: string; body: string; tone: "bull" | "bear" | "neutral" };

const KIND_LABEL: Record<string, string> = {
  earnings_24h: "Email the day before earnings",
  brief_ready: "Email when the research is ready",
  directive_change: "Email when our call changes",
  anomaly: "Email on an unusual move",
  rsi_extreme: "Email when RSI hits an extreme",
  news_velocity: "Email when news volume jumps",
};

/** "today", "yesterday", "Monday", else the date. A page left open past midnight still says "today", not "tomorrow". */
function setWords(createdAt: string, today: string | undefined): string {
  const gap = today ? daysFromToday(createdAt, today) : null;
  if (gap !== null && gap > 0) return "today";
  return dayWords(createdAt, today) || fmtDay(createdAt);
}

function describe(alert: PortfolioAlert): string {
  if (alert.kind === "price_threshold" && alert.target_price !== null && alert.condition) {
    return `Price ${alert.condition} ${fmtMoney(alert.target_price)}`;
  }
  return KIND_LABEL[alert.kind] ?? alert.kind.replace(/_/g, " ");
}

function plainCallWord(stance: string | null | undefined): string {
  const call = callWord(stance);
  return call ? CALL_PLAIN[call] : String(stance ?? "");
}

export function AlertsTab({
  alerts: initialAlerts,
  signals,
  positions,
  isSubscribed,
  emailPrefs,
  example,
  today,
}: {
  alerts: PortfolioAlert[];
  signals: PortfolioSignal[];
  /** Holdings and watched names, for the "in its zone" list and the new-alert form. */
  positions: PortfolioPosition[];
  isSubscribed: boolean;
  emailPrefs: { alerts: boolean; digest: boolean } | null;
  example: boolean;
  /** New York day, so "set today" and "set Monday" read the same on the server and in the browser. */
  today?: string;
}) {
  const [alerts, setAlerts] = useState(initialAlerts);
  // A new server render (router.refresh() after an alert set from a stock page, Ask or another tab) brings a new list:
  // take it, rather than keep the one this tab started with. Edits made here already match it after their own save.
  const [seen, setSeen] = useState(() => alertsSignature(initialAlerts));
  const incoming = alertsSignature(initialAlerts);
  if (incoming !== seen) {
    setSeen(incoming);
    setAlerts(initialAlerts);
  }
  const [removing, setRemoving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ id: positions[0]?.instrument_id ?? "", condition: "below" as "below" | "above", price: "" });
  const [creating, setCreating] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const priceById = new Map(positions.map((position) => [position.instrument_id, position.price]));
  // Free keeps a few price alerts (lib/entitlements.ts: price_alerts); the server enforces it, this only says it.
  const priceLimit = limitFor("price_alerts", isSubscribed ? "pro" : "free");
  // A paused alert does not fire, so it does not take one of Free's price-alert slots (lib/stock-alerts.ts).
  const priceUsed = alerts.filter((alert) => alert.kind === "price_threshold" && !alert.paused).length;
  const inZone = positions.filter((position) => position.needsAttention && position.stance);
  // One row per stock, newest first: the stocks by their most recently set alert, and within a stock its newest alert.
  const groups = groupAlerts(alerts, (alert) => priceById.get(alert.instrument_id));

  if (example) {
    return (
      <div className={CARD}>
        <EmptyNote title="Alerts live with your own portfolio">
          Set a price level on any stock, get an email the day before it reports, and get told when our call on it
          changes. Sign in and add a stock to set one.
        </EmptyNote>
      </div>
    );
  }

  async function remove(alert: PortfolioAlert) {
    setRemoving(alert.id);
    setError(null);
    const result = await deleteStockAlert(alert.id);
    setRemoving(null);
    if (result.ok) setAlerts((current) => current.filter((item) => item.id !== alert.id));
    else setError(result.error);
  }

  async function create(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setNotice(null);
    const position = positions.find((item) => item.instrument_id === form.id);
    const target = Number(form.price.replace(/[$,\s]/g, ""));
    if (!position) return setError("Pick a stock.");
    if (!Number.isFinite(target) || target <= 0) return setError("Enter a price above zero.");
    setCreating(true);
    const result = await createStockAlert({
      instrument_id: position.instrument_id,
      ticker: position.ticker,
      kind: "price_threshold",
      condition: form.condition,
      target_price: target,
    });
    setCreating(false);
    if (!result.ok) return setError(result.error);
    if (result.alreadyExists) return setNotice("You already have that alert.");
    // Setting an alert that was paused (its stock left the list) turns that same alert back on.
    if (result.alertId && alerts.some((item) => item.id === result.alertId)) {
      setAlerts((current) => current.map((item) => (item.id === result.alertId ? { ...item, paused: false, pausedReason: undefined } : item)));
      setForm((current) => ({ ...current, price: "" }));
      return setNotice(`Alert back on. We email you when ${position.ticker} trades ${form.condition} ${fmtMoney(target)}.`);
    }
    setAlerts((current) => [
      {
        id: result.alertId ?? `new-${Date.now()}`,
        ticker: position.ticker,
        instrument_id: position.instrument_id,
        kind: "price_threshold",
        condition: form.condition,
        target_price: target,
        created_at: new Date().toISOString(),
        note: null,
      },
      ...current,
    ]);
    setForm((current) => ({ ...current, price: "" }));
    setNotice(`Alert set. We email you when ${position.ticker} trades ${form.condition} ${fmtMoney(target)}.`);
  }

  const pausedCount = alerts.filter((alert) => alert.paused).length;
  const field = `h-10 rounded-lg border border-oa-border-strong bg-oa-card px-2.5 text-[14px] text-oa-fg ${FOCUS}`;

  return (
    <div className="flex flex-col gap-4">
      <section className={CARD} aria-label="Your alerts">
        <SectionTitle aside={pausedCount > 0 ? `${alerts.length - pausedCount} active, ${pausedCount} paused` : `${alerts.length} active`}>
          Your alerts
        </SectionTitle>
        {alerts.length === 0 ? (
          <EmptyNote title="No alerts set">
            {isSubscribed
              ? "Add a price level below, or set earnings and call-change alerts from any stock page."
              : `Free keeps ${priceLimit} price alerts: an email when a price you set is crossed. Earnings and call-change alerts are part of Pro.`}
          </EmptyNote>
        ) : (
          // About eight stocks show; the rest scroll inside with no scrollbar, the title above stays put, and the page
          // takes the scroll back at the end (owner rule 5).
          <WholeRows rem={26} className="scrollbar-hide max-h-[26rem] overflow-y-auto">
            <ul className="divide-y divide-oa-border">
              {groups.map((group) => (
                <li key={group.ticker} data-row className="grid grid-cols-[5.25rem_minmax(0,1fr)] gap-x-2 px-4 py-1 hover:bg-oa-accent sm:grid-cols-[6.5rem_minmax(0,1fr)] sm:gap-x-3">
                  <Link
                    href={`/stock/${group.ticker}`}
                    className="oa-mono inline-flex min-h-11 items-center gap-2 self-start text-[14px] font-semibold text-oa-fg hover:underline"
                  >
                    <StockLogo ticker={group.ticker} size={24} />
                    {group.ticker}
                  </Link>
                  {(() => {
                    // When every alert on the stock is paused for the same reason, it is said once, beside the ticker
                    // (owner rule 1: nothing repeated per row); the rows then show just their alert.
                    const words = group.alerts.map(({ alert }) => (alert.paused ? pausedWords(alert) : null));
                    const shared = words[0] && words.every((word) => word === words[0]) ? words[0] : null;
                    return (
                  <div className="min-w-0">
                  {shared ? (
                    <p className="flex min-h-11 items-center text-[13px] leading-4 text-oa-muted-fg">{shared}</p>
                  ) : null}
                  <ul className={`min-w-0 ${shared ? "-mt-2" : ""}`}>
                    {group.alerts.map(({ alert, distance }) => {
                      const price = priceById.get(alert.instrument_id) ?? null;
                      const rowPaused = alert.paused && !shared;
                      return (
                        <li key={alert.id} className="group grid min-h-11 grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 py-1.5 sm:grid-cols-[minmax(0,1fr)_auto_auto]">
                          <div className="min-w-0">
                            {/* Wraps on a phone rather than cutting "Email the day before earnings" short. */}
                            <p className={`text-[15px] font-semibold leading-5 sm:truncate ${alert.paused ? "text-oa-muted-fg" : "text-oa-fg"}`}>{describe(alert)}</p>
                            {/* How close it is comes first, the price it is measured from after it. When it was set
                                waits at the end of the row on a wide screen. */}
                            <p className="mt-0.5 text-[13px] leading-[18px] tabular-nums text-oa-muted-fg empty:hidden">
                              {rowPaused ? (
                                // A stock removed from the list keeps its alerts, but they wait until it is added back.
                                <span className="text-oa-fg">{pausedWords(alert)}</span>
                              ) : !alert.paused && distance && price ? (
                                distance.met ? (
                                  // The condition is already true: say so, not a distance to a level it has passed.
                                  <>
                                    <span className="font-medium text-oa-primary">already {distance.condition}</span>, now {fmtMoney(price)}
                                  </>
                                ) : (
                                  <>
                                    <span className="font-medium text-oa-fg">
                                      <Pct value={distance.pct} digits={1} className="!text-oa-fg" /> away
                                    </span>
                                    , now {fmtMoney(price)}
                                  </>
                                )
                              ) : null}
                              {alert.created_at ? (
                                <span className="sm:hidden">
                                  {rowPaused || (!alert.paused && distance && price) ? " · " : null}
                                  set {setWords(alert.created_at, today)}
                                </span>
                              ) : null}
                            </p>
                          </div>
                          {alert.created_at ? <span className="text-[13px] leading-5 text-oa-muted-fg max-sm:hidden">set {setWords(alert.created_at, today)}</span> : <span className="max-sm:hidden" />}
                          <button
                            type="button"
                            onClick={() => void remove(alert)}
                            disabled={removing === alert.id}
                            aria-label={`Remove the ${alert.ticker} alert: ${describe(alert)}`}
                            // Not on every row at rest (owner rule 1): it shows on the line under the pointer, or when focused.
                            // A touch screen has no hover, so there it stays in view.
                            className={`rounded border border-oa-border px-2 py-1 text-[12px] font-medium text-oa-muted-fg hover:text-signal-bearish disabled:opacity-50 [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100 ${removing === alert.id ? "!opacity-100" : ""} ${FOCUS}`}
                          >
                            {removing === alert.id ? "Removing" : "Remove"}
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                  </div>
                    );
                  })()}
                </li>
              ))}
            </ul>
          </WholeRows>
        )}
        {positions.length > 0 ? (
          <form onSubmit={(event) => void create(event)} className="flex flex-wrap items-end gap-3 border-t border-oa-border px-4 py-4">
            <label className="flex flex-col gap-1">
              <span className="oa-caption">Stock</span>
              <select value={form.id} onChange={(event) => setForm({ ...form, id: event.target.value })} className={`${field} oa-mono`}>
                {positions.map((position) => (
                  <option key={position.instrument_id} value={position.instrument_id}>
                    {position.ticker}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="oa-caption">When price is</span>
              <select
                value={form.condition}
                onChange={(event) => setForm({ ...form, condition: event.target.value === "above" ? "above" : "below" })}
                className={field}
              >
                <option value="below">below</option>
                <option value="above">above</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="oa-caption">Price</span>
              <input
                inputMode="decimal"
                value={form.price}
                onChange={(event) => setForm({ ...form, price: event.target.value })}
                placeholder={(() => {
                  const price = priceById.get(form.id);
                  return price ? price.toFixed(2) : "0.00";
                })()}
                className={`${field} ${NUM} w-28`}
                aria-label="Alert price"
              />
            </label>
            <button
              type="submit"
              disabled={creating}
              className={`inline-flex h-10 items-center rounded-lg border border-oa-action bg-oa-action px-4 text-[14px] font-medium text-oa-action-fg hover:opacity-90 disabled:opacity-50 ${FOCUS}`}
            >
              {creating ? "Setting" : "Set price alert"}
            </button>
            {!isSubscribed && Number.isFinite(priceLimit) ? (
              <span className="oa-mono text-[11.5px] text-oa-muted-fg">
                {Math.max(0, priceLimit - priceUsed)} of {priceLimit} free price alerts left.{" "}
                <Link href="/pricing#price_alerts" className="font-sans font-medium text-oa-fg underline underline-offset-2">
                  Pro keeps more
                </Link>
              </span>
            ) : null}
          </form>
        ) : null}
        {error || notice ? (
          <p role={error ? "alert" : "status"} className={`border-t border-oa-border px-4 py-2.5 text-[12.5px] ${error ? "text-signal-bearish" : "text-oa-fg"}`}>
            {error ?? notice}
          </p>
        ) : null}
      </section>

      {/* Zones and flags are about the stocks on the list: with none, the two empty cards would say nothing. */}
      {positions.length > 0 ? (
      <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
        <section className={CARD} aria-label="Calls in their zone">
          <SectionTitle aside={`${inZone.length}`}>Price is inside our call&apos;s zone now</SectionTitle>
          {inZone.length === 0 ? (
            <EmptyNote title="Nothing is in its zone right now" />
          ) : (
            // About eight rows, the rest scroll inside on whole rows, handing the scroll back to the page (owner rule 5).
            <WholeRows rem={22} className="scrollbar-hide max-h-[22rem] overflow-y-auto">
            <ul className="divide-y divide-oa-border">
              {inZone.map((position) => (
                <li key={position.instrument_id}>
                  <Link href={`/stock/${position.ticker}`} className="grid min-h-12 grid-cols-[6.25rem_minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-1.5 hover:bg-oa-accent">
                    <span className="oa-mono inline-flex items-center gap-2 text-[14px] font-semibold text-oa-fg">
                      <StockLogo ticker={position.ticker} size={24} />
                      {position.ticker}
                    </span>
                    {/* What to do leads; the level and the price that reached it are quiet. */}
                    <span className="min-w-0">
                      <span className={`block truncate text-[15px] font-semibold leading-5 ${callText(callWord(position.stance))}`}>{plainCallWord(position.stance)}</span>
                      {position.zone ? <span className="block truncate text-[13px] leading-[18px] text-oa-muted-fg">{position.zone.label}</span> : null}
                    </span>
                    <span className={`${NUM} text-[13px] text-oa-muted-fg`}>{position.price !== null ? fmtMoney(position.price) : ""}</span>
                  </Link>
                </li>
              ))}
            </ul>
            </WholeRows>
          )}
        </section>

        <section className={CARD} aria-label="Signals on your stocks">
          <SectionTitle aside={`${signals.length}`}>Flags on your stocks</SectionTitle>
          {signals.length === 0 ? (
            <EmptyNote title="No flags on your stocks today" />
          ) : (
            // Every flag, about eight in view and the rest scrolling inside, the same height as the zone list beside it.
            <WholeRows rem={22} className="scrollbar-hide max-h-[22rem] overflow-y-auto">
            <ul className="divide-y divide-oa-border">
              {signals.map((signal, index) => (
                <li key={`${signal.ticker}-${index}`}>
                  <Link href={`/stock/${signal.ticker}`} className="grid min-h-12 grid-cols-[6.25rem_minmax(0,1fr)] items-start gap-x-3 px-4 py-2.5 hover:bg-oa-accent">
                    <span className="oa-mono inline-flex items-center gap-2 text-[14px] font-semibold leading-5 text-oa-fg">
                      <StockLogo ticker={signal.ticker} size={24} />
                      {signal.ticker}
                    </span>
                    <span className="min-w-0 text-[13px] leading-5 text-oa-fg">
                      {/* The words stay in normal ink; the mark in front says good or bad for the stock, in a fixed slot so the titles line up. */}
                      <MarkSlot tone={signal.tone === "bull" ? "up" : signal.tone === "bear" ? "down" : null} className="mr-1.5 -mt-px align-middle" />
                      <span className="font-medium">{signal.title}</span>
                      {signal.body ? <span className="text-oa-muted-fg"> {signal.body}</span> : null}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
            </WholeRows>
          )}
        </section>
      </div>
      ) : null}

      {emailPrefs ? (
        <section className={CARD} aria-label="Email preferences">
          <SectionTitle
            aside={
              <Link href="/profile" className="hover:text-oa-fg">
                Profile →
              </Link>
            }
          >
            Email
          </SectionTitle>
          <div className="divide-y divide-oa-border px-4 py-1">
            <PreferenceToggle
              field="email_alerts_enabled"
              label="Alerts"
              description="Price levels you set, earnings the next day, and flags on the stocks you track."
              initialValue={emailPrefs.alerts}
            />
            <PreferenceToggle
              field="email_digest_enabled"
              label="Market briefs"
              description="Short updates before the open, after the close, and each week."
              initialValue={emailPrefs.digest}
            />
          </div>
        </section>
      ) : null}
    </div>
  );
}
