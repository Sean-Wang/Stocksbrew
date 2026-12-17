import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";

import type { BasketAgent, BasketDecision, BasketRun } from "@/lib/basket-agent/model";

import { BasketList } from "./basket-list";

// The component relies on the automatic JSX runtime; vitest compiles to React.createElement.
(globalThis as { React?: typeof React }).React = React;

const TODAY = "2026-12-17";

const basket = (id: string) => ({ id, name: `Basket ${id}`, enabled: true, source: { kind: "own" }, lines: [{ ticker: "AAA" }] }) as unknown as BasketAgent;
const run = (id: string, day: string, decision: BasketDecision = "nothing", ranAt = `${day}T21:30:00.000Z`) =>
  ({ basket_id: id, day, decision, ran_at: ranAt, statuses: [], changes: [], missing: [] }) as unknown as BasketRun;

/** The list's words, tags dropped. */
const said = (runs: BasketRun[], ids: string[]) =>
  renderToStaticMarkup(<BasketList baskets={ids.map(basket)} runs={runs} today={TODAY} />)
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ");

describe("when the idea baskets were checked", () => {
  it("says a shared day once, in the heading", () => {
    const text = said([run("a", TODAY), run("b", TODAY)], ["a", "b"]);
    expect(text.match(/checked today/gi)).toEqual(["Checked today"]);
  });

  it("never calls a failed run checked: it says when it was tried", () => {
    const text = said([run("a", TODAY, "could_not_check")], ["a"]);
    expect(text).toContain("tried today");
    expect(text).toContain("Couldn't check".replace("'", "&#x27;"));
    expect(text).not.toMatch(/checked/i);
  });

  it("dates a failed run by when it ran, not by the market day it was for", () => {
    expect(said([run("a", "2026-12-16", "could_not_check", "2026-12-17T14:00:00.000Z")], ["a"])).toContain("tried today");
  });

  it("leaves a failed run out of the shared day", () => {
    const two = said([run("a", TODAY), run("b", TODAY, "could_not_check")], ["a", "b"]);
    expect(two).not.toContain("Checked today");
    expect(two).toContain("checked today");
    expect(two).toContain("tried today");

    const three = said([run("a", "2026-12-16"), run("b", "2026-12-16"), run("c", TODAY, "could_not_check")], ["a", "b", "c"]);
    expect(three.match(/checked yesterday/gi)).toEqual(["Checked yesterday"]);
    expect(three).toContain("tried today");
  });
});
