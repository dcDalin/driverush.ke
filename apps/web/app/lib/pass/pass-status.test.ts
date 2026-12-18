import { describe, expect, it } from "vitest";

import { daysLeftLine, passStatus, passTone } from "./pass-status";

const NOW = Date.parse("2026-12-05T09:00:00Z");
const DAY = 86_400_000;
const at = (ms: number) => new Date(ms).toISOString();

const base = {
  full_access: true,
  pass_ends_at: null as string | null,
  school_name: null as string | null,
  writable: true,
  other_running: false,
};

describe("the pass at a glance", () => {
  it("is none without a pass", () => {
    expect(passStatus({ ...base, full_access: false }, NOW)).toEqual({
      kind: "none",
    });
  });

  it("counts whole days left, rounded up, and calms down far from the end", () => {
    const s = passStatus({ ...base, pass_ends_at: at(NOW + 40 * DAY) }, NOW);
    expect(s).toMatchObject({ kind: "running", tone: "good", daysLeft: 40 });
    const s2 = passStatus(
      { ...base, pass_ends_at: at(NOW + 39 * DAY + 3600_000) },
      NOW,
    );
    expect(s2).toMatchObject({ daysLeft: 40 });
  });

  it("turns amber at 7 days and red at 3 (a pass is a month)", () => {
    expect(passTone(8)).toBe("good");
    expect(passTone(7)).toBe("warn");
    expect(passTone(4)).toBe("warn");
    expect(passTone(3)).toBe("urgent");
    expect(passTone(1)).toBe("urgent");
  });

  it("says the last day, and a school's name", () => {
    const s = passStatus(
      {
        ...base,
        school_name: "Heltz",
        pass_ends_at: at(NOW + 5 * 3600_000),
      },
      NOW,
    );
    expect(s).toMatchObject({
      kind: "running",
      tone: "urgent",
      daysLeft: 1,
      lastDay: true,
      school: "Heltz",
    });
    if (s.kind === "running") expect(daysLeftLine(s)).toBe("Last day");
  });

  it("fills its bar by what is left of the pass itself, full when its start is unknown", () => {
    const half = passStatus(
      {
        ...base,
        pass_starts_at: at(NOW - 15 * DAY),
        pass_ends_at: at(NOW + 15 * DAY),
      },
      NOW,
    );
    expect(half).toMatchObject({ share: 0.5 });
    const unknown = passStatus(
      { ...base, pass_ends_at: at(NOW + 90 * DAY) },
      NOW,
    );
    expect(unknown).toMatchObject({ share: 1 });
  });

  it("says when it ended, read-only on a school's track", () => {
    const s = passStatus(
      {
        ...base,
        full_access: false,
        writable: false,
        school_name: "Heltz",
        other_running: true,
        pass_ends_at: at(NOW - 2 * DAY),
      },
      NOW,
    );
    expect(s).toMatchObject({
      kind: "ended",
      viewOnly: true,
      otherRunning: true,
      school: "Heltz",
    });
  });

  it("is ended once the end has passed, even if the phone kept full access", () => {
    const s = passStatus({ ...base, pass_ends_at: at(NOW - 1000) }, NOW);
    expect(s.kind).toBe("ended");
  });
});
