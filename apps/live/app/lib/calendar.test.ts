import { describe, expect, it } from "vitest";

import { classCalendar } from "./calendar";
import type { LiveClass } from "./classes";

const liveClass: LiveClass = {
  id: "sample-x",
  title: "Overtaking, safely",
  about: "When; and how.",
  school: "Heltz",
  branch: null,
  instructor: "Ms Achieng",
  startsAt: new Date("2026-12-20T15:00:00Z"),
  minutes: 45,
  role: "learner",
  invited: 0,
  refusal: null,
  recording: null,
};

describe("classCalendar", () => {
  it("is one event at the class's time, with a reminder as the room opens", () => {
    const ics = classCalendar(
      liveClass,
      "https://live.driverush.ke/c/sample-x",
      new Date("2026-12-19T10:00:00Z"),
    );
    expect(ics).toContain("DTSTART:20261220T150000Z");
    expect(ics).toContain("DTEND:20261220T154500Z");
    expect(ics).toContain("TRIGGER:-PT15M");
    expect(ics).toContain("SUMMARY:Overtaking\\, safely (live class)");
    expect(ics).toContain(String.raw`When\; and how.`);
    expect(ics.split("\r\n")[0]).toBe("BEGIN:VCALENDAR");
  });
});
