import { describe, expect, it } from "vitest";

import { dayStart, endsAtFor, isShownNow, kenyaDay, lastDayOf } from "./dates";

describe("promotion dates (Kenyan days)", () => {
  it("starts a day at Kenyan midnight", () => {
    expect(dayStart("2026-12-03")).toBe("2026-12-02T21:00:00.000Z");
  });

  it("ends after the whole last day, and round-trips it", () => {
    const ends = endsAtFor("2026-12-31");
    expect(ends).toBe("2026-12-31T21:00:00.000Z");
    expect(lastDayOf(ends)).toBe("2026-12-31");
    expect(endsAtFor("")).toBeNull();
    expect(lastDayOf(null)).toBe("");
  });

  it("reads a moment as its Kenyan day", () => {
    expect(kenyaDay("2026-12-02T21:30:00Z")).toBe("2026-12-03");
    expect(kenyaDay("2026-12-02T20:59:59Z")).toBe("2026-12-02");
  });

  it("is shown only when on, not archived and inside its dates", () => {
    const now = Date.parse("2026-12-10T12:00:00Z");
    const base = {
      active: true,
      archived_at: null,
      starts_at: "2026-12-01T00:00:00Z",
      ends_at: null,
    };
    expect(isShownNow(base, now)).toBe(true);
    expect(isShownNow({ ...base, active: false }, now)).toBe(false);
    expect(
      isShownNow({ ...base, archived_at: "2026-12-05T00:00:00Z" }, now),
    ).toBe(false);
    expect(
      isShownNow({ ...base, starts_at: "2026-12-11T00:00:00Z" }, now),
    ).toBe(false);
    expect(isShownNow({ ...base, ends_at: "2026-12-10T12:00:00Z" }, now)).toBe(
      false,
    );
  });
});
