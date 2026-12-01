import { describe, expect, it } from "vitest";

import type { Entitlement } from "~/database/types";

import { FREE_CHAPTERS, lessonFree, lessonPaywalled } from "./theory-paywall";

const chapter = (n: number) => ({
  n,
  lessons: [
    { id: "first", title: "First", file: "a.mdx" },
    { id: "second", title: "Second", file: "b.mdx" },
  ],
});

describe("which theory lessons are free", () => {
  it("frees every lesson of chapters 1 to 3", () => {
    for (let n = 1; n <= FREE_CHAPTERS; n += 1) {
      expect(lessonFree(chapter(n), { id: "second" })).toBe(true);
    }
  });

  it("frees only the first lesson of every other chapter", () => {
    expect(lessonFree(chapter(6), { id: "first" })).toBe(true);
    expect(lessonFree(chapter(6), { id: "second" })).toBe(false);
  });

  it("walls a paid lesson unless a pass is running", () => {
    const running = { full_access: true } as Entitlement;
    const none = { full_access: false } as Entitlement;
    expect(lessonPaywalled(false, none)).toBe(true);
    expect(lessonPaywalled(false, null)).toBe(true);
    expect(lessonPaywalled(false, running)).toBe(false);
    expect(lessonPaywalled(true, none)).toBe(false);
  });
});
