import { describe, expect, it } from "vitest";

import {
  CABIN_PARTS,
  CABIN_SHOTS,
  cabinPartsOf,
  isCabinPart,
  isCabinShot,
  partForNode,
  sharedPins,
  shotForAll,
  unknownCabinParts,
} from "./parts";

describe("the cabin's parts", () => {
  const parts = Object.entries(CABIN_PARTS);

  it("are keyed by their own ids", () => {
    for (const [key, part] of parts) expect(part.id).toBe(key);
  });

  it("are each seen in a shot that exists", () => {
    for (const [, part] of parts) {
      expect(part.seen.length).toBeGreaterThan(0);
      for (const shot of part.seen) expect(isCabinShot(shot)).toBe(true);
    }
  });

  it("each have one job, written as a sentence with no em dash", () => {
    for (const [, part] of parts) {
      expect(part.job).toMatch(/^[A-Z].*\.$/);
      expect(part.job).not.toContain("—");
    }
  });

  it("answer a tap with the narrowest part that knows the name", () => {
    const all = Object.values(CABIN_PARTS);
    for (const part of all) {
      for (const tap of part.taps) {
        const owner = partForNode(tap, all);
        expect(owner?.taps.length, `${tap} on ${part.id}`).toBeLessThanOrEqual(
          part.taps.length,
        );
      }
    }
    expect(partForNode("needle", all)?.id).toBe("speedometer");
    expect(partForNode("cluster", all)?.id).toBe("instruments");
    expect(partForNode("needle", cabinPartsOf("instruments"))?.id).toBe(
      "instruments",
    );
  });

  it("reads a list and names what it does not know", () => {
    expect(cabinPartsOf("brake  clutch").map((p) => p.id)).toEqual([
      "brake",
      "clutch",
    ]);
    expect(unknownCabinParts("brake hooter")).toEqual(["hooter"]);
  });
});

describe("the shot for several parts", () => {
  it("is one every part is seen in", () => {
    const pins = cabinPartsOf("handbrake gear-lever steering-wheel indicator");
    const shot = shotForAll(pins);
    expect(shot).not.toBeNull();
    for (const p of pins) expect(p.seen).toContain(shot);
  });

  it("is none when no shot shows them all", () => {
    expect(shotForAll(cabinPartsOf("mirror-left accelerator"))).toBeNull();
  });

  it("are all real shots", () => {
    for (const name of Object.keys(CABIN_SHOTS)) {
      expect(isCabinShot(name)).toBe(true);
    }
    expect(isCabinShot("roof")).toBe(false);
  });

  it("finds two parts whose pins stand in one place", () => {
    const { horn, headlights, indicator, wipers } = CABIN_PARTS;
    const wheel = CABIN_PARTS["steering-wheel"];
    expect(sharedPins([wheel, horn, indicator])).toEqual([[wheel, horn]]);
    expect(sharedPins([horn, headlights, indicator])).toEqual([
      [headlights, indicator],
    ]);
    expect(sharedPins([wipers, horn])).toEqual([[wipers, horn]]);
    expect(sharedPins([wheel, indicator, wipers])).toEqual([]);
  });

  it("names only real parts as crowding", () => {
    for (const p of Object.values(CABIN_PARTS)) {
      for (const id of p.crowds ?? []) expect(isCabinPart(id)).toBe(true);
    }
  });
});
