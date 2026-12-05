import { describe, expect, it } from "vitest";

import { SIGNS_INIT_SCRIPT } from "./signs-hint";

function run(stores: Record<string, string>, attribute = "data-signs") {
  const attributes = new Map<string, string>();
  const localStorage = { getItem: (key: string) => stores[key] ?? null };
  const document = {
    documentElement: {
      setAttribute: (name: string, value: string) =>
        attributes.set(name, value),
    },
  };
  new Function("localStorage", "document", SIGNS_INIT_SCRIPT)(
    localStorage,
    document,
  );
  return attributes.get(attribute) ?? null;
}

const saved = (progress: object) => JSON.stringify({ state: { progress } });

/** A local calendar day, `days` from today, as the streak keeps it. */
function day(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${dd}`;
}

const streak = (days: number, lastDay: string, freezes = 0) => ({
  "driverush:streak": JSON.stringify({ days, best: days, lastDay, freezes }),
});

describe("SIGNS_INIT_SCRIPT", () => {
  it("names the trainers this phone has signs in", () => {
    expect(
      run({
        "driverush:pelican": saved({ stop: { box: 1 } }),
        "driverush:signs3d": saved({ yield: { box: 2 } }),
      }),
    ).toBe("pelican 3d");
    expect(run({ "driverush:signs3d": saved({ yield: {} }) })).toBe("3d");
  });

  it("marks nothing for a first visit, empty stores or broken ones", () => {
    expect(run({})).toBeNull();
    expect(run({ "driverush:pelican": saved({}) })).toBeNull();
    expect(run({ "driverush:pelican": "{not json" })).toBeNull();
  });
});

describe("SIGNS_INIT_SCRIPT, the streak", () => {
  const alive = (stores: Record<string, string>) =>
    run(stores, "data-streak") !== null;

  it("marks a streak practised today or yesterday", () => {
    expect(alive(streak(3, day(0)))).toBe(true);
    expect(alive(streak(3, day(-1)))).toBe(true);
  });

  it("marks one whose missed days its freezes cover, and not beyond", () => {
    expect(alive(streak(3, day(-3), 2))).toBe(true);
    expect(alive(streak(3, day(-4), 2))).toBe(false);
    expect(alive(streak(3, day(-2)))).toBe(false);
  });

  it("marks nothing without a streak, at zero days or broken", () => {
    expect(alive({})).toBe(false);
    expect(alive(streak(0, day(0)))).toBe(false);
    expect(alive({ "driverush:streak": "{not json" })).toBe(false);
  });
});
