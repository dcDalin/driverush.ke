import { describe, expect, it } from "vitest";

import { followUpWords } from "~emails/follow-up-words.ts";
import { notificationEmail } from "~emails/notification.tsx";
import { KINDS } from "~shared/notification-kinds.ts";

const origin = "https://driverush.ke";

/** The kinds the follow-up jobs make (`private.follow_up_kinds()` and the weekly one). */
const FOLLOW_UPS = [
  "first_drive",
  "free_road_done",
  "invite_friends",
  "come_back",
  "test_countdown",
  "school_setup_left",
  "school_week",
];

const sample = (kind: string, params: object = {}, path = "/home") =>
  notificationEmail({
    kind,
    params,
    path,
    schoolName: null,
    name: "Wanjiku Kamau",
    origin,
    stopHref: `${origin}/account/notifications/stop?t=x`,
    unsubscribeHref: `${origin}/account/notifications/unsubscribe?t=x`,
  });

describe("follow-up emails", () => {
  it("every follow-up is a kind, email only, never on the bell", () => {
    for (const key of FOLLOW_UPS) {
      const kind = KINDS.find((k) => k.key === key);
      expect(kind, key).toBeDefined();
      expect(kind?.email, key).toBe(true);
      expect(kind?.inApp, key).toBe(false);
    }
  });

  it("each has its own words, a stop link and a person to talk to", () => {
    for (const key of FOLLOW_UPS) {
      const m = sample(key, { school: "Heltz", count: 5, days: 7 });
      expect(m.subject, key).not.toBe("");
      expect(m.text, key).toContain("Email: ");
      expect(m.text, key).not.toContain("reply to this email");
      expect(m.text, key).toContain("Unsubscribe from all emails: ");
      expect(m.text, key).toContain("/stop?t=x");
      expect(m.html, key).toContain("/unsubscribe?t=x");
      expect(m.headers["List-Unsubscribe"], key).toContain("/unsubscribe?t=x");
      expect(m.replyTo, key).toBeDefined();
      expect(m.text, key).not.toContain("—");
      expect(m.html, key).not.toContain("—");
    }
  });

  it("any other kind keeps the plain notification email", () => {
    expect(
      followUpWords({
        kind: "learner_joined",
        params: {},
        name: null,
        origin,
        path: null,
      }),
    ).toBeNull();
    expect(sample("learner_joined", { student: "Amina" }).replyTo).toBe(
      undefined,
    );
  });

  it("offers the pass at the free road's end, with the offer and the invite", () => {
    const m = sample(
      "free_road_done",
      {
        count: 22,
        price: 10,
        list: 1200,
        ends: "2026-12-31T20:59:00Z",
        code: "K7MQ3XRA",
      },
      "/pass",
    );
    expect(m.subject).toBe("Wanjiku, you've finished the free levels!");
    expect(m.text).toContain("22 levels done");
    expect(m.text).toContain("KES 10");
    expect(m.text).toContain(
      "Was KES 1,200. This price runs until 31 December",
    );
    expect(m.text).toContain(`${origin}/i/K7MQ3XRA`);
    expect(m.html.match(/href="([^"]+)"/)?.[1]).toBe(`${origin}/pass`);
  });

  it("never offers a pass to a learner who has one, nor the day before the test", () => {
    expect(
      sample("test_countdown", { days: 7, full: true, price: 1200 }).text,
    ).not.toContain("KES");
    expect(
      sample("test_countdown", { days: 1, price: 1200 }).text,
    ).not.toContain("KES");
    expect(sample("test_countdown", { days: 7, price: 1200 }).text).toContain(
      "KES 1,200",
    );
  });

  it("says something new at every keep-practising step", () => {
    for (const fresh of [false, true]) {
      // The day after sign-up is first_drive's.
      const steps = fresh ? [3, 7, 14, 30] : [1, 3, 7, 14, 30];
      const subjects = new Set<string>();
      for (const step of steps) {
        const m = sample("come_back", { step, fresh, level: "Lane 2" });
        expect(m.text, `${step}`).not.toContain("—");
        subjects.add(m.subject);
      }
      expect(subjects.size).toBe(steps.length);
    }
    expect(sample("come_back", { step: 1, days: 4 }).subject).toBe(
      "Wanjiku, keep your 4-day streak going",
    );
    expect(sample("come_back", { step: 30, count: 18 }).text).toContain(
      "this is the last reminder we send. Your 18 levels stay saved.",
    );
  });

  it("follows the learner's pass in a reminder", () => {
    const running = sample("come_back", {
      step: 3,
      pass: "running",
      ends: "2027-01-09T20:59:00Z",
    });
    expect(running.text).toContain("Your pass runs until 9 January 2027");
    expect(running.text).not.toContain("KES");

    const ended = sample(
      "come_back",
      {
        step: 14,
        pass: "ended",
        school: "Heltz",
        ends: "2026-12-01T20:59:00Z",
        price: 1200,
      },
      "/pass",
    );
    expect(ended.text).toContain("Your Heltz pass ended on 1 December 2026");
    expect(ended.text).toContain("KES 1,200");
    expect(ended.text).toContain("Renew my pass");
    expect(ended.html.match(/href="([^"]+)"/)?.[1]).toBe(`${origin}/pass`);

    expect(
      sample("come_back", { step: 7, starts: "2027-01-20" }).text,
    ).toContain("Your NTSA test is on 20 January 2027.");
  });

  it("counts the school's week and says who went quiet", () => {
    const m = sample(
      "school_week",
      { school: "Heltz", count: 12, active: 9, joined: 2, ready: 1 },
      "/school/s1/students",
    );
    expect(m.subject).toBe("Heltz: your week on DriveRush");
    expect(m.text).toContain("Practised: 9");
    expect(m.text).toContain("3 of your students did not practise this week");
  });

  it("does not greet an email address as a name", () => {
    const m = notificationEmail({
      kind: "come_back",
      params: {},
      path: "/home",
      schoolName: null,
      name: "wanjiku@example.com",
      origin,
      stopHref: "x",
      unsubscribeHref: "y",
    });
    expect(m.subject).toBe("Your board is waiting");
  });
});
