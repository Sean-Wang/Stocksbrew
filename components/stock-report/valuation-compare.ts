/**
 * The Valuation tab's multiples against the stock's rivals (the peers the Rivals tab lists), or its sector where
 * too few rivals have the figure: each multiple's plain name, what it is set against, one word for where the stock sits, and the tab's one-line verdict. Pure.
 */

export type MultipleKey = "pe" | "fpe" | "ps" | "pfcf" | "ev";

/** Plain names for the multiples, with the technical name kept for a hover title. */
export const MULTIPLE_NAMES: Record<MultipleKey, { plain: string; technical: string }> = {
  pe: { plain: "Price / earnings", technical: "P/E, trailing 12 months" },
  fpe: { plain: "Price / next year's earnings", technical: "Forward P/E" },
  ps: { plain: "Price / sales", technical: "P/S" },
  pfcf: { plain: "Price / cash it makes", technical: "P/FCF, price to free cash flow" },
  ev: { plain: "Value / profit before costs", technical: "EV/EBITDA" },
};

export type CompareWord = "cheaper" | "about the same" | "pricier";

function fin(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

/** The middle of the positive, finite values; null under `min` of them. */
export function median(values: ReadonlyArray<number | null | undefined>, min = 2): number | null {
  const kept = values.filter((value): value is number => fin(value) && value > 0).sort((a, b) => a - b);
  if (kept.length < min) return null;
  const mid = kept.length >> 1;
  return kept.length % 2 ? kept[mid]! : (kept[mid - 1]! + kept[mid]!) / 2;
}

/** How far the stock's multiple sits from its rivals', in percent of theirs. */
export function gapPct(own: number, rivals: number): number {
  return ((own - rivals) / rivals) * 100;
}

/** A lower multiple is cheaper; within 10% either way is about the same. */
export function compareWord(own: number, rivals: number): CompareWord {
  const gap = gapPct(own, rivals);
  if (Math.abs(gap) <= 10) return "about the same";
  return gap < 0 ? "cheaper" : "pricier";
}

/** What a multiple is set against: the rivals' median, or the sector's when too few rivals have the figure. */
export type MultipleBasis = "rivals" | "sector";

export type ComparedMultiple = {
  key: MultipleKey;
  value: number;
  /** The scorecard's day, when the stock's own figure is only known from there; null for today's figure. */
  asOf: string | null;
  /** `asOf` is the scorecard's day when the sector figure comes from it; null when it is as current as the page. */
  against: { basis: MultipleBasis; value: number; title: string; asOf: string | null } | null;
};

/** The scorecard's stock and sector figures for one multiple, read together on one day. */
export type SectorPair = { value: number; sector: number };

/** The same figure as the page prints it, to one decimal: anything further off is another day's reading. */
function sameFigure(a: number, b: number): boolean {
  return a.toFixed(1) === b.toFixed(1);
}

/** A scorecard more than this many days old says nothing about the stock now, even with its day beside it. */
const SNAPSHOT_MAX_DAYS = 14;

/** Midnight UTC of a real calendar day at the start of a date or timestamp, else null: Feb 30 is refused, not read as Mar 2. */
function calendarDay(date: string | null | undefined): { day: string; ms: number } | null {
  const day = /^(\d{4}-\d{2}-\d{2})(?:$|[T ])/.exec(date ?? "")?.[1];
  if (!day) return null;
  const ms = Date.parse(`${day}T00:00:00Z`);
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0, 10) === day ? { day, ms } : null;
}

/** The scorecard's day as "2026-12-12": today or up to 14 days back. Null when it has none, or it is no real day, older or ahead of `today`. */
function snapshotDay(date: string | null | undefined, today: string): string | null {
  const read = calendarDay(date);
  const now = calendarDay(today);
  if (!read || !now) return null;
  const age = (now.ms - read.ms) / 86_400_000;
  return age >= 0 && age <= SNAPSHOT_MAX_DAYS ? read.day : null;
}

/**
 * The multiples that mean nothing for this stock, left out whole: never today's figure, the rivals' or the scorecard's.
 * A bank has no useful cash-flow multiples; price / sales needs a revenue we trust (key-figures.ts `revenueFits`).
 */
export function excludedMultiples(input: { bank: boolean; revenueOk: boolean }): MultipleKey[] {
  return [...(input.bank ? (["pfcf", "ev"] as const) : []), ...(input.revenueOk ? [] : (["ps"] as const))];
}

/**
 * Today's multiples, the ones the rest of the page shows, each against its rivals' median: at least two rivals with a
 * positive figure. With too few, against the sector: the current sector median (`sectorNow`), else the scorecard's
 * (`snapshot`). Today's figure is never replaced. The scorecard's sector figure stands beside it only when the
 * scorecard read the same figure for the stock, and carries the scorecard's day. When today's figure is missing, the
 * scorecard's pair is shown whole under its day; when it is there but not positive (a loss), an older positive one would
 * mislead, so the multiple is left out. A scorecard with no day, or an old one, is not used. A multiple with no
 * comparison is still listed.
 */
export function compareMultiples(input: {
  current: Partial<Record<MultipleKey, number | null | undefined>>;
  peers: ReadonlyArray<Partial<Record<MultipleKey, number | null | undefined>>>;
  sectorNow?: Partial<Record<MultipleKey, number | null | undefined>>;
  snapshot?: { date: string | null | undefined; today: string; pairs: Partial<Record<MultipleKey, SectorPair>> };
  excluded?: ReadonlyArray<MultipleKey>;
}): ComparedMultiple[] {
  const out: ComparedMultiple[] = [];
  const day = input.snapshot ? snapshotDay(input.snapshot.date, input.snapshot.today) : null;
  for (const key of Object.keys(MULTIPLE_NAMES) as MultipleKey[]) {
    if (input.excluded?.includes(key)) continue;
    const now = input.current[key];
    const pair = day ? input.snapshot?.pairs[key] : undefined;
    const fromScorecard = pair ? { basis: "sector" as const, value: pair.sector, title: "Average of its sector", asOf: day } : null;
    if (!fin(now)) {
      if (pair) out.push({ key, value: pair.value, asOf: day, against: fromScorecard });
      continue;
    }
    if (now <= 0) continue;
    const values = input.peers.map((peer) => peer[key]);
    const mid = median(values);
    const sector = input.sectorNow?.[key];
    let against: ComparedMultiple["against"] = null;
    if (mid != null) {
      const count = values.filter((item) => fin(item) && item > 0).length;
      against = { basis: "rivals", value: mid, title: `Median of ${count} rivals`, asOf: null };
    } else if (fin(sector) && sector > 0) {
      against = { basis: "sector", value: sector, title: "Median of its sector", asOf: null };
    } else if (pair && sameFigure(pair.value, now)) {
      against = fromScorecard;
    }
    out.push({ key, value: now, asOf: null, against });
  }
  return out;
}

/**
 * The gaps the verdict reads, all against one thing: the rivals when any multiple has a rival figure, else the sector,
 * so a line about rivals never counts a sector figure. A figure from the scorecard's day is dated in the table and left
 * out here: the verdict is about today.
 */
export function verdictGaps(rows: ReadonlyArray<ComparedMultiple>): { basis: MultipleBasis; gaps: Array<{ key: MultipleKey; gap: number }> } {
  const basis: MultipleBasis = rows.some((row) => row.against?.basis === "rivals") ? "rivals" : "sector";
  return {
    basis,
    gaps: rows.flatMap((row) => (row.against?.basis === basis && row.against.asOf == null ? [{ key: row.key, gap: gapPct(row.value, row.against.value) }] : [])),
  };
}

/**
 * The tab's verdict in one line: "Priced a bit above its rivals · analysts see 21% upside". The rivals part reads the
 * price / earnings gap when it has one, else the middle gap of the multiples that have a rival figure. Only the parts
 * we have data for; null when neither.
 */
export function valuationVerdict(input: {
  gaps: Array<{ key: MultipleKey; gap: number }>;
  price: number | null | undefined;
  target: number | null | undefined;
  /** What the gaps are against; the rivals unless said otherwise. */
  basis?: MultipleBasis;
}): string | null {
  const parts: string[] = [];
  const whose = input.basis === "sector" ? "its sector" : "its rivals";
  const pe = input.gaps.find((row) => row.key === "pe");
  const sorted = input.gaps.map((row) => row.gap).sort((a, b) => a - b);
  const gap = pe ? pe.gap : sorted.length ? sorted[sorted.length >> 1]! : null;
  if (gap != null && Number.isFinite(gap)) {
    const size = Math.abs(gap);
    if (size <= 10) parts.push(`Priced about the same as ${whose}`);
    else parts.push(`Priced ${size <= 30 ? "a bit" : "well"} ${gap > 0 ? "above" : "below"} ${whose}`);
  }
  if (fin(input.price) && input.price > 0 && fin(input.target) && input.target > 0) {
    const upside = ((input.target - input.price) / input.price) * 100;
    const whole = Math.round(Math.abs(upside));
    if (whole < 2) parts.push("analysts' target is about today's price");
    else parts.push(`analysts see ${whole}% ${upside > 0 ? "upside" : "downside"}`);
  }
  if (!parts.length) return null;
  const line = parts.join(" · ");
  return line.charAt(0).toUpperCase() + line.slice(1);
}
