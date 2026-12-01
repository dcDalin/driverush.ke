import { describe, expect, it } from "vitest";

import {
  AMBER_AT,
  amberCall,
  metresToStop,
  nextSignal,
  parseLamps,
  sameLamps,
  SIGNAL_LAMPS,
  SIGNAL_ORDER,
  signalOf,
} from "./lights";

describe("traffic light signals", () => {
  it("show in one order, round and round", () => {
    expect(SIGNAL_ORDER).toEqual(["red", "red-amber", "green", "amber"]);
    expect(nextSignal("red")).toBe("red-amber");
    expect(nextSignal("red-amber")).toBe("green");
    expect(nextSignal("green")).toBe("amber");
    expect(nextSignal("amber")).toBe("red");
  });

  it("reads a lesson's lamps in the head's order", () => {
    expect(parseLamps("amber red")).toEqual(["red", "amber"]);
    expect(parseLamps("green")).toEqual(["green"]);
    expect(parseLamps(undefined)).toEqual([]);
    expect(parseLamps("blue")).toEqual([]);
  });

  it("names the signal a set of lamps makes", () => {
    for (const signal of SIGNAL_ORDER) {
      expect(signalOf(SIGNAL_LAMPS[signal])).toBe(signal);
    }
    expect(signalOf(["amber", "red"])).toBe("red-amber");
    // Lights never show these.
    expect(signalOf([])).toBeNull();
    expect(signalOf(["amber", "green"])).toBeNull();
    expect(signalOf(["red", "green"])).toBeNull();
    expect(signalOf(["red", "amber", "green"])).toBeNull();
  });

  it("compares lamps whatever their order", () => {
    expect(sameLamps(["amber", "red"], ["red", "amber"])).toBe(true);
    expect(sameLamps(["red"], ["red", "amber"])).toBe(false);
  });
});

describe("amber", () => {
  it("is brake when the car can stop before the line", () => {
    expect(amberCall(AMBER_AT.far)).toBe("brake");
  });

  it("is go on when the line is nearer than the stop", () => {
    expect(amberCall(AMBER_AT.near)).toBe("go");
    expect(metresToStop()).toBeGreaterThan(AMBER_AT.near);
    expect(metresToStop()).toBeLessThan(AMBER_AT.far);
  });

  it("turns at the stopping distance itself", () => {
    const need = metresToStop();
    expect(amberCall(need)).toBe("brake");
    expect(amberCall(need - 0.1)).toBe("go");
  });
});
