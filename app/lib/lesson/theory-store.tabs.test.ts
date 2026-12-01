import { describe, expect, it, vi } from "vitest";

/** A phone's storage, shared by two "tabs" (two copies of the store). */
function fakeStorage() {
  const data = new Map<string, string>();
  return {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => void data.set(k, v),
    removeItem: (k: string) => void data.delete(k),
    clear: () => data.clear(),
    key: () => null,
    length: 0,
  } as Storage;
}

describe("two tabs on one phone", () => {
  it("never wipe each other's finished lessons", async () => {
    vi.stubGlobal("localStorage", fakeStorage());
    vi.resetModules();
    const tabA = (await import("./theory-store")).useTheoryStore;
    vi.resetModules();
    const tabB = (await import("./theory-store")).useTheoryStore;

    // Both opened before either finished anything.
    const block = { id: "q1", hash: "h1", weight: 1, scored: true } as never;
    tabA.getState().start("lesson-a", 1000);
    tabA
      .getState()
      .saveBlock(
        "lesson-a",
        block,
        { score: 1, tries: 1, revealed: false, hash: "h1" },
        1100,
      );
    tabA.getState().finish?.("lesson-a", [block], 1200);
    tabA.setState((s) => ({
      lessons: {
        ...s.lessons,
        "lesson-a": {
          blocks: { q1: { score: 1, hash: "h1" } },
          doneAt: 1200,
          lastDoneAt: 1200,
          stars: 3,
        },
      },
    }));

    // The other tab, still holding its old copy, writes something else.
    tabB.setState((s) => ({
      lessons: {
        ...s.lessons,
        "lesson-b": {
          blocks: { q9: { score: 1, hash: "h9" } },
          doneAt: 1300,
          lastDoneAt: 1300,
          stars: 2,
        },
      },
    }));

    const saved = JSON.parse(localStorage.getItem("driverush:theory") ?? "{}");
    const lessons = (saved.state ?? {}).lessons ?? {};
    expect(Object.keys(lessons).sort()).toEqual(["lesson-a", "lesson-b"]);
    expect(lessons["lesson-a"].stars).toBe(3);
    vi.unstubAllGlobals();
  });
});
