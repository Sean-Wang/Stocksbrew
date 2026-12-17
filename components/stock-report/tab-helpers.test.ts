import { describe, expect, it } from "vitest";

import { hashTarget } from "./hash";
import { moveWords, realGuidance, repeatsFigure, reportedOnly, reportMove, reportRows, surpriseWords, writtenMove } from "./earnings-history";
import { collapseSameStory, newsOutlet, shortCompany, stockWords } from "./news-outlets";
import {
  biggestInsiders,
  congressSummary,
  congressWord,
  fundActionWords,
  fundWho,
  insiderSummary,
  insiderWord,
  notableFundMove,
  shortRole,
} from "./owner-summary";
import { calendarSpan, mergeCuts, momentumOf, movingAverage, trendPoints, trendVerdict } from "./price-trend";
import { shownTab, tabForKey } from "./section-tabs";
import { compareMultiples, compareWord, excludedMultiples, median, valuationVerdict, verdictGaps } from "./valuation-compare";
import type { PowerTrade } from "@/lib/power-trades";
import type { FundExitRow, FundPositionRow, InsiderTradeRow } from "@/lib/stock-ownership";

/** Weekday closes from `start`, one per session. */
function weekdays(start: string, closes: number[]) {
  const out: Array<{ date: string; close: number }> = [];
  const day = new Date(`${start}T00:00:00Z`);
  for (const close of closes) {
    while (day.getUTCDay() === 0 || day.getUTCDay() === 6) day.setUTCDate(day.getUTCDate() + 1);
    out.push({ date: day.toISOString().slice(0, 10), close });
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return out;
}

describe("valuation against rivals", () => {
  it("takes the median of positive figures, null under two", () => {
    expect(median([10, 30, 20])).toBe(20);
    expect(median([10, 20, 30, 40])).toBe(25);
    expect(median([10, -5, null, undefined])).toBeNull();
  });

  it("says cheaper, about the same or pricier with a 10% band", () => {
    expect(compareWord(16.9, 21.3)).toBe("cheaper");
    expect(compareWord(13, 14.1)).toBe("about the same");
    expect(compareWord(11, 10)).toBe("about the same");
    expect(compareWord(12, 10)).toBe("pricier");
  });

  it("writes the verdict from the P/E gap and the target", () => {
    expect(valuationVerdict({ gaps: [{ key: "pe", gap: 20 }, { key: "ps", gap: -40 }], price: 100, target: 121 })).toBe(
      "Priced a bit above its rivals · analysts see 21% upside",
    );
    expect(valuationVerdict({ gaps: [{ key: "ps", gap: -45 }], price: null, target: null })).toBe("Priced well below its rivals");
    expect(valuationVerdict({ gaps: [], price: 100, target: 90 })).toBe("Analysts see 10% downside");
    expect(valuationVerdict({ gaps: [], price: null, target: 90 })).toBeNull();
  });

  const snapshot = (pairs: NonNullable<Parameters<typeof compareMultiples>[0]["snapshot"]>["pairs"], date: string | null = "2026-12-16") => ({ date, today: "2026-12-17", pairs });

  it("sets today's multiple, not the scorecard's older one, against today's rivals", () => {
    // Broadcom, Dec 17: 38.6× on the page, 60.6× in the scorecard from before its results.
    const rows = compareMultiples({
      current: { pe: 38.6, fpe: 18.7 },
      peers: [{ pe: 98.5 }, { pe: 99.5 }, { pe: 10.8 }, { pe: -4 }],
      sectorNow: { pe: 29.7 },
      snapshot: snapshot({ pe: { value: 60.6, sector: 33 } }),
    });
    expect(rows[0]).toEqual({ key: "pe", value: 38.6, asOf: null, against: { basis: "rivals", value: 98.5, title: "Median of 3 rivals", asOf: null } });
    expect(rows[1]).toEqual({ key: "fpe", value: 18.7, asOf: null, against: null });
    const against = verdictGaps(rows);
    expect(against.basis).toBe("rivals");
    expect(valuationVerdict({ ...against, price: null, target: null })).toBe("Priced well below its rivals");
  });

  it("names the current sector when rivals are too few", () => {
    const rows = compareMultiples({ current: { pe: 38.6 }, peers: [{ pe: 20 }], sectorNow: { pe: 29.7 } });
    expect(rows[0]).toMatchObject({ value: 38.6, against: { basis: "sector", value: 29.7, asOf: null } });
    expect(valuationVerdict({ ...verdictGaps(rows), price: null, target: null })).toBe("Priced a bit above its sector");
  });

  it("never replaces today's figure with a scorecard figure that is only close", () => {
    const rows = compareMultiples({ current: { fpe: 18.7 }, peers: [], snapshot: snapshot({ fpe: { value: 18.5, sector: 13.4 } }) });
    expect(rows).toEqual([{ key: "fpe", value: 18.7, asOf: null, against: null }]);
  });

  it("dates the scorecard's sector figure beside the same figure, and keeps it out of today's verdict", () => {
    const rows = compareMultiples({ current: { fpe: 18.52 }, peers: [], snapshot: snapshot({ fpe: { value: 18.5, sector: 13.4 } }) });
    expect(rows[0]).toMatchObject({ value: 18.52, asOf: null, against: { basis: "sector", value: 13.4, asOf: "2026-12-16" } });
    expect(verdictGaps(rows)).toEqual({ basis: "sector", gaps: [] });
  });

  it("shows a figure only the scorecard has under its own day, never against today's rivals", () => {
    const pairs = { fpe: { value: 18.5, sector: 13.4 } };
    const peers = [{ fpe: 10 }, { fpe: 12 }];
    const rows = compareMultiples({ current: {}, peers, snapshot: snapshot(pairs, "2026-12-11") });
    expect(rows[0]).toMatchObject({ value: 18.5, asOf: "2026-12-11", against: { basis: "sector", value: 13.4, asOf: "2026-12-11" } });
    expect(verdictGaps(rows).gaps).toEqual([]);
    // No day, an old day or a day ahead: not shown at all.
    for (const date of [null, "", "2026-11-01", "2026-12-20"]) expect(compareMultiples({ current: {}, peers, snapshot: snapshot(pairs, date) })).toEqual([]);
  });

  it("takes a scorecard from today back to 14 days, and only from a real day", () => {
    const shown = (date: string, today = "2026-12-17") =>
      compareMultiples({ current: {}, peers: [], snapshot: { date, today, pairs: { fpe: { value: 18.5, sector: 13.4 } } } }).map((row) => row.asOf);
    expect(shown("2026-12-17")).toEqual(["2026-12-17"]);
    expect(shown("2026-12-03")).toEqual(["2026-12-03"]);
    expect(shown("2026-12-02")).toEqual([]);
    expect(shown("2026-12-18")).toEqual([]);
    expect(shown("2026-12-16T22:10:00Z", "2026-12-17T01:00:00.000Z")).toEqual(["2026-12-16"]);
    // Feb 30 would otherwise read as Mar 2.
    expect(shown("2026-02-30", "2026-03-05")).toEqual([]);
    expect(shown("2026-13-01")).toEqual([]);
    expect(shown("2026-12-160")).toEqual([]);
    expect(shown("2026-02-28", "2026-02-30")).toEqual([]);
  });

  it("leaves out a multiple that is negative today instead of reviving an older positive one", () => {
    expect(compareMultiples({ current: { pe: -12 }, peers: [{ pe: 20 }, { pe: 22 }], sectorNow: { pe: 25 }, snapshot: snapshot({ pe: { value: 40, sector: 25 } }) })).toEqual([]);
  });

  it("drops a price / sales we cannot trust everywhere: the row, its scorecard pair and the verdict", () => {
    const input = { current: { ps: 8, fpe: 20 }, peers: [{ ps: 2, fpe: 20 }, { ps: 2, fpe: 20 }], snapshot: snapshot({ ps: { value: 8, sector: 2 } }) };
    expect(valuationVerdict({ ...verdictGaps(compareMultiples(input)), price: null, target: null })).toBe("Priced well above its rivals");
    const rows = compareMultiples({ ...input, excluded: excludedMultiples({ bank: false, revenueOk: false }) });
    expect(rows.map((row) => row.key)).toEqual(["fpe"]);
    expect(valuationVerdict({ ...verdictGaps(rows), price: null, target: null })).toBe("Priced about the same as its rivals");
    expect(compareMultiples({ ...input, current: {}, excluded: ["ps"] })).toEqual([]);
  });

  it("keeps a bank's cash-flow multiples out, the scorecard's included", () => {
    const pair = { value: 9, sector: 12 };
    const excluded = excludedMultiples({ bank: true, revenueOk: true });
    const peers = [{ pfcf: 8, ev: 8 }, { pfcf: 9, ev: 9 }];
    expect(compareMultiples({ current: { pe: 12, pfcf: 9, ev: 9 }, peers, snapshot: snapshot({ pfcf: pair, ev: pair }), excluded }).map((row) => row.key)).toEqual(["pe"]);
    expect(compareMultiples({ current: {}, peers, snapshot: snapshot({ pfcf: pair, ev: pair }), excluded })).toEqual([]);
    expect(excludedMultiples({ bank: false, revenueOk: true })).toEqual([]);
  });

  it("keeps sector figures out of a verdict about rivals", () => {
    const rows = compareMultiples({ current: { pe: 60, ps: 8 }, peers: [{ ps: 10 }, { ps: 10 }], sectorNow: { pe: 20 } });
    expect(verdictGaps(rows)).toEqual({ basis: "rivals", gaps: [{ key: "ps", gap: -20 }] });
  });
});

describe("the report's tabs", () => {
  const ids = ["overview", "financials", "valuation", "peers"];

  it("moves with the arrows, wrapping, and to the ends with Home and End", () => {
    expect(tabForKey(ids, "overview", "ArrowRight")).toBe("financials");
    expect(tabForKey(ids, "overview", "ArrowLeft")).toBe("peers");
    expect(tabForKey(ids, "peers", "ArrowRight")).toBe("overview");
    expect(tabForKey(ids, "valuation", "Home")).toBe("overview");
    expect(tabForKey(ids, "valuation", "End")).toBe("peers");
    expect(tabForKey(ids, "valuation", "Enter")).toBeNull();
  });

  it("shows the overview when the final list leaves out the picked tab", () => {
    expect(shownTab(ids, "valuation")).toBe("valuation");
    expect(shownTab(["overview", "financials"], "valuation")).toBe("overview");
  });
});

describe("hashTarget", () => {
  it("decodes a hash and takes a malformed one as written", () => {
    expect(hashTarget("#filing-changes")).toBe("filing-changes");
    expect(hashTarget("#a%20b")).toBe("a b");
    expect(hashTarget("#%E0%A4%A")).toBe("%E0%A4%A");
    expect(hashTarget("")).toBe("");
  });
});

describe("reportedOnly", () => {
  it("drops lines that only say what the writer was not given", () => {
    expect(reportedOnly("No post-earnings news items were provided.")).toBeNull();
    expect(reportedOnly("Guidance specifics and post-earnings news were unavailable, leaving AI forecast delivery as the forward thesis test.")).toBeNull();
    expect(realGuidance("Specific forward guidance was unknown; the available intelligence identified AI forecast delivery updates as the catalyst.")).toBeNull();
  });

  it("keeps the fact beside such a clause as its own sentence", () => {
    expect(reportedOnly("No post-earnings news items were provided; the investment narrative remained AI growth.")).toBe("The investment narrative remained AI growth.");
    expect(reportedOnly("Sales rose 12%. No headlines were available.")).toBe("Sales rose 12%.");
  });

  it("leaves real facts alone, shortages included", () => {
    for (const line of [
      "No additional capacity is available until 2027.",
      "The available data center capacity is sold out.",
      "Deal terms were not disclosed.",
      "Raised full-year EPS guidance to $6.50.",
    ]) {
      expect(reportedOnly(line)).toBe(line);
    }
  });
});

describe("price trend", () => {
  it("matches a plain average on a daily series", () => {
    const series = weekdays("2026-01-05", Array.from({ length: 60 }, (_, i) => 100 + i));
    const ma = movingAverage(series, 20);
    expect(ma[0]).toBeNull();
    const last = ma[ma.length - 1]!;
    // The last 20 closes run 140..159: a mean of 149.5, give or take the calendar window's weekend weighting.
    expect(last).toBeGreaterThan(147.5);
    expect(last).toBeLessThan(151.5);
  });

  it("weighs a thinned stretch like a daily one", () => {
    const daily = weekdays("2025-01-06", Array.from({ length: 300 }, (_, i) => 50 + (i % 10)));
    const thinned = daily.filter((_, i) => i % 2 === 1);
    const a = movingAverage(daily, 200).at(-1)!;
    const b = movingAverage(thinned, 200).at(-1)!;
    expect(Math.abs(a - b)).toBeLessThan(1);
    expect(calendarSpan(200)).toBe(290);
  });

  it("merges cuts, the denser one winning where both reach", () => {
    const merged = mergeCuts([
      [
        { date: "2026-06-02", close: 2 },
        { date: "2026-06-03", close: 3 },
      ],
      [
        { date: "2026-05-01", close: 1 },
        { date: "2026-06-02", close: 99 },
      ],
    ]);
    expect(merged).toEqual([
      { date: "2026-05-01", close: 1 },
      { date: "2026-06-02", close: 2 },
      { date: "2026-06-03", close: 3 },
    ]);
  });

  it("keeps six months of points and null averages where history is short", () => {
    const series = weekdays("2026-01-05", Array.from({ length: 200 }, (_, i) => 100 + i));
    const points = trendPoints(series, 6)!;
    expect(points.length).toBeGreaterThan(100);
    expect(points[0]!.a200).toBeNull();
    expect(points.at(-1)!.a20).not.toBeNull();
    expect(trendPoints(series.slice(0, 10))).toBeNull();
  });

  it("writes the trend in one line", () => {
    expect(trendVerdict(84.47, { sma20: 85.6, sma50: 82.79, sma200: 78.24 })).toBe("Uptrend: above its 50 and 200-day averages, just under its 20-day.");
    expect(trendVerdict(70, { sma20: 80, sma50: 82, sma200: 90 })).toBe("Downtrend: under its 20, 50 and 200-day averages.");
    expect(trendVerdict(85, { sma50: 80, sma200: 90 })).toBe("Mixed: above its 50-day average, under its 200-day.");
    expect(trendVerdict(null, { sma50: 80 })).toBeNull();
    expect(trendVerdict(80, {})).toBeNull();
  });

  it("names momentum by RSI", () => {
    expect(momentumOf(52)).toMatchObject({ word: "neutral", tone: null });
    expect(momentumOf(74)).toMatchObject({ word: "overbought", tone: "down" });
    expect(momentumOf(26)).toMatchObject({ word: "oversold", tone: "up" });
    expect(momentumOf(null)).toBeNull();
  });
});

describe("news outlets", () => {
  it("finds the writer behind a syndicator", () => {
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://www.thestreet.com/travel/x", title: "x" }).name).toBe("TheStreet");
    expect(newsOutlet({ source_name: "DoorDash, Inc. via Yahoo Finance", url: "https://www.nrn.com/x", title: "x" }).name).toBe("DoorDash");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "Delta Air Lines (DAL) stock moves -2.01%: What you should know" }).name).toBe("Zacks");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "Is FAA ground stop altering the investment case for Delta (DAL)?" }).name).toBe("Simply Wall St");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "Delta hit by outage" }).name).toBe("Yahoo Finance");
    expect(newsOutlet({ source_name: "PR Newswire", url: "https://www.prnewswire.com/x", title: "x" }).initials).toBe("PR");
  });

  it("reads a syndicated story's excerpt and gives known outlets their logo", () => {
    const zacks = newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "Delta falls", summary: "In the most recent trading session, Delta Air Lines (DAL) closed at $83.17." });
    expect(zacks).toMatchObject({ name: "Zacks", logo: "/outlet-logos/zacks.png" });
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "x", summary: "View more earnings on DAL Airfares are up" }).name).toBe("Benzinga");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "x", summary: "Delta Air Lines (NYSE:DAL) CEO Ed Bastian said" }).name).toBe("Simply Wall St");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://www.trefis.com/stock/dal/x", title: "x" }).name).toBe("Trefis");
    // "<Company> via Yahoo Finance" names the symbol feed: the story's own marks win.
    expect(
      newsOutlet({
        source_name: "Morgan Stanley via Yahoo Finance",
        url: "https://finance.yahoo.com/a",
        title: "Investors' concerns weighed on Morgan Stanley (MS) despite strong results",
        summary: "Baron Capital, an investment management company, released its third-quarter 2026 investor letter for its fund.",
      }).name,
    ).toBe("Insider Monkey");
    expect(newsOutlet({ source_name: "Yahoo Finance", url: "https://finance.yahoo.com/a", title: "x" }).logo).toBe("/outlet-logos/yahoo-finance.png");
    expect(newsOutlet({ source_name: "Airline Weekly", url: "https://airlineweekly.com/x", title: "x" }).logo).toBeNull();
  });

  it("gives an unknown outlet stable initials and colour", () => {
    const a = newsOutlet({ source_name: "Airline Weekly", url: "https://airlineweekly.com/x", title: "x" });
    expect(a).toEqual(newsOutlet({ source_name: "Airline Weekly", url: "https://airlineweekly.com/y", title: "y" }));
    expect(a.initials).toBe("AW");
    expect(shortCompany("Delta Air Lines, Inc.")).toBe("Delta Air Lines");
  });

  it("keeps one row per story on the same day, preferring the outlet that wrote it", () => {
    const rows = [
      { title: "Delta Air Lines to present at the Morgan Stanley consumer conference", published_at: "2026-11-18T22:00:00Z", source_name: "Yahoo Finance" },
      { title: "Delta Air Lines to Present at the Morgan Stanley Global Consumer & Retail Conference", published_at: "2026-11-18T22:00:00Z", source_name: "PR Newswire", url: "https://www.prnewswire.com/x" },
      { title: "Delta Air Lines raises its outlook", published_at: "2026-11-18T15:00:00Z", source_name: "Reuters" },
      { title: "Delta Air Lines to present at the Morgan Stanley conference", published_at: "2026-11-20T15:00:00Z", source_name: "Reuters" },
    ].map((row) => ({ ...row, outlet: newsOutlet(row) }));
    const kept = collapseSameStory(rows, stockWords("DAL", "Delta Air Lines, Inc."));
    expect(kept.map((row) => row.outlet.name)).toEqual(["PR Newswire", "Reuters", "Reuters"]);
  });
});

describe("ownership words", () => {
  const insider = (over: Partial<InsiderTradeRow>): InsiderTradeRow => ({
    id: Math.random().toString(36),
    insider: "A",
    role: null,
    action: "sell",
    shares: null,
    price: null,
    valueUsd: null,
    transactionDate: "2026-11-01",
    filedDate: null,
    planned: false,
    sourceUrl: null,
    ...over,
  });

  it("sums insiders and says which way they lean", () => {
    const rows = [insider({ insider: "A", valueUsd: 4e6 }), insider({ insider: "B", valueUsd: 1e6 }), insider({ insider: "C", action: "buy", valueUsd: 1e5 })];
    const sum = insiderSummary(rows);
    expect(sum).toMatchObject({ sold: 5e6, bought: 1e5, sellers: 2, buyers: 1, trades: 3 });
    expect(insiderWord(sum)).toBe("Insiders are selling.");
    expect(insiderWord(insiderSummary([]))).toBeNull();
    expect(biggestInsiders(rows).map((row) => row.insider)).toEqual(["A", "B", "C"]);
  });

  it("shortens Form 4 titles", () => {
    expect(shortRole("Chief Executive Officer, Director")).toBe("CEO");
    expect(shortRole("Chief Financial Officer")).toBe("CFO");
    expect(shortRole("EVP - Global Sales & Distrib")).toBe("EVP");
    expect(shortRole("EVP & Pres. - International")).toBe("EVP");
    expect(shortRole("President")).toBe("President");
    expect(shortRole(null)).toBe("");
  });

  it("names the most notable fund move", () => {
    const row = (over: Partial<FundPositionRow>): FundPositionRow => ({
      slug: "x",
      fund: "Fund",
      manager: "",
      href: "/follow/x",
      shares: null,
      valueUsd: null,
      portfolioPct: null,
      rank: null,
      changePct: null,
      action: "held",
      reportDate: "2026-09-30",
      quarter: "Q3 2026",
      filedDate: null,
      heldSince: null,
      sourceUrl: null,
      ...over,
    });
    const rows = [
      row({ fund: "Berkshire Hathaway", manager: "Warren Buffett", action: "added", changePct: 12.4, portfolioPct: 2 }),
      row({ fund: "Small", manager: "Jane Roe", action: "trimmed", changePct: -30, portfolioPct: 0.5 }),
    ];
    const exits: FundExitRow[] = [];
    const move = notableFundMove(rows, exits)!;
    expect(fundActionWords(move)).toBe("Buffett added 12%");
    expect(fundWho("Pzena Investment Management", "Pzena Investment Management, LLC")).toBe("Pzena Investment Management");
  });

  it("calls congress trades small under $50K and lists none of them", () => {
    const trade = (over: Partial<PowerTrade>): PowerTrade =>
      ({ trade_id: "t", person_id: "p", person_name: "P", tx_type: "buy", amount_low: 1001, amount_high: 15000, transaction_date: "2026-09-01", ...over }) as PowerTrade;
    const small = congressSummary([trade({}), trade({ tx_type: "sell" })]);
    expect(small).toMatchObject({ buys: 1, sales: 1, low: 1001, high: 15000, small: true });
    expect(congressWord(small)).toBeNull();
    const big = congressSummary([trade({ amount_low: 250001, amount_high: 500000 }), trade({})]);
    expect(big.small).toBe(false);
    expect(congressWord(big)).toBe("Congress is buying.");
  });
});

describe("earnings history", () => {
  const closes = [
    { date: "2026-07-08", close: 86.83 },
    { date: "2026-07-09", close: 88.75 },
    { date: "2026-07-10", close: 87.14 },
    { date: "2026-07-13", close: 85.95 },
  ];

  it("reads the day's move by when the report came out", () => {
    expect(reportMove(closes, "2026-07-09", "during")).toBeCloseTo(2.21, 1);
    expect(reportMove(closes, "2026-07-09", "amc")).toBeCloseTo(-1.81, 1);
    expect(reportMove(closes, "2026-07-08", "bmo")).toBeNull();
    // A gap longer than a long weekend is not one session.
    expect(reportMove([{ date: "2026-07-01", close: 1 }, { date: "2026-07-09", close: 2 }], "2026-07-09", "bmo")).toBeNull();
  });

  it("builds rows newest first and drops figures that disagree", () => {
    const rows = reportRows(
      [
        { event_date: "2026-07-09", time: "during", reported_eps: 1.56, estimated_eps: 1.49, eps_estimate: 1.45, eps_surprise: 0.07 },
        { event_date: "2026-04-09", time: "bmo", reported_eps: 1.2, estimated_eps: 1.0, eps_surprise: 0.5 },
        { event_date: "2027-01-12", time: "bmo", eps_estimate: 1.42 },
      ],
      closes,
      "2026-11-30",
    );
    expect(rows.map((row) => row.date)).toEqual(["2026-07-09", "2026-04-09"]);
    expect(rows[0]!.surprisePct).toBeCloseTo(4.7, 1);
    // "during" is the calendar's word for an unknown time: no session to read, so no move.
    expect(rows[0]!.movePct).toBeNull();
    expect(rows[1]!.actual).toBeNull();
    expect(rows[1]!.surprisePct).toBeNull();
  });

  it("puts it in words", () => {
    expect(surpriseWords(4.7)).toBe("Beat by 5%");
    expect(surpriseWords(-3.2)).toBe("Missed by 3%");
    expect(surpriseWords(0.2)).toBe("Matched estimates");
    expect(moveWords(-1.81, "bmo")).toBe("stock fell 1.8% that day");
    expect(moveWords(-1.81, "during")).toBe("stock fell 1.8% after the report");
    expect(repeatsFigure("Delta reported EPS of $1.56, beating $1.49.", [1.56])).toBe(true);
    expect(repeatsFigure("The stock's 1.81% decline", [-1.8123])).toBe(true);
    expect(repeatsFigure("Revenue rose 11.56% on demand", [1.56])).toBe(false);
    expect(repeatsFigure("Watch the next guidance", [1.56, null])).toBe(false);
    expect(moveWords(2.2, "amc")).toBe("stock rose 2.2% the next day");
    expect(writtenMove("The stock closed at $87.39, down 1.81% from the previous close of $89.00.")).toBeCloseTo(-1.81);
    expect(realGuidance("No specific guidance was provided in the earnings report.")).toBeNull();
    expect(realGuidance("Raised full-year EPS guidance to $6.50.")).toBe("Raised full-year EPS guidance to $6.50.");
  });
});

describe("ownership layout", () => {
  it("pairs groups only when their visible rows are within one", async () => {
    const { pairOwnerGroups } = await import("./owner-summary");
    const g = (key: string, n: number) => ({ key, size: n });
    const keys = (groups: Array<Array<{ key: string }>>) => groups.map((pair) => pair.map((item) => item.key).join("+"));
    expect(keys(pairOwnerGroups([g("ins", 1), g("funds", 8), g("cong", 0)]))).toEqual(["ins", "funds", "cong"]);
    expect(keys(pairOwnerGroups([g("ins", 4), g("funds", 9)]))).toEqual(["ins+funds"]);
    expect(keys(pairOwnerGroups([g("ins", 2), g("funds", 3), g("cong", 0)]))).toEqual(["ins+funds", "cong"]);
    expect(keys(pairOwnerGroups([g("ins", 5), g("funds", 1), g("cong", 0)]))).toEqual(["ins", "funds+cong"]);
  });
});

describe("ownership detail gate", () => {
  const insiderRow = (id: string, insider: string, valueUsd: number) => ({
    id,
    insider,
    role: "CEO",
    action: "sell" as const,
    shares: 100,
    price: 10,
    valueUsd,
    transactionDate: "2026-11-01",
    filedDate: null,
    planned: false,
    sourceUrl: null,
  });
  const build = async (plan: "anon" | "free" | "pro", example = false) => {
    const { toSectionData, NO_EXTRAS } = await import("./section-data");
    const data = {
      stock: { ticker: "DAL", name: "Delta Air Lines", price: 84, instrument_id: "US_DAL" },
      market: "US",
      currency: "$",
      nowIso: "2026-11-30T15:00:00Z",
      gate: { plan, trialEligible: false, levels: false, slotsLeft: 0, example },
      facts: { institutions: { ownership_pct: 90, top_holders: [{ name: "Vanguard", shares: "1", change_pct: "1%", date: "2026" }] } },
      fundamentals: null,
      intelPro: null,
      earnings: { next: null, past: [], intel: null, intelLocked: false, pre: null },
      chart: null,
      series: null,
      multiple: null,
    } as unknown as Parameters<typeof toSectionData>[0];
    const extras = {
      ...NO_EXTRAS,
      ownership: { funds: null, insiders: { rows: [insiderRow("a", "A", 4e6), insiderRow("b", "B", 1e6)], asOf: null, source: "sec", since: null } },
      congress: [{ trade_id: "t", person_id: "p", person_name: "P", tx_type: "buy", amount_low: 250001, amount_high: 500000, transaction_date: "2026-10-01" }],
    } as unknown as Parameters<typeof toSectionData>[1];
    return toSectionData(data, extras);
  };

  it("sends the totals to everyone and the rows only to Pro or a showcase stock", async () => {
    for (const plan of ["anon", "free"] as const) {
      const out = await build(plan);
      expect(out.ownership.detailLocked).toBe(true);
      expect(out.ownership.insiders?.rows).toEqual([]);
      expect(out.ownership.insiderTotals).toMatchObject({ sold: 5e6, sellers: 2 });
      expect(out.congress).toEqual([]);
      expect(out.ownership.congressTotals).toMatchObject({ buys: 1 });
      expect(out.ownership.congressListed).toBe(1);
      expect(out.facts?.institutions?.top_holders).toEqual([]);
      expect(JSON.stringify(out)).not.toContain("Vanguard");
    }
    const pro = await build("pro");
    expect(pro.ownership.detailLocked).toBe(false);
    expect(pro.ownership.insiders?.rows).toHaveLength(2);
    expect(pro.congress).toHaveLength(1);
    expect((await build("anon", true)).ownership.detailLocked).toBe(false);
  });

  it("teases the locked rows in counts only", async () => {
    const { insiderTeaser, fundTeaser, congressTeaser, insiderSummary: sum } = await import("./owner-summary");
    const money = (value: number) => `$${(value / 1e6).toFixed(1)}M`;
    expect(insiderTeaser(sum([insiderRow("a", "A", 4e6), insiderRow("b", "B", 1e6)]), money)).toBe("See the 2 insiders who sold $5.0M");
    expect(insiderTeaser(sum([insiderRow("a", "A", 4e6)]), money)).toBe("See the insider who sold $4.0M");
    expect(fundTeaser(4, 3, 9)).toBe("See which 4 funds added and 3 cut");
    expect(fundTeaser(1, 0, 9)).toBe("See which 1 fund added");
    expect(fundTeaser(0, 0, 9)).toBe("See the 9 funds that hold it");
    expect(congressTeaser(2)).toBe("See the 2 trades by members of Congress");
  });
});
