import { describe, expect, it } from "vitest";

import type { Entitlement } from "~/database/types";

import { hasFullAccess, lapsed, liveryRule } from "./entitlement";

const base: Entitlement = {
  tier: "free",
  school_id: null,
  school_name: null,
  school_slug: null,
  branch_id: null,
  ends_at: null,
  pending_invites: 0,
  full_access: false,
  pass_ends_at: null,
  pass_starts_at: null,
  chosen_track_id: "own",
  own_track_id: "own",
  writable: true,
  other_running: false,
};

const PASS_END = "2027-01-24T10:00:00Z";

describe("liveryRule", () => {
  it("lets guests and free accounts see the schools take turns", () => {
    expect(liveryRule(null)).toEqual({ kind: "rotate" });
    expect(liveryRule(base)).toEqual({ kind: "rotate" });
  });
  it("dresses a school's learner in that school's livery", () => {
    expect(
      liveryRule({ ...base, tier: "school", school_slug: "heltz" }),
    ).toEqual({ kind: "school", sponsorId: "heltz" });
  });
  it("gives a school without livery art plain cars", () => {
    expect(liveryRule({ ...base, tier: "school", school_slug: null })).toEqual({
      kind: "plain",
    });
  });
  // Owner, 2026-12-03: promotions are for learners with no pass running.
  it("shows a paying learner with no school DriveRush's plain cars", () => {
    expect(liveryRule({ ...base, tier: "paid", full_access: true })).toEqual({
      kind: "plain",
    });
  });

  it("lets the exclusive liveries take turns for a free learner", () => {
    expect(liveryRule({ ...base, tier: "free" })).toEqual({ kind: "rotate" });
    expect(liveryRule(null)).toEqual({ kind: "rotate" });
  });
});

describe("liveryRule on a chosen track", () => {
  it("lets the schools take turns on a school pass that has ended", () => {
    // my_entitlement() says free once the pass ends, with the school still named.
    const endedSchool: Entitlement = {
      ...base,
      tier: "free",
      school_id: "school-1",
      school_name: "Heltz Driving Academy",
      school_slug: "heltz",
      branch_id: "branch-1",
      pass_ends_at: "2026-01-01T00:00:00Z",
      chosen_track_id: "school-track",
      writable: false,
    };
    expect(liveryRule(endedSchool)).toEqual({ kind: "rotate" });
  });
  it("pins a running school pass to that school's livery", () => {
    expect(
      liveryRule({
        ...base,
        tier: "school",
        school_slug: "topgear",
        full_access: true,
        pass_ends_at: PASS_END,
        chosen_track_id: "school-track",
      }),
    ).toEqual({ kind: "school", sponsorId: "topgear" });
  });
});

describe("hasFullAccess", () => {
  it("opens while a pass runs, alone or through a school", () => {
    const pass = { full_access: true, pass_ends_at: PASS_END };
    expect(hasFullAccess({ ...base, ...pass, tier: "paid" })).toBe(true);
    expect(hasFullAccess({ ...base, ...pass, tier: "school" })).toBe(true);
  });
  it("stays shut for a school link alone, free accounts and guests", () => {
    expect(hasFullAccess({ ...base, tier: "school" })).toBe(false);
    expect(hasFullAccess(base)).toBe(false);
    expect(hasFullAccess(null)).toBe(false);
  });
});

describe("an entitlement kept on the phone", () => {
  const running = {
    tier: "school",
    full_access: true,
    writable: true,
    own_track_id: "own",
    chosen_track_id: "school-track",
    pass_ends_at: "2026-12-30T00:00:00Z",
  } as unknown as Parameters<typeof lapsed>[0];

  it("keeps a running pass open, offline", () => {
    expect(lapsed(running, Date.parse("2026-12-01T00:00:00Z"))).toBe(running);
  });

  it("closes the pass's content once its end has passed", () => {
    const after = lapsed(running, Date.parse("2026-12-31T00:00:00Z"));
    expect(after).toMatchObject({
      full_access: false,
      tier: "free",
      writable: false,
    });
  });

  it("leaves the own track writable after its pass ends", () => {
    const own = { ...running, chosen_track_id: "own", tier: "paid" as const };
    expect(lapsed(own, Date.parse("2026-12-31T00:00:00Z")).writable).toBe(true);
  });
});
