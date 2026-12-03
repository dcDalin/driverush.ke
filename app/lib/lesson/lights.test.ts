import { describe, expect, it } from "vitest";

import {
  AMBER_AT,
  amberCall,
  canStopAtLine,
  metresToStop,
  nextSignal,
  parseLamps,
  sameLamps,
  SIGNAL_LAMPS,
  SIGNAL_ORDER,
  signalOf,
  SIGNALS,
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
  it("asks for a stop at the line, unless too close to stop (TSR r. 11(d))", () => {
    expect(amberCall(AMBER_AT.far)).toBe("brake");
    expect(amberCall(AMBER_AT.close)).toBe("brake");
    expect(amberCall(AMBER_AT.tooClose)).toBe("go");
    expect(SIGNALS.amber.means).toMatch(/^Stop at the line, unless/);
  });

  it("has two distances that leave room to stop and one that does not", () => {
    expect(canStopAtLine(AMBER_AT.far)).toBe(true);
    expect(canStopAtLine(AMBER_AT.close)).toBe(true);
    // Too close: less road than even the thinking distance.
    expect(AMBER_AT.tooClose).toBeLessThan(metresToStop() / 2);
  });

  it("has one distance that is close: little to spare, but enough", () => {
    expect(AMBER_AT.close - metresToStop()).toBeGreaterThan(2);
    expect(AMBER_AT.close - metresToStop()).toBeLessThan(10);
    expect(AMBER_AT.far).toBeGreaterThan(AMBER_AT.close * 1.5);
  });

  it("knows when a car could not stop", () => {
    const need = metresToStop();
    expect(canStopAtLine(need)).toBe(true);
    expect(canStopAtLine(need - 0.1)).toBe(false);
  });
});
