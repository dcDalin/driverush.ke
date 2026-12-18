import { describe, expect, it } from "vitest";

import type { Track } from "~/database/types";

import { trackName, trackState } from "./my-passes";

const DATE = new Intl.DateTimeFormat("en-KE", {
  day: "numeric",
  month: "short",
});
const LATER = "2027-01-24T10:00:00Z";
const EARLIER = "2026-10-01T10:00:00Z";

const own: Track = {
  track_id: "own",
  school_id: null,
  school_name: null,
  school_slug: null,
  branch_name: null,
  pass_ends_at: null,
  running: false,
  writable: true,
  chosen: true,
  enrolled: false,
};
const heltz: Track = {
  ...own,
  track_id: "heltz",
  school_id: "school-1",
  school_name: "Heltz Driving Academy",
  school_slug: "heltz",
  branch_name: "Nairobi CBD",
  writable: false,
  chosen: false,
  enrolled: true,
};

describe("trackName", () => {
  it("names a school's pass after the school", () => {
    expect(trackName(heltz)).toBe("Heltz Driving Academy");
  });
  it("calls the learner's own track their own progress", () => {
    expect(trackName(own)).toBe("My own progress");
  });
});

describe("trackState", () => {
  it("says until when a running pass lasts", () => {
    const running = {
      ...heltz,
      running: true,
      writable: true,
      pass_ends_at: LATER,
    };
    expect(trackState(running)).toBe(
      `Pass until ${DATE.format(new Date(LATER))}`,
    );
  });
  it("says the own pass ended, without view only: the own track stays playable", () => {
    expect(trackState({ ...own, pass_ends_at: EARLIER })).toBe(
      `Ended ${DATE.format(new Date(EARLIER))}`,
    );
  });
  it("says a school pass that ended is view only", () => {
    expect(trackState({ ...heltz, pass_ends_at: EARLIER })).toBe(
      `Ended ${DATE.format(new Date(EARLIER))}, view only`,
    );
  });
  it("offers the free levels on an own track that never had a pass", () => {
    expect(trackState(own)).toBe("Free levels");
  });
  it("says a school track with no pass has none yet", () => {
    expect(trackState(heltz)).toBe("No pass yet");
  });
});
