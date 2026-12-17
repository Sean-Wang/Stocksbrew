import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

// The kit's index also carries the page shell (next/font, the signed-in header), which the report never draws.
vi.mock("@/components/oa/font", () => ({ interTight: { className: "", variable: "" } }));
vi.mock("@/components/oa/oa-site-header", () => ({ OaSiteHeader: () => null }));
vi.mock("@/components/oa/place-nav", () => ({ PageIcon: () => null, PlaceTrail: () => null }));

import type { EarningsDayReport } from "@/lib/earnings-day-shared";

import { EarningsDayReportView } from "./report-view";

// Components written for Next's automatic JSX runtime expect React in scope under vitest.
(globalThis as { React?: typeof React }).React = React;

type Eps = NonNullable<EarningsDayReport["eps"]>;

/** The two big figures, the EPS gap then the stock's move: their classes and their words. */
function figures(eps: Partial<Eps>, movePct: number) {
  const report: EarningsDayReport = {
    ticker: "AAA",
    company: "Triple A",
    event_date: "2026-12-15",
    status: "complete",
    eps: { estimate: 1, actual: 1, verdict: "beat", surprise: null, surprise_pct: null, ...eps },
    reaction: { pct: movePct, basis: "next_session", final: true },
  };
  const html = renderToStaticMarkup(<EarningsDayReportView report={report} />);
  const found = [...html.matchAll(/<p class="([^"]*text-\[30px\][^"]*)">(.*?)<\/p>/g)].map((match) => ({ className: match[1]!, text: match[2]!.replace(/<[^>]+>/g, "") }));
  expect(found).toHaveLength(2);
  return { html, gap: found[0]!, move: found[1]! };
}

describe("the earnings day's big figures", () => {
  it("gives a figure that rounds to zero no sign and no colour", () => {
    const down = figures({ verdict: "miss", surprise_pct: -0.04 }, -0.04);
    const up = figures({ verdict: "beat", surprise_pct: 0.04 }, 0.04);
    for (const { html, gap, move } of [down, up]) {
      expect(gap.text).toBe("0.0%");
      expect(move.text).toBe("0.0%next session");
      expect(gap.className + move.className).not.toContain("text-signal-");
      // Nor does the strip under it.
      expect(html).not.toMatch(/[+−]0\.0%/);
    }
  });

  it("does the same for a gap in dollars", () => {
    const { gap } = figures({ verdict: "miss", surprise: -0.004 }, 1);
    expect(gap.text).toBe("$0.00a share");
    expect(gap.className).not.toContain("text-signal-");
  });

  it("keeps the sign and colour of a figure that shows", () => {
    const { gap, move } = figures({ verdict: "beat", surprise_pct: 0.06 }, -0.06);
    expect(gap.text).toBe("+0.1%");
    expect(gap.className).toContain("text-signal-bullish");
    expect(move.text).toBe("−0.1%next session");
    expect(move.className).toContain("text-signal-bearish");
  });
});
