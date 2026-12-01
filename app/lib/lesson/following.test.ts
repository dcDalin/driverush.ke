import { describe, expect, it } from "vitest";

import {
  FOLLOW_KMH,
  gapMetres,
  gapVerdict,
  RULE_SECONDS,
  smallestSafeGap,
  stopsInGap,
} from "./following";

describe("the following gap", () => {
  it("is four seconds in good conditions", () => {
    expect(RULE_SECONDS).toBe(4);
    expect(gapVerdict(4)).toBe("safe");
    expect(gapVerdict(5)).toBe("safe");
    expect(gapVerdict(3)).toBe("close");
  });

  it("is more road the faster you go, for the same count", () => {
    expect(Math.round(gapMetres(4, 50))).toBe(56);
    expect(Math.round(gapMetres(4, 100))).toBe(111);
    expect(Math.round(gapMetres(1, FOLLOW_KMH))).toBe(22);
  });

  it("at two seconds the car does not stop, wet or dry", () => {
    expect(stopsInGap(2, "dry")).toBe(false);
    expect(stopsInGap(2, "wet")).toBe(false);
  });

  it("at four seconds the car stops, wet or dry", () => {
    expect(stopsInGap(4, "dry")).toBe(true);
    expect(stopsInGap(4, "wet")).toBe(true);
  });

  it("a wet road needs a bigger gap than a dry one", () => {
    expect(smallestSafeGap("dry")).toBe(3);
    expect(smallestSafeGap("wet")).toBe(4);
  });
});
