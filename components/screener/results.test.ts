import { describe, expect, it } from "vitest";

import { colouredMove } from "./results";

describe("the screener's one coloured column", () => {
  it("is none when our call is in the row", () => {
    expect(colouredMove(["day_pct", "ret_1m", "call"], "ret_1m")).toBeNull();
  });

  it("is the sorted move when its column is shown", () => {
    expect(colouredMove(["day_pct", "ret_1m"], "ret_1m")).toBe("ret_1m");
  });

  it("is the day's move when the sorted move is not shown", () => {
    expect(colouredMove(["price", "day_pct"], "ret_1m")).toBe("day_pct");
  });

  it("is the day's move when the sorted figure never prints in colour", () => {
    // A marked figure, a distance to our zones, and a plain number.
    for (const id of ["drawdown_1y", "upside", "to_add_pct", "market_cap"]) expect(colouredMove(["day_pct", id], id), id).toBe("day_pct");
  });
});
