import { describe, expect, it } from "vitest";

import { callFill, callText, signedTone, toneOf } from "./cells";

describe("a signed percent or sum", () => {
  it("follows its own sign, whoever wins the row", () => {
    expect(signedTone("+42%")).toBe("text-signal-bullish");
    expect(signedTone("−30%")).toBe("text-signal-bearish");
    expect(signedTone("+$6.57B")).toBe("text-signal-bullish");
    expect(signedTone("−$59.6B")).toBe("text-signal-bearish");
  });

  it("leaves plain figures, unsigned money and a flat percent alone", () => {
    for (const text of ["85%", "$28", "+0.0%", "66¢"]) expect(signedTone(text), text).toBeNull();
  });
});

describe("a call's colour", () => {
  it("reads the stored words and the plain ones the same way", () => {
    for (const word of ["accumulate", "Add", "Buy more"]) expect(callText(word), word).toBe("text-signal-bullish");
    for (const word of ["trim", "avoid", "Sell some"]) expect(callText(word), word).toBe("text-signal-bearish");
    for (const word of ["hold", "Keep", "", null]) expect(callText(word), String(word)).toBe("text-oa-fg");
    expect(callFill("accumulate")).toContain("bg-oa-up-tint");
  });
});

describe("the tone of a move", () => {
  it("is flat when the figure prints as zero", () => {
    expect(toneOf(-0.04, 1)).toBe("flat");
    expect(toneOf(-0.04, 2)).toBe("down");
    expect(toneOf(0.06, 1)).toBe("up");
    expect(toneOf(null)).toBe("flat");
  });
});
