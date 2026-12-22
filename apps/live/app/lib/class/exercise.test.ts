import { describe, expect, it } from "vitest";

import { exerciseChanged } from "./exercise";

const start = { x: 1, z: 2, heading: 0 };
const finish = { x: 5, z: 6 };
const saved = { id: "e1", name: "Turn right", start, finish };

describe("exerciseChanged", () => {
  it("is nothing to save with no words", () => {
    expect(exerciseChanged(null, null, start, finish)).toBe(false);
  });
  it("is new until saved", () => {
    expect(
      exerciseChanged(null, { name: "Turn right", id: null }, start, finish),
    ).toBe(true);
  });
  it("sees a rename, a moved start or finish, and nothing else", () => {
    const now = { name: "Turn right", id: "e1" };
    expect(exerciseChanged(saved, now, { ...start }, { ...finish })).toBe(
      false,
    );
    expect(
      exerciseChanged(saved, { ...now, name: "Left" }, start, finish),
    ).toBe(true);
    expect(exerciseChanged(saved, now, { ...start, heading: 1 }, finish)).toBe(
      true,
    );
    expect(exerciseChanged(saved, now, start, null)).toBe(true);
  });
});
