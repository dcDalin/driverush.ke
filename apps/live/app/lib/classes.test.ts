import { describe, expect, it } from "vitest";

import { classAction, closedReason } from "./class-actions";
import {
  canEnter,
  classState,
  clockLabel,
  findClass,
  lengthLabel,
  type LiveClass,
  sampleClasses,
  splitClasses,
  whenLabel,
} from "./classes";

const NOW = new Date("2026-12-18T15:00:00Z"); // 18:00 in Nairobi
const MIN = 60_000;

function aClass(over: Partial<LiveClass> = {}): LiveClass {
  return {
    id: "c",
    title: "T",
    about: "",
    school: "S",
    branch: null,
    instructor: "I",
    startsAt: new Date(NOW.getTime() + 60 * MIN),
    minutes: 45,
    role: "learner",
    invited: 1,
    refusal: null,
    recording: null,
    ...over,
  };
}
const at = (minutes: number) => new Date(NOW.getTime() + minutes * MIN);

describe("when a class can be joined", () => {
  it("opens 15 minutes early for learners and 30 for staff", () => {
    const learner = aClass();
    expect(classState(learner, at(44))).toBe("upcoming");
    expect(classState(learner, at(45))).toBe("opening");
    const host = aClass({ role: "host" });
    expect(classState(host, at(30))).toBe("opening");
    expect(classState(host, at(29))).toBe("upcoming");
  });

  it("is live from the start until the end, then ended", () => {
    const c = aClass();
    expect(classState(c, at(60))).toBe("live");
    expect(classState(c, at(104))).toBe("live");
    expect(classState(c, at(105))).toBe("ended");
  });

  it("never lets in someone refused, whatever the time", () => {
    expect(canEnter(aClass({ refusal: "pass_ended" }), at(70))).toBe(false);
    expect(canEnter(aClass(), at(70))).toBe(true);
    expect(canEnter(aClass(), at(10))).toBe(false);
  });
});

describe("the labels", () => {
  it("says when, in Nairobi time", () => {
    expect(whenLabel(aClass({ startsAt: at(-5) }), NOW)).toBe("Live now");
    expect(whenLabel(aClass({ startsAt: at(12) }), NOW)).toBe(
      "Starts in 12 min",
    );
    expect(whenLabel(aClass({ startsAt: at(120) }), NOW)).toBe("Today, 20:00");
    expect(whenLabel(aClass({ startsAt: at(24 * 60) }), NOW)).toBe(
      "Tomorrow, 18:00",
    );
    expect(
      whenLabel(aClass({ startsAt: at(-24 * 60), minutes: 30 }), NOW),
    ).toBe("Yesterday, 18:00");
  });

  it("says how long", () => {
    expect(lengthLabel(45)).toBe("45 min");
    expect(lengthLabel(60)).toBe("1 h");
    expect(lengthLabel(90)).toBe("1 h 30 min");
    expect(clockLabel(65)).toBe("01:05");
    expect(clockLabel(3725)).toBe("1:02:05");
    expect(clockLabel(-3)).toBe("00:00");
  });
});

describe("the sample classes", () => {
  const classes = sampleClasses(NOW);

  it("show every state the screens draw", () => {
    const states = new Set(classes.map((c) => classState(c, NOW)));
    expect(states).toEqual(new Set(["live", "opening", "upcoming", "ended"]));
    expect(classes.some((c) => c.refusal === "pass_ended")).toBe(true);
    expect(classes.some((c) => c.role === "host")).toBe(true);
  });

  it("are found by id, and split into coming and past", () => {
    expect(findClass("sample-roundabouts", NOW)?.title).toContain(
      "Roundabouts",
    );
    expect(findClass("nope", NOW)).toBeNull();
    const { coming, ended } = splitClasses(classes, NOW);
    expect(coming[0]?.id).toBe("sample-roundabouts");
    expect(ended.every((c) => c.recording)).toBe(true);
  });
});

describe("what each card and closed room offers", () => {
  const main = "https://driverush.ke";

  it("offers Join, Open the room, a renewal, or a wait", () => {
    expect(classAction(aClass({ startsAt: at(-5) }), NOW, main)).toMatchObject({
      label: "Join",
    });
    expect(
      classAction(aClass({ role: "host", startsAt: at(20) }), NOW, main),
    ).toMatchObject({
      label: "Open the room",
    });
    expect(
      classAction(aClass({ refusal: "pass_ended" }), NOW, main),
    ).toMatchObject({
      to: "https://driverush.ke/pass",
      external: true,
    });
    expect(classAction(aClass(), NOW, main)).toEqual({
      kind: "wait",
      label: "Opens 15 min before",
    });
  });

  it("explains a closed room and is silent for an open one", () => {
    expect(closedReason(aClass({ refusal: "pass_ended" }), NOW)?.action).toBe(
      "renew",
    );
    expect(closedReason(aClass({ startsAt: at(-200) }), NOW)?.title).toBe(
      "This class has ended",
    );
    expect(closedReason(aClass(), NOW)?.action).toBe("back");
    expect(closedReason(aClass({ startsAt: at(-5) }), NOW)).toBeNull();
  });
});
