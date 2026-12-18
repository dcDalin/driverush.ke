import { describe, expect, it } from "vitest";

import { CAR_MODELS, carModel } from "./car-mix";

const pick = (seed: string, who = "you", mixed = true, mixable = true) =>
  carModel({ usual: "saloon", mixable, mixed, seed, who });

describe("which car a scene's car is", () => {
  it("is the same every time a scene plays (and in its still)", () => {
    const seed = "/theory/reading-the-road/stop-or-give-way#hook";
    expect(pick(seed)).toBe(pick(seed));
  });

  it("is not always the same car across a course's scenes", () => {
    const seen = new Set(
      Array.from({ length: 60 }, (_, i) => pick(`/theory/x/lesson-${i}#hook`)),
    );
    expect(seen.size).toBe(CAR_MODELS.length);
  });

  it("mixes the traffic too, car by car", () => {
    const seed = "/theory/x/y#gap";
    const traffic = new Set(
      Array.from({ length: 12 }, (_, i) => pick(seed, `car-${i}`)),
    );
    expect(traffic.size).toBeGreaterThan(2);
  });

  it("keeps the usual model on a light phone, and for matatus and lorries", () => {
    expect(pick("/theory/x/y#a", "you", false)).toBe("saloon");
    expect(pick("/theory/x/y#a", "matatu", true, false)).toBe("saloon");
    expect(pick("", "you")).toBe("saloon");
  });
});
