/**
 * The top bar's brand (product team, 2026-12-05): the DriveRush logo with
 * no pass running or only the learner's own, the school's logo with one
 * school pass running, the pass switcher with more than one.
 */
import { describe, expect, it } from "vitest";

import type { Track } from "~/database/types";

import { navBrand } from "./nav-brand";

function track(over: Partial<Track> = {}): Track {
  return {
    track_id: "own",
    school_id: null,
    school_name: null,
    school_slug: null,
    branch_name: null,
    pass_ends_at: null,
    running: false,
    writable: true,
    chosen: false,
    enrolled: false,
    ...over,
  };
}

const ENDS = "2027-02-01T00:00:00Z";
const own = (over: Partial<Track> = {}) => track(over);
const heltz = (over: Partial<Track> = {}) =>
  track({
    track_id: "heltz",
    school_id: "s-heltz",
    school_name: "Heltz Driving Academy",
    school_slug: "heltz",
    ...over,
  });
const stega = (over: Partial<Track> = {}) =>
  track({
    track_id: "stega",
    school_id: "s-stega",
    school_name: "Stega Driving School",
    school_slug: "stega",
    ...over,
  });

describe("the top bar's brand", () => {
  it("is DriveRush for a guest (no tracks)", () => {
    expect(navBrand([])).toEqual({ kind: "driverush" });
  });

  it("is DriveRush with no pass running", () => {
    expect(navBrand([own({ chosen: true })])).toEqual({ kind: "driverush" });
  });

  it("is DriveRush when the only running pass is the learner's own", () => {
    expect(
      navBrand([own({ chosen: true, running: true, pass_ends_at: ENDS })]),
    ).toEqual({ kind: "driverush" });
  });

  it("is DriveRush when a school pass has ended and nothing runs", () => {
    expect(
      navBrand([
        own(),
        heltz({ chosen: true, pass_ends_at: "2026-01-01T00:00:00Z" }),
      ]),
    ).toEqual({ kind: "driverush" });
  });

  it("is the school's logo with one school pass running", () => {
    const school = heltz({ chosen: true, running: true, pass_ends_at: ENDS });
    expect(navBrand([own(), school])).toEqual({
      kind: "school",
      track: school,
    });
  });

  it("is the school's logo even while the own track is the one in use", () => {
    const school = heltz({ running: true, pass_ends_at: ENDS });
    expect(navBrand([own({ chosen: true }), school])).toEqual({
      kind: "school",
      track: school,
    });
  });

  it("is the switcher with the own pass and a school pass running", () => {
    const mine = own({ running: true, pass_ends_at: ENDS });
    const school = heltz({ chosen: true, running: true, pass_ends_at: ENDS });
    expect(navBrand([mine, school])).toEqual({
      kind: "switcher",
      chosen: school,
      tracks: [mine, school],
    });
  });

  it("is the switcher with two school passes running, listing only those", () => {
    const a = heltz({ running: true, pass_ends_at: ENDS });
    const b = stega({ chosen: true, running: true, pass_ends_at: ENDS });
    expect(navBrand([own(), a, b])).toEqual({
      kind: "switcher",
      chosen: b,
      tracks: [a, b],
    });
  });

  it("keeps the pass in use in the switcher's list when it has ended", () => {
    const mine = own({ chosen: true });
    const a = heltz({ running: true, pass_ends_at: ENDS });
    const b = stega({ running: true, pass_ends_at: ENDS });
    expect(navBrand([mine, a, b])).toEqual({
      kind: "switcher",
      chosen: mine,
      tracks: [mine, a, b],
    });
  });
});
