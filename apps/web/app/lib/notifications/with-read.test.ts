import { describe, expect, it } from "vitest";

import type { NotificationRow } from "~/database/notifications";

import { withRead } from "./use-notifications";

const row = (id: string, school: string | null, read = false) =>
  ({
    id,
    kind: "student_invited",
    school_id: school,
    school_name: school,
    params: {},
    path: "/",
    created_at: "2026-12-08T10:00:00Z",
    read_at: read ? "2026-12-08T10:01:00Z" : null,
  }) as unknown as NotificationRow;

const answer = {
  items: [row("a", "s1"), row("b", "s1"), row("c", "s2"), row("d", "s1", true)],
  counts: [
    { schoolId: "s1", unread: 2 },
    { schoolId: "s2", unread: 1 },
  ],
};

describe("the bell's kept copy after marking read", () => {
  it("all in one school: that school's count and rows only", () => {
    const got = withRead(answer, "all", "s1");
    expect(got.counts).toEqual([
      { schoolId: "s1", unread: 0 },
      { schoolId: "s2", unread: 1 },
    ]);
    expect(got.items.filter((n) => !n.read_at).map((n) => n.id)).toEqual(["c"]);
  });

  it("all everywhere: nothing unread", () => {
    const got = withRead(answer, "all", null);
    expect(got.counts.every((c) => c.unread === 0)).toBe(true);
    expect(got.items.every((n) => n.read_at)).toBe(true);
  });

  it("some: each school's count falls by its own unread rows", () => {
    const got = withRead(answer, ["a", "c", "d"], null);
    expect(got.counts).toEqual([
      { schoolId: "s1", unread: 1 },
      { schoolId: "s2", unread: 0 },
    ]);
    expect(got.items.find((n) => n.id === "d")?.read_at).toBe(
      "2026-12-08T10:01:00Z",
    );
  });
});
