import { readFileSync } from "node:fs";
import { join } from "node:path";

import { describe, expect, it } from "vitest";

import { followUpWords } from "~emails/follow-up-words.ts";
import { notificationEmail } from "~emails/notification.tsx";
import { NUDGE_KINDS } from "~emails/nudge-words.ts";
import { KINDS, notificationWords } from "~shared/notification-kinds.ts";

const origin = "https://driverush.ke";

/** Every param a nudge can carry, so every wording is drawn in full. */
const FULL = {
  rival: "@kev_254",
  rank: 15,
  was: 14,
  gap: 240,
  points: 18000,
  target: 10,
  days: 6,
  freezes: 0,
  readiness: 54,
  perDay: 2,
  left: 9,
  school: "Rocky Driving School",
  starts: "2026-12-20",
  ends: "2026-12-24T21:00:00.000Z",
  price: 10,
  list: 1200,
};

const sample = (kind: string, params: object, path = "/go/drive?nudge=x") =>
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

describe("nudge emails", () => {
  it("the words, the kinds and the job's list agree", () => {
    const practice = KINDS.filter((k) => k.category === "Your practice").map(
      (k) => k.key,
    );
    expect([...practice].sort()).toEqual([...NUDGE_KINDS].sort());
    // private.nudge_kinds() in the schema lists the same.
    const sql = readFileSync(
      join(
        process.cwd(),
        "../../supabase/schemas/notifications/functions/notification_nudges.sql",
      ),
      "utf8",
    );
    const listed = /select array\[([^\]]+)\];/.exec(sql)?.[1] ?? "";
    const inSql = [...listed.matchAll(/'([a-z_]+)'/g)].map((m) => m[1]);
    expect([...inSql].sort()).toEqual([...NUDGE_KINDS].sort());
  });

  it("every nudge is email only, never on the bell", () => {
    for (const key of NUDGE_KINDS) {
      const kind = KINDS.find((k) => k.key === key);
      expect(kind?.email, key).toBe(true);
      expect(kind?.inApp, key).toBe(false);
    }
  });

  it("every wording has words, one button, a stop link, and no em dash", () => {
    for (const key of NUDGE_KINDS) {
      for (const v of [0, 1, 2, 3]) {
        for (const params of [{ ...FULL, v }, { v }]) {
          const m = sample(key, params);
          const at = `${key} v${v} ${Object.keys(params).length}`;
          expect(m.subject, at).not.toBe("");
          expect(m.subject, at).not.toContain("undefined");
          expect(m.text, at).not.toContain("undefined");
          expect(m.text, at).not.toContain("NaN");
          expect(m.text, at).toContain("Unsubscribe from all emails: ");
          expect(m.text, at).not.toContain("—");
          expect(m.html, at).not.toContain("—");
          expect(m.replyTo, at).toBeDefined();
        }
      }
      // The push's short lines too.
      const push = notificationWords(key, FULL);
      expect(push.title, key).not.toContain("—");
      expect(push.body, key).not.toContain("—");
      expect(`${push.title} ${push.body}`, key).not.toContain("undefined");
    }
  });

  it("the button opens where the job said, and says it came by email", () => {
    const words = followUpWords({
      kind: "streak_at_risk",
      params: { days: 4 },
      name: "Wanjiku Kamau",
      origin,
      path: "/go/drive?nudge=streak_at_risk",
    });
    expect(words?.button.href).toBe(
      `${origin}/go/drive?nudge=streak_at_risk&ch=email`,
    );
    expect(words?.subject).toContain("4-day streak");
  });

  it("names the rival exactly as the job sent it (masked when private)", () => {
    const m = sample("overtaken", { rival: "@m****", was: 3, rank: 4 });
    expect(m.subject).toContain("@m****");
    expect(m.text).toContain("#3");
    expect(m.text).toContain("#4");
  });

  it("the wording changes with the job's pick", () => {
    const subjects = new Set(
      [0, 1, 2].map((v) => sample("overtaken", { ...FULL, v }).subject),
    );
    expect(subjects.size).toBe(3);
  });

  it("never prices the pass outside the offer nudge", () => {
    for (const key of NUDGE_KINDS.filter((k) => k !== "offer_ending")) {
      expect(sample(key, FULL).text, key).not.toContain("KES");
    }
    expect(sample("offer_ending", FULL).text).toContain("KES 10");
  });
});
