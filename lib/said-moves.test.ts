import { describe, expect, it } from "vitest";

import { saidParts } from "./said-moves";

const toned = (text: string) => saidParts(text).filter((part) => part.tone).map((part) => `${part.text} ${part.tone}`);

describe("the moves a sentence says", () => {
  it("finds worded and signed moves and loses no text", () => {
    const text = "NVIDIA fell 7.3% over the past five trading days; sales grew by 93%.";
    expect(toned(text)).toEqual(["7.3% down", "93% up"]);
    expect(saidParts(text).map((part) => part.text).join("")).toBe(text);
    expect(toned("NVDA rose 8.1% today, more than Semiconductors (+4.8%).")).toEqual(["8.1% up", "+4.8% up"]);
  });

  it("leaves the S&P 500's figure plain beside the stocks' own", () => {
    expect(toned("1-year return +117.0% vs −30.5%, S&P 500 +3.6%")).toEqual(["+117.0% up", "−30.5% down"]);
  });

  it("leaves distances, shares, zeros, ranges and rising costs plain", () => {
    for (const text of ["Buy more below $434, 10% under today's $483.", "89% of analysts rate it a buy", "It rose 0.0% today", "3-5% a year", "Costs rose 5% last year"]) {
      expect(toned(text), text).toEqual([]);
    }
  });
});
